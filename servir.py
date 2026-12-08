"""Servidor local para la aplicación ATLAS.

Uso normal:
    python servir.py

Opciones:
    python servir.py --port 8080
    python servir.py --no-browser

El servidor sirve únicamente la carpeta donde está este archivo y abre el
navegador automáticamente. No requiere instalar paquetes adicionales.
"""
from __future__ import annotations

import argparse
import os
import sys
import threading
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

# Soporte para el ejecutable generado con PyInstaller: cuando la app está
# "congelada", los archivos estáticos se extraen a sys._MEIPASS.
if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
    RAIZ = sys._MEIPASS
else:
    RAIZ = os.path.dirname(os.path.abspath(__file__))


class Manejador(SimpleHTTPRequestHandler):
    def log_message(self, formato: str, *args) -> None:
        print("[servidor] " + (formato % args))

    def end_headers(self) -> None:
        # Evita que el navegador use versiones en caché de los archivos.
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        super().end_headers()


def crear_servidor(desde: int, hasta: int):
    manejador = partial(Manejador, directory=RAIZ)
    for puerto in range(desde, hasta + 1):
        try:
            return ThreadingHTTPServer(("127.0.0.1", puerto), manejador), puerto
        except OSError:
            continue
    raise SystemExit(f"No hay puertos libres entre {desde} y {hasta}.")


def main() -> None:
    analizador = argparse.ArgumentParser(description="Sirve la aplicación ATLAS en local.")
    analizador.add_argument("--port", type=int, default=8000, help="Puerto inicial (8000 por defecto).")
    analizador.add_argument("--no-browser", action="store_true", help="No abrir el navegador automáticamente.")
    args = analizador.parse_args()

    servidor, puerto = crear_servidor(args.port, args.port + 10)
    url = f"http://localhost:{puerto}/"
    print(f"ATLAS disponible en {url}")
    print("Pulsa Ctrl+C para detener el servidor.")
    if not args.no_browser:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
    finally:
        servidor.server_close()


if __name__ == "__main__":
    main()
