# 1. Responsabilité : Logique métier des formations, agrégation des demandes et import CSV souple
# 2. Dépendances clés : backend.app.repositories.formation_repo, backend.app.core.csv_utils, re, typing
# 3. Mots-clés métier : formation, workshop, capacity, import_csv, service, metrics, is_specialty, active_rotations

import re
from typing import List, Optional
from backend.app.core.csv_utils import (
    ParsedCSV,
    normalize_formation_levels,
    parse_normalized_csv,
    pick_field,
)
from backend.app.core.exceptions import EntityNotFoundError
from backend.app.models.formation import Formation
from backend.app.repositories.formation_repo import FormationRepository
from backend.app.schemas.formation import (
    FormationCreateRequest,
    FormationResponse,
    FormationUpdateRequest,
)


def _normalize_active_rotations(raw: Optional[str], is_specialty: bool = False) -> str:
    """Normalise une liste de rotations (1..6) triées sans doublons."""
    parsed = sorted({int(d) for d in re.findall(r"[1-6]", raw or "")})
    if parsed:
        return ",".join(str(r) for r in parsed)
    return "1,2" if is_specialty else "1,2,3,4"


def _parse_bool_flag(raw: Optional[str]) -> bool:
    if not raw:
        return False
    return raw.strip().lower() in {"1", "true", "oui", "yes", "o", "y", "vrai", "spe", "specialite", "spécialité"}


