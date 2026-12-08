# ATLAS · Desastres naturales del mundo y México
# Imagen mínima para servir la aplicación web (solo lo necesario para ejecutarla).

FROM python:3.11-slim

WORKDIR /app

# Solo se copian los archivos que la aplicación necesita para ejecutarse.
COPY servir.py .
COPY index.html style.css ./
COPY js/ ./js/
COPY data/ ./data/
COPY libs/ ./libs/

EXPOSE 8000

# --no-browser: dentro del contenedor no hay navegador; se accede desde
# http://localhost:8000 en el equipo anfitrión.
CMD ["python", "servir.py", "--no-browser"]
