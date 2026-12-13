from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from app.routers import typy_ptaku, ptaky, auth, lokality, zapisniky

app = FastAPI(title="Ornio API")
frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
frontend_routes = ("prihlaseni", "registrace", "encyklopedie", "denik")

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

app.include_router(lokality.router)

app.include_router(zapisniky.router)


@app.get("/{path:path}", include_in_schema=False)
def frontend_spa_route(path: str):
    return serve_frontend(path)
