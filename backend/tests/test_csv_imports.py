# 1. Responsabilité : Tests de souplesse et journalisation des imports CSV (séparateurs, encodages Excel, alias, niveaux)
# 2. Dépendances clés : pytest, logging, fastapi.testclient
# 3. Mots-clés métier : csv_import, excel_cp1252, semicolon_delimiter, headers_aliases, level_inference, logging

import logging


def test_students_csv_semicolon_bom_no_email_and_trailing_empty_rows(client, admin_headers, caplog):
    csv_text = (
        '\ufeff"nom";"prenom";"classe";"niveau";"email"\r\n'
        '"DUPONT";"Jean";"1ère 2";"";""\r\n'
        '"MARTIN";"Léa";"Term 2";"";""\r\n'
        '"DURAND";"Chloé";"2nde 3";"Seconde";""\r\n'
        '"";"";"";"";""\r\n'
    )
    with caplog.at_level(logging.INFO, logger="forum_metiers.csv"):
        resp = client.post(
            "/api/v1/students/import-csv",
            files={"file": ("modele_eleves.csv", csv_text.encode("utf-8-sig"), "text/csv")},
            headers=admin_headers,
        )
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert body["imported_count"] == 3
    assert body["updated_count"] == 0
    assert body["errors"] == []

    # Vérifier la détection des niveaux ("Term 2" -> TERM, "1ère 2" -> 1ERE, "Seconde" -> 2NDE)
    students = client.get("/api/v1/students?size=100", headers=admin_headers).json()["items"]
    by_name = {s["last_name"]: s for s in students}
    assert by_name["DUPONT"]["level"] == "1ERE"
    assert by_name["MARTIN"]["level"] == "TERM"
    assert by_name["DURAND"]["level"] == "2NDE"
    assert by_name["DUPONT"]["email"] is None

    # Vérifier la trace serveur sans PII nominative
    assert any("CSV import [students]" in rec.message and "sep=';'" in rec.message for rec in caplog.records)
    assert all("DUPONT" not in rec.message for rec in caplog.records)

    # Ré-import du même élève : mise à jour propre sans doublon et conservation du token
    orig_token = by_name["DUPONT"]["token"]
    resp2 = client.post(
        "/api/v1/students/import-csv",
        files={"file": ("modele_eleves.csv", csv_text.encode("utf-8-sig"), "text/csv")},
        headers=admin_headers,
    )
    assert resp2.status_code == 200
    b2 = resp2.json()
    assert b2["imported_count"] == 0
    assert b2["updated_count"] == 3
    after_students = client.get("/api/v1/students?size=100", headers=admin_headers).json()["items"]
    assert len(after_students) == 3
    assert {s["last_name"]: s for s in after_students}["DUPONT"]["token"] == orig_token


def test_students_csv_excel_cp1252_sep_directive_and_accented_headers(client, admin_headers):
    csv_text = (
        "sep=;\r\n"
        "Nom de famille;Prénom;Division;Niveau scolaire\r\n"
        "LEFÈVRE;Zoé;2nde 1;2nde\r\n"
        "GARCÍA;Noé;1ère G1;Première\r\n"
        "BERNARD;Lucas;Tle S2;Terminale\r\n"
    )
    raw_bytes = csv_text.encode("cp1252")
    resp = client.post(
        "/api/v1/students/import-csv",
        files={"file": ("export_scolarite.csv", raw_bytes, "text/csv")},
        headers=admin_headers,
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert body["imported_count"] == 3

    items = {s["last_name"]: s for s in client.get("/api/v1/students?size=100", headers=admin_headers).json()["items"]}
    assert items["LEFÈVRE"]["first_name"] == "Zoé"
    assert items["LEFÈVRE"]["level"] == "2NDE"
    assert items["GARCÍA"]["level"] == "1ERE"
    assert items["BERNARD"]["level"] == "TERM"


def test_students_csv_combined_fullname_column_and_missing_headers_error_logging(client, admin_headers, caplog):
    combined_csv = "Élève\tClasse\nMOREAU Camille\tTerm 4\nGabriel PETIT\t2nde 5\n"
    resp = client.post(
        "/api/v1/students/import-csv",
        files={"file": ("pronote.tsv", combined_csv.encode("utf-8"), "text/csv")},
        headers=admin_headers,
    )
    assert resp.status_code == 200
    assert resp.json()["imported_count"] == 2

    items = {s["last_name"]: s for s in client.get("/api/v1/students?size=100", headers=admin_headers).json()["items"]}
    assert items["MOREAU"]["first_name"] == "Camille"
    assert items["MOREAU"]["level"] == "TERM"
    assert items["PETIT"]["first_name"] == "Gabriel"
    assert items["PETIT"]["level"] == "2NDE"

    # En-têtes invalides -> message explicite + log WARNING
    bad_csv = "identifiant;code_ine\n12345;ABC\n"
    with caplog.at_level(logging.WARNING, logger="forum_metiers.csv"):
        bad_resp = client.post(
            "/api/v1/students/import-csv",
            files={"file": ("mauvais.csv", bad_csv.encode("utf-8"), "text/csv")},
            headers=admin_headers,
        )
    assert bad_resp.status_code == 200
    bad_body = bad_resp.json()
    assert bad_body["success"] is False
    assert bad_body["imported_count"] == 0
    assert "Colonnes obligatoires introuvables" in bad_body["errors"][0]
    assert any(rec.levelno == logging.WARNING and "CSV import [students]" in rec.message for rec in caplog.records)


def test_formations_and_wishes_csv_flexible_delimiters_and_ligatures(client, admin_headers):
    formations_csv = (
        'Code;Nom;Domaine;Intervenant;Salle;Niveaux;Capacité;Rotations;Spécialité;Description\n'
        'INF-01;"Informatique & IA";Sciences;Ingénieur;"Labo 1";"1ère, Terminale";24;"1;2;3;4";oui;"Découverte du code"\n'
    )
    f_resp = client.post(
        "/api/v1/formations/import-csv",
        files={"file": ("formations.csv", formations_csv.encode("cp1252"), "text/csv")},
        headers=admin_headers,
    )
    assert f_resp.status_code == 200
    assert f_resp.json()["success"] is True
    assert f_resp.json()["imported_count"] == 1

    # Import élève + vœux sans email avec en-tête 'Vœu 1' (ligature œ) et ';'
    st_csv = "Nom;Prénom;Classe\nROUSSEAU;Emma;2nde 1\n"
    assert client.post(
        "/api/v1/students/import-csv",
        files={"file": ("eleves.csv", st_csv.encode("utf-8"), "text/csv")},
        headers=admin_headers,
    ).json()["imported_count"] == 1

    wishes_csv = "Nom;Prénom;Classe;Vœu 1\nROUSSEAU;Emma;2nde 1;INF-01\n"
    w_resp = client.post(
        "/api/v1/students/import-wishes-csv",
        files={"file": ("voeux.csv", wishes_csv.encode("utf-8"), "text/csv")},
        headers=admin_headers,
    )
    assert w_resp.status_code == 200
    w_body = w_resp.json()
    assert w_body["success"] is True
    assert w_body["imported_count"] == 1
    assert w_body["updated_count"] == 1
