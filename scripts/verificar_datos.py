"""Verifica la integridad de los datos que usa la aplicación ATLAS.

Uso:
    python scripts/verificar_datos.py

Comprueba conteos, años, tipos, cobertura geográfica y algunos totales
conocidos. No modifica archivos. Devuelve código 1 si algo no coincide.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

# En Windows la consola puede usar una codificación distinta de UTF-8.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

RAIZ = Path(__file__).resolve().parents[1]
DATOS = RAIZ / "data"

# Cifras de referencia del conjunto incluido en esta entrega.
ESPERADOS = {
    "summary_filas": 220,
    "eventos_filas": 6071,
    "eventos_total": 10745,
    "eventos_2026": 164,
    "paises_con_registros": 220,
    "tipos": 14,
    "geometrias": 242,
    "mexico_eventos": 168,
    "mexico_muertes": 2626,
    "mexico_afectados": 14860260,
    "palestina_eventos": 9,
    "terremoto_2010_2025": 409,
    "terremoto_2010_2025_paises": 66,
    "world_states": 4596,
    "mexico_states": 32,
    "mexico_municipios": 2478,
    "mexico_cenapred": 4077,
    "mexico_conafor": 78105,
    "mexico_declaratorias": 315,
    "mexico_sismos": 12057,
    "mexico_poblacion": 126014024,
    "usgs_global_sismos": 3874,
}

ALIAS = {"PSX": "PSE", "SDS": "SSD"}


def cargar(nombre: str):
    with (DATOS / nombre).open(encoding="utf-8") as archivo:
        return json.load(archivo)


def main() -> int:
    resumen = cargar("summary.json")
    eventos = cargar("events_aggregated.json")
    geografia = cargar("countries.geojson")
    estados_mundo = cargar("world_states.geojson")
    estados_mexico = cargar("mexico_states.geojson")
    municipios = cargar("mexico_municipalities.geojson")
    mexico_datos = cargar("mexico.json")
    usgs_global = cargar("usgs_global.json")

    errores: list[str] = []

    def comprobar(condicion: bool, mensaje: str) -> None:
        if not condicion:
            errores.append(mensaje)

    comprobar(isinstance(resumen, list), "summary.json no es una lista")
    comprobar(isinstance(eventos, list), "events_aggregated.json no es una lista")
    comprobar(
        geografia.get("type") == "FeatureCollection",
        "countries.geojson no es una FeatureCollection",
    )

    comprobar(
        len(resumen) == ESPERADOS["summary_filas"],
        f"summary.json: {len(resumen)} filas, se esperaban {ESPERADOS['summary_filas']}",
    )
    comprobar(
        len(eventos) == ESPERADOS["eventos_filas"],
        f"events_aggregated.json: {len(eventos)} filas, se esperaban {ESPERADOS['eventos_filas']}",
    )
    comprobar(
        eventos
        == sorted(eventos, key=lambda fila: (fila["iso"], fila["year"], fila["type"])),
        "events_aggregated.json no está ordenado por ISO, año y tipo",
    )

    total_eventos = sum(fila["events"] for fila in eventos)
    comprobar(
        total_eventos == ESPERADOS["eventos_total"],
        f"eventos 2000-2025: {total_eventos}, se esperaban {ESPERADOS['eventos_total']}",
    )

    anios = {fila["year"] for fila in eventos}
    comprobar(anios == set(range(2000, 2026)), f"años inesperados: {sorted(anios)}")

    tipos = {fila["type"] for fila in eventos}
    comprobar(
        len(tipos) == ESPERADOS["tipos"],
        f"tipos: {len(tipos)}, se esperaban {ESPERADOS['tipos']}",
    )

    paises = {fila["iso"] for fila in eventos}
    comprobar(
        len(paises) == ESPERADOS["paises_con_registros"],
        f"países con registros: {len(paises)}, se esperaban {ESPERADOS['paises_con_registros']}",
    )

    eventos_2026 = sum(int(fila["eventos"]) for fila in resumen) - total_eventos
    comprobar(
        eventos_2026 == ESPERADOS["eventos_2026"],
        f"diferencia 2026: {eventos_2026}, se esperaban {ESPERADOS['eventos_2026']}",
    )

    comprobar(
        len(geografia.get("features", [])) == ESPERADOS["geometrias"],
        f"geometrías: {len(geografia.get('features', []))}, se esperaban {ESPERADOS['geometrias']}",
    )
    comprobar(
        len(estados_mundo.get("features", [])) == ESPERADOS["world_states"],
        f"estados del mundo: {len(estados_mundo.get('features', []))}, se esperaban {ESPERADOS['world_states']}",
    )
    comprobar(
        len(estados_mexico.get("features", [])) == ESPERADOS["mexico_states"],
        f"estados de México: {len(estados_mexico.get('features', []))}, se esperaban {ESPERADOS['mexico_states']}",
    )
    comprobar(
        len(municipios.get("features", [])) == ESPERADOS["mexico_municipios"],
        f"municipios de México: {len(municipios.get('features', []))}, se esperaban {ESPERADOS['mexico_municipios']}",
    )
    totales_mexico = mexico_datos.get("totales", {})
    for clave, esperado in (
        ("cenapred", ESPERADOS["mexico_cenapred"]),
        ("conafor", ESPERADOS["mexico_conafor"]),
        ("declaratorias", ESPERADOS["mexico_declaratorias"]),
        ("sismos", ESPERADOS["mexico_sismos"]),
        ("poblacion", ESPERADOS["mexico_poblacion"]),
    ):
        comprobar(
            totales_mexico.get(clave) == esperado,
            f"México {clave}: {totales_mexico.get(clave)}, se esperaban {esperado}",
        )

    # Cobertura geográfica: los alias PSX/SDS se resuelven a PSE/SSD.
    iso_geo = {f["properties"]["ISO"] for f in geografia["features"]}
    resueltos = {ALIAS.get(iso, iso) for iso in iso_geo}
    sin_geometria = sorted({fila["ISO"] for fila in resumen} - resueltos)
    comprobar(
        sin_geometria == ["AZO", "GLP", "GUF", "MTQ", "MYT", "REU", "SCG", "SPI", "TKL"],
        f"códigos sin geometría inesperados: {sin_geometria}",
    )

    def totales(iso: str) -> dict:
        filas = [fila for fila in eventos if fila["iso"] == iso]
        return {
            "eventos": sum(fila["events"] for fila in filas),
            "muertes": sum(fila["deaths"] for fila in filas),
            "afectados": sum(fila["affected"] for fila in filas),
        }

    mexico = totales("MEX")
    comprobar(
        mexico["eventos"] == ESPERADOS["mexico_eventos"],
        f"México: {mexico['eventos']} eventos, se esperaban {ESPERADOS['mexico_eventos']}",
    )
    comprobar(
        mexico["muertes"] == ESPERADOS["mexico_muertes"],
        f"México: {mexico['muertes']} muertes, se esperaban {ESPERADOS['mexico_muertes']}",
    )
    comprobar(
        mexico["afectados"] == ESPERADOS["mexico_afectados"],
        f"México: {mexico['afectados']} afectados, se esperaban {ESPERADOS['mexico_afectados']}",
    )

    palestina = totales("PSE")
    comprobar(
        palestina["eventos"] == ESPERADOS["palestina_eventos"],
        f"Palestina: {palestina['eventos']} eventos, se esperaban {ESPERADOS['palestina_eventos']}",
    )

    terremotos = [
        fila
        for fila in eventos
        if fila["type"] == "Terremoto" and 2010 <= fila["year"] <= 2025
    ]
    total_terremotos = sum(fila["events"] for fila in terremotos)
    paises_terremotos = len({fila["iso"] for fila in terremotos})
    comprobar(
        total_terremotos == ESPERADOS["terremoto_2010_2025"],
        f"terremotos 2010-2025: {total_terremotos}, se esperaban {ESPERADOS['terremoto_2010_2025']}",
    )
    comprobar(
        paises_terremotos == ESPERADOS["terremoto_2010_2025_paises"],
        f"países con terremotos 2010-2025: {paises_terremotos}, se esperaban {ESPERADOS['terremoto_2010_2025_paises']}",
    )

    # Capa de sismos globales USGS (M >= 6, 2000-2025).
    sismos_globales = usgs_global.get("sismos", [])
    comprobar(
        isinstance(sismos_globales, list) and len(sismos_globales) == ESPERADOS["usgs_global_sismos"],
        f"sismos globales: {len(sismos_globales)}, se esperaban {ESPERADOS['usgs_global_sismos']}",
    )
    comprobar(
        all(6.0 <= float(s["mag"]) for s in sismos_globales),
        "hay sismos globales con magnitud menor a 6",
    )
    comprobar(
        all(2000 <= int(s["anio"]) <= 2025 for s in sismos_globales),
        "hay sismos globales fuera del periodo 2000-2025",
    )
    comprobar(
        all(-90 <= float(s["lat"]) <= 90 and -180 <= float(s["lon"]) <= 180 for s in sismos_globales),
        "hay sismos globales con coordenadas inválidas",
    )

    print("ATLAS · verificación de datos")
    print(f"  summary.json:            {len(resumen):>6} filas")
    print(f"  events_aggregated.json:  {len(eventos):>6} filas")
    print(f"  eventos 2000-2025:       {total_eventos:>6}")
    print(f"  eventos 2026 (excluidos):{eventos_2026:>6}")
    print(f"  países con registros:    {len(paises):>6}")
    print(f"  tipos de desastre:       {len(tipos):>6}")
    print(f"  geometrías:              {len(geografia['features']):>6}")
    print(f"  México:                  {mexico['eventos']:>6} eventos EM-DAT")
    print(f"  Palestina:               {palestina['eventos']:>6} eventos")
    print(f"  estados del mundo:       {len(estados_mundo['features']):>6}")
    print(f"  estados de México:       {len(estados_mexico['features']):>6}")
    print(f"  municipios de México:    {len(municipios['features']):>6}")
    print(f"  CENAPRED:                {totales_mexico.get('cenapred', 0):>6}")
    print(f"  incendios CONAFOR:       {totales_mexico.get('conafor', 0):>6}")
    print(f"  declaratorias:           {totales_mexico.get('declaratorias', 0):>6}")
    print(f"  sismos USGS:             {totales_mexico.get('sismos', 0):>6}")
    print(f"  sismos globales M≥6:     {len(sismos_globales):>6}")

    if errores:
        print("\nERRORES:")
        for error in errores:
            print(f"  - {error}")
        return 1

    print("\nTodo coincide con las cifras documentadas.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
