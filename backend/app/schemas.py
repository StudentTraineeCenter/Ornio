import uuid

from pydantic import BaseModel, ConfigDict
from sqlalchemy import DateTime


class TypyPtakuOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    nazev: str


class PtakyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    typ_ptaka_id: uuid.UUID
    nazev_cz: str
    nazev_lat: str
    jak_poznat: str
    rozsireni: str
    potrava: str
    hnizdi_od_mesic: int
    hnizdi_do_mesic: int


class PtakyDetailOut(PtakyOut):
    typ_ptaka: TypyPtakuOut

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    email: str = Field(max_length=255)
    password: str = Field(min_length=8)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    email: str
    created_at: datetime


class Token(BaseModel):
    access_token: str
    token_type: str