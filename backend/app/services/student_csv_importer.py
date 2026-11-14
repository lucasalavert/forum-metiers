# 1. Responsabilité : Import CSV souple des élèves et de leurs vœux (détection colonnes, niveaux, upsert)
# 2. Dépendances clés : datetime, backend.app.core.csv_utils, backend.app.models.*, backend.app.repositories.*
# 3. Mots-clés métier : csv_import, students, wishes, upsert, level_normalization, class_config

from datetime import datetime, timezone
from typing import List, Optional, Tuple
from backend.app.core.csv_utils import (
    ParsedCSV,
    extract_student_fields,
    has_student_required_headers,
    normalize_student_level,
    parse_normalized_csv,
    pick_field,
)
from backend.app.core.security import generate_student_token
from backend.app.models.allocation import Wish
from backend.app.models.student import ClassGroupConfig, Student
from backend.app.repositories.formation_repo import FormationRepository
from backend.app.repositories.student_repo import StudentRepository


def import_students_csv_rows(
    repo: StudentRepository,
    default_seconde_mode: str,
    file_content: str,
    parsed: Optional[ParsedCSV] = None,
) -> Tuple[int, int, List[str]]:
    """Importe ou met à jour les élèves et configurations de classes depuis un CSV souple."""
    parsed = parsed or parse_normalized_csv(file_content)
    if not parsed.headers:
        return 0, 0, ["Le fichier CSV est vide ou ne contient aucun en-tête exploitable."]
    if not has_student_required_headers(parsed.headers):
        cols = ", ".join(parsed.headers) or "aucune"
        return 0, 0, [
            f"Colonnes obligatoires introuvables (séparateur '{parsed.delimiter}', colonnes lues : {cols}). "
            "Attendues : nom, prenom, classe (niveau et email optionnels)."
        ]
    if not parsed.rows:
        return 0, 0, ["Aucune ligne d'élève trouvée sous la ligne d'en-tête."]

    imported, updated, errors = 0, 0, []
    by_identity = {(s.last_name.upper(), s.first_name.lower(), s.class_name.lower()): s for s in repo.list_all()}
    existing_cfgs = {c.class_name: c for c in repo.list_class_configs()}

    for line_no, row in parsed.rows:
        lname, fname, cname, raw_lvl, email_val, spec_override = extract_student_fields(row)
        email = email_val or None
        if not fname or not lname or not cname:
            errors.append(f"Ligne {line_no}: Prénom, Nom ou Classe manquant.")
            continue

        lname_up = lname.upper()
        lvl = normalize_student_level(raw_lvl, cname)
        key = (lname_up, fname.lower(), cname.lower())
        existing = by_identity.get(key)
        if existing:
            existing.level = lvl
            if email:
                existing.email = email
            updated += 1
        else:
            new_student = Student(
                token=generate_student_token(seed_key="", deterministic=False),
                first_name=fname,
                last_name=lname_up,
                class_name=cname,
                level=lvl,
                email=email,
            )
            repo.db.add(new_student)
            by_identity[key] = new_student
            imported += 1

        default_spec = spec_override or (default_seconde_mode if lvl == "2NDE" else "NONE")
        cfg = existing_cfgs.get(cname)
        if not cfg:
            cfg = ClassGroupConfig(class_name=cname, level=lvl, specialty_rotations=default_spec)
            repo.db.add(cfg)
            existing_cfgs[cname] = cfg
        elif spec_override:
            cfg.level = lvl
            cfg.specialty_rotations = spec_override

    repo.db.commit()
    return imported, updated, errors


def import_wishes_csv_rows(
    repo: StudentRepository,
    formation_repo: FormationRepository,
    file_content: str,
    parsed: Optional[ParsedCSV] = None,
) -> Tuple[int, int, List[str]]:
    """Importe les vœux élèves (ateliers et spécialités) depuis un CSV souple."""
    parsed = parsed or parse_normalized_csv(file_content)
    if not parsed.headers:
        return 0, 0, ["Le fichier CSV est vide ou ne contient aucun en-tête exploitable."]
    if not parsed.rows:
        return 0, 0, ["Aucune ligne de vœux trouvée sous la ligne d'en-tête."]

    wishes_imported, students_updated, errors = 0, 0, []
    all_students = repo.list_all()
    by_email = {s.email.lower(): s for s in all_students if s.email}
    by_identity = {(s.last_name.upper(), s.first_name.lower(), s.class_name.lower()): s for s in all_students}
    name_counts: dict[tuple[str, str], Optional[Student]] = {}
    for s in all_students:
        nk = (s.last_name.upper(), s.first_name.lower())
        name_counts[nk] = None if nk in name_counts else s
    formations_by_code = {f.code.upper(): f for f in formation_repo.list_all()}
    now = datetime.now(timezone.utc)

    for line_no, row in parsed.rows:
        raw_lname, raw_fname, raw_cname, _, raw_email, _ = extract_student_fields(row)
        email = raw_email.lower()
        lname, fname, cname = raw_lname.upper(), raw_fname.lower(), raw_cname.lower()
        student = by_email.get(email) if email else None
        if not student and lname and fname:
            student = by_identity.get((lname, fname, cname)) if cname else name_counts.get((lname, fname))
        if not student:
            errors.append(f"Ligne {line_no}: Élève introuvable ({email or f'{lname} {fname}'}).")
            continue

        raw_codes: List[str] = []
        for prefix in ("spec_", "specialite_", "wish_", "voeu_", "choix_"):
            for rank in range(1, 7):
                c = pick_field(row, f"{prefix}{rank}", f"{prefix.rstrip('_')}{rank}").upper()
                if c and c not in raw_codes:
                    raw_codes.append(c)
        if not raw_codes:
            errors.append(f"Ligne {line_no}: Aucun code formation trouvé.")
            continue

        repo.db.query(Wish).filter(Wish.student_id == student.id).delete()
        ranks_by_type = {"FORMATION": 0, "SPECIALTY": 0}
        for code in raw_codes:
            form = formations_by_code.get(code)
            if not form:
                errors.append(f"Ligne {line_no}: Code formation '{code}' inconnu.")
                continue
            w_type = "SPECIALTY" if getattr(form, "is_specialty", False) else "FORMATION"
            ranks_by_type[w_type] += 1
            repo.db.add(Wish(student_id=student.id, formation_id=form.id, wish_type=w_type, rank=ranks_by_type[w_type]))
            wishes_imported += 1

        student.wishes_submitted_at = now
        students_updated += 1
    repo.db.commit()
    return wishes_imported, students_updated, errors
