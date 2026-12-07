from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Users
from app.schemas import Token, UserCreate, UserOut
from app.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/register", response_model=UserOut)
def register(data: UserCreate, db: Session = Depends(get_db)):
    existuje = db.scalar(
        select(Users).where(
            or_(Users.username == data.username, Users.email == data.email)
        )
    )
    if existuje:
        raise HTTPException(
            status_code=409, detail="Uživatel s tímto jménem nebo e-mailem již existuje"
        )

    user = Users(
        username = data.username,
        email=data.email,
        password_hash=hash_password(data.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user

@router.post("/login", response_model=Token)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.scalar(select(Users).where(Users.username == form.username))

    if user is None or not verify_password(form.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Špatné jméno nebo heslo")

    token = create_access_token(user.id)
    return Token(access_token=token, token_type="bearer")

@router.get("/me", response_model=UserOut)
def me(aktualni_user: Users = Depends(get_current_user)):
    return aktualni_user