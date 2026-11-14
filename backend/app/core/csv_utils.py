# 1. Responsabilité : Décodage souple des CSV (encodages, délimiteurs, en-têtes normalisés, niveaux) et journalisation
# 2. Dépendances clés : csv, io, logging, re, unicodedata, dataclasses
# 3. Mots-clés métier : csv_parser, delimiter_detection, header_normalization, excel_cp1252, level_normalization, logging

import csv
import io
import logging
import re
import unicodedata
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

logger = logging.getLogger("forum_metiers.csv")

CANONICAL_LEVELS = ("2NDE", "1ERE", "TERM")
NOM_ALIASES = ("nom", "last_name", "lastname", "nom_de_famille", "nom_eleve", "nom_de_l_eleve", "patronyme", "family_name")
PRENOM_ALIASES = ("prenom", "first_name", "firstname", "prenom_eleve", "prenom_de_l_eleve", "given_name")
FULLNAME_ALIASES = ("eleve", "nom_prenom", "nom_et_prenom", "identite")
CLASSE_ALIASES = ("classe", "class_name", "classname", "class", "division", "classe_eleve", "libelle_classe", "groupe")
NIVEAU_ALIASES = ("niveau", "level", "lvl", "mef", "niveau_scolaire", "cycle")
EMAIL_ALIASES = ("email", "e_mail", "mail", "courriel", "adresse_mail", "adresse_email", "email_eleve")
SPEC_ALIASES = ("specialites", "specialite", "specialty_rotations", "rotations_specialites", "rotations_specialite")


@dataclass
class ParsedCSV:
    headers: List[str]
    rows: List[Tuple[int, Dict[str, str]]]
    delimiter: str


def decode_csv_bytes(raw: bytes) -> Tuple[str, str]:
    """Décode un fichier CSV issu d'Excel/ENT (UTF-8 BOM, UTF-8, Windows-1252 ou Latin-1)."""
    if not raw:
        return "", "empty"
    for encoding in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            text = raw.decode(encoding, errors="strict")
            text = text.replace("\ufeff", "").replace("\r\n", "\n").replace("\r", "\n")
            return text, encoding
        except UnicodeDecodeError:
            continue
    text = raw.decode("utf-8-sig", errors="replace").replace("\ufeff", "").replace("\r\n", "\n").replace("\r", "\n")
    return text, "utf-8-replace"


def normalize_header(raw: str) -> str:
    """Normalise un nom de colonne (minuscules, sans accents/BOM, ligatures œ/æ, séparateurs -> '_')."""
    cleaned = (raw or "").replace("\ufeff", "").replace("œ", "oe").replace("Œ", "oe").replace("æ", "ae").replace("Æ", "ae")
    nfkd = unicodedata.normalize("NFKD", cleaned)
    ascii_only = "".join(ch for ch in nfkd if not unicodedata.combining(ch))
    lowered = ascii_only.strip().strip('"').strip("'").lower()
    collapsed = re.sub(r"[^a-z0-9]+", "_", lowered).strip("_")
    return collapsed


def _normalize_text_token(raw: str) -> str:
    cleaned = (raw or "").replace("œ", "oe").replace("Œ", "oe").replace("æ", "ae").replace("Æ", "ae")
    nfkd = unicodedata.normalize("NFKD", cleaned)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch)).strip().upper()


def classify_level(raw_text: str) -> Optional[str]:
    """Identifie un niveau lycée canonique (2NDE, 1ERE, TERM) depuis un libellé libre."""
    token = _normalize_text_token(raw_text)
    if not token:
        return None
    if any(k in token for k in ("TERM", "TLE")) or re.match(r"^T(\b|[0-9GS]|ER|ST)", token):
        return "TERM"
    if any(k in token for k in ("1ER", "PREM")) or re.match(r"^1(\b|[0-9EGRS]|RE|ST)", token):
        return "1ERE"
    if any(k in token for k in ("2ND", "2DE", "SEC")) or re.match(r"^2(\b|[0-9DNG]|ND|DE)", token):
        return "2NDE"
    return None


def split_full_name(full_name: str) -> Tuple[str, str]:
    """Sépare un champ combiné 'NOM Prénom' / 'Prénom NOM' en (nom, prenom)."""
    parts = [p for p in (full_name or "").strip().split() if p]
    if len(parts) < 2:
        return "", ""
    upper_parts = [p for p in parts if p.isupper() and any(ch.isalpha() for ch in p)]
    mixed_parts = [p for p in parts if not (p.isupper() and any(ch.isalpha() for ch in p))]
    if upper_parts and mixed_parts:
        return " ".join(upper_parts), " ".join(mixed_parts)
    return parts[0], " ".join(parts[1:])


def normalize_student_level(raw_level: str, class_name: str = "") -> str:
    """Normalise le niveau d'un élève ou le déduit proprement du nom de classe."""
    return classify_level(raw_level) or classify_level(class_name) or "TERM"


def normalize_formation_levels(raw_levels: Optional[str], is_specialty: bool = False) -> str:
    """Normalise une liste de niveaux cibles pour une formation."""
    tokens = re.split(r"[,;/|\s]+", raw_levels or "")
    found = {lvl for t in tokens if (lvl := classify_level(t)) is not None}
    if is_specialty:
        return "2NDE"
    ordered = [lvl for lvl in CANONICAL_LEVELS if lvl in found]
    return ",".join(ordered) if ordered else "2NDE,1ERE,TERM"


