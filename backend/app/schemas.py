import uuid

from pydantic import BaseModel, ConfigDict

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