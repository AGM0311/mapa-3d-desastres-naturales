"""Prepara la capa de sismos globales USGS (magnitud >= 6, 2000-2025).

Fuente: USGS FDSN Event Service (dominio público, sin clave).
    https://earthquake.usgs.gov/fdsnws/event/1/query

La consulta original se guardó como GeoJSON y este script la reduce a un
JSON compacto que consume la aplicación: un registro por sismo con latitud,
longitud, magnitud, año, lugar y hora. No se inventan ni se estiman datos;
solo se reordenan y se recortan los campos que usa la interfaz.

Uso:
    python scripts/preparar_sismos_globales.py --entrada usgs_global_raw.geojson

Por defecto lee ``fuentes/usgs_global_raw.geojson`` y escribe
``data/usgs_global.json``. Usa solo la biblioteca estándar.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]

MAGNITUD_MINIMA = 6.0
ANIO_MIN = 2000
ANIO_MAX = 2025


def preparar(entrada: Path, salida: Path) -> dict:
    datos = json.loads(entrada.read_text(encoding="utf-8"))
    features = datos.get("features", [])

    registros = []
    for feature in features:
        props = feature.get("properties", {})
        geom = feature.get("geometry", {})
        coords = geom.get("coordinates") or [None, None]
        mag = props.get("mag")
        if mag is None or mag < MAGNITUD_MINIMA:
            continue

        tiempo_ms = props.get("time")
        # time viene en milisegundos desde la época; se convierte a año UTC.
        anio = None
        if tiempo_ms:
            import datetime

            anio = datetime.datetime.fromtimestamp(
                tiempo_ms / 1000, tz=datetime.timezone.utc
            ).year

        if anio is None or anio < ANIO_MIN or anio > ANIO_MAX:
            continue

        registros.append(
            {
                "lat": round(float(coords[1]), 4),
                "lon": round(float(coords[0]), 4),
                "mag": round(float(mag), 2),
                "anio": anio,
                "place": props.get("place", "Sin lugar"),
                "time": tiempo_ms,
                "tsunami": int(props.get("tsunami") or 0),
            }
        )

    # Ordena del más antiguo al más reciente.
    registros.sort(key=lambda r: (r["anio"], r["time"] or 0))

    salida.write_text(
        json.dumps({"sismos": registros}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return {"sismos": len(registros)}


def main() -> None:
    analizador = argparse.ArgumentParser(
        description="Reduce el GeoJSON de sismos globales USGS a la capa de la app."
    )
    analizador.add_argument(
        "--entrada",
        type=Path,
        default=RAIZ / "fuentes" / "usgs_global_raw.geojson",
        help="GeoJSON fuente de USGS.",
    )
    analizador.add_argument(
        "--salida",
        type=Path,
        default=RAIZ / "data" / "usgs_global.json",
        help="JSON compacto de salida.",
    )
    args = analizador.parse_args()

    if not args.entrada.exists():
        raise SystemExit(f"No se encontró el GeoJSON fuente: {args.entrada}")

    resultado = preparar(args.entrada, args.salida)
    print(f"usgs_global.json: {resultado['sismos']} sismos (M >= {MAGNITUD_MINIMA:g}, {ANIO_MIN}-{ANIO_MAX}).")


if __name__ == "__main__":
    main()