def _detect_delimiter(lines: List[str]) -> Tuple[str, int]:
    """Détecte le délimiteur CSV et l'index de la ligne d'en-tête (gère `sep=;` Excel)."""
    idx = 0
    while idx < len(lines) and not lines[idx].strip():
        idx += 1
    if idx >= len(lines):
        return ",", idx

    first = lines[idx].strip().strip('"').strip("'")
    if first.lower().startswith("sep=") and len(first) <= 6 and first[4:]:
        delim = first[4]
        idx += 1
        while idx < len(lines) and not lines[idx].strip():
            idx += 1
        return delim, idx

    header_line = lines[idx]
    candidates = (";", ",", "\t", "|")
    col_counts: Dict[str, int] = {}
    for cand in candidates:
        try:
            row = next(csv.reader([header_line], delimiter=cand), [])
            col_counts[cand] = len(row)
        except csv.Error:
            col_counts[cand] = 1

    best_delim = max(candidates, key=lambda c: col_counts[c])
    if col_counts[best_delim] > 1:
        return best_delim, idx

    sample = "\n".join(l for l in lines[idx : idx + 15] if l.strip())
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=";,\t|")
        return dialect.delimiter, idx
    except csv.Error:
        return (";" if ";" in header_line else ","), idx


def parse_normalized_csv(file_content: str) -> ParsedCSV:
    """Parse un contenu CSV souple en normalisant en-têtes, lignes vides et séparateurs."""
    clean_text = (file_content or "").replace("\ufeff", "").replace("\r\n", "\n").replace("\r", "\n")
    lines = clean_text.split("\n")
    delimiter, header_idx = _detect_delimiter(lines)
    if header_idx >= len(lines):
        return ParsedCSV(headers=[], rows=[], delimiter=delimiter)

    body = "\n".join(lines[header_idx:])
    reader = csv.DictReader(io.StringIO(body), delimiter=delimiter, restval="")
    if not reader.fieldnames:
        return ParsedCSV(headers=[], rows=[], delimiter=delimiter)

    norm_headers = [normalize_header(h) for h in reader.fieldnames if h is not None and normalize_header(h)]
    rows: List[Tuple[int, Dict[str, str]]] = []
    for offset, raw_row in enumerate(reader, start=1):
        norm_row: Dict[str, str] = {}
        for k, v in raw_row.items():
            if k is None:
                continue
            hk = normalize_header(k)
            if not hk:
                continue
            val = (v or "").strip()
            if hk not in norm_row or (not norm_row[hk] and val):
                norm_row[hk] = val
        if any(norm_row.values()):
            rows.append((header_idx + 1 + offset, norm_row))

    return ParsedCSV(headers=norm_headers, rows=rows, delimiter=delimiter)


def pick_field(row: Dict[str, str], *aliases: str) -> str:
    """Retourne la première valeur non vide correspondant aux alias normalisés."""
    for alias in aliases:
        val = row.get(alias, "")
        if val:
            return val
    return ""


def has_student_required_headers(headers: List[str]) -> bool:
    """Vérifie la présence des colonnes minimales d'identification élève."""
    hset = set(headers)
    has_name = (bool(hset & set(NOM_ALIASES)) and bool(hset & set(PRENOM_ALIASES))) or bool(hset & set(FULLNAME_ALIASES))
    return has_name and bool(hset & set(CLASSE_ALIASES))


def extract_student_fields(row: Dict[str, str]) -> Tuple[str, str, str, str, str, str]:
    """Extrait (nom, prenom, classe, raw_niveau, email, spec_override) depuis une ligne CSV normalisée."""
    fname = pick_field(row, *PRENOM_ALIASES)
    lname = pick_field(row, *NOM_ALIASES)
    if not fname or not lname:
        full = pick_field(row, *FULLNAME_ALIASES)
        if full:
            sl, sf = split_full_name(full)
            lname = lname or sl
            fname = fname or sf
    cname = pick_field(row, *CLASSE_ALIASES)
    raw_lvl = pick_field(row, *NIVEAU_ALIASES)
    email = pick_field(row, *EMAIL_ALIASES)
    spec_override = pick_field(row, *SPEC_ALIASES)
    return lname, fname, cname, raw_lvl, email, spec_override


def log_csv_import_summary(
    kind: str,
    filename: Optional[str],
    size_bytes: int,
    encoding: str,
    parsed: ParsedCSV,
    imported: int,
    updated: int,
    errors: List[str],
) -> None:
    """Journalise côté serveur le résultat structuré d'un import CSV (sans PII nominatives)."""
    safe_name = re.sub(r"[\r\n\t]+", " ", (filename or "upload.csv")).strip()[:120]
    sample_errors = errors[:5]
    if errors or (imported == 0 and updated == 0):
        logger.warning(
            "CSV import [%s] file=%r bytes=%d encoding=%s sep=%r headers=%s rows=%d imported=%d updated=%d errors=%d sample=%s",
            kind, safe_name, size_bytes, encoding, parsed.delimiter,
            parsed.headers[:20], len(parsed.rows), imported, updated, len(errors), sample_errors,
        )
    else:
        logger.info(
            "CSV import [%s] file=%r bytes=%d encoding=%s sep=%r headers=%s rows=%d imported=%d updated=%d errors=0",
            kind, safe_name, size_bytes, encoding, parsed.delimiter,
            parsed.headers[:20], len(parsed.rows), imported, updated,
        )
