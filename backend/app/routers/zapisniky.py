import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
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


def validate_window(start, end, sightings):
    if any(t.tzinfo is None for t in (start, end, *(s.cas_pozorovani for s in sightings))):
        raise HTTPException(422, "Chybí časové pásmo.")
    if end < start or any(not start <= s.cas_pozorovani <= end for s in sightings):
        raise HTTPException(422, "Čas spatření musí být v rozmezí výletu.")


def trip_location(db, data, user):
    validate_window(data.cas_od, data.cas_do, data.spatreni)
    if data.location and not data.lokalita_id:
        return Lokality(**data.location.model_dump(), owner_id=user.id, okres="", typ_biotopu="")
    if data.lokalita_id and not data.location:
        location = db.get(Lokality, data.lokalita_id)
        if location and location.owner_id in (None, user.id):
            return location
    raise HTTPException(422, "Neplatná lokalita.")


@router.post("", response_model=ZapisnikDetailOut, status_code=201)
def vytvor_zapisnik(
    data: ZapisnikCreate,
    db: Session = Depends(get_db),
    aktualni_user: Users = Depends(get_current_user),
):
    location = trip_location(db, data, aktualni_user)

    zapisnik = Zapisnik(
        user_id=aktualni_user.id,
        lokalita=location,
        nazev=data.nazev,
        cas_od=data.cas_od,
        cas_do=data.cas_do,
        poznamky=data.poznamky,
        research_excluded=data.research_excluded,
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
                bird_count=s.bird_count,
                poznamka=s.poznamka,
            )
        )

    db.add(zapisnik)
    db.commit()
    db.refresh(zapisnik)
    return zapisnik


def remove_unused_point(db, location_id, owner_id):
    db.flush()
    db.execute(delete(Lokality).where(
        Lokality.id == location_id,
        Lokality.owner_id == owner_id,
        ~select(Zapisnik.id).where(Zapisnik.lokalita_id == location_id).exists(),
    ).execution_options(synchronize_session=False))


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
    location = trip_location(db, data, aktualni_user)

    for spatreni in data.spatreni:
        if db.get(Ptaky, spatreni.ptak_id) is None:
            raise HTTPException(status_code=404, detail="Pták nenalezen")

    zapisnik.nazev = data.nazev
    previous_location_id = zapisnik.lokalita_id
    zapisnik.lokalita = location
    zapisnik.cas_od = data.cas_od
    zapisnik.cas_do = data.cas_do
    zapisnik.poznamky = data.poznamky
    zapisnik.viditelnost = data.viditelnost
    if "research_excluded" in data.model_fields_set:
        zapisnik.research_excluded = data.research_excluded
    existing = {row.id: row for row in zapisnik.spatreni}
    updated = []
    for item in data.spatreni:
        row = existing.pop(item.id, None) if item.id else ZapisnikPtaky()
        if row is None:
            raise HTTPException(422, "Neplatné nebo duplicitní spatření.")
        row.ptak_id = item.ptak_id
        row.cas_pozorovani = item.cas_pozorovani
        row.chovani = item.chovani
        row.poznamka = item.poznamka
        row.bird_count = item.bird_count
        updated.append(row)
    zapisnik.spatreni = updated
    remove_unused_point(db, previous_location_id, aktualni_user.id)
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
    validate_window(zapisnik.cas_od, zapisnik.cas_do, [data])
    if db.get(Ptaky, data.ptak_id) is None:
        raise HTTPException(status_code=404, detail="Pták nenalezen")

    zapisnik.spatreni.append(
        ZapisnikPtaky(
            ptak_id=data.ptak_id,
            chovani=data.chovani,
            cas_pozorovani=data.cas_pozorovani,
            bird_count=data.bird_count,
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
    remove_unused_point(db, vylet.lokalita_id, aktualni_user.id)
    db.commit()

