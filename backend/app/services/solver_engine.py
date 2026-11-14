# 1. Responsabilité : Algorithme déterministe d'affectation (ateliers métiers et spécialités de Seconde sur N rotations)
# 2. Dépendances clés : dataclasses, typing
# 3. Mots-clés métier : solver, optimization, dynamic_rotations, specialties, first_slots, tension, 2opt_swap

from dataclasses import dataclass, field
from typing import Callable, Dict, List, Optional, Set, Tuple


@dataclass
class FormationInput:
    id: int
    code: str
    name: str
    domain: str
    target_levels: Set[str]
    capacity_per_rotation: int = 20
    active_rotations: Set[int] = field(default_factory=lambda: {1, 2, 3, 4})
    is_specialty: bool = False


@dataclass
class StudentInput:
    id: int
    level: str
    class_name: str
    wishes: List[Tuple[int, int]]  # Vœux ateliers métiers (formation_id, rank)
    specialty_wishes: List[Tuple[int, int]] = field(default_factory=list)  # Vœux spécialités 2nde


@dataclass
class SolvedAssignment:
    student_id: int
    rotation: int
    assignment_type: str  # "FORMATION" ou "SPECIALTY"
    formation_id: Optional[int]
    wish_rank_obtained: Optional[int]
    is_locked: bool = False


