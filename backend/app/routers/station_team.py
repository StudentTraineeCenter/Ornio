from functools import lru_cache
import logging
from typing import Literal
from uuid import UUID, uuid4

from azure.core.exceptions import AzureError
from azure.identity import DefaultAzureCredential
from azure.storage.blob import ContainerClient, ContentSettings
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field, HttpUrl
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import Users
from app.routers.chat import photo_bytes, changed
from app.routers.profiles import encode_avatar
from app.routers.stations import require_admin, record, Decision
from app.security import get_current_user

directory_routes = APIRouter(prefix="/directory", tags=["Directory"])
router = APIRouter(prefix="/team", tags=["Station team"])
Role = Literal["admin", "operator", "researcher"]
PROFILE = """s.id,s.name,s.description,s.latitude,s.longitude,s.website,s.email,
             s.logo,s.cover"""


def rows(db, sql, **params):
    return db.execute(text(sql), params).mappings().all()


def active(db, sid, uid, roles=("admin",), lock=False):
    station = db.execute(text("SELECT * FROM stations WHERE id=:sid AND status='approved'" +
                              (" FOR UPDATE" if lock else "")), {"sid": sid}).mappings().first()
    if not station:
        raise HTTPException(404, "Stanice není aktivní.")
    if roles:
        role = db.scalar(text("""SELECT role FROM station_staff
            WHERE station_id=:sid AND user_id=:uid AND accepted"""), dict(sid=sid, uid=uid))
        if role not in roles:
            raise HTTPException(403, "Chybí oprávnění stanice.")
    return station


@directory_routes.get("")
def directory(db: Session = Depends(get_db)):
    return rows(db, "SELECT " + PROFILE + " FROM stations s WHERE status='approved' ORDER BY name")