class FormationService:
    def __init__(self, repo: FormationRepository) -> None:
        self.repo = repo

    def _to_response(self, ent: Formation, wishes_map: dict, occupancy_map: dict) -> FormationResponse:
        w_info = wishes_map.get(ent.id, {})
        occ_info = occupancy_map.get(ent.id, {})
        return FormationResponse(
            id=ent.id,
            code=ent.code,
            name=ent.name,
            domain=ent.domain,
            description=ent.description,
            speaker_name=ent.speaker_name or "",
            room=ent.room or "Salle standard",
            target_levels=ent.target_levels,
            capacity_per_rotation=ent.capacity_per_rotation,
            active_rotations=ent.active_rotations,
            is_specialty=bool(getattr(ent, "is_specialty", False)),
            wishes_count_rank1=w_info.get("rank1", 0),
            wishes_count_total=w_info.get("total", 0),
            assigned_count=sum(occ_info.values()),
            occupancy_r1=occ_info.get(1, 0),
            occupancy_r2=occ_info.get(2, 0),
            occupancy_r3=occ_info.get(3, 0),
            occupancy_r4=occ_info.get(4, 0),
            occupancy_r5=occ_info.get(5, 0),
            occupancy_r6=occ_info.get(6, 0),
        )

    def list_formations(self, level: Optional[str] = None) -> List[FormationResponse]:
        entities = self.repo.list_all(level=level)
        wishes_map = self.repo.get_wishes_counts()
        occupancy_map = self.repo.get_occupancy_per_rotation()
        return [self._to_response(ent, wishes_map, occupancy_map) for ent in entities]

    def get_formation(self, formation_id: int) -> FormationResponse:
        ent = self.repo.get_by_id(formation_id)
        if not ent:
            raise EntityNotFoundError("Formation", formation_id)
        wishes_map = self.repo.get_wishes_counts()
        occupancy_map = self.repo.get_occupancy_per_rotation()
        return self._to_response(ent, wishes_map, occupancy_map)

    def create_formation(self, req: FormationCreateRequest) -> Formation:
        is_spec = bool(req.is_specialty)
        target_levels = "2NDE" if is_spec and not req.target_levels.strip() else req.target_levels.strip().upper()
        if is_spec and "2NDE" not in {lvl.strip() for lvl in target_levels.split(",")}:
            target_levels = "2NDE"
        f = Formation(
            code=req.code.strip().upper(),
            name=req.name.strip(),
            domain=req.domain.strip(),
            description=req.description.strip(),
            speaker_name=req.speaker_name.strip() if req.speaker_name else "",
            room=req.room.strip() if req.room else "Salle standard",
            target_levels=target_levels,
            capacity_per_rotation=req.capacity_per_rotation,
            active_rotations=_normalize_active_rotations(req.active_rotations, is_spec),
            is_specialty=is_spec,
        )
        return self.repo.create(f)

    def update_formation(self, formation_id: int, req: FormationUpdateRequest) -> Formation:
        f = self.repo.get_by_id(formation_id)
        if not f:
            raise EntityNotFoundError("Formation", formation_id)

        if req.code is not None:
            f.code = req.code.strip().upper()
        if req.name is not None:
            f.name = req.name.strip()
        if req.domain is not None:
            f.domain = req.domain.strip()
        if req.description is not None:
            f.description = req.description.strip()
        if req.speaker_name is not None:
            f.speaker_name = req.speaker_name.strip()
        if req.room is not None:
            f.room = req.room.strip()
        if req.is_specialty is not None:
            f.is_specialty = bool(req.is_specialty)
        if req.target_levels is not None:
            f.target_levels = req.target_levels.strip().upper()
        if f.is_specialty and "2NDE" not in {lvl.strip() for lvl in f.target_levels.split(",")}:
            f.target_levels = "2NDE"
        if req.capacity_per_rotation is not None:
            f.capacity_per_rotation = req.capacity_per_rotation
        if req.active_rotations is not None:
            f.active_rotations = _normalize_active_rotations(req.active_rotations, bool(f.is_specialty))

        return self.repo.update(f)

    def delete_formation(self, formation_id: int) -> None:
        f = self.repo.get_by_id(formation_id)
        if not f:
            raise EntityNotFoundError("Formation", formation_id)
        self.repo.delete(f)

    def import_csv(self, file_content: str, parsed: Optional[ParsedCSV] = None) -> tuple[int, int, List[str]]:
        parsed = parsed or parse_normalized_csv(file_content)
        if not parsed.headers:
            return 0, 0, ["Le fichier CSV est vide ou ne contient aucun en-tête exploitable."]
        if not any(h in ("name", "nom", "titre", "intitule", "formation", "atelier", "nom_formation") for h in parsed.headers):
            cols = ", ".join(parsed.headers) or "aucune"
            return 0, 0, [f"Colonne de nom de formation introuvable (séparateur '{parsed.delimiter}', colonnes lues : {cols}). Attendue : name / nom."]
        if not parsed.rows:
            return 0, 0, ["Aucune ligne de formation trouvée sous la ligne d'en-tête."]

        imported, updated = 0, 0
        errors: List[str] = []
        existing_by_code = {f.code.upper(): f for f in self.repo.list_all()}

        for line_no, row in parsed.rows:
            code = (pick_field(row, "code", "code_formation", "identifiant", "ref", "reference") or f"FORM-{line_no:02d}").upper()
            name = pick_field(row, "name", "nom", "titre", "intitule", "formation", "atelier", "nom_formation")
            domain = pick_field(row, "domain", "domaine", "pole", "categorie", "secteur") or "Général"
            if not name:
                errors.append(f"Ligne {line_no}: Nom de formation manquant.")
                continue

            raw_cap = pick_field(row, "capacity", "capacite", "places", "effectif", "nb_places")
            if raw_cap and not raw_cap.isdigit():
                errors.append(f"Ligne {line_no}: Capacité invalide ('{raw_cap}').")
                continue
            cap = int(raw_cap) if raw_cap else 20

            is_spec = _parse_bool_flag(pick_field(row, "is_specialty", "specialite", "specialite_2nde", "est_specialite"))
            raw_levels = pick_field(row, "levels", "niveaux", "niveau", "public", "cible")
            levels = normalize_formation_levels(raw_levels, is_specialty=is_spec)
            raw_rots = pick_field(row, "active_rotations", "rotations", "creneaux", "rotations_actives") or None
            active_rots = _normalize_active_rotations(raw_rots, is_spec)
            room = pick_field(row, "room", "salle", "lieu", "localisation") or "Salle standard"
            speaker = pick_field(row, "speaker", "intervenant", "intervenants", "animateur", "conferencier")
            desc = pick_field(row, "description", "desc", "presentation", "details")

            existing = existing_by_code.get(code)
            if existing:
                existing.name = name
                existing.domain = domain
                existing.description = desc
                existing.speaker_name = speaker
                existing.room = room
                existing.target_levels = levels
                existing.capacity_per_rotation = cap
                existing.is_specialty = is_spec
                if raw_rots is not None:
                    existing.active_rotations = active_rots
                updated += 1
            else:
                new_f = Formation(
                    code=code, name=name, domain=domain, description=desc,
                    speaker_name=speaker, room=room, target_levels=levels,
                    capacity_per_rotation=cap, active_rotations=active_rots, is_specialty=is_spec,
                )
                self.repo.db.add(new_f)
                existing_by_code[code] = new_f
                imported += 1

        self.repo.db.commit()
        return imported, updated, errors
