import logging
import os
import re
from functools import lru_cache
from pathlib import Path

from azure.core.exceptions import AzureError, ResourceNotFoundError
from azure.identity import DefaultAzureCredential
from azure.storage.blob import BlobServiceClient, ContentSettings
from fastapi import HTTPException

from app.config import settings

LOCAL = Path.home() / ".ornio" / "avatars"
logger = logging.getLogger(__name__)


@lru_cache
def container(chat=False, sighting=False):
    if settings.azure_storage_account_url:
        client = BlobServiceClient(settings.azure_storage_account_url, DefaultAzureCredential())
        if sighting:
            images = client.get_container_client("sighting-images")
            if images.get_container_properties().public_access:
                raise HTTPException(503, "Úložiště fotografií není soukromé.")
            return images
        return client.get_container_client("chat-images" if chat else settings.azure_avatar_container)
    if "WEBSITE_SITE_NAME" in os.environ or "WEBSITE_INSTANCE_ID" in os.environ:
        raise HTTPException(503, "Úložiště fotografií není nastaveno.")
    return None


def image_path(key: str, chat: bool, sighting=False) -> Path:
    if not re.fullmatch(r"[a-f0-9]{32}[.]webp", key):
        raise HTTPException(404)
    if sighting:
        return LOCAL.parent / "sighting-images" / key
    return (LOCAL / "chat-images" if chat else LOCAL) / key


def upload(key: str, data: bytes, *, chat=False, sighting=False):
    path = image_path(key, chat, sighting)
    try:
        blobs = container(chat, True) if sighting else container(chat)
        if blobs is None:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        else:
            blobs.upload_blob(key, data, content_settings=ContentSettings(content_type="image/webp"))
    except (OSError, AzureError, ValueError) as exc:
        raise HTTPException(503, "Fotografii se nepodařilo uložit.") from exc


def download(key: str, *, chat=False, sighting=False) -> bytes:
    path = image_path(key, chat, sighting)
    try:
        blobs = container(chat, True) if sighting else container(chat)
        return path.read_bytes() if blobs is None else blobs.download_blob(key).readall()
    except (FileNotFoundError, ResourceNotFoundError) as exc:
        raise HTTPException(404) from exc
    except (OSError, AzureError, ValueError) as exc:
        raise HTTPException(503, "Fotografie není dostupná.") from exc


def discard(key: str, *, chat=False, sighting=False):
    try:
        path = image_path(key, chat, sighting)
        blobs = container(chat, True) if sighting else container(chat)
        if blobs is None:
            path.unlink(missing_ok=True)
        else:
            blobs.delete_blob(key)
    except (OSError, AzureError, ValueError, HTTPException):
        logger.warning("Image cleanup failed for %s", key)
