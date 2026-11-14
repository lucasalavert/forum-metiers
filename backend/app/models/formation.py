# 1. Responsabilité : Modèle ORM pour les formations, ateliers et spécialités de Seconde du forum
# 2. Dépendances clés : sqlalchemy, app.core.database
# 3. Mots-clés métier : formation, workshop, speaker, room, capacity, levels, rotation, is_specialty

from sqlalchemy import Boolean, Column, Integer, String, Text
from sqlalchemy.orm import relationship
from backend.app.core.database import Base


class Formation(Base):
    __tablename__ = "formations"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(30), unique=True, index=True, nullable=False)
    name = Column(String(150), nullable=False, index=True)
    domain = Column(String(100), nullable=False, index=True)
    description = Column(Text, nullable=False, default="")
    speaker_name = Column(String(150), nullable=True, default="")
    room = Column(String(60), nullable=True, default="Salle standard")
    target_levels = Column(String(60), nullable=False, default="2NDE,1ERE,TERM")
    capacity_per_rotation = Column(Integer, nullable=False, default=20)
    active_rotations = Column(String(30), nullable=False, default="1,2,3,4")
    is_specialty = Column(Boolean, nullable=False, default=False)

    wishes = relationship("Wish", back_populates="formation", cascade="all, delete-orphan")
    assignments = relationship("Assignment", back_populates="formation")

    def is_open_to_level(self, level: str) -> bool:
        allowed = [lvl.strip().upper() for lvl in self.target_levels.split(",") if lvl.strip()]
        return level.strip().upper() in allowed

    def get_active_rotations_set(self, max_rotations: int = 4) -> set[int]:
        """Retourne l'ensemble des numéros de rotation actifs bornés à max_rotations."""
        valid = set(range(1, max_rotations + 1))
        raw_str = (self.active_rotations or "").strip()
        parsed = {int(r.strip()) for r in raw_str.split(",") if r.strip().isdigit()}
        if raw_str == "1,2,3,4" and max_rotations > 4 and not self.is_specialty:
            return valid
        restricted = parsed & valid
        return restricted if restricted else valid
