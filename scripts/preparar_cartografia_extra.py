"""Prepara la cartografía estatal mundial y los datos de México para la web.

Fuentes (carpeta fuentes/):
  - estados_mundo.geojson          Natural Earth Admin-1 (todo el mundo)
  - world_countries.geojson        Natural Earth Admin-0 (para asignar ISO)
  - mexico/states_simple.geojson   Límites estatales de México (INEGI)
  - mexico/municipalities_simple.geojson  Límites municipales de México
  - mexico/*.csv                   CENAPRED, CONAFOR, USGS, declaratorias y contexto

Salidas (carpeta data/):
  - world_states.geojson           Provincias/estados del mundo con ISO
  - mexico_states.geojson          Estados de México (32)
  - mexico_municipalities.geojson  Municipios de México simplificados
  - mexico.json                    Totales, estados, municipios y eventos de México

No requiere dependencias externas. Ejecutar desde la raíz de la app:
  python3 scripts/preparar_cartografia_extra.py
"""
from __future__ import annotations

import csv
import json
import math
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
FUENTES = RAIZ / "fuentes"
DATA = RAIZ / "data"
MEXICO = FUENTES / "mexico"

# Tolerancias de simplificación en grados. Solo se aplican a municipios,
# que son el archivo más grande; los estados ya vienen simplificados.
TOL_MUNICIPIOS = 0.0025
DECIMALES = 4


def norm(texto):
    """Normaliza nombres para comparar sin acentos ni signos."""
    texto = unicodedata.normalize("NFKD", str(texto or ""))
    texto = texto.encode("ascii", "ignore").decode("ascii").lower()
    return " ".join(re.sub(r"[^a-z0-9]+", " ", texto).split())


def cargar_json(ruta):
    with ruta.open(encoding="utf-8") as archivo:
        return json.load(archivo)


def guardar_json(datos, ruta, indentado=False):
    ruta.parent.mkdir(parents=True, exist_ok=True)
    with ruta.open("w", encoding="utf-8") as archivo:
        if indentado:
            json.dump(datos, archivo, ensure_ascii=False, indent=1)
        else:
            json.dump(datos, archivo, ensure_ascii=False, separators=(",", ":"))
    print(f"  {ruta.relative_to(RAIZ)}  ({ruta.stat().st_size / 1e6:.1f} MB)")


def redondear_anillo(anillo):
    return [[round(x, DECIMALES), round(y, DECIMALES)] for x, y in anillo]


def distancia_punto_segmento(p, a, b):
    """Distancia aproximada de p al segmento a-b en grados."""
    px, py = p
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def simplificar(anillo, tolerancia):
    """Douglas-Peucker iterativo para un anillo cerrado."""
    if len(anillo) <= 4:
        return anillo
    cerrado = anillo[0] == anillo[-1]
    puntos = anillo[:-1] if cerrado else anillo[:]
    if len(puntos) <= 3:
        return anillo
    mantener = [False] * len(puntos)
    mantener[0] = mantener[-1] = True
    pila = [(0, len(puntos) - 1)]
    while pila:
        inicio, fin = pila.pop()
        if fin <= inicio + 1:
            continue
        max_dist = -1.0
        indice = inicio
        for i in range(inicio + 1, fin):
            d = distancia_punto_segmento(puntos[i], puntos[inicio], puntos[fin])
            if d > max_dist:
                max_dist, indice = d, i
        if max_dist > tolerancia:
            mantener[indice] = True
            pila.append((inicio, indice))
            pila.append((indice, fin))
    resultado = [p for p, conservar in zip(puntos, mantener) if conservar]
    if len(resultado) < 3:
        return anillo
    resultado = redondear_anillo(resultado)
    return resultado + [resultado[0]]


def simplificar_geometria(geometria, tolerancia):
    tipo = geometria.get("type")
    if tipo == "Polygon":
        return {
            "type": "Polygon",
            "coordinates": [simplificar(anillo, tolerancia) for anillo in geometria["coordinates"]],
        }
    if tipo == "MultiPolygon":
        return {
            "type": "MultiPolygon",
            "coordinates": [
                [simplificar(anillo, tolerancia) for anillo in poligono]
                for poligono in geometria["coordinates"]
            ],
        }
    return geometria


