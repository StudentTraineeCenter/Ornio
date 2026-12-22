import uuid

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    Index,
    func,
    ForeignKey,
    SmallInteger,
    String,
    Text,
    text,
)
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
    owner_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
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
    first_name: Mapped[str | None] = mapped_column(String(100))
    last_name: Mapped[str | None] = mapped_column(String(100))
    bio: Mapped[str | None] = mapped_column(String(500))
    avatar_key: Mapped[str | None] = mapped_column(String(64))
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )

    @property
    def profile_complete(self) -> bool:
        return bool(self.first_name and self.last_name)

    @property
    def avatar_url(self) -> str | None:
        if self.avatar_key:
            return f"/profiles/{self.id}/avatar?v={self.avatar_key}"
        return None


class Friendship(Base):
    __tablename__ = "friendships"
    __table_args__ = (CheckConstraint("sender_id <> recipient_id"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    sender_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    recipient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    accepted: Mapped[bool] = mapped_column(default=False)


Index("friendships_pair",
      func.least(Friendship.sender_id, Friendship.recipient_id),
      func.greatest(Friendship.sender_id, Friendship.recipient_id), unique=True)


class Zapisnik(Base):
    __tablename__ = "zapisniky"
    __table_args__ = (
        CheckConstraint("viditelnost IN ('soukromy', 'pratele', 'verejny')"),
        CheckConstraint("cas_do >= cas_od"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE")
    )
    lokalita_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("lokality.id"))
    nazev: Mapped[str] = mapped_column(String(200))
    cas_od: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    cas_do: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    poznamky: Mapped[str] = mapped_column(Text, server_default=text("''"))
    viditelnost: Mapped[str] = mapped_column(
        String(10), server_default=text("'soukromy'")
    )

    user: Mapped["Users"] = relationship()
    lokalita: Mapped["Lokality"] = relationship()
    spatreni: Mapped[list["ZapisnikPtaky"]] = relationship(
        back_populates="zapisnik", cascade="all, delete-orphan"
    )


class ZapisnikPtaky(Base):
    __tablename__ = "zapisnik_ptaky"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    zapisnik_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("zapisniky.id", ondelete="CASCADE")
    )
    ptak_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("ptaky.id"))
    chovani: Mapped[str] = mapped_column(
        String(100), server_default=text("''")
    )
    cas_pozorovani: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    poznamka: Mapped[str] = mapped_column(Text, server_default=text("''"))

    zapisnik: Mapped["Zapisnik"] = relationship(back_populates="spatreni")
    ptak: Mapped["Ptaky"] = relationship()
