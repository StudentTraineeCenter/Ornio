import csv
from collections import Counter
from datetime import date
from io import StringIO
from uuid import UUID
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Users
from app.routers.station_team import active, rows
from app.routers.stations import require_admin
from app.security import get_current_user

router = APIRouter(prefix="/research", tags=["Research"])


class Preference(BaseModel):
    enabled: bool
    station_id: UUID | None = None
    historical: bool = False
    withdraw_all: bool = False


@router.get("/me")
def contributions(user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    uid = user.id
    preference = db.execute(text("SELECT enabled,station_id FROM research_preferences WHERE user_id=:uid"),
                            {"uid": uid}).mappings().first()
    records = rows(db, """SELECT c.sighting_id,c.shared_at,c.withdrawn_at,s.name,p.nazev_cz,c.observed
        FROM research_contributions c JOIN stations s ON s.id=c.station_id
        JOIN ptaky p ON p.id=c.bird_id JOIN zapisnik_ptaky o ON o.id=c.sighting_id
        JOIN zapisniky z ON z.id=o.zapisnik_id WHERE z.user_id=:uid ORDER BY c.shared_at DESC""", uid=uid)
    exports = rows(db, """SELECT i.records,e.exported_at,s.name FROM research_export_items i
        JOIN research_exports e ON i.export_id=e.id JOIN stations s ON s.id=e.station_id
        WHERE i.user_id=:uid ORDER BY e.id DESC""", uid=uid)
    return dict(preference=preference, records=records, exports=exports)


@router.put("/me", status_code=204)
def set_preference(data: Preference, user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    uid = user.id
    if data.enabled:
        if not data.station_id or data.withdraw_all:
            raise HTTPException(422, "Vyberte stanici.")
        active(db, data.station_id, uid, (), True)
    elif data.historical:
        raise HTTPException(422, "Nejdřív povolte sdílení.")
    db.execute(text("""INSERT INTO research_preferences(user_id,station_id,enabled) VALUES (:uid,:sid,:enabled)
        ON CONFLICT(user_id) DO UPDATE SET station_id=excluded.station_id,enabled=excluded.enabled"""),
        dict(uid=uid, sid=data.station_id if data.enabled else None, enabled=data.enabled))
    if data.historical:
        db.execute(text("""INSERT INTO research_contributions(sighting_id, station_id)
            SELECT o.id,:sid FROM zapisnik_ptaky o JOIN zapisniky z ON z.id=o.zapisnik_id
            WHERE z.user_id=:uid AND NOT z.research_excluded ON CONFLICT DO NOTHING"""),
            dict(uid=uid, sid=data.station_id))
    if data.withdraw_all:
        db.execute(text("""UPDATE research_contributions c SET withdrawn_at=now()
            FROM zapisnik_ptaky o JOIN zapisniky z ON z.id=o.zapisnik_id
            WHERE z.user_id=:uid AND c.sighting_id=o.id AND c.withdrawn_at IS NULL"""), {"uid": uid})
    db.commit()


@router.delete("/me/{sighting}", status_code=204)
def withdraw(sighting: UUID, user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    result = db.execute(text("""UPDATE research_contributions c SET withdrawn_at=now()
        FROM zapisnik_ptaky o JOIN zapisniky z ON z.id=o.zapisnik_id
        WHERE z.user_id=:uid AND c.sighting_id=o.id AND o.id=:sighting AND c.withdrawn_at IS NULL"""),
        dict(uid=user.id, sighting=sighting))
    if not result.rowcount:
        raise HTTPException(404)
    db.commit()


@router.get("/species")
def species(admin: Users = Depends(require_admin), db: Session = Depends(get_db)):
    return rows(db, """SELECT p.id,p.nazev_cz,p.nazev_lat,t.nazev AS category,r.sensitive
        FROM ptaky p JOIN typy_ptaku t ON t.id=p.typ_ptaka_id
        LEFT JOIN research_species r ON p.id=r.bird_id ORDER BY t.nazev,p.nazev_cz""")


class Classification(BaseModel):
    ids: set[UUID]
    level: Literal["unknown", "sensitive", "common"]


@router.put("/species", status_code=204)
def classify_species(change: Classification, admin: Users = Depends(require_admin),
                     db: Session = Depends(get_db)):
    ids = list(change.ids)
    found = db.scalars(text("SELECT id FROM ptaky WHERE id = ANY(:ids) FOR UPDATE"),
                       {"ids": ids}).all()
    if not ids or len(found) != len(ids):
        raise HTTPException(422, "Neplatný výběr druhů.")
    if change.level == "unknown":
        db.execute(text("DELETE FROM research_species WHERE bird_id = ANY(:ids)"), {"ids": ids})
    else:
        db.execute(text("""INSERT INTO research_species(bird_id,sensitive)
            SELECT id,:value FROM ptaky WHERE id = ANY(:ids)
            ON CONFLICT(bird_id) DO UPDATE SET sensitive=excluded.sensitive"""),
            {"ids": ids, "value": change.level == "sensitive"})
    db.commit()


@router.put("/species/{bird}", status_code=204)
def sensitivity(bird: UUID, sensitive: bool, admin: Users = Depends(require_admin),
                db: Session = Depends(get_db)):
    if not db.execute(text("""INSERT INTO research_species(bird_id,sensitive)
        SELECT id,:value FROM ptaky WHERE id=:bird
        ON CONFLICT(bird_id) DO UPDATE SET sensitive=excluded.sensitive"""),
        dict(bird=bird, value=sensitive)).rowcount:
        raise HTTPException(404)
    db.commit()


@router.delete("/species/{bird}", status_code=204)
def reset_sensitivity(bird: UUID, admin: Users = Depends(require_admin),
                      db: Session = Depends(get_db)):
    db.execute(text("DELETE FROM research_species WHERE bird_id=:bird"), {"bird": bird})
    db.commit()


def dataset(sid: UUID, bird: UUID | None = None, start: date | None = None, end: date | None = None,
            user: Users = Depends(get_current_user), db: Session = Depends(get_db)):
    station = active(db, sid, user.id, ("admin", "researcher"))
    if start and end and start > end:
        raise HTTPException(422, "Neplatné období.")
    # Mask the whole trip, including its non-sensitive sightings.
    sql = """WITH protected AS (
        SELECT o.zapisnik_id,
            bool_or(r.sensitive IS NULL OR (c.bird_id IS NOT NULL AND old.sensitive IS NULL)) AS hidden,
            bool_or(r.sensitive OR old.sensitive) AS approximate
        FROM zapisnik_ptaky o
        LEFT JOIN research_contributions c ON c.sighting_id=o.id
        LEFT JOIN research_species r ON r.bird_id=o.ptak_id
        LEFT JOIN research_species old ON old.bird_id=c.bird_id
        GROUP BY o.zapisnik_id
    )
    SELECT z.user_id,z.id AS trip,p.nazev_cz,c.individuals,
           c.observed AT TIME ZONE 'Europe/Prague' AS local_time,c.observed,
           CASE WHEN h.hidden THEN NULL
                WHEN h.approximate THEN round(c.latitude::numeric,1)::double precision
                ELSE c.latitude END AS lat,
           CASE WHEN h.hidden THEN NULL
                WHEN h.approximate THEN round(c.longitude::numeric,1)::double precision
                ELSE c.longitude END AS lon
    FROM research_contributions c JOIN zapisnik_ptaky o ON o.id=c.sighting_id
    JOIN zapisniky z ON z.id=o.zapisnik_id JOIN ptaky p ON p.id=c.bird_id
    LEFT JOIN protected h ON h.zapisnik_id=z.id
    WHERE c.station_id=:sid AND c.withdrawn_at IS NULL AND NOT z.research_excluded"""
    if bird:
        sql += " AND c.bird_id=:bird"
    if start:
        sql += " AND (c.observed AT TIME ZONE 'Europe/Prague')::date >= :start"
    if end:
        sql += " AND (c.observed AT TIME ZONE 'Europe/Prague')::date <= :end"
    data = rows(db, sql + " ORDER BY c.observed", sid=sid, bird=bird, start=start, end=end)
    return station["name"], data, f"{start or '*'} – {end or '*'} · {data[0]['nazev_cz'] if bird and data else 'vše'}"


@router.get("/{sid}/dashboard")
def dashboard(sid: UUID, result=Depends(dataset), db: Session = Depends(get_db)):
    name, data, _ = result
    points = Counter((r.lat,r.lon) for r in data if r.lat is not None and r.lon is not None)
    exports = rows(db, """SELECT exported_at,filters,records FROM research_exports
        WHERE station_id=:sid ORDER BY id DESC""", sid=sid)
    return dict(name=name, records=len(data), trips=len({r.trip for r in data}),
                contributors=len({r.user_id for r in data}),
                species=Counter(r.nazev_cz for r in data),
                months=Counter(r.local_time.strftime("%Y-%m") for r in data),
                counted=sum(r.individuals is not None for r in data),
                individuals=sum(r.individuals or 0 for r in data),
                points=[[lat,lon,count] for (lat,lon),count in points.items()],
                hidden=len(data)-sum(points.values()), exports=exports)


@router.get("/{sid}/export")
def export_csv(sid: UUID, result=Depends(dataset), user: Users = Depends(get_current_user),
               db: Session = Depends(get_db)):
    _, data, filters = result
    stream = StringIO()
    writer = csv.writer(stream, delimiter=";")
    writer.writerow(["Druh", "Čas ISO 8601", "Počet jedinců", "Šířka", "Délka"])
    for row in data:
        name = row.nazev_cz
        if name.lstrip().startswith(("=", "+", "-", "@")):
            name = "'" + name
        writer.writerow([name, row.observed.isoformat(), row.individuals, row.lat, row.lon])
    eid = db.scalar(text("""INSERT INTO research_exports(station_id, actor_id, filters, records)
        VALUES (:sid,:uid,:filters,:n) RETURNING id"""),
        dict(sid=sid, uid=user.id, filters=filters, n=len(data)))
    counts = Counter(r.user_id for r in data)
    if counts:
        db.execute(text("INSERT INTO research_export_items(export_id,user_id,records) VALUES (:eid,:uid,:n)"),
                   [dict(eid=eid, uid=uid, n=n) for uid,n in counts.items()])
    db.commit()
    return Response(stream.getvalue().encode("utf-8-sig"), media_type="text/csv",
                    headers={"Content-Disposition": "attachment; filename=ornio.csv", "Cache-Control":"no-store"})
