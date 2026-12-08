"""Genera data/events_aggregated.json desde el CSV integrado de EM-DAT.

El CSV de entrada es el que produce el proyecto de preprocesamiento
(`emdat_natural_integrado.csv`). La aplicación ya incluye el JSON resultante;
este script sirve para regenerarlo o auditarlo.

El JSON se escribe indentado, sin escapes Unicode y ordenado por ISO, año y
tipo, para que pueda revisarse directamente en un editor de texto.

Uso:
    python scripts/preparar_eventos_web.py
    python scripts/preparar_eventos_web.py --entrada RUTA --salida RUTA

Requiere pandas. El servidor de la aplicación, en cambio, solo usa la
biblioteca estándar de Python.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import pandas as pd

RAIZ = Path(__file__).resolve().parents[1]
ENTRADA_POR_DEFECTO = (
    RAIZ.parents[1]
    / "Proyecto_Desastres_Naturales"
    / "data"
    / "processed"
    / "emdat_natural_integrado.csv"
)
SALIDA_POR_DEFECTO = RAIZ / "data" / "events_aggregated.json"

# Nombres que usa la interfaz para los tipos de EM-DAT.
TIPOS = {
    "Animal incident": "Incidente con animales",
    "Drought": "Sequía",
    "Earthquake": "Terremoto",
    "Epidemic": "Epidemia",
    "Extreme temperature": "Temperatura extrema",
    "Flood": "Inundación",
    "Glacial lake outburst flood": "Inundación por desborde glaciar",
    "Impact": "Impacto",
    "Infestation": "Infestación",
    "Mass movement (dry)": "Movimiento en masa (seco)",
    "Mass movement (wet)": "Movimiento en masa (húmedo)",
    "Storm": "Tormenta",
    "Volcanic activity": "Actividad volcánica",
    "Wildfire": "Incendio forestal",
}


def generar(entrada: Path) -> pd.DataFrame:
    datos = pd.read_csv(entrada, low_memory=False)
    datos = datos[
        (datos["Start Year"] >= 2000) & (datos["Start Year"] <= 2025)
    ].copy()

    datos["tipo_es"] = datos["Disaster Type"].map(TIPOS)
    sin_traduccion = sorted(datos.loc[datos["tipo_es"].isna(), "Disaster Type"].unique())
    if sin_traduccion:
        raise SystemExit(f"Tipos sin traducción: {sin_traduccion}")

    agrupado = (
        datos.groupby(["ISO", "Start Year", "tipo_es"], dropna=False)
        .agg(
            events=("DisNo.", "size"),
            deaths=("Total Deaths", "sum"),
            affected=("Total Affected", "sum"),
            damageK=("dano_total_miles_usd", "sum"),
            reportedDeaths=("Total Deaths", "count"),
            reportedAffected=("Total Affected", "count"),
            reportedDamage=("dano_total_miles_usd", "count"),
        )
        .reset_index()
        .rename(columns={"ISO": "iso", "Start Year": "year", "tipo_es": "type"})
    )

    for columna in ["year", "events", "deaths", "affected",
                    "reportedDeaths", "reportedAffected", "reportedDamage"]:
        agrupado[columna] = agrupado[columna].astype(int)

    return agrupado[
        [
            "iso", "year", "type", "events", "deaths", "affected", "damageK",
            "reportedDeaths", "reportedAffected", "reportedDamage",
        ]
    ]


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    analizador = argparse.ArgumentParser(
        description="Genera events_aggregated.json para la aplicación ATLAS."
    )
    analizador.add_argument(
        "--entrada",
        type=Path,
        default=ENTRADA_POR_DEFECTO,
        help="CSV integrado de EM-DAT (por defecto, el del proyecto de análisis).",
    )
    analizador.add_argument(
        "--salida",
        type=Path,
        default=SALIDA_POR_DEFECTO,
        help="Ruta del JSON de salida.",
    )
    args = analizador.parse_args()

    if not args.entrada.exists():
        print(f"No existe el CSV de entrada: {args.entrada}", file=sys.stderr)
        print("Indícalo con --entrada RUTA.", file=sys.stderr)
        return 1

    tabla = generar(args.entrada)
    registros = tabla.to_dict("records")

    # Convierte 190000.0 en 190000 para que el JSON sea más legible.
    for fila in registros:
        for clave, valor in fila.items():
            if isinstance(valor, float) and valor.is_integer():
                fila[clave] = int(valor)

    # El orden por país, año y tipo agrupa los registros de cada país y
    # facilita la lectura del archivo en un editor de texto.
    registros.sort(key=lambda fila: (fila["iso"], fila["year"], fila["type"]))

    args.salida.parent.mkdir(parents=True, exist_ok=True)
    args.salida.write_text(
        json.dumps(registros, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(f"Archivo generado: {args.salida}")
    print(f"  filas:    {len(registros)}")
    print(f"  eventos:  {int(tabla['events'].sum())}")
    print(f"  países:   {tabla['iso'].nunique()}")
    print(f"  tipos:    {tabla['type'].nunique()}")
    print("  orden:    ISO, año y tipo")
    return 0


if __name__ == "__main__":
    sys.exit(main())
