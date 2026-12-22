from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Friendship, Users
from app.schemas import PublicProfile
from app.security import get_current_user

router = APIRouter(tags=["Friends"])


class Invitation(BaseModel):
    user_id: UUID


class Pending(BaseModel):
    id: UUID
    incoming: bool
    person: PublicProfile


class Friend(PublicProfile):
    first_name: str | None
    last_name: str | None


def pair(a, b):
    return or_(
        (Friendship.sender_id == a) & (Friendship.recipient_id == b),
        (Friendship.sender_id == b) & (Friendship.recipient_id == a),
    )


@router.get("/users/search", response_model=list[PublicProfile])
def search_users(q: str = Query(min_length=1, max_length=50),
                 user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    term = q.strip()
    if not term:
        return []
    return db.scalars(select(Users).where(
        Users.id != user.id, Users.username.icontains(term, autoescape=True)
    ).order_by(Users.username).limit(30)).all()


@router.get("/friends", response_model=list[Friend])
def list_friends(user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(Users).join(Friendship, pair(user.id, Users.id))
                      .where(Friendship.accepted).order_by(Users.username)).all()


@router.get("/friends/requests", response_model=list[Pending])
def list_requests(user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(Friendship, Users).join(Users, pair(user.id, Users.id))
                      .where(~Friendship.accepted).order_by(Users.username))
    return [Pending(id=row.id, incoming=row.recipient_id == user.id,
                    person=PublicProfile.model_validate(person)) for row, person in rows]


@router.post("/friends/requests", status_code=201)
def send_request(data: Invitation, user: Users = Depends(get_current_user),
                 db: Session = Depends(get_db)):
    if data.user_id == user.id:
        raise HTTPException(400, "Nemůžete pozvat sami sebe.")
    if not db.get(Users, data.user_id):
        raise HTTPException(404, "Uživatel nenalezen.")
    request = Friendship(sender_id=user.id, recipient_id=data.user_id)
    db.add(request)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Žádost nebo přátelství už existuje.")
    return {"id": request.id}


def pending(db, request_id, condition):
    row = db.scalar(select(Friendship).where(
        Friendship.id == request_id, ~Friendship.accepted, condition
    ).with_for_update())
    if not row:
        raise HTTPException(404, "Žádost nenalezena.")
    return row


@router.post("/friends/requests/{request_id}/accept", status_code=204)
def accept_request(request_id: UUID, user: Users = Depends(get_current_user),
                   db: Session = Depends(get_db)):
    pending(db, request_id, Friendship.recipient_id == user.id).accepted = True
    db.commit()


@router.post("/friends/requests/{request_id}/reject", status_code=204)
def reject_request(request_id: UUID, user: Users = Depends(get_current_user),
                   db: Session = Depends(get_db)):
    db.delete(pending(db, request_id, Friendship.recipient_id == user.id))
    db.commit()


@router.delete("/friends/requests/{request_id}", status_code=204)
def cancel_request(request_id: UUID, user: Users = Depends(get_current_user),
                   db: Session = Depends(get_db)):
    db.delete(pending(db, request_id, Friendship.sender_id == user.id))
    db.commit()


@router.delete("/friends/{user_id}", status_code=204)
def remove_friend(user_id: UUID, user: Users = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    row = db.scalar(select(Friendship).where(
        Friendship.accepted, pair(user.id, user_id)
    ).with_for_update())
    if not row:
        raise HTTPException(404, "Přátelství nenalezeno.")
    db.delete(row)
    db.commit()
