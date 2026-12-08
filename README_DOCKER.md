# Empaquetado de ATLAS: Docker y ejecutable

Este documento explica cómo empaquetar y ejecutar **ATLAS** de dos formas:

1. **Docker** (imagen de contenedor).
2. **Ejecutable autocontenido** (un solo archivo, sin necesidad de Python ni Docker).

---

## 1. Docker

### Requisitos
- Docker (o Docker Desktop).

### Construir y ejecutar con `docker compose`

```bash
cd ATLAS_Entrega6_mejorado
docker compose up --build
```

Luego abre en el navegador:

```
http://localhost:8000
```

Para detenerlo: `Ctrl+C` o `docker compose down`.

### Construir y ejecutar sin `docker compose`

```bash
docker build -t atlas-desastres .
docker run -p 8000:8000 --name atlas atlas-desastres
```

### Qué contiene la imagen
La imagen usa `python:3.11-slim` y **solo copia lo necesario** para ejecutar la
aplicación: `servir.py`, `index.html`, `style.css`, `js/`, `data/` y `libs/`.
No incluye reportes, scripts de análisis ni el modelo de ML (eso vive en el
repositorio, no en la imagen de ejecución).

> La imagen ejecuta `servir.py --no-browser` porque dentro del contenedor no hay
> navegador; se accede desde el equipo anfitrión.

---

## 2. Ejecutable autocontenido (PyInstaller)

Se genera un **único archivo ejecutable** que incluye Python y todos los datos
de la aplicación. Quien lo reciba **no necesita instalar nada**: solo
ejecutarlo y abrir el navegador.

### Requisitos para *generarlo* (una sola vez)
- Python 3.9+ y `pip install pyinstaller`.

### Cómo se genera

Desde la carpeta del proyecto:

```bash
pyinstaller --onefile --name ATLAS \
  --add-data "index.html:." \
  --add-data "style.css:." \
  --add-data "js:js" \
  --add-data "data:data" \
  --add-data "libs:libs" \
  servir.py
```

El ejecutable queda en `dist/ATLAS` (en Windows: `dist/ATLAS.exe`).

### Cómo se usa
- **macOS / Linux**: `./dist/ATLAS` (o haz doble clic).
- **Windows**: `dist\ATLAS.exe`.

Abre solo el navegador en `http://localhost:8000`. Opciones:

```bash
./ATLAS --port 8080        # usar otro puerto
./ATLAS --no-browser       # no abrir el navegador
```

### Nota importante: el ejecutable es por sistema operativo
PyInstaller **no compila de forma cruzada**: el ejecutable se genera para el
sistema operativo donde se ejecuta el comando. Es decir, para obtener
`ATLAS.exe` de Windows hay que compilar **en Windows**.

Hay dos formas de conseguirlo:

#### Opción A — Compilar en Windows (rápido, con Python)
En una máquina con Windows y Python 3.9+ instalado, haz doble clic en
`build_windows.bat` (o ejecuta el comando de arriba cambiando `:` por `;` en
`--add-data`). El resultado es `dist\ATLAS.exe`.

#### Opción B — GitHub Actions (sin instalar nada)
El proyecto incluye `.github/workflows/build-windows.yml`. Si subes el proyecto
a un repositorio de GitHub:

1. Ve a la pestaña **Actions** → **build-windows-exe** → **Run workflow**.
2. Al terminar, descarga el artefacto **ATLAS-windows**, que contiene `ATLAS.exe`.

Esto compila el ejecutable en un runner de Windows de GitHub, sin necesidad de
tener una máquina con Windows.

---

## Archivos de esta entrega

| Archivo | Descripción |
|---|---|
| `Dockerfile` | Imagen mínima de la aplicación |
| `docker-compose.yml` | Orquestación para `docker compose up` |
| `.dockerignore` | Excluye lo que no va en la imagen |
| `dist/ATLAS` | Ejecutable autocontenido (macOS arm64) |
| `build_windows.bat` | Compila `ATLAS.exe` en Windows (doble clic) |
| `.github/workflows/build-windows.yml` | Genera `ATLAS.exe` automáticamente en GitHub Actions |
| `servir.py` | Servidor local (con soporte para PyInstaller) |
