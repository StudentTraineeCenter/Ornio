from functools import lru_cache
from uuid import UUID, uuid4
from typing import Literal

from azure.core.exceptions import AzureError
from azure.identity import DefaultAzureCredential
from azure.storage.blob import ContainerClient, ContentSettings
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, HttpUrl, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Users
from app.security import get_current_user
from app.config import settings

def require_schema(db: Session = Depends(get_db)):
    if not db.scalar(text("SELECT to_regclass('global_admins') IS NOT NULL")):
        raise HTTPException(503, "Ověřování stanic zatím není aktivní.")


router = APIRouter(prefix="/stations", tags=["Stations"], dependencies=[Depends(require_schema)])
FIELDS = """s.id, s.name, s.website, s.email, s.latitude, s.longitude, s.status,
            s.reason, s.created_at, s.document_key IS NOT NULL AS has_document,
            u.username AS applicant"""
FROM = " FROM stations s JOIN users u ON u.id=s.applicant_id "


def is_admin(db, uid):
    return bool(db.scalar(text("SELECT 1 FROM global_admins WHERE user_id=:id"), {"id": uid}))


def require_admin(user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    if not is_admin(db, user.id):
        raise HTTPException(403, "Chybí oprávnění správce.")
    return user


@lru_cache
def document_client():
    if not settings.azure_storage_account_url:
        raise HTTPException(503, "Úložiště dokumentů není nastaveno.")
    return ContainerClient(settings.azure_storage_account_url, "station-verification",
                           credential=DefaultAzureCredential())


def documents():
    client = document_client()
    if client.get_container_properties().public_access:
        raise HTTPException(503, "Úložiště dokumentů musí být soukromé.")
    return client


def record(db, station, user, action, reason=None):
    db.execute(text("""INSERT INTO station_events(station_id, actor_id, action, reason)
                       VALUES (:id,:uid,:action,:reason)"""),
               dict(id=station, uid=user, action=action, reason=reason))


@router.get("/access")
def access(user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"admin": is_admin(db, user.id)}


@router.get("/mine")
def mine(user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.execute(text("SELECT " + FIELDS + FROM +
                           "WHERE s.applicant_id=:uid ORDER BY s.created_at DESC"),
                      {"uid": user.id}).mappings().all()
    return {"admin": is_admin(db, user.id), "applications": rows}


@router.post("", status_code=201)
def apply_station(name: str = Form(max_length=150), website: HttpUrl = Form(),
                  email: str = Form(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$"),
                  latitude: float = Form(ge=-90, le=90), longitude: float = Form(ge=-180, le=180),
                  document: UploadFile | None = File(None),
                  user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    if not name.strip() or len(str(website)) > 500 or website.username or website.password:
        raise HTTPException(422, "Zkontrolujte název a web stanice.")
    uid = user.id
    key = None
    if document:
        data = document.file.read(5 * 1024 * 1024 + 1)
        if len(data) > 5 * 1024 * 1024 or not data.startswith(b"%PDF-"):
            raise HTTPException(422, "Přiložte PDF do 5 MB.")
        db.rollback()
        try:
            client = documents()
            key = uuid4().hex + ".pdf"
            client.upload_blob(key, data, content_settings=ContentSettings(content_type="application/pdf"))
        except (AzureError, ValueError) as exc:
            raise HTTPException(503, "Dokument nelze uložit. Zkuste to bez přílohy.") from exc
    try:
        station = db.scalar(text("""INSERT INTO stations
            (applicant_id,name,website,email,latitude,longitude,document_key)
            VALUES (:uid,:name,:website,:email,:lat,:lon,:key) RETURNING id"""),
            dict(uid=uid, name=name.strip(), website=str(website), email=email,
                 lat=latitude, lon=longitude, key=key))
        record(db, station, uid, "submitted")
        db.commit()
    except Exception as exc:
        db.rollback()
        if key:
            client.delete_blob(key)
        if isinstance(exc, IntegrityError) and getattr(exc.orig, "sqlstate", "") == "23505":
            raise HTTPException(409, "Stanice tohoto názvu již existuje.") from exc
        raise
    return {"id": station}


@router.get("/admin")
def dashboard(admin: Users = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.execute(text("SELECT " + FIELDS + ", s.proposed_name,s.proposed_lat,s.proposed_lon " + FROM +
                           "ORDER BY s.created_at DESC")).mappings().all()
    events = db.execute(text("""SELECT e.station_id, e.action, e.reason, e.created_at, u.username
        FROM station_events e JOIN users u ON u.id=e.actor_id ORDER BY e.id DESC""")).mappings().all()
    return {"applications": rows, "events": events}


class Decision(BaseModel):
    action: Literal["approve", "reject", "suspend", "restore"]
    reason: str = Field("", max_length=1000)


@router.post("/{station}/decision", status_code=204)
def decide(station: UUID, decision: Decision, admin: Users = Depends(require_admin),
           db: Session = Depends(get_db)):
    transitions = {"approve": ("pending", "approved"), "reject": ("pending", "rejected"),
                   "suspend": ("approved", "suspended"), "restore": ("suspended", "approved")}
    old, new = transitions[decision.action]
    reason = decision.reason.strip() or None
    if new in ("rejected", "suspended") and not reason:
        raise HTTPException(422, "Uveďte důvod rozhodnutí.")
    row = db.execute(text("""UPDATE stations SET status=:new, reason=:reason,
        administrator_id=CASE WHEN :new='approved' AND administrator_id IS NULL THEN applicant_id ELSE administrator_id END
        WHERE id=:id AND status=:old AND applicant_id<>:uid RETURNING id"""),
        dict(new=new, old=old, reason=reason, id=station, uid=admin.id)).first()
    if not row:
        raise HTTPException(409, "Stav se změnil nebo jde o vlastní žádost.")
    if decision.action == "approve":
        db.execute(text("""INSERT INTO station_staff(station_id,user_id,role,accepted)
            SELECT id,administrator_id,'admin',true FROM stations WHERE id=:id"""), {"id": station})
    record(db, station, admin.id, decision.action, reason)
    db.commit()


@router.get("/{station}/document")
def download_document(station: UUID, admin: Users = Depends(require_admin),
                      db: Session = Depends(get_db)):
    key = db.scalar(text("SELECT document_key FROM stations WHERE id=:id"), {"id": station})
    if not key:
        raise HTTPException(404)
    db.rollback()
    try:
        data = documents().download_blob(key).readall()
    except (AzureError, ValueError) as exc:
        raise HTTPException(503, "Dokument není dostupný.") from exc
    return Response(data, media_type="application/octet-stream", headers={
        "Content-Disposition": 'attachment; filename="stanice.pdf"',
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})
