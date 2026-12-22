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
def container(chat=False):
    if settings.azure_storage_account_url:
        client = BlobServiceClient(settings.azure_storage_account_url, DefaultAzureCredential())
        return client.get_container_client("chat-images" if chat else settings.azure_avatar_container)
    if "WEBSITE_SITE_NAME" in os.environ or "WEBSITE_INSTANCE_ID" in os.environ:
        raise HTTPException(503, "Úložiště fotografií není nastaveno.")
    return None


def image_path(key: str, chat: bool) -> Path:
    if not re.fullmatch(r"[a-f0-9]{32}[.]webp", key):
        raise HTTPException(404)
    return (LOCAL / "chat-images" if chat else LOCAL) / key


def upload(key: str, data: bytes, *, chat=False):
    path = image_path(key, chat)
    try:
        blobs = container(chat)
        if blobs is None:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        else:
            blobs.upload_blob(key, data, content_settings=ContentSettings(content_type="image/webp"))
    except (OSError, AzureError, ValueError) as exc:
        raise HTTPException(503, "Fotografii se nepodařilo uložit.") from exc


def download(key: str, *, chat=False) -> bytes:
    path = image_path(key, chat)
    try:
        blobs = container(chat)
        return path.read_bytes() if blobs is None else blobs.download_blob(key).readall()
    except (FileNotFoundError, ResourceNotFoundError) as exc:
        raise HTTPException(404) from exc
    except (OSError, AzureError, ValueError) as exc:
        raise HTTPException(503, "Fotografie není dostupná.") from exc


def discard(key: str, *, chat=False):
    try:
        path = image_path(key, chat)
        blobs = container(chat)
        if blobs is None:
            path.unlink(missing_ok=True)
        else:
            blobs.delete_blob(key)
    except (OSError, AzureError, ValueError, HTTPException):
        logger.warning("Image cleanup failed for %s", key)
