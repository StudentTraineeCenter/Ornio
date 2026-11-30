import uuid

from sqlalchemy import Float, SmallInteger, String, Text, ForeignKey, DateTime, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime

from app.database import Base


class TypyPtaku(Base):
    __tablename__ = "typy_ptaku"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    nazev: Mapped[str] = mapped_column(String(100), unique=True)

class Ptaky(Base):
    __tablename__ = "ptaky"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    typ_ptaka_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("typy_ptaku.id"))
    nazev_cz: Mapped[str] = mapped_column(String(150), unique=True)
    nazev_lat: Mapped[str] = mapped_column(String(150), unique=True)
    jak_poznat: Mapped[str] = mapped_column(Text)
    rozsireni: Mapped[str] = mapped_column(Text)
    potrava: Mapped[str] = mapped_column(Text)
    hnizdi_od_mesic: Mapped[int] = mapped_column(SmallInteger)
    hnizdi_do_mesic: Mapped[int] = mapped_column(SmallInteger)

    typ_ptaka: Mapped["TypyPtaku"] = relationship()

class Lokality(Base):
    __tablename__ = "lokality"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    nazev: Mapped[str] = mapped_column(String(150))
    okres: Mapped[str] = mapped_column(String(100))
    gps_lat: Mapped[float | None] = mapped_column(Float)
    gps_lon: Mapped[float | None] = mapped_column(Float)
    typ_biotopu: Mapped[str] = mapped_column(String(100))

class Users(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    username: Mapped[str] = mapped_column(String(50), unique=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )