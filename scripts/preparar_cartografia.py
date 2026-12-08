"""Prepara la cartografía web a partir del GeoJSON original de la Actividad 1.

Ejecutar desde la raíz del proyecto: python scripts/preparar_cartografia.py
No requiere dependencias externas.
"""
from pathlib import Path
import json

RAIZ = Path(__file__).resolve().parents[1]
ORIGEN = RAIZ / "fuentes" / "world_countries.geojson"
DESTINO = RAIZ / "data" / "countries.geojson"

def convertir():
    with ORIGEN.open(encoding="utf-8") as archivo:
        original = json.load(archivo)
    if original.get("type") != "FeatureCollection":
        raise ValueError("Se esperaba una colección GeoJSON (FeatureCollection)")
    resultado = {
        "type": "FeatureCollection",
        "name": original.get("name", "paises"),
        "crs": original.get("crs"),
        "features": [],
        "bbox": original.get("bbox"),
    }
    for indice, entidad in enumerate(original["features"], start=1):
        propiedades = entidad.get("properties") or {}
        geometria = entidad.get("geometry")
        if not geometria or geometria.get("type") not in ("Polygon", "MultiPolygon"):
            raise ValueError(f"Geometría inválida en entidad {indice}")
        resultado["features"].append({
            "type": "Feature",
            "bbox": entidad.get("bbox"),
            "properties": {
                "ISO": propiedades.get("ADM0_A3", ""),
                "name": propiedades.get("NAME_ES") or propiedades.get("NAME") or "Sin nombre",
            },
            "geometry": geometria,
        })
    DESTINO.parent.mkdir(parents=True, exist_ok=True)
    with DESTINO.open("w", encoding="utf-8") as archivo:
        json.dump(resultado, archivo, ensure_ascii=False, separators=(",", ":"))
    print(f"Generados {len(resultado['features'])} territorios en {DESTINO.relative_to(RAIZ)}")

if __name__ == "__main__":
    convertir()
