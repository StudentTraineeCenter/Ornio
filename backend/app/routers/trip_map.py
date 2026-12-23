from decimal import Decimal, ROUND_HALF_UP

from fastapi import APIRouter, Depends, Response
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Users
from app.security import get_current_user

router = APIRouter(tags=["Mapa"])

# Only project fields intended for sharing. Both kinds of notes stay in the diary.
MAP_ROWS = text("""
    WITH friends AS (
        SELECT CASE WHEN sender_id = :viewer THEN recipient_id ELSE sender_id END AS id
        FROM friendships
        WHERE accepted AND (sender_id = :viewer OR recipient_id = :viewer)
    )
    SELECT z.id, z.nazev, z.cas_od, z.cas_do, z.viditelnost, u.username,
           z.user_id = :viewer AS mine, f.id IS NOT NULL AS friend,
           l.gps_lat, l.gps_lon, p.id AS bird, p.nazev_cz, p.nazev_lat, r.sensitive
    FROM zapisniky z
    JOIN users u ON u.id = z.user_id
    JOIN lokality l ON l.id = z.lokalita_id
    LEFT JOIN friends f ON f.id = z.user_id
    LEFT JOIN zapisnik_ptaky o ON o.zapisnik_id = z.id
    LEFT JOIN ptaky p ON p.id = o.ptak_id
    LEFT JOIN research_species r ON r.bird_id = p.id
    WHERE (z.user_id = :viewer OR z.viditelnost = 'verejny'
           OR (z.viditelnost = 'pratele' AND f.id IS NOT NULL))
      AND l.gps_lat BETWEEN -90 AND 90 AND l.gps_lon BETWEEN -180 AND 180
    ORDER BY z.cas_od DESC, z.id, o.cas_pozorovani, p.id
""")


def coarse(value):
    # Match PostgreSQL numeric rounding on the station dashboard.
    return float(Decimal(str(value)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


@router.get("/map/trips")
def map_trips(response: Response, db: Session = Depends(get_db),
              user: Users = Depends(get_current_user)):
    response.headers["Cache-Control"] = "private, no-store"
    trips = {}
    hidden = set()
    for row in db.execute(MAP_ROWS, {"viewer": user.id}).mappings():
        if row.id not in trips:
            trips[row.id] = dict(
                id=row.id, name=row.nazev, start=row.cas_od, end=row.cas_do,
                visibility=row.viditelnost, author=row.username,
                mine=bool(row.mine), friend=bool(row.friend),
                lat=row.gps_lat, lon=row.gps_lon, approximate=False, birds={},
            )
        trip = trips[row.id]
        if row.bird is None:
            continue
        if not row.mine and row.sensitive is None:
            hidden.add(row.id)
        elif not row.mine and row.sensitive:
            # Mask before returning the trip, even when filtering by a different bird.
            trip.update(lat=coarse(row.gps_lat), lon=coarse(row.gps_lon), approximate=True)
        trip["birds"][row.bird] = dict(id=row.bird, name=row.nazev_cz, latin=row.nazev_lat)

    return [dict(trip, birds=list(trip["birds"].values())) for key, trip in trips.items() if key not in hidden]
