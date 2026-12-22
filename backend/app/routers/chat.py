import asyncio
import time
from datetime import timezone
from io import BytesIO
from uuid import UUID, uuid4

import jwt
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, WebSocket, WebSocketDisconnect
from PIL import Image, ImageOps
from sqlalchemy import select, or_, func, update
from sqlalchemy.orm import Session, aliased
from starlette.concurrency import run_in_threadpool

from app import storage
from app.config import settings
from app.database import get_db, SessionLocal
from app.models import Attachment, Conversation, Friendship, Member, Message, Ptaky, Users
from app.routers.friends import pair
from app.schemas import PublicProfile
from app.security import ALGORITHM, get_current_user

router = APIRouter(prefix="/chat", tags=["Chat"])
live = APIRouter()
connections = {}


def room(a, b):
    return ":".join(sorted([str(a), str(b)]))


def friendship(db, a, b, lock=False):
    query = select(Friendship).where(pair(a, b), Friendship.accepted)
    return db.scalar(query.with_for_update() if lock else query)


def authorize(token):
    with SessionLocal() as db:
        user = get_current_user(token, db)
        if not user.profile_complete:
            raise HTTPException(403)
        return user.id, jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])["exp"]


def can_type(me, peer):
    with SessionLocal() as db:
        return bool(friendship(db, me, peer))


async def broadcast(target, payload):
    for socket in list(connections.get(target, {})):
        try:
            await asyncio.wait_for(socket.send_json(payload), 2)
        except (RuntimeError, OSError, asyncio.TimeoutError):
            connections.get(target, {}).pop(socket, None)


def changed(me, peer):
    for target in (me, peer):
        for loop in set(connections.get(target, {}).copy().values()):
            asyncio.run_coroutine_threadsafe(broadcast(target, {"event": "refresh"}), loop)


@live.websocket("/chat/live")
async def chat_live(ws: WebSocket):
    await ws.accept()
    me = None
    try:
        token = await asyncio.wait_for(ws.receive_text(), 10)
        me, expiry = await run_in_threadpool(authorize, token)
        connections.setdefault(me, {})[ws] = asyncio.get_running_loop()
        await ws.send_json({"event": "refresh"})
        last = 0
        while True:
            raw = await asyncio.wait_for(ws.receive_text(), max(0, expiry - time.time()))
            if raw == "ping":
                await ws.send_text('{"event":"pong"}')
            elif time.monotonic() - last >= 1:
                last = time.monotonic()
                peer = UUID(raw)
                if await run_in_threadpool(can_type, me, peer):
                    await broadcast(peer, {"event": "typing", "peer": str(me)})
    except WebSocketDisconnect:
        pass
    except (HTTPException, ValueError, KeyError, jwt.InvalidTokenError, asyncio.TimeoutError):
        await ws.close(code=4401)
    finally:
        if me in connections:
            connections[me].pop(ws, None)
            if not connections[me]:
                connections.pop(me, None)


def photo_bytes(file):
    data = file.file.read(12 * 1024 * 1024 + 1)
    if len(data) > 12 * 1024 * 1024:
        raise HTTPException(413, "Maximální velikost fotografie je 12 MB.")
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
            if image.width * image.height > 32000000:
                raise HTTPException(413, "Příliš vysoké rozlišení.")
            image.thumbnail((2048, 2048))
            photo = ImageOps.exif_transpose(image).convert("RGB")
            photo.info.clear()
            out = BytesIO()
            photo.save(out, "WEBP", quality=86)
            return out.getvalue()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise HTTPException(422, "Vyberte fotografii JPG, PNG nebo WebP.") from exc


def timestamp(value):
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


