import json
import os
import time
from functools import lru_cache
from threading import Lock
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Lokality, Users
from app.schemas import LokalitaOut
from app.security import get_current_user

router = APIRouter(prefix="/lokality", tags=["Lokality"])

@router.get("", response_model=list[LokalitaOut])
def seznam_lokalit(db: Session = Depends(get_db), aktualni_user: Users = Depends(get_current_user),):
    return db.scalars(select(Lokality).where(Lokality.owner_id.is_(None)).order_by(Lokality.nazev)).all()

_lock = Lock()
_next_request = 0.0


@lru_cache(maxsize=512)
def geocode(endpoint: str, **params):
    global _next_request
    base = os.getenv("NOMINATIM_URL", "https://nominatim.openstreetmap.org").rstrip("/")
    query = urlencode(dict(format="jsonv2", addressdetails=1, **params))
    request = Request(f"{base}/{endpoint}?{query}", headers={
        "User-Agent": "Ornio/1.0 (https://github.com/StudentTraineeCenter/Ornio)",
        "Accept-Language": "cs",
    })
    with _lock:
        time.sleep(max(0, _next_request - time.monotonic()))
        _next_request = time.monotonic() + 1.1
        try:
            with urlopen(request, timeout=6) as response:
                return json.load(response)
        except (OSError, ValueError) as exc:
            raise HTTPException(503, "Mapová služba není dostupná.") from exc


@router.get("/search", dependencies=[Depends(get_current_user)])
def search(q: str = Query(min_length=2, max_length=150)):
    results = geocode("search", q=q.strip(), limit=5)
    return [{"label": item["display_name"], "lat": float(item["lat"]),
             "lon": float(item["lon"])} for item in results]


@router.get("/reverse", dependencies=[Depends(get_current_user)])
def reverse(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    result = geocode("reverse", lat=round(lat, 4), lon=round(lon, 4), zoom=14)
    address = result.get("address", {})
    return {"town": next((address[k] for k in ("city", "town", "village", "municipality", "hamlet")
                          if address.get(k)), None)}
