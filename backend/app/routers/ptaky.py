import datetime
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Ptaky
from app.schemas import PtakyOut, PtakyDetailOut

router = APIRouter(prefix="/ptaky", tags=["Ptaky"])


@router.get("", response_model=list[PtakyOut])
def seznam_ptaku(q: str = "", db: Session = Depends(get_db)):
    dotaz = select(Ptaky).order_by(Ptaky.nazev_cz)
    if q:
        dotaz = dotaz.where(
            or_(
                Ptaky.nazev_cz.ilike(f"%{q}%"),
                Ptaky.nazev_lat.ilike(f"%{q}%"),
            )
        )
    return db.scalars(dotaz).all()

@router.get("/hnizdici", response_model=list[PtakyOut])
def hnizdici(mesic: int | None = None, db: Session = Depends(get_db)):
    if mesic is None:
        mesic = datetime.date.today().month

    v_jednom_roce = and_(
        Ptaky.hnizdi_od_mesic <= Ptaky.hnizdi_do_mesic,
        Ptaky.hnizdi_od_mesic <= mesic,
        mesic <= Ptaky.hnizdi_do_mesic,
    )

    pres_prelom_roku = and_(
        Ptaky.hnizdi_od_mesic > Ptaky.hnizdi_do_mesic,
        or_(
            mesic >= Ptaky.hnizdi_od_mesic,
            mesic <= Ptaky.hnizdi_do_mesic,
        ),
    )

    dotaz = select(Ptaky).where(or_(v_jednom_roce, pres_prelom_roku))
    return db.scalars(dotaz.order_by(Ptaky.nazev_cz)).all()

    dotaz = select(Ptaky).where(or_(v_jednom_roce, pres_prelom_roku))
    return db.scalars(dotaz.order_by(Ptaky.nazev_cz)).all()

@router.get("/{ptak_id}", response_model=PtakyDetailOut)
def get_detail(ptak_id: uuid.UUID, db: Session = Depends(get_db)):
    ptak = db.get(Ptaky, ptak_id    )
    if ptak == None:
        raise HTTPException(status_code=404, detail="Ptak nebyl nalezen")
    return ptak