@router.get("")
def memberships(user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    return rows(db, "SELECT " + PROFILE + """,f.role,f.accepted,s.administrator_id=f.user_id AS owner,
        s.proposed_name,s.change_reason FROM station_staff f JOIN stations s ON s.id=f.station_id
        WHERE f.user_id=:uid AND s.status='approved' ORDER BY s.name""", uid=user.id)


@router.get("/{sid}/staff")
def staff(sid: UUID, user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    active(db, sid, user.id)
    return rows(db, """SELECT f.user_id,u.username,f.role,f.accepted,s.administrator_id=f.user_id AS owner
        FROM station_staff f JOIN users u ON u.id=f.user_id JOIN stations s ON s.id=f.station_id
        WHERE f.station_id=:sid ORDER BY u.username""", sid=sid)


class Invite(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    role: Role


@router.post("/{sid}/staff", status_code=201)
def invite(sid: UUID, data: Invite, user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    active(db, sid, user.id, lock=True)
    target = db.scalar(text("SELECT id FROM users WHERE username=:name"), {"name": data.username.strip()})
    if not target:
        raise HTTPException(404, "Uživatel nenalezen.")
    result = db.execute(text("""INSERT INTO station_staff(station_id,user_id,role)
        VALUES (:sid,:uid,:role) ON CONFLICT DO NOTHING"""), dict(sid=sid, uid=target, role=data.role))
    if not result.rowcount:
        raise HTTPException(409, "Uživatel už má pozvánku nebo členství.")
    db.commit()
    return {"ok": True}


@router.post("/{sid}/respond/{answer}", status_code=204)
def respond(sid: UUID, answer: Literal["accept","decline"], user: Users = Depends(get_current_user),
            db: Session = Depends(get_db)):
    active(db, sid, user.id, (), True)
    sql = "UPDATE station_staff SET accepted=true" if answer == "accept" else "DELETE FROM station_staff"
    if not db.execute(text(sql + " WHERE station_id=:sid AND user_id=:uid AND NOT accepted"),
                      dict(sid=sid, uid=user.id)).rowcount:
        raise HTTPException(404, "Pozvánka nenalezena.")
    db.commit()


@router.post("/{sid}/staff/{target}/{action}", status_code=204)
def manage(sid: UUID, target: UUID, action: Literal["admin","researcher","operator","remove","transfer"],
           user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    station = active(db, sid, user.id, lock=True)
    params = dict(sid=sid, uid=target)
    if target == station["administrator_id"]:
        raise HTTPException(409, "Nejdřív převeďte vlastnictví.")
    condition = " WHERE station_id=:sid AND user_id=:uid"
    if action == "transfer":
        if user.id != station["administrator_id"]:
            raise HTTPException(403)
        if not db.scalar(text("SELECT accepted AND role='admin' FROM station_staff" + condition), params):
            raise HTTPException(409, "Vyberte aktivního správce.")
        db.execute(text("UPDATE stations SET administrator_id=:uid WHERE id=:sid"), params)
    elif action == "remove":
        db.execute(text("DELETE FROM station_staff" + condition), params)
    else:
        db.execute(text("UPDATE station_staff SET role=:role" + condition), dict(**params, role=action))
    if action in ("remove", "researcher"):
        db.execute(text("""UPDATE station_threads SET assigned_to=NULL
                           WHERE station_id=:sid AND assigned_to=:uid"""), params)
    actor = user.id
    db.commit()
    changed(actor, target)


class Profile(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    description: str = Field(max_length=2000)
    website: HttpUrl
    email: str = Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


@router.put("/{sid}", status_code=204)
def update_station(sid: UUID, data: Profile, user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    station = active(db, sid, user.id, lock=True)
    if not data.name.strip() or data.website.username or data.website.password or len(str(data.website)) > 500:
        raise HTTPException(422, "Zkontrolujte název a web.")
    db.execute(text("UPDATE stations SET description=:description, email=:email,website=:url WHERE id=:sid"),
               dict(sid=sid, description=data.description.strip(), email=data.email, url=str(data.website)))
    if (station["name"], station["latitude"], station["longitude"]) != (data.name.strip(), data.latitude, data.longitude):
        if station["proposed_name"]:
            raise HTTPException(409, "Nejdřív vyčkejte na posouzení předchozí změny.")
        db.execute(text("""UPDATE stations SET proposed_name=:name, proposed_lat=:lat, proposed_lon=:lon,
                           proposed_by=:uid, change_reason=NULL WHERE id=:sid"""),
                   dict(sid=sid, uid=user.id, name=data.name.strip(), lat=data.latitude, lon=data.longitude))
        record(db, sid, user.id, "change")
    db.commit()


@router.post("/{sid}/review", status_code=204)
def review(sid: UUID, decision: Decision, admin: Users = Depends(require_admin), db: Session = Depends(get_db)):
    station = active(db, sid, admin.id, (), True)
    if not station["proposed_name"] or decision.action not in ("approve","reject"):
        raise HTTPException(409)
    if admin.id in (station["proposed_by"], station["administrator_id"], station["applicant_id"]):
        raise HTTPException(403)
    reason = decision.reason.strip()
    if decision.action == "reject" and not reason:
        raise HTTPException(422, "Uveďte důvod.")
    if decision.action == "approve":
        try:
            db.execute(text("""UPDATE stations SET name=proposed_name,latitude=proposed_lat,
                               longitude=proposed_lon WHERE id=:sid"""), {"sid": sid})
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(409, "Název již existuje.") from exc
    db.execute(text("""UPDATE stations SET proposed_name=NULL,proposed_lat=NULL,proposed_lon=NULL,
                       proposed_by=NULL,change_reason=:reason WHERE id=:sid"""), dict(sid=sid, reason=reason))
    record(db, sid, admin.id, "change_" + decision.action, reason)
    db.commit()


@lru_cache
def image_client():
    if not settings.azure_storage_account_url:
        raise HTTPException(503, "Úložiště není nastaveno.")
    return ContainerClient(settings.azure_storage_account_url, "station-images", credential=DefaultAzureCredential())


@router.put("/{sid}/images/{kind}", status_code=204)
def upload_image(sid: UUID, kind: Literal["logo","cover"], image: UploadFile = File(),
                 user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    uid = user.id
    active(db, sid, uid)
    db.rollback()
    data = encode_avatar(image) if kind == "logo" else photo_bytes(image)
    client = image_client()
    key = uuid4().hex + ".webp"
    try:
        if client.get_container_properties().public_access:
            raise HTTPException(503, "Úložiště není soukromé.")
        client.upload_blob(key, data, content_settings=ContentSettings(content_type="image/webp"))
    except AzureError as exc:
        raise HTTPException(503, "Fotografii nelze uložit.") from exc
    try:
        old = active(db, sid, uid, lock=True)[kind]
        statement = (
            text("UPDATE stations SET logo=:key WHERE id=:sid")
            if kind == "logo"
            else text("UPDATE stations SET cover=:key WHERE id=:sid")
        )
        db.execute(statement, {"sid": sid, "key": key})
        db.commit()
    except Exception:
        db.rollback()
        client.delete_blob(key)
        raise
    if old:
        try:
            client.delete_blob(old)
        except AzureError:
            logging.getLogger(__name__).warning("Could not remove previous station image %s", old)


@directory_routes.get("/{sid}/images/{kind}")
def station_image(sid: UUID, kind: Literal["logo","cover"], db: Session = Depends(get_db)):
    key = active(db, sid, None, ())[kind]
    if not key:
        raise HTTPException(404)
    db.rollback()
    try:
        return Response(image_client().download_blob(key).readall(), media_type="image/webp",
                        headers={"Cache-Control": "private, no-store"})
    except AzureError as exc:
        raise HTTPException(503) from exc
