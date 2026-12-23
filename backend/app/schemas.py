import uuid

from pydantic import BaseModel, ConfigDict, PrivateAttr
from datetime import datetime
from typing import Literal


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
    nazev_sk: str | None
    biologie: str
    status: list[Literal["Ex", "H", "NH", "VH", "T", "NT", "Z", "NZ", "I"]]
    poznavani_v_prirode: str
    rozsireni_a_biotop: str
    potrava: str
    hnizdi_od: int
    hnizdi_do: int


class PtakyDetailOut(PtakyOut):
    typ_ptaka: TypyPtakuOut

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    email: str = Field(max_length=255)
    password: str = Field(min_length=8)


class PublicProfile(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    avatar_url: str | None
    bio: str | None


class UserOut(PublicProfile):
    show_online: bool = False
    first_name: str | None
    last_name: str | None
    profile_complete: bool
    email: str
    created_at: datetime


class Token(BaseModel):
    access_token: str
    token_type: str

class LokalitaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    nazev: str
    okres: str
    gps_lat: float | None
    gps_lon: float | None
    typ_biotopu: str


class ZapisnikOut(BaseModel):
    research_excluded: bool
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    lokalita_id: uuid.UUID
    nazev: str
    cas_od: datetime
    cas_do: datetime
    poznamky: str
    viditelnost: str


class ZapisnikSeznamOut(ZapisnikOut):
    lokalita: LokalitaOut

class SpatreniOut(BaseModel):
    has_photo: bool
    bird_count: int | None
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    zapisnik_id: uuid.UUID
    ptak_id: uuid.UUID
    chovani: str
    cas_pozorovani: datetime
    poznamka: str
    ptak: PtakyOut

class ZapisnikDetailOut(ZapisnikSeznamOut):
    spatreni: list[SpatreniOut]

class SpatreniCreate(BaseModel):
    _photo: bytes | None = PrivateAttr(default=None)
    id: uuid.UUID | None = None
    bird_count: int | None = Field(None, gt=0, le=2147483647, strict=True)
    ptak_id: uuid.UUID
    chovani: str = ""
    cas_pozorovani: datetime
    poznamka: str = ""


class MapPoint(BaseModel):
    gps_lat: float = Field(ge=-90, le=90)
    gps_lon: float = Field(ge=-180, le=180)
    nazev: str = Field(min_length=1, max_length=150)


class ZapisnikCreate(BaseModel):
    research_excluded: bool = False
    nazev: str = Field(min_length=1, max_length=200)
    lokalita_id: uuid.UUID | None = None
    location: MapPoint | None = None
    cas_od: datetime
    cas_do: datetime
    poznamky: str = ""
    viditelnost: Literal["soukromy", "pratele", "verejny"] = "soukromy"
    spatreni: list[SpatreniCreate] = []