@router.get("")
def inbox(user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    me = user.id
    mine = aliased(Member)
    latest = select(func.max(Message.id)).where(
        Message.conversation_id == mine.conversation_id).correlate(mine).scalar_subquery()
    unread = select(func.count(Message.id)).where(
        Message.conversation_id == mine.conversation_id, Message.id > mine.last_read,
        Message.sender_id != me).correlate(mine).scalar_subquery()
    query = (select(Users, Friendship.id, Message, unread)
             .outerjoin(Friendship, pair(me, Users.id) & Friendship.accepted)
             .outerjoin(Member, (Member.user_id == Users.id) & Member.conversation_id.in_(
                 select(mine.conversation_id).where(mine.user_id == me).correlate(None)))
             .outerjoin(mine, (mine.conversation_id == Member.conversation_id) & (mine.user_id == me))
             .outerjoin(Message, Message.id == latest)
             .where(Users.id != me, or_(Friendship.id.is_not(None), mine.user_id.is_not(None)))
             .order_by(Message.id.desc().nullslast(), Users.username))
    items = []
    for peer, friend, msg, count in db.execute(query):
        items.append(dict(person=PublicProfile.model_validate(peer), friend=bool(friend),
                              online=bool(friend and peer.show_online and connections.get(peer.id)),
                              unread=count, preview=(msg.body or ("Druh" if msg.bird_id else "Fotografie"))[:90] if msg else "",
                              sent_at=timestamp(msg.sent_at) if msg else None))
    return items


@router.get("/{peer}/messages")
def history(peer: UUID, before: int | None = None, user: Users = Depends(get_current_user),
            db: Session = Depends(get_db)):
    key = room(user.id, peer)
    member = db.get(Member, (key, user.id))
    friend = bool(friendship(db, user.id, peer))
    if not member and not friend:
        raise HTTPException(403, "Tento chat není dostupný.")
    other = db.get(Member, (key, peer))
    query = (select(Message, Attachment.message_id, Ptaky.nazev_cz)
             .outerjoin(Attachment, Attachment.message_id == Message.id)
             .outerjoin(Ptaky, Ptaky.id == Message.bird_id)
             .where(Message.conversation_id == key))
    if before is not None:
        query = query.where(Message.id < before)
    rows = db.execute(query.order_by(Message.id.desc()).limit(51)).all()
    return dict(friend=friend, more=len(rows) > 50, read=other.last_read if other else 0,
                messages=[dict(id=m.id, mine=m.sender_id == user.id, body=m.body,
                               bird_id=m.bird_id, species=name, photo=bool(photo),
                               edited=m.edited, sent_at=timestamp(m.sent_at))
                          for m, photo, name in reversed(rows[:50])])


@router.post("/{peer}/messages", status_code=201)
def send_message(peer: UUID, body: str = Form("", max_length=4000),
                 bird_id: UUID | None = Form(None), photo: UploadFile | None = File(None),
                 user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    me = user.id
    if not friendship(db, me, peer):
        raise HTTPException(403, "Psát můžete pouze přátelům.")
    if not (body.strip() or bird_id or photo):
        raise HTTPException(422, "Zpráva je prázdná.")
    if bird_id and not db.get(Ptaky, bird_id):
        raise HTTPException(404, "Druh nenalezen.")
    key = room(me, peer)
    blob = None
    if photo:
        db.rollback()
        blob = uuid4().hex + ".webp"
        storage.upload(blob, photo_bytes(photo), chat=True)
    try:
        if not friendship(db, me, peer, lock=True):
            raise HTTPException(403, "Přátelství skončilo.")
        if not db.get(Conversation, key):
            db.add(Conversation(id=key))
            db.flush()
            db.add_all([Member(conversation_id=key, user_id=uid) for uid in (me, peer)])
        msg = Message(conversation_id=key, sender_id=me, body=body.strip(), bird_id=bird_id)
        db.add(msg)
        db.flush()
        mid = msg.id
        if blob:
            db.add(Attachment(message_id=mid, blob_key=blob))
        db.commit()
    except Exception:
        db.rollback()
        if blob:
            storage.discard(blob, chat=True)
        raise
    changed(me, peer)
    return {"id": mid}


@router.post("/{peer}/read/{mid}", status_code=204)
def mark_read(peer: UUID, mid: int, user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    me = user.id
    key = room(me, peer)
    if not db.scalar(select(Message.id).where(Message.id == mid, Message.conversation_id == key)):
        raise HTTPException(404)
    result = db.execute(update(Member).where(Member.conversation_id == key, Member.user_id == me,
                                              Member.last_read < mid).values(last_read=mid))
    db.commit()
    if result.rowcount:
        changed(me, peer)


@router.get("/photos/{mid}")
def get_photo(mid: int, user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    key = db.scalar(select(Attachment.blob_key).join(Message).join(
        Member, Member.conversation_id == Message.conversation_id
    ).where(Member.user_id == user.id, Message.id == mid))
    if not key:
        raise HTTPException(404)
    db.rollback()
    return Response(storage.download(key, chat=True), media_type="image/webp",
                    headers={"Cache-Control": "private, no-store"})


@router.patch("/{peer}/messages/{mid}", status_code=204)
def edit_message(peer: UUID, mid: int, body: str = Form(max_length=4000),
                 user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    me = user.id
    if not friendship(db, me, peer, lock=True):
        raise HTTPException(403)
    if not body.strip():
        raise HTTPException(422, "Zpráva je prázdná.")
    result = db.execute(update(Message).where(Message.id == mid, Message.sender_id == me,
                        Message.conversation_id == room(me, peer)).values(body=body.strip(), edited=True))
    if not result.rowcount:
        raise HTTPException(404)
    db.commit()
    changed(me, peer)


@router.delete("/{peer}/messages/{mid}", status_code=204)
def delete_message(peer: UUID, mid: int, user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    me = user.id
    msg = db.scalar(select(Message).where(Message.id == mid, Message.sender_id == me,
                    Message.conversation_id == room(me, peer)).with_for_update())
    if not msg:
        raise HTTPException(404)
    attachment = db.get(Attachment, mid)
    blob = attachment.blob_key if attachment else None
    if attachment:
        db.delete(attachment)
        db.flush()
    db.delete(msg)
    db.commit()
    changed(me, peer)
    if blob:
        storage.discard(blob, chat=True)
