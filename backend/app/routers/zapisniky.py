import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Lokality, Ptaky, Users, Zapisnik, ZapisnikPtaky
from app.schemas import (
    SpatreniCreate,
    ZapisnikCreate,
    ZapisnikDetailOut,
    ZapisnikSeznamOut,
)
from app.security import get_current_user

router = APIRouter(prefix="/zapisniky", tags=["Zápisníky"])


@router.get("", response_model=list[ZapisnikSeznamOut])
def seznam_zapisniku(
    db: Session = Depends(get_db),
    aktualni_user: Users = Depends(get_current_user),
):
    dotaz = (
        select(Zapisnik)
        .where(Zapisnik.user_id == aktualni_user.id)
        .options(selectinload(Zapisnik.lokalita))
        .order_by(Zapisnik.cas_od.desc())
    )
    return db.scalars(dotaz).all()


@router.get("/{zapisnik_id}", response_model=ZapisnikDetailOut)
def detail_zapisniku(
    zapisnik_id: uuid.UUID,
    db: Session = Depends(get_db),
    aktualni_user: Users = Depends(get_current_user),
):
    vylet = db.scalar(
        select(Zapisnik)
        .where(
            Zapisnik.id == zapisnik_id,
            Zapisnik.user_id == aktualni_user.id,
        )
        .options(
            selectinload(Zapisnik.lokalita),
            selectinload(Zapisnik.spatreni).selectinload(ZapisnikPtaky.ptak),
        )
    )
    if vylet is None:
        raise HTTPException(
            status_code=404, detail="Výlet nenalezen"
        )
    return vylet


@router.post("", response_model=ZapisnikDetailOut, status_code=201)
def vytvor_zapisnik(
    data: ZapisnikCreate,
    db: Session = Depends(get_db),
    aktualni_user: Users = Depends(get_current_user),
):
    if data.cas_do < data.cas_od:
        raise HTTPException(status_code=422, detail="Konec výletu je před začátkem")
    if db.get(Lokality, data.lokalita_id) is None:
        raise HTTPException(status_code=404, detail="Lokalita nenalezena")

    zapisnik = Zapisnik(
        user_id=aktualni_user.id,
        lokalita_id=data.lokalita_id,
        nazev=data.nazev,
        cas_od=data.cas_od,
        cas_do=data.cas_do,
        poznamky=data.poznamky,
        viditelnost=data.viditelnost,
    )

    for s in data.spatreni:
        if db.get(Ptaky, s.ptak_id) is None:
            raise HTTPException(status_code=404, detail="Pták nenalezen")
        zapisnik.spatreni.append(
            ZapisnikPtaky(
                ptak_id=s.ptak_id,
                chovani=s.chovani,
                cas_pozorovani=s.cas_pozorovani,
                poznamka=s.poznamka,
            )
        )

    db.add(zapisnik)
    db.commit()
    db.refresh(zapisnik)
    return zapisnik


def najdi_vlastni_zapisnik(db: Session, zapisnik_id: uuid.UUID, user: Users) -> Zapisnik:
    zapisnik = db.get(Zapisnik, zapisnik_id)
    if zapisnik is None or zapisnik.user_id != user.id:
        raise HTTPException(status_code=404, detail="Výlet nenalezen")
    return zapisnik


@router.put("/{zapisnik_id}", response_model=ZapisnikDetailOut)
def uprav_zapisnik(
    zapisnik_id: uuid.UUID,
    data: ZapisnikCreate,
    db: Session = Depends(get_db),
    aktualni_user: Users = Depends(get_current_user),
):
    zapisnik = najdi_vlastni_zapisnik(db, zapisnik_id, aktualni_user)
    if data.cas_do < data.cas_od:
        raise HTTPException(
            status_code=422, detail="Konec výletu je před začátkem"
        )
    if db.get(Lokality, data.lokalita_id) is None:
        raise HTTPException(status_code=404, detail="Lokalita nenalezena")

    for spatreni in data.spatreni:
        if db.get(Ptaky, spatreni.ptak_id) is None:
            raise HTTPException(status_code=404, detail="Pták nenalezen")

    zapisnik.nazev = data.nazev
    zapisnik.lokalita_id = data.lokalita_id
    zapisnik.cas_od = data.cas_od
    zapisnik.cas_do = data.cas_do
    zapisnik.poznamky = data.poznamky
    zapisnik.viditelnost = data.viditelnost
    zapisnik.spatreni.clear()
    zapisnik.spatreni.extend(
        ZapisnikPtaky(
            ptak_id=spatreni.ptak_id,
            chovani=spatreni.chovani,
            cas_pozorovani=spatreni.cas_pozorovani,
            poznamka=spatreni.poznamka,
        )
        for spatreni in data.spatreni
    )
    db.commit()
    db.refresh(zapisnik)
    return zapisnik


@router.post(
    "/{zapisnik_id}/spatreni",
    response_model=ZapisnikDetailOut,
    status_code=201,
)
def pridej_spatreni(
    zapisnik_id: uuid.UUID,
    data: SpatreniCreate,
    db: Session = Depends(get_db),
    aktualni_user: Users = Depends(get_current_user),
):
    zapisnik = najdi_vlastni_zapisnik(db, zapisnik_id, aktualni_user)
    if db.get(Ptaky, data.ptak_id) is None:
        raise HTTPException(status_code=404, detail="Pták nenalezen")

    zapisnik.spatreni.append(
        ZapisnikPtaky(
            ptak_id=data.ptak_id,
            chovani=data.chovani,
            cas_pozorovani=data.cas_pozorovani,
            poznamka=data.poznamka,
        )
    )
    db.commit()
    db.refresh(zapisnik)
    return zapisnik


@router.delete(
    "/{zapisnik_id}/spatreni/{spatreni_id}",
    status_code=204,
)
def smaz_spatreni(
    zapisnik_id: uuid.UUID,
    spatreni_id: uuid.UUID,
    db: Session = Depends(get_db),
    aktualni_user: Users = Depends(get_current_user),
):
    zapisnik = najdi_vlastni_zapisnik(db, zapisnik_id, aktualni_user)
    spatreni = db.scalar(
        select(ZapisnikPtaky).where(
            ZapisnikPtaky.id == spatreni_id,
            ZapisnikPtaky.zapisnik_id == zapisnik.id,
        )
    )
    if spatreni is None:
        raise HTTPException(status_code=404, detail="Spatření nenalezeno")

    db.delete(spatreni)
    db.commit()


@router.delete("/{zapisnik_id}", status_code=204)
def smaz_zapisnik(
    zapisnik_id: uuid.UUID,
    db: Session = Depends(get_db),
    aktualni_user: Users = Depends(get_current_user),
):
    vylet = najdi_vlastni_zapisnik(db, zapisnik_id, aktualni_user)
    db.delete(vylet)
    db.commit()

