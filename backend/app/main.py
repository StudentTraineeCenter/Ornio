import os
import shutil
import subprocess
import sys
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from app.routers import trip_map
from app.routers import typy_ptaku, ptaky, auth, lokality, zapisniky, profiles, friends, chat, stations, station_team, station_chat, research

frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
frontend_routes = ("prihlaseni", "registrace", "encyklopedie", "denik", "mapa", "profil", "pratele", "chaty", "stanice", "administrace", "stanice-verejne", "vyzkum")


def build_local_frontend() -> None:
    if "--reload" not in sys.argv:
        return
    if "WEBSITE_INSTANCE_ID" in os.environ or "WEBSITE_SITE_NAME" in os.environ:
        return
    frontend = frontend_dist.parent
    if not (frontend.parent / ".git").exists():
        return
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if not npm:
        raise RuntimeError("Local frontend build requires Node.js and npm on PATH.")
    # FastAPI serves both the UI and API. Match the Azure build's relative URLs.
    subprocess.run(
        [npm, "run", "build"],
        cwd=frontend,
        env={**os.environ, "VITE_API_URL": ""},
        check=True,
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    build_local_frontend()
    yield


app = FastAPI(title="Ornio API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def serve_frontend(path: str) -> FileResponse:
    dist = frontend_dist.resolve()
    index = dist / "index.html"
    if not index.is_file():
        raise HTTPException(status_code=503, detail="Frontend build is not available")

    requested = (dist / path).resolve()
    try:
        requested.relative_to(dist)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Not found") from exc

    if requested.is_file():
        return FileResponse(requested)
    if not path or any(
        path == route or path.startswith(f"{route}/") for route in frontend_routes
    ):
        return FileResponse(index)
    raise HTTPException(status_code=404, detail="Not found")


@app.get("/", include_in_schema=False)
def frontend_index():
    return serve_frontend("")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/health/db")
def health_db(db: Session = Depends(get_db)):
    return {"database": db.execute(text("SELECT current_database()")).scalar()}

app.include_router(typy_ptaku.router)

app.include_router(ptaky.router)

app.include_router(auth.router)
app.include_router(trip_map.router, dependencies=[Depends(profiles.require_complete)])
app.include_router(profiles.router)
app.include_router(chat.router, dependencies=[Depends(profiles.require_complete)])
app.include_router(chat.live)
app.include_router(research.router, dependencies=[Depends(profiles.require_complete)])
app.include_router(station_team.directory_routes, dependencies=[Depends(profiles.require_complete)])
app.include_router(station_team.router, dependencies=[Depends(profiles.require_complete)])
app.include_router(station_chat.router, dependencies=[Depends(profiles.require_complete)])
app.include_router(stations.router, dependencies=[Depends(profiles.require_complete)])
app.include_router(friends.router, dependencies=[Depends(profiles.require_complete)])

app.include_router(lokality.router)

app.include_router(zapisniky.router, dependencies=[Depends(profiles.require_complete)])


@app.get("/{path:path}", include_in_schema=False)
def frontend_spa_route(path: str):
    return serve_frontend(path)
