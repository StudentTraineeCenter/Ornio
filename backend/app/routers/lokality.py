from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Lokality, Users
from app.schemas import LokalitaOut
from app.security import get_current_user

router = APIRouter(prefix="/lokality", tags=["Lokality"])

@router.get("", response_model=list[LokalitaOut])
def seznam_lokalit(db: Session = Depends(get_db), aktualni_user: Users = Depends(get_current_user),):
    return db.scalars(select(Lokality).order_by(Lokality.nazev)).all()