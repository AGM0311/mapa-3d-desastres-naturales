"""Crea una textura oceánica propia y reproducible para el globo.

Ejecutar desde la raíz: python scripts/generar_textura.py
No utiliza imágenes externas ni bibliotecas adicionales.
"""
from pathlib import Path
import math, struct, zlib

RAIZ = Path(__file__).resolve().parents[1]
DESTINO = RAIZ / "data" / "oceano.png"
ANCHO, ALTO = 1024, 512

def bloque(tipo, contenido):
    return struct.pack(">I", len(contenido)) + tipo + contenido + struct.pack(">I", zlib.crc32(tipo + contenido) & 0xffffffff)

def generar():
    lineas = []
    for y in range(ALTO):
        latitud = abs((y / (ALTO - 1)) * 2 - 1)
        fila = bytearray([0])
        for x in range(ANCHO):
            # Degradado muy sutil, calculado matemáticamente; sin imágenes de terceros.
            variacion = round(5 * math.cos(2 * math.pi * x / ANCHO) * (1 - latitud))
            fila.extend((max(0, 18 + variacion), max(0, 50 + variacion), max(0, 76 + variacion)))
        lineas.append(bytes(fila))
    png = b"\x89PNG\r\n\x1a\n"
    png += bloque(b"IHDR", struct.pack(">2I5B", ANCHO, ALTO, 8, 2, 0, 0, 0))
    png += bloque(b"IDAT", zlib.compress(b"".join(lineas), level=9))
    png += bloque(b"IEND", b"")
    DESTINO.parent.mkdir(exist_ok=True)
    DESTINO.write_bytes(png)
    print(f"Textura creada: {DESTINO.relative_to(RAIZ)} ({ANCHO}x{ALTO})")

if __name__ == "__main__":
    generar()