def punto_en_anillo(x, y, anillo):
    dentro = False
    j = len(anillo) - 1
    for i in range(len(anillo)):
        xi, yi = anillo[i]
        xj, yj = anillo[j]
        if (yi > y) != (yj > y):
            cruce = (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi
            if x < cruce:
                dentro = not dentro
        j = i
    return dentro


def punto_en_geometria(x, y, geometria):
    tipo = geometria.get("type")
    poligonos = geometria["coordinates"] if tipo == "MultiPolygon" else [geometria["coordinates"]]
    for poligono in poligonos:
        if not poligono:
            continue
        if punto_en_anillo(x, y, poligono[0]):
            if not any(punto_en_anillo(x, y, hueco) for hueco in poligono[1:]):
                return True
    return False


def iso_de_paises():
    """Devuelve un diccionario nombre normalizado -> ISO3 usando Admin-0."""
    mundo = cargar_json(FUENTES / "world_countries.geojson")
    lookup = {}
    for entidad in mundo["features"]:
        p = entidad.get("properties") or {}
        iso = p.get("ADM0_A3") or p.get("ISO_A3")
        if not iso or iso == "-99":
            continue
        for campo in ("ADMIN", "NAME", "NAME_LONG", "NAME_EN", "NAME_ES", "SOVEREIGNT"):
            valor = p.get(campo)
            if valor:
                lookup.setdefault(norm(valor), iso)
    lookup.update(
        {
            "czech republic": "CZE",
            "macedonia": "MKD",
            "swaziland": "SWZ",
            "s sudan": "SSD",
            "south sudan": "SSD",
            "cape verde": "CPV",
            "guinea bissau": "GNB",
            "macau s a r": "MAC",
            "sao tome and principe": "STP",
            "gaza strip": "PSE",
            "west bank": "PSE",
            "united states": "USA",
            "united states of america": "USA",
            "russia": "RUS",
            "dem rep congo": "COD",
            "democratic republic of the congo": "COD",
            "dominican rep": "DOM",
            "central african rep": "CAF",
            "eq guinea": "GNQ",
            "solomon is": "SLB",
            "baykonur cosmodrome": "KAZ",
            "caribbean netherlands": "NLD",
            "clipperton island": "FRA",
            "coral sea islands": "AUS",
            "gibraltar": "GBR",
            "spratly is": "VNM",
            "united states minor outlying islands": "USA",
            "us naval base guantanamo bay": "CUB",
            "akrotiri sovereign base area": "CYP",
            "dhekelia sovereign base area": "CYP",
        }
    )
    return lookup


def preparar_estados_mundo(lookup):
    origen = cargar_json(FUENTES / "estados_mundo.geojson")
    features = []
    sin_pais = Counter()
    for entidad in origen["features"]:
        p = entidad.get("properties") or {}
        pais = p.get("pais") or ""
        iso = lookup.get(norm(pais))
        if not iso:
            sin_pais[pais] += 1
            continue
        geometria = entidad.get("geometry")
        if not geometria or geometria.get("type") not in ("Polygon", "MultiPolygon"):
            continue
        features.append(
            {
                "type": "Feature",
                "properties": {"ISO": iso, "name": p.get("estado") or "", "admin": pais},
                "geometry": {
                    "type": geometria["type"],
                    "coordinates": [
                        [redondear_anillo(a) for a in pol]
                        for pol in (
                            geometria["coordinates"]
                            if geometria["type"] == "MultiPolygon"
                            else [geometria["coordinates"]]
                        )
                    ]
                    if geometria["type"] == "MultiPolygon"
                    else [redondear_anillo(a) for a in geometria["coordinates"]],
                },
            }
        )
    if sin_pais:
        print("  Estados sin país identificado:", dict(sin_pais))
    resultado = {"type": "FeatureCollection", "name": "estados_mundo", "features": features}
    guardar_json(resultado, DATA / "world_states.geojson")
    print(f"  {len(features)} provincias/estados del mundo")


def preparar_estados_mexico():
    origen = cargar_json(MEXICO / "states_simple.geojson")
    features = []
    for entidad in origen["features"]:
        p = entidad.get("properties") or {}
        cve = str(p.get("CVE_ENT") or "").zfill(2)
        features.append(
            {
                "type": "Feature",
                "properties": {"CVEGEO": cve, "ISO": "MEX", "name": p.get("NOMGEO") or ""},
                "geometry": simplificar_geometria(entidad["geometry"], 0.0008),
            }
        )
    features.sort(key=lambda f: f["properties"]["CVEGEO"])
    resultado = {"type": "FeatureCollection", "name": "estados_mexico", "features": features}
    guardar_json(resultado, DATA / "mexico_states.geojson")


def preparar_municipios():
    origen = cargar_json(MEXICO / "municipalities_simple.geojson")
    features = []
    for entidad in origen["features"]:
        p = entidad.get("properties") or {}
        cvegeo = str(p.get("CVEGEO") or "").zfill(5)
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "CVEGEO": cvegeo,
                    "CVE_ENT": str(p.get("CVE_ENT") or "").zfill(2),
                    "name": p.get("NOMMUN") or p.get("NOMGEO") or "",
                },
                "geometry": simplificar_geometria(entidad["geometry"], TOL_MUNICIPIOS),
            }
        )
    features.sort(key=lambda f: f["properties"]["CVEGEO"])
    resultado = {"type": "FeatureCollection", "name": "municipios_mexico", "features": features}
    guardar_json(resultado, DATA / "mexico_municipalities.geojson")
    print(f"  {len(features)} municipios de México")


