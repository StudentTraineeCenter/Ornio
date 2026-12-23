from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Response, File, Form, UploadFile
from app import storage
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Users
from app.routers.chat import changed, photo_bytes
from app.routers.station_team import active, rows
from app.security import get_current_user

router = APIRouter(prefix="/station-chat", tags=["Station inbox"])
STAFF = ("admin", "operator")


def notify(db, sid, customer):
    for staff in rows(db, """SELECT user_id FROM station_staff WHERE station_id=:sid
        AND accepted AND role IN ('operator','admin')""", sid=sid):
        changed(customer, staff["user_id"])


@router.get("")
def threads(user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    return rows(db, """WITH visible AS (
        SELECT t.*,s.name,u.username,false AS team FROM station_threads t
        JOIN stations s ON s.id=t.station_id JOIN users u ON u.id=t.customer_id
        WHERE customer_id=:uid AND s.status='approved'
        UNION ALL
        SELECT t.*,s.name,u.username,true AS team FROM station_threads t
        JOIN stations s ON s.id=t.station_id JOIN users u ON u.id=t.customer_id
        JOIN station_staff f ON f.station_id=t.station_id
        WHERE f.user_id=:uid AND f.accepted AND f.role IN ('operator','admin') AND s.status='approved'
    ) SELECT v.station_id,v.customer_id,v.team,v.name,v.username,
        CASE WHEN v.team THEN a.username END AS assigned,
        coalesce(nullif(left(last.body,80),''),CASE WHEN last.bird_id IS NULL THEN 'Fotografie' ELSE 'Druh' END) AS preview,last.created_at,
        (SELECT count(*) FROM station_messages m WHERE m.station_id=v.station_id
         AND m.customer_id=v.customer_id AND m.team<>v.team
         AND m.id>CASE WHEN v.team THEN v.team_read ELSE v.customer_read END) AS unread
        FROM visible v LEFT JOIN users a ON a.id=v.assigned_to
        JOIN LATERAL (SELECT body,bird_id,created_at FROM station_messages m WHERE m.station_id=v.station_id
        AND m.customer_id=v.customer_id ORDER BY id DESC LIMIT 1) last ON true ORDER BY last.created_at DESC""",
        uid=user.id)


def access(db, sid, uid, customer, lock=False):
    station = active(db, sid, uid, STAFF if customer else (), lock)
    params = dict(sid=sid, cid=customer or uid)
    thread = db.execute(text("""SELECT t.*,u.username,a.username AS assigned FROM station_threads t
        JOIN users u ON u.id=t.customer_id LEFT JOIN users a ON a.id=t.assigned_to
        WHERE t.station_id=:sid AND t.customer_id=:cid"""), params).mappings().first()
    if customer and not thread:
        raise HTTPException(404)
    return station, thread, params


@router.get("/{sid}")
def history(sid: UUID, customer: UUID | None = None, before: int | None = None,
            user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    station, thread, params = access(db, sid, user.id, customer)
    messages = rows(db, """SELECT m.id,m.body,m.created_at,m.team,m.photo_key IS NOT NULL AS photo,m.bird_id,
        (SELECT nazev_cz FROM ptaky WHERE id=m.bird_id) AS species,
        CASE WHEN :team AND m.team THEN u.username END AS operator
        FROM station_messages m JOIN users u ON u.id=m.author_id
        WHERE station_id=:sid AND customer_id=:cid AND m.id<:before ORDER BY m.id DESC LIMIT 51""",
        **params, team=bool(customer), before=before or 9223372036854775807)
    return dict(name=station["name"], customer=thread["username"] if customer else None,
                assigned=thread["assigned"] if customer else None,
                mine=bool(customer and thread["assigned_to"] == user.id),
                messages=messages[:50][::-1], more=len(messages)>50)


@router.get("/{sid}/photos/{mid}")
def photo(sid: UUID, mid: int, customer: UUID | None = None,
          user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    _, _, params = access(db, sid, user.id, customer)
    key = db.scalar(text("""SELECT photo_key FROM station_messages WHERE id=:mid
        AND station_id=:sid AND customer_id=:cid"""), dict(**params, mid=mid))
    if not key:
        raise HTTPException(404)
    db.rollback()
    return Response(storage.download(key, chat=True), media_type="image/webp",
                    headers={"Cache-Control": "private, no-store"})


@router.post("/{sid}", status_code=201)
def send(sid: UUID, customer: UUID | None = None, body: str = Form("", max_length=4000),
         bird_id: UUID | None = Form(None), image: UploadFile | None = File(None),
         user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    if not (body.strip() or bird_id or image):
        raise HTTPException(422, "Prázdná zpráva.")
    uid = user.id
    key = None
    if bird_id and not db.scalar(text("SELECT 1 FROM ptaky WHERE id=:bird"), {"bird": bird_id}):
        raise HTTPException(404, "Druh nenalezen.")
    if image:
        access(db, sid, uid, customer)
        db.rollback()
        key = uuid4().hex + ".webp"
        storage.upload(key, photo_bytes(image), chat=True)
    try:
        _, thread, params = access(db, sid, uid, customer, True)
        if customer and thread["assigned_to"] not in (None, uid):
            raise HTTPException(409, "Konverzaci řeší jiný člen týmu.")
        if not thread:
            db.execute(text("INSERT INTO station_threads(station_id,customer_id) VALUES (:sid,:cid)"), params)
        db.execute(text("""INSERT INTO station_messages(station_id,customer_id,author_id,team,body,bird_id,photo_key)
                           VALUES (:sid,:cid,:uid,:team,:body,:bird,:key)"""),
                   dict(**params, uid=uid, team=bool(customer), body=body.strip(), bird=bird_id, key=key))
        db.commit()
    except Exception:
        db.rollback()
        if key:
            storage.discard(key, chat=True)
        raise
    notify(db, sid, params["cid"])
    return {"ok": True}


@router.post("/{sid}/read/{mid}", status_code=204)
def read(sid: UUID, mid: int, customer: UUID | None = None,
         user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    _, _, params = access(db, sid, user.id, customer)
    column = "team_read" if customer else "customer_read"
    result = db.execute(text(f"""UPDATE station_threads SET {column}=:mid WHERE station_id=:sid
        AND customer_id=:cid AND {column}<:mid AND EXISTS (SELECT 1 FROM station_messages
        WHERE station_id=:sid AND customer_id=:cid AND id=:mid)"""), dict(**params, mid=mid))
    db.commit()
    if result.rowcount:
        notify(db, sid, params["cid"])


@router.post("/{sid}/assign/{customer}", status_code=204)
def assign(sid: UUID, customer: UUID, release: bool = False,
           user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    _, thread, params = access(db, sid, user.id, customer, True)
    if thread["assigned_to"] not in (None, user.id):
        raise HTTPException(409, "Konverzaci už převzal jiný člen týmu.")
    db.execute(text("""UPDATE station_threads SET assigned_to=:uid
                       WHERE station_id=:sid AND customer_id=:cid"""),
               dict(**params, uid=None if release else user.id))
    db.commit()
    notify(db, sid, customer)
