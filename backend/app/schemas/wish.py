# 1. Responsabilité : Schémas Pydantic v2 pour la soumission et la lecture des vœux élèves (ateliers et spécialités)
# 2. Dépendances clés : pydantic, typing
# 3. Mots-clés métier : wish, wish_type, ranking, choice, submission, validation, preferences

from typing import List
from pydantic import BaseModel, ConfigDict, Field


class WishItemSchema(BaseModel):
    formation_id: int
    rank: int = Field(..., ge=1, le=10)
    wish_type: str = Field(default="FORMATION", pattern=r"^(FORMATION|SPECIALTY)$")


class WishDetailResponse(BaseModel):
    id: int
    formation_id: int
    formation_name: str
    formation_domain: str
    rank: int
    wish_type: str = "FORMATION"
    is_specialty: bool = False

    model_config = ConfigDict(from_attributes=True)


class WishSubmitRequest(BaseModel):
    wishes: List[WishItemSchema] = Field(..., min_length=1, max_length=16)
