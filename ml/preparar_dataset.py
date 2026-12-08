"""Construye el dataset tabular para clasificación y predicción de desastres.

Lee ``data/events_aggregated.json`` (desastres EM-DAT agregados por país, año y
tipo) y ``data/summary.json`` (contexto regional) y produce
``ml/dataset_desastres.csv``: una fila por (país, año, tipo de desastre).

No inventa datos: todas las columnas provienen de los agregados ya publicados en
``data/``. Los valores faltantes se conservan como ``NaN`` (no se imputa cero).

Uso:
    python ml/preparar_dataset.py
"""
from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parents[1]

COLUMNAS = [
    "iso",
    "anio",
    "tipo",
    "eventos",
    "fallecimientos",
    "afectados",
    "danos_miles_usd",
    "region",
]


def construir() -> pd.DataFrame:
    eventos = json.loads((RAIZ / "data" / "events_aggregated.json").read_text(encoding="utf-8"))
    resumen = json.loads((RAIZ / "data" / "summary.json").read_text(encoding="utf-8"))
    region = {fila["ISO"]: fila.get("Region", "Desconocida") for fila in resumen}

    filas = []
    for fila in eventos:
        filas.append(
            {
                "iso": fila["iso"],
                "anio": fila["year"],
                "tipo": fila["type"],
                "eventos": fila["events"],
                "fallecimientos": fila["deaths"],
                "afectados": fila["affected"],
                "danos_miles_usd": fila["damageK"],
                "region": region.get(fila["iso"], "Desconocida"),
            }
        )

    df = pd.DataFrame(filas, columns=COLUMNAS)
    salida = RAIZ / "ml" / "dataset_desastres.csv"
    salida.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(salida, index=False)
    return df


if __name__ == "__main__":
    datos = construir()
    print(f"dataset_desastres.csv: {len(datos)} filas × {len(datos.columns)} columnas.")
    print(f"  tipos de desastre: {datos['tipo'].nunique()}")
    print(f"  regiones: {datos['region'].nunique()}")
    print(f"  años: {datos['anio'].min()}–{datos['anio'].max()}")
