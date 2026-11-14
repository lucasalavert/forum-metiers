# Jeu de Données de Démonstration / Full Demo Dataset (`demo/`)

Ce dossier contient un jeu de données réaliste complet permettant de tester l'ensemble de la plateforme (**catalogue des ateliers, spécialités de Seconde sur `R1+R2`, portail élève, algorithme de répartition `SolverEngine`, heatmaps ECharts, arbitrage manuel et feuilles d'émargement**) en moins de 30 secondes depuis l'interface d'administration, sans aucune ligne de commande.

---

## 📦 Contenu du dossier `demo/`

| Fichier | Contenu | Détails |
| :--- | :--- | :--- |
| [`formations.csv`](./formations.csv) | **48 formations** (`40` ateliers `FOR-01`–`FOR-40` + **`8` spécialités de 2nde `SPE-01`–`SPE-08`**) | Ateliers sur `R1..R4` (capacités `12`–`32`), et 8 spécialités de 1ère (`Maths`, `Physique-Chimie`, `SVT`, `SES`, `HGGSP`, `NSI`, `LLCE`, `HLP`) réservées aux `2NDE` sur les **2 premiers créneaux `1,2` uniquement** (`is_specialty=true`). |
| [`students.csv`](./students.csv) | **450 élèves** répartis dans **15 classes** | 5 classes de Seconde (`2nde 1` à `2nde 5`, toutes configurées par défaut sur les premiers créneaux `1,2`), 5 de Première (`1ère 1` à `1ère 5`), 5 de Terminale (`Term 1` à `Term 5`). |
| [`wishes.csv`](./wishes.csv) | **3 000 vœux classés** (100 % des élèves) | Pour chaque élève de `2NDE` : 4 vœux de Spécialités (`spec_1`–`spec_4`) + 4 vœux d'ateliers Métiers (`wish_1`–`wish_4`). Pour chaque élève de `1ERE` et `TERM` : 6 vœux d'ateliers (`wish_1`–`wish_6`). |

---

## 🚀 Procédure d'importation en 3 clics (Interface Admin)

1. Connectez-vous à l'espace d'administration (`/admin/login`).
2. **Étape 1 — Importer les 48 formations & spécialités 2nde** :
   - Ouvrez **Formations & Quotas (`/admin/formations`)**.
   - Cliquez sur **« Importer CSV »** et sélectionnez [`demo/formations.csv`](./formations.csv).
3. **Étape 2 — Importer les 450 élèves et leurs 15 classes** :
   - Ouvrez **Élèves & Liens (`/admin/students`)**.
   - Cliquez sur **« Importer élèves »** et sélectionnez [`demo/students.csv`](./students.csv).
4. **Étape 3 — Importer les 3 000 vœux (ateliers + spécialités)** :
   - Toujours dans **Élèves & Liens (`/admin/students`)**, cliquez sur **« Importer vœux »** et sélectionnez [`demo/wishes.csv`](./wishes.csv).
5. **Étape 4 — Lancer le solveur de répartition** :
   - Ouvrez **Analyse & Arbitrage (`/admin/arbitrage`)** et cliquez sur **« Lancer la répartition »**.
   - Consultez ensuite les taux de satisfaction, la heatmap d'occupation et les feuilles d'émargement dans **Plannings & Résultats (`/admin/results`)**.
