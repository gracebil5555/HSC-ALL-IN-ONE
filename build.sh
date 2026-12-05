#!/usr/bin/env bash
# Script de build Render : uniquement dépendances et fichiers statiques (aucun accès DB)
set -o errexit

echo "=== [1/2] Installation des dépendances ==="
pip install --upgrade pip
pip install -r requirements.txt

echo "=== [2/2] Collecte des fichiers statiques ==="
python manage.py collectstatic --no-input

echo "=== Build terminé avec succès ==="