def numero(valor, defecto=0.0):
    try:
        return float(valor)
    except (TypeError, ValueError):
        return defecto


def leer_csv(nombre):
    with (MEXICO / nombre).open(encoding="utf-8-sig", newline="") as archivo:
        return list(csv.DictReader(archivo))


def preparar_datos_mexico():
    estados_geo = cargar_json(MEXICO / "states_simple.geojson")["features"]
    nombre_estado = {}
    geometrias = {}
    for entidad in estados_geo:
        p = entidad.get("properties") or {}
        cve = str(p.get("CVE_ENT") or "").zfill(2)
        nombre_estado[cve] = p.get("NOMGEO") or ""
        geometrias[cve] = entidad["geometry"]

    estados_por_nombre = {norm(nombre): cve for cve, nombre in nombre_estado.items()}
    estados_por_nombre.update(
        {
            "estado de mexico": "15",
            "mexico": "15",
            "cdmx": "09",
            "ciudad de mexico": "09",
            "distrito federal": "09",
            "michoacan": "16",
            "veracruz": "30",
            "coahuila": "05",
            "queretaro": "22",
        }
    )

    def claves_de_estado(texto):
        """Devuelve las claves de todos los estados mencionados en un texto."""
        texto = norm(texto).replace(" y ", ",")
        claves = set()
        for parte in texto.split(","):
            parte = parte.strip()
            if not parte or "varios" in parte or "todo el pais" in parte:
                continue
            cve = estados_por_nombre.get(parte)
            if cve:
                claves.add(cve)
        return claves

    contexto = leer_csv("municipios_contexto.csv")
    censo = {r["cvegeo_municipio"].zfill(5): r for r in contexto}

    estados = {
        cve: {
            "nombre": nombre,
            "poblacion": 0.0,
            "municipios": 0,
            "cenapred": 0,
            "conafor": 0,
            "conaforHa": 0.0,
            "declaratorias": 0,
            "sismos": 0,
            "sequia": {"sin": 0, "D0": 0, "D1": 0, "D2": 0, "D3": 0, "D4": 0},
        }
        for cve, nombre in nombre_estado.items()
    }

    municipios = {}
    for fila in contexto:
        cvegeo = fila["cvegeo_municipio"].zfill(5)
        cve_ent = fila["cve_entidad"].zfill(2)
        categoria = fila.get("categoria_final_2025") or "Sin sequía"
        municipios[cvegeo] = {
            "nombre": fila.get("municipio") or "",
            "estado": cve_ent,
            "poblacion": numero(fila.get("poblacion_censo_2020")),
            "lat": numero(fila.get("latitud_referencia")),
            "lon": numero(fila.get("longitud_referencia")),
            "sequia": {
                "mediciones": int(numero(fila.get("mediciones_monitor"))),
                "conSequia": int(numero(fila.get("mediciones_con_sequia"))),
                "ultima": fila.get("fecha_ultima_medicion_2025") or "",
                "categoria": categoria,
            },
            "conafor": 0,
            "conaforHa": 0.0,
            "cenapred": 0,
        }
        estado = estados[cve_ent]
        estado["poblacion"] += numero(fila.get("poblacion_censo_2020"))
        estado["municipios"] += 1
        clave_sequia = "sin" if categoria == "Sin sequía" else categoria
        estado["sequia"][clave_sequia] = estado["sequia"].get(clave_sequia, 0) + 1

    # CONAFOR: conteo y superficie por municipio y estado.
    conafor_ha = 0.0
    for fila in leer_csv("conafor_ubicaciones.csv"):
        cvegeo = (fila.get("cvegeo_municipio") or "").zfill(5)
        estado = fila.get("estado") or ""
        claves = claves_de_estado(estado)
        ha = numero(fila.get("superficie_total_ha"))
        conafor_ha += ha
        if cvegeo in municipios:
            municipios[cvegeo]["conafor"] += 1
            municipios[cvegeo]["conaforHa"] += ha
        for cve in claves:
            estados[cve]["conafor"] += 1
            estados[cve]["conaforHa"] += ha

    # CENAPRED: se conservan los puntos con referencia municipal y los totales
    # estatales (los eventos con referencia estatal no se dibujan como puntos
    # porque se superponen en el centroide de la entidad).
    cenapred = []
    cenapred_total = 0
    cenapred_tipos = Counter()
    for fila in leer_csv("cenapred_ubicaciones.csv"):
        cenapred_total += 1
        cenapred_tipos[fila.get("tipo_fenomeno") or "Sin tipo"] += 1
        claves = claves_de_estado(fila.get("estado"))
        for cve in claves:
            estados[cve]["cenapred"] += 1
        cvegeo = (fila.get("cvegeo_municipio") or "").zfill(5)
        if cvegeo in municipios:
            municipios[cvegeo]["cenapred"] += 1
        lat = numero(fila.get("latitud_mapa"), None)
        lon = numero(fila.get("longitud_mapa"), None)
        if lat is None or lon is None or fila.get("tipo_ubicacion") == "referencia_estatal":
            continue
        cenapred.append(
            {
                "anio": int(numero(fila.get("anio"))),
                "tipo": fila.get("tipo_fenomeno") or "",
                "grupo": fila.get("grupo_fenomeno") or "",
                "estado": fila.get("estado") or "",
                "municipio": fila.get("municipios_afectados") or "",
                "lat": round(lat, 4),
                "lon": round(lon, 4),
                "defunciones": numero(fila.get("defunciones")),
                "afectados": numero(fila.get("poblacion_afectada")),
                "danos": numero(fila.get("danos_millones_pesos")),
            }
        )

    # Declaratorias de Protección Civil.
    declaratorias = []
    declaratorias_total = 0
    for fila in leer_csv("declaratorias_ubicaciones.csv"):
        declaratorias_total += 1
        claves = claves_de_estado(fila.get("estado"))
        for cve in claves:
            estados[cve]["declaratorias"] += 1
        lat = numero(fila.get("latitud_mapa"), None)
        lon = numero(fila.get("longitud_mapa"), None)
        if lat is None or lon is None:
            continue
        declaratorias.append(
            {
                "id": fila.get("id_declaratoria") or "",
                "anio": int(numero(fila.get("anio_evento"))),
                "tipo": fila.get("tipo_declaratoria") or "",
                "fenomeno": fila.get("fenomeno") or "",
                "estado": fila.get("estado") or "",
                "municipio": fila.get("municipios_corroborados") or "",
                "descripcion": fila.get("descripcion_evento") or "",
                "lat": round(lat, 4),
                "lon": round(lon, 4),
            }
        )

    # Sismos USGS dentro del territorio continental de México. Se cuentan por
    # estado con punto en polígono y se conservan los de magnitud >= 5 como capa.
    sismos = []
    sismos_total = 0
    for fila in leer_csv("usgs_sismos_2000_2025_limpio.csv"):
        try:
            lat = float(fila["latitud"])
            lon = float(fila["longitud"])
            magnitud = float(fila["magnitud"])
        except (KeyError, TypeError, ValueError):
            continue
        if not (14 <= lat <= 33.5 and -119 <= lon <= -86):
            continue
        sismos_total += 1
        for cve, geometria in geometrias.items():
            if punto_en_geometria(lon, lat, geometria):
                estados[cve]["sismos"] += 1
                break
        if magnitud >= 5:
            sismos.append(
                {
                    "anio": int(numero(fila.get("anio"))),
                    "lat": round(lat, 4),
                    "lon": round(lon, 4),
                    "magnitud": magnitud,
                    "lugar": fila.get("ubicacion_referencia") or "",
                }
            )

    totales = {
        "poblacion": sum(e["poblacion"] for e in estados.values()),
        "municipios": len(municipios),
        "cenapred": cenapred_total,
        "cenapredPuntos": len(cenapred),
        "cenapredTipos": dict(cenapred_tipos.most_common()),
        "conafor": sum(e["conafor"] for e in estados.values()),
        "conaforHa": round(conafor_ha, 1),
        "declaratorias": declaratorias_total,
        "sismos": sismos_total,
        "sismosPuntos": len(sismos),
        "sequiaMunicipios": sum(
            1 for m in municipios.values() if m["sequia"]["categoria"] in ("D1", "D2", "D3", "D4")
        ),
        "sequiaD0": sum(1 for m in municipios.values() if m["sequia"]["categoria"] == "D0"),
    }

    datos = {
        "fuente": "CENAPRED, CONAFOR, USGS, CONAGUA, INEGI y Protección Civil (2000-2025)",
        "totales": totales,
        "estados": estados,
        "municipios": municipios,
        "cenapred": cenapred,
        "declaratorias": declaratorias,
        "sismos": sismos,
    }
    guardar_json(datos, DATA / "mexico.json", indentado=True)
    print(
        "  México:",
        f"{totales['cenapred']} CENAPRED, {totales['conafor']} incendios,",
        f"{totales['declaratorias']} declaratorias, {totales['sismos']} sismos",
    )


def main():
    print("Preparando cartografía y datos de México…")
    print("Estados del mundo")
    preparar_estados_mundo(iso_de_paises())
    print("Estados de México")
    preparar_estados_mexico()
    print("Municipios de México")
    preparar_municipios()
    print("Datos de México")
    preparar_datos_mexico()
    print("Listo.")


if __name__ == "__main__":
    main()
