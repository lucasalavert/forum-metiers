# 1. Responsabilité : Logique métier élèves, tokens uniques, portail élève (ateliers & spécialités) et imports CSV souples
# 2. Dépendances clés : backend.app.repositories.*, backend.app.services.student_csv_importer, backend.app.services.config_service
# 3. Mots-clés métier : student, token, portal, wishes, specialty_rotations, first_slots, import_csv

from typing import List, Optional, Tuple
from backend.app.core.csv_utils import ParsedCSV
from backend.app.core.exceptions import EntityNotFoundError
from backend.app.core.security import generate_student_token
from backend.app.models.student import Student
from backend.app.repositories.config_repo import ConfigRepository
from backend.app.repositories.formation_repo import FormationRepository
from backend.app.repositories.student_repo import StudentRepository
from backend.app.schemas.student import (
    AssignmentBriefResponse, ClassConfigResponse, StudentCreateRequest,
    StudentPortalResponse, StudentResponse, StudentUpdateRequest,
)
from backend.app.schemas.wish import WishDetailResponse
from backend.app.services.config_service import compute_specialty_wishes_requirement, compute_student_rotation_rules
from backend.app.services.student_csv_importer import import_students_csv_rows, import_wishes_csv_rows


class StudentService:
    def __init__(self, repo: StudentRepository, formation_repo: FormationRepository) -> None:
        self.repo = repo
        self.formation_repo = formation_repo

    @staticmethod
    def generate_token(seed_key: str = "") -> str:
        return generate_student_token(seed_key=seed_key, deterministic=False)

    def _default_seconde_rotations(self) -> str:
        cfg = ConfigRepository(self.repo.db).get_or_create_config()
        rot_count = max(2, min(6, getattr(cfg, "rotations_count", 4) or 4))
        spec_slots = max(0, min(rot_count - 1, getattr(cfg, "seconde_specialty_slots", 2)))
        return ",".join(str(r) for r in range(1, spec_slots + 1)) if spec_slots > 0 else "NONE"

    def regenerate_student_token(self, student_id: int) -> StudentResponse:
        student = self.repo.get_by_id(student_id)
        if not student:
            raise EntityNotFoundError("Student", student_id)
        student.token = self.generate_token(f"{student.first_name}:{student.last_name}")
        self.repo.db.commit()
        self.repo.db.refresh(student)
        return self._to_student_response(student)

    def regenerate_all_tokens(self) -> int:
        all_students = self.repo.list_all()
        for s in all_students:
            s.token = self.generate_token(f"{s.first_name}:{s.last_name}:{s.class_name}")
        self.repo.db.commit()
        return len(all_students)

    def list_students(self, level: Optional[str] = None, class_name: Optional[str] = None,
                      has_wishes: Optional[bool] = None, search: Optional[str] = None,
                      page: int = 1, size: int = 50) -> Tuple[List[StudentResponse], int]:
        students, total = self.repo.list_filtered(
            level=level, class_name=class_name, has_wishes=has_wishes,
            search=search, offset=(page - 1) * size, limit=size,
        )
        return [self._to_student_response(s) for s in students], total

    def get_student(self, student_id: int) -> StudentResponse:
        student = self.repo.get_by_id(student_id)
        if not student:
            raise EntityNotFoundError("Student", student_id)
        return self._to_student_response(student)

    def get_student_by_token(self, token: str) -> StudentPortalResponse:
        student = self.repo.get_by_token(token)
        if not student:
            raise EntityNotFoundError("StudentPortal", token)
        event_cfg = ConfigRepository(self.repo.db).get_or_create_config()
        rot_count = getattr(event_cfg, "rotations_count", 4) or 4
        spec_slots_cfg = getattr(event_cfg, "seconde_specialty_slots", 2)
        class_cfg = self.repo.get_class_config(student.class_name)
        class_mode = class_cfg.specialty_rotations if class_cfg else self._default_seconde_rotations()

        spec_slots, req_formations, _, req_wishes = compute_student_rotation_rules(
            student.level, class_mode, rot_count, spec_slots_cfg
        )
        has_spec = spec_slots > 0
        spec_avail = len([f for f in self.formation_repo.list_all(level=student.level) if getattr(f, "is_specialty", False)])
        _, req_spec_wishes = compute_specialty_wishes_requirement(spec_slots, spec_avail)
        clean_mode = class_mode.strip().upper()

        if not has_spec:
            spec_label = f"Aucun ({req_formations} formations)"
        elif clean_mode not in ("AUTO", "NONE") and class_cfg:
            spec_label = f"Rotation(s) {class_cfg.specialty_rotations} réservée(s) aux Spécialités"
        else:
            spec_label = f"{spec_slots} créneau{'x' if spec_slots > 1 else ''} Spécialités (premiers créneaux par défaut)"

        wishes_dtos = [
            WishDetailResponse(
                id=w.id, formation_id=w.formation_id,
                formation_name=w.formation.name if w.formation else "Formation inconnue",
                formation_domain=w.formation.domain if w.formation else "",
                rank=w.rank, wish_type=getattr(w, "wish_type", "FORMATION") or "FORMATION",
                is_specialty=bool(w.formation and getattr(w.formation, "is_specialty", False)),
            )
            for w in student.wishes
        ]
        return StudentPortalResponse(
            id=student.id, first_name=student.first_name, last_name=student.last_name,
            class_name=student.class_name, level=student.level,
            required_wishes_count=req_wishes, required_formations_count=req_formations,
            has_specialty_rotations=has_spec, specialty_rotations_label=spec_label,
            specialty_formations_available=spec_avail if has_spec else 0,
            required_specialty_wishes_count=req_spec_wishes if has_spec else 0,
            required_specialty_slots_count=spec_slots if has_spec else 0,
            wishes_submitted_at=student.wishes_submitted_at, wishes=wishes_dtos,
            assignments=[self._to_assignment_brief(a) for a in student.assignments],
        )

    def create_student(self, req: StudentCreateRequest) -> Student:
        student = Student(
            token=self.generate_token(), first_name=req.first_name.strip(),
            last_name=req.last_name.strip().upper(), class_name=req.class_name.strip(),
            level=req.level.strip().upper(), email=req.email.strip() if req.email else None,
        )
        created = self.repo.create(student)
        if not self.repo.get_class_config(created.class_name):
            default_mode = self._default_seconde_rotations() if created.level == "2NDE" else "NONE"
            self.repo.upsert_class_config(created.class_name, created.level, default_mode)
        return created

    def update_student(self, student_id: int, req: StudentUpdateRequest) -> Student:
        student = self.repo.get_by_id(student_id)
        if not student:
            raise EntityNotFoundError("Student", student_id)
        if req.first_name is not None:
            student.first_name = req.first_name.strip()
        if req.last_name is not None:
            student.last_name = req.last_name.strip().upper()
        if req.class_name is not None:
            student.class_name = req.class_name.strip()
        if req.level is not None:
            student.level = req.level.strip().upper()
        if req.email is not None:
            student.email = req.email.strip() if req.email else None
        self.repo.db.commit()
        self.repo.db.refresh(student)
        return student

    def delete_student(self, student_id: int) -> None:
        student = self.repo.get_by_id(student_id)
        if not student:
            raise EntityNotFoundError("Student", student_id)
        self.repo.delete(student)

    def list_class_configs(self) -> List[ClassConfigResponse]:
        counts: dict[str, int] = {}
        for s in self.repo.list_all():
            counts[s.class_name] = counts.get(s.class_name, 0) + 1
        return [
            ClassConfigResponse(
                id=c.id, class_name=c.class_name, level=c.level,
                specialty_rotations=c.specialty_rotations, students_count=counts.get(c.class_name, 0),
            )
            for c in self.repo.list_class_configs()
        ]

    def update_class_specialty_rotations(self, class_name: str, specialty_rotations: str) -> ClassConfigResponse:
        cfg = self.repo.get_class_config(class_name)
        if not cfg:
            raise EntityNotFoundError("ClassGroupConfig", class_name)
        raw = specialty_rotations.strip().upper()
        if raw not in ("AUTO", "NONE"):
            digits = sorted({int(r.strip()) for r in raw.split(",") if r.strip().isdigit() and 1 <= int(r.strip()) <= 6})
            raw = ",".join(str(r) for r in digits) if digits else "AUTO"
        cfg.specialty_rotations = raw
        self.repo.db.commit()
        self.repo.db.refresh(cfg)
        students_count = len([s for s in self.repo.list_all() if s.class_name == class_name])
        return ClassConfigResponse(id=cfg.id, class_name=cfg.class_name, level=cfg.level, specialty_rotations=cfg.specialty_rotations, students_count=students_count)

    def apply_first_slots_to_all_seconde(self) -> List[ClassConfigResponse]:
        target_mode = self._default_seconde_rotations()
        for cfg in self.repo.list_class_configs():
            if cfg.level.upper() == "2NDE":
                cfg.specialty_rotations = target_mode
        self.repo.db.commit()
        return self.list_class_configs()

    def import_csv(self, file_content: str, parsed: Optional[ParsedCSV] = None) -> tuple[int, int, List[str]]:
        return import_students_csv_rows(self.repo, self._default_seconde_rotations(), file_content, parsed=parsed)

    def import_wishes_csv(self, file_content: str, parsed: Optional[ParsedCSV] = None) -> tuple[int, int, List[str]]:
        return import_wishes_csv_rows(self.repo, self.formation_repo, file_content, parsed=parsed)

    def _to_assignment_brief(self, a) -> AssignmentBriefResponse:
        f_name = a.formation.name if a.formation else None
        f_room = a.formation.room if a.formation else None
        spk = a.formation.speaker_name if a.formation else None
        is_spec = a.assignment_type == "SPECIALTY" or bool(a.formation and getattr(a.formation, "is_specialty", False))
        if a.assignment_type == "SPECIALTY" and not a.formation:
            f_name, f_room, spk = "Présentation des Enseignements de Spécialité", "Amphithéâtre / Salles dédiées", "Équipe pédagogique de l'établissement"
        return AssignmentBriefResponse(
            rotation=a.rotation, assignment_type=a.assignment_type, formation_id=a.formation_id,
            formation_name=f_name, formation_room=f_room, speaker_name=spk,
            wish_rank_obtained=a.wish_rank_obtained, is_locked=a.is_locked, is_specialty=is_spec,
        )

    def _to_student_response(self, s: Student) -> StudentResponse:
        reg_count = sum(1 for w in s.wishes if getattr(w, "wish_type", "FORMATION") != "SPECIALTY")
        spec_count = sum(1 for w in s.wishes if getattr(w, "wish_type", "FORMATION") == "SPECIALTY")
        return StudentResponse(
            id=s.id, token=s.token, first_name=s.first_name, last_name=s.last_name,
            class_name=s.class_name, level=s.level, email=s.email,
            wishes_submitted_at=s.wishes_submitted_at, wishes_count=len(s.wishes),
            regular_wishes_count=reg_count, specialty_wishes_count=spec_count,
            assignments=[self._to_assignment_brief(a) for a in s.assignments],
        )