class SolverEngine:
    def __init__(
        self,
        formations: Dict[int, FormationInput],
        students: Dict[int, StudentInput],
        class_configs: Dict[str, str],
        locked_assignments: List[SolvedAssignment],
        auto_fill_missing: bool = True,
        rotations_count: int = 4,
        seconde_specialty_slots: int = 2,
    ) -> None:
        self.formations = formations
        self.specialty_formations = {fid: f for fid, f in formations.items() if f.is_specialty}
        self.regular_formations = {fid: f for fid, f in formations.items() if not f.is_specialty}
        self.has_specialty_catalog = len(self.specialty_formations) > 0

        self.students = students
        self.class_configs = class_configs
        self.locked_assignments = locked_assignments
        self.auto_fill_missing = auto_fill_missing
        self.rotations_count = max(2, min(6, rotations_count))
        self.seconde_specialty_slots = max(0, min(self.rotations_count - 1, seconde_specialty_slots))
        self.all_rotations = list(range(1, self.rotations_count + 1))

        self.assignments: Dict[int, Dict[int, SolvedAssignment]] = {sid: {} for sid in students}
        self.occupancy: Dict[int, Dict[int, int]] = {
            fid: {r: 0 for r in self.all_rotations} for fid in formations
        }
        self.student_spec_rots: Dict[int, Set[int]] = {}

    def solve(self) -> List[SolvedAssignment]:
        self._resolve_specialty_rotations()
        self._apply_locked_assignments()
        tensions = self._compute_tensions()

        if self.has_specialty_catalog:
            self._solve_bucket(
                formations_subset=self.specialty_formations,
                wishes_getter=lambda s: s.specialty_wishes,
                allowed_rots_getter=lambda sid: sorted(self.student_spec_rots.get(sid, set())),
                target_count_getter=lambda sid: len(self.student_spec_rots.get(sid, set())),
                assignment_type="SPECIALTY",
                tensions=tensions,
                max_swap_rank=3,
            )

        self._finalize_specialty_slots()

        self._solve_bucket(
            formations_subset=self.regular_formations,
            wishes_getter=lambda s: s.wishes,
            allowed_rots_getter=lambda sid: [
                r for r in self.all_rotations if r not in self.student_spec_rots.get(sid, set())
            ],
            target_count_getter=lambda sid: max(0, self.rotations_count - len(self.student_spec_rots.get(sid, set()))),
            assignment_type="FORMATION",
            tensions=tensions,
            max_swap_rank=2,
        )

        return [rots[rot] for rots in self.assignments.values() for rot in self.all_rotations if rot in rots]

    def _resolve_specialty_rotations(self) -> None:
        locked_form_rots: Dict[int, Set[int]] = {}
        locked_spec_rots: Dict[int, Set[int]] = {}
        for lock in self.locked_assignments:
            if 1 <= lock.rotation <= self.rotations_count:
                target = locked_spec_rots if lock.assignment_type == "SPECIALTY" else locked_form_rots
                target.setdefault(lock.student_id, set()).add(lock.rotation)

        preferred_spec_rots = [
            r for r in self.all_rotations
            if not self.has_specialty_catalog or any(r in f.active_rotations for f in self.specialty_formations.values())
        ] or self.all_rotations

        for sid, s in self.students.items():
            if s.level.upper() != "2NDE" or self.seconde_specialty_slots <= 0:
                self.student_spec_rots[sid] = set()
                continue
            cfg = self.class_configs.get(s.class_name, "AUTO").strip().upper()
            if cfg == "NONE":
                self.student_spec_rots[sid] = set()
            elif cfg != "AUTO":
                fixed = [int(r.strip()) for r in cfg.split(",") if r.strip().isdigit() and 1 <= int(r.strip()) <= self.rotations_count]
                chosen = set(fixed[: self.rotations_count - 1]) if fixed else set(preferred_spec_rots[: self.seconde_specialty_slots])
                self.student_spec_rots[sid] = chosen | locked_spec_rots.get(sid, set())
            else:
                blocked = locked_form_rots.get(sid, set())
                selected = list(locked_spec_rots.get(sid, set()))
                for r in (*preferred_spec_rots, *self.all_rotations):
                    if len(selected) >= self.seconde_specialty_slots:
                        break
                    if r not in blocked and r not in selected:
                        selected.append(r)
                self.student_spec_rots[sid] = set(selected)

    def _apply_locked_assignments(self) -> None:
        for lock in self.locked_assignments:
            if lock.student_id not in self.assignments or not (1 <= lock.rotation <= self.rotations_count):
                continue
            spec_rots = self.student_spec_rots.get(lock.student_id, set())
            if lock.assignment_type == "FORMATION" and lock.rotation in spec_rots:
                continue
            self.assignments[lock.student_id][lock.rotation] = lock
            if lock.formation_id and lock.formation_id in self.occupancy:
                self.occupancy[lock.formation_id][lock.rotation] += 1

    def _compute_tensions(self) -> Dict[int, float]:
        scores: Dict[int, float] = {fid: 0.0 for fid in self.formations}
        for s in self.students.values():
            for fid, rank in (*s.wishes, *s.specialty_wishes):
                if fid in scores:
                    scores[fid] += max(1.0, 7.0 - rank)
        tensions: Dict[int, float] = {}
        for fid, f in self.formations.items():
            active_cnt = len([r for r in f.active_rotations if 1 <= r <= self.rotations_count]) or 1
            tensions[fid] = scores[fid] / max(1.0, float(f.capacity_per_rotation * active_cnt))
        return tensions

    def _solve_bucket(
        self,
        formations_subset: Dict[int, FormationInput],
        wishes_getter: Callable[[StudentInput], List[Tuple[int, int]]],
        allowed_rots_getter: Callable[[int], List[int]],
        target_count_getter: Callable[[int], int],
        assignment_type: str,
        tensions: Dict[int, float],
        max_swap_rank: int,
    ) -> None:
        if not formations_subset:
            return

        def assigned_in_bucket(sid: int) -> int:
            return sum(1 for a in self.assignments[sid].values() if a.assignment_type == assignment_type)

        # 1. Allocation gloutonne par rang de vœu et ratio de tension décroissant
        for rank in range(1, 10):
            wishes_at_rank: List[Tuple[int, int, float]] = []
            for sid, s in self.students.items():
                if assigned_in_bucket(sid) < target_count_getter(sid):
                    for fid, rk in wishes_getter(s):
                        if rk == rank and fid in formations_subset:
                            wishes_at_rank.append((sid, fid, tensions.get(fid, 0.0)))

            wishes_at_rank.sort(key=lambda item: item[2], reverse=True)
            for sid, fid, _ in wishes_at_rank:
                s = self.students[sid]
                f = formations_subset[fid]
                if assigned_in_bucket(sid) >= target_count_getter(sid) or s.level.upper() not in f.target_levels:
                    continue
                if any(a.formation_id == fid for a in self.assignments[sid].values()):
                    continue

                best_rot: Optional[int] = None
                max_left = -1
                for rot in allowed_rots_getter(sid):
                    if rot in self.assignments[sid] or rot not in f.active_rotations:
                        continue
                    left = f.capacity_per_rotation - self.occupancy[fid][rot]
                    if left > 0 and left > max_left:
                        max_left = left
                        best_rot = rot

                if best_rot is not None:
                    self.assignments[sid][best_rot] = SolvedAssignment(
                        student_id=sid, rotation=best_rot, assignment_type=assignment_type,
                        formation_id=fid, wish_rank_obtained=rank,
                    )
                    self.occupancy[fid][best_rot] += 1

        # 2. Optimisation par échanges croisés (2-opt swaps)
        for sid, s in self.students.items():
            if assigned_in_bucket(sid) >= target_count_getter(sid):
                continue
            allowed_rots = allowed_rots_getter(sid)
            for fid, rank in wishes_getter(s):
                if rank > max_swap_rank:
                    break
                f = formations_subset.get(fid)
                if not f or s.level.upper() not in f.target_levels:
                    continue
                if any(a.formation_id == fid for a in self.assignments[sid].values()):
                    continue

                avail_rots = [
                    r for r in allowed_rots
                    if r in f.active_rotations and self.occupancy[fid][r] < f.capacity_per_rotation
                ]
                free_rots = [r for r in allowed_rots if r not in self.assignments[sid]]

                for r_avail in avail_rots:
                    curr = self.assignments[sid].get(r_avail)
                    if not curr or curr.is_locked or curr.assignment_type != assignment_type or not curr.formation_id:
                        continue
                    g_id = curr.formation_id
                    g = formations_subset.get(g_id)
                    if not g:
                        continue
                    for r_free in free_rots:
                        if r_free in g.active_rotations and self.occupancy[g_id][r_free] < g.capacity_per_rotation:
                            self.occupancy[g_id][r_avail] -= 1
                            self.occupancy[g_id][r_free] += 1
                            self.assignments[sid][r_free] = SolvedAssignment(
                                student_id=sid, rotation=r_free, assignment_type=assignment_type,
                                formation_id=g_id, wish_rank_obtained=curr.wish_rank_obtained,
                            )
                            self.assignments[sid][r_avail] = SolvedAssignment(
                                student_id=sid, rotation=r_avail, assignment_type=assignment_type,
                                formation_id=fid, wish_rank_obtained=rank,
                            )
                            self.occupancy[fid][r_avail] += 1
                            break
                    if any(a.formation_id == fid for a in self.assignments[sid].values()):
                        break

        # 3. Complétion optionnelle des créneaux vacants
        if not self.auto_fill_missing:
            return
        sorted_forms = sorted(formations_subset.values(), key=lambda f: sum(self.occupancy[f.id].values()))
        for sid, s in self.students.items():
            target_cnt = target_count_getter(sid)
            for rot in allowed_rots_getter(sid):
                if rot in self.assignments[sid] or assigned_in_bucket(sid) >= target_cnt:
                    continue
                for f in sorted_forms:
                    if s.level.upper() not in f.target_levels or rot not in f.active_rotations:
                        continue
                    if any(a.formation_id == f.id for a in self.assignments[sid].values()):
                        continue
                    if self.occupancy[f.id][rot] < f.capacity_per_rotation:
                        self.assignments[sid][rot] = SolvedAssignment(
                            student_id=sid, rotation=rot, assignment_type=assignment_type,
                            formation_id=f.id, wish_rank_obtained=None,
                        )
                        self.occupancy[f.id][rot] += 1
                        break

    def _finalize_specialty_slots(self) -> None:
        for sid in self.students:
            for rot in sorted(self.student_spec_rots.get(sid, set())):
                if rot in self.assignments[sid]:
                    continue
                if not self.has_specialty_catalog or self.auto_fill_missing:
                    self.assignments[sid][rot] = SolvedAssignment(
                        student_id=sid, rotation=rot, assignment_type="SPECIALTY",
                        formation_id=None, wish_rank_obtained=None,
                    )
