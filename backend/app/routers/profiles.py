from io import BytesIO
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from PIL import Image, ImageOps
from sqlalchemy.orm import Session

from app import storage
from app.database import get_db
from app.models import Users
from app.schemas import PublicProfile, UserOut
from app.security import get_current_user

router = APIRouter(prefix="/profiles", tags=["Profiles"])
MAX_BYTES = 5 * 1024 * 1024


def require_complete(user: Users = Depends(get_current_user)):
    if not user.profile_complete:
        raise HTTPException(403, "Nejdřív dokončete svůj profil.")


def encode_avatar(file: UploadFile) -> bytes:
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Maximální velikost fotografie je 5 MB.")
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
            if image.width * image.height > 25000000:
                raise HTTPException(413, "Fotografie má příliš vysoké rozlišení.")
            image.thumbnail((512, 512))
            photo = ImageOps.exif_transpose(image).convert("RGBA")
            photo.info.clear()
            output = BytesIO()
            photo.save(output, "WEBP", quality=85)
            return output.getvalue()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise HTTPException(422, "Vyberte platný obrázek JPG, PNG nebo WebP.") from exc


@router.put("/me", response_model=UserOut)
def update_profile(
    first_name: str = Form(max_length=100),
    last_name: str = Form(max_length=100),
    bio: str = Form("", max_length=500),
    avatar: UploadFile | None = File(None),
    show_online: bool | None = Form(None),
    remove_avatar: bool = Form(False),
    user: Users = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not first_name.strip() or not last_name.strip():
        raise HTTPException(422, "Vyplňte jméno a příjmení.")
    if avatar and remove_avatar:
        raise HTTPException(422, "Zvolte pouze jednu změnu fotografie.")
    old = user.avatar_key
    new = None if remove_avatar else old
    if avatar:
        new = f"{uuid4().hex}.webp"
        storage.upload(new, encode_avatar(avatar))
    user.first_name, user.last_name = first_name.strip(), last_name.strip()
    user.bio = bio.strip() or None
    if show_online is not None:
        user.show_online = show_online
    user.avatar_key = new
    try:
        db.commit()
    except Exception:
        db.rollback()
        if new and new != old:
            storage.discard(new)
        raise
    if old and old != new:
        storage.discard(old)
    return user


def find_user(user_id: UUID, db: Session = Depends(get_db)) -> Users:
    user = db.get(Users, user_id)
    if not user:
        raise HTTPException(404, "Profil nenalezen.")
    return user


@router.get("/{user_id}", response_model=PublicProfile)
def public_profile(user: Users = Depends(find_user)):
    return user


@router.get("/{user_id}/avatar")
def get_avatar(user: Users = Depends(find_user)):
    if not user.avatar_key:
        raise HTTPException(404)
    return Response(storage.download(user.avatar_key), media_type="image/webp",
                    headers={"Cache-Control": "no-cache"})
