# 1. Responsabilité : Initialisation SQLAlchemy, migrations idempotentes et dépendance de session
# 2. Dépendances clés : sqlalchemy, app.core.config, typing
# 3. Mots-clés métier : database, engine, session, orm, sqlite, schema_migration, dependency_injection

import os
from typing import Generator
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from backend.app.core.config import get_settings

settings = get_settings()

if settings.database_url.startswith("sqlite:///"):
    sqlite_path = settings.database_url.replace("sqlite:///", "", 1)
    dir_name = os.path.dirname(sqlite_path)
    if dir_name:
        os.makedirs(dir_name, exist_ok=True)

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}

engine = create_engine(
    settings.database_url,
    connect_args=connect_args,
    echo=False
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

_EVENT_CONFIG_EXTRA_COLUMNS: tuple[tuple[str, str], ...] = (
    ("school_name", "VARCHAR(200) NOT NULL DEFAULT 'Lycée Général et Technologique'"),
    ("school_subtitle", "VARCHAR(200) NOT NULL DEFAULT 'Forum de l''Orientation'"),
    ("school_logo_url", "TEXT NOT NULL DEFAULT ''"),
    ("school_website_url", "VARCHAR(300) NOT NULL DEFAULT ''"),
    ("ent_name", "VARCHAR(100) NOT NULL DEFAULT 'Pronote / ÉcoleDirecte'"),
    ("home_access_instructions", "TEXT NOT NULL DEFAULT ''"),
    ("qr_coupon_instructions", "TEXT NOT NULL DEFAULT ''"),
    ("theme_primary_color", "VARCHAR(20) NOT NULL DEFAULT '#272154'"),
    ("theme_secondary_color", "VARCHAR(20) NOT NULL DEFAULT '#312783'"),
    ("theme_accent_color", "VARCHAR(20) NOT NULL DEFAULT '#EB5E57'"),
    ("rotations_count", "INTEGER NOT NULL DEFAULT 4"),
    ("seconde_specialty_slots", "INTEGER NOT NULL DEFAULT 2"),
    ("r5_start", "VARCHAR(5) NOT NULL DEFAULT '13:30'"),
    ("r5_end", "VARCHAR(5) NOT NULL DEFAULT '14:20'"),
    ("r6_start", "VARCHAR(5) NOT NULL DEFAULT '14:30'"),
    ("r6_end", "VARCHAR(5) NOT NULL DEFAULT '15:20'"),
)

_FORMATIONS_EXTRA_COLUMNS: tuple[tuple[str, str], ...] = (
    ("is_specialty", "BOOLEAN NOT NULL DEFAULT 0"),
)


def _add_missing_columns(target_engine: Engine, table_name: str, extra_cols: tuple[tuple[str, str], ...]) -> None:
    inspector = inspect(target_engine)
    if table_name not in inspector.get_table_names():
        return
    existing_cols = {col["name"] for col in inspector.get_columns(table_name)}
    missing = [(c, ddl) for c, ddl in extra_cols if c not in existing_cols]
    if not missing:
        return
    with target_engine.begin() as conn:
        for col_name, ddl in missing:
            conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {ddl}"))


def _migrate_wishes_table_if_needed(target_engine: Engine) -> None:
    """Met à niveau la table wishes pour supporter wish_type et l'unicité (student_id, wish_type, rank)."""
    inspector = inspect(target_engine)
    if "wishes" not in inspector.get_table_names():
        return

    existing_cols = {col["name"] for col in inspector.get_columns("wishes")}
    uniques = inspector.get_unique_constraints("wishes")
    indexes = inspector.get_indexes("wishes")
    has_legacy_rank_unique = any(
        set(u.get("column_names") or []) == {"student_id", "rank"} for u in uniques
    ) or any(
        idx.get("unique") and set(idx.get("column_names") or []) == {"student_id", "rank"}
        for idx in indexes
    )

    if "wish_type" in existing_cols and not has_legacy_rank_unique:
        return

    with target_engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE wishes_migrated (
                    id INTEGER PRIMARY KEY,
                    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
                    formation_id INTEGER NOT NULL REFERENCES formations(id) ON DELETE CASCADE,
                    wish_type VARCHAR(20) NOT NULL DEFAULT 'FORMATION',
                    rank INTEGER NOT NULL,
                    CONSTRAINT uq_student_wish_type_rank UNIQUE (student_id, wish_type, rank),
                    CONSTRAINT uq_student_wish_formation UNIQUE (student_id, formation_id)
                )
                """
            )
        )
        wish_type_expr = "COALESCE(wish_type, 'FORMATION')" if "wish_type" in existing_cols else "'FORMATION'"
        conn.execute(
            text(
                f"INSERT INTO wishes_migrated (id, student_id, formation_id, wish_type, rank) "
                f"SELECT id, student_id, formation_id, {wish_type_expr}, rank FROM wishes"
            )
        )
        conn.execute(text("DROP TABLE wishes"))
        conn.execute(text("ALTER TABLE wishes_migrated RENAME TO wishes"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_wishes_id ON wishes (id)"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_wishes_student_id ON wishes (student_id)"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_wishes_formation_id ON wishes (formation_id)"))


def ensure_schema_migrations(target_engine: Engine = engine) -> None:
    """Ajoute de manière idempotente les évolutions de schéma sur une base SQLite existante."""
    _add_missing_columns(target_engine, "event_config", _EVENT_CONFIG_EXTRA_COLUMNS)
    _add_missing_columns(target_engine, "formations", _FORMATIONS_EXTRA_COLUMNS)
    _migrate_wishes_table_if_needed(target_engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
