import uuid

from fastapi import File, Form, Response, UploadFile
from pydantic import ValidationError
from app import storage
from app.routers.chat import photo_bytes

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


def commit_photos(db, pairs, removed=()):
    uploaded = []
    obsolete = [row.photo_key for row in removed if row.photo_key]
    try:
        for row, item in pairs:
            if item._photo is None:
                continue
            if row.photo_key:
                obsolete.append(row.photo_key)
            key = uuid.uuid4().hex + ".webp"
            storage.upload(key, item._photo, sighting=True)
            uploaded.append(key)
            row.photo_key = key
        db.commit()
    except Exception:
        db.rollback()
        for key in uploaded:
            storage.discard(key, sighting=True)
        raise
    for key in obsolete:
        storage.discard(key, sighting=True)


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
    commit_photos(db, zip(zapisnik.spatreni, data.spatreni))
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
    commit_photos(db, zip(updated, data.spatreni), existing.values())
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
    commit_photos(db, [(zapisnik.spatreni[-1], data)])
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
    commit_photos(db, [], [spatreni])


@router.delete("/{zapisnik_id}", status_code=204)
def smaz_zapisnik(
    zapisnik_id: uuid.UUID,
    db: Session = Depends(get_db),
    aktualni_user: Users = Depends(get_current_user),
):
    vylet = najdi_vlastni_zapisnik(db, zapisnik_id, aktualni_user)
    removed = list(vylet.spatreni)
    db.delete(vylet)
    remove_unused_point(db, vylet.lokalita_id, aktualni_user.id)
    commit_photos(db, [], removed)



@router.get("/{trip_id}/spatreni/{sighting_id}/photo")
def sighting_photo(trip_id: uuid.UUID, sighting_id: uuid.UUID,
                   db: Session = Depends(get_db), user: Users = Depends(get_current_user)):
    key = db.scalar(select(ZapisnikPtaky.photo_key).join(Zapisnik).where(
        Zapisnik.user_id == user.id, Zapisnik.id == trip_id, ZapisnikPtaky.id == sighting_id))
    if not key:
        raise HTTPException(404)
    return Response(storage.download(key, sighting=True), media_type="image/webp",
                    headers={"Cache-Control": "private, no-store"})


def photo_payload(model, payload, positions, photos):
    try:
        data = model.model_validate_json(payload)
    except ValidationError:
        raise HTTPException(422, "Neplatné údaje pozorování.")
    items = data.spatreni if isinstance(data, ZapisnikCreate) else [data]
    if (len(photos) != len(positions) or len(set(positions)) != len(positions)
            or any(i < 0 or i >= len(items) for i in positions)):
        raise HTTPException(422, "Neplatné přiřazení fotografií.")
    for i, photo in zip(positions, photos):
        items[i]._photo = photo_bytes(photo)
    return data


@router.post("/with-photos", response_model=ZapisnikDetailOut, status_code=201)
def create_with_photos(payload: str = Form(), positions: list[int] = Form(),
                       photos: list[UploadFile] = File(), db: Session = Depends(get_db),
                       user: Users = Depends(get_current_user)):
    return vytvor_zapisnik(photo_payload(ZapisnikCreate, payload, positions, photos), db, user)


@router.put("/{trip_id}/with-photos", response_model=ZapisnikDetailOut)
def edit_with_photos(trip_id: uuid.UUID, payload: str = Form(), positions: list[int] = Form(),
                     photos: list[UploadFile] = File(), db: Session = Depends(get_db),
                     user: Users = Depends(get_current_user)):
    return uprav_zapisnik(trip_id, photo_payload(ZapisnikCreate, payload, positions, photos), db, user)


@router.post("/{trip_id}/spatreni/with-photos", response_model=ZapisnikDetailOut, status_code=201)
def add_with_photo(trip_id: uuid.UUID, payload: str = Form(), positions: list[int] = Form(),
                   photos: list[UploadFile] = File(), db: Session = Depends(get_db),
                   user: Users = Depends(get_current_user)):
    return pridej_spatreni(trip_id, photo_payload(SpatreniCreate, payload, positions, photos), db, user)
