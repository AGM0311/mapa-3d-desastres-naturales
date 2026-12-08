#!/bin/bash
cd "$(dirname "$0")" || exit 1

if ! command -v python3 >/dev/null 2>&1; then
  echo "No se encontro Python 3. Instalalo desde https://www.python.org/downloads/"
  read -n 1 -s -r -p "Presiona una tecla para cerrar..."
  exit 1
fi

python3 servir.py
