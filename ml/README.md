# Clasificación y predicción de desastres (XGBoost y red neuronal)

Componente que cubre la **actividad adicional** del enunciado: integrar
clasificación/predicción de desastres mediante redes neuronales y XGBoost.

## Contenido

| Archivo | Descripción |
|---|---|
| `preparar_dataset.py` | Construye `dataset_desastres.csv` desde `data/events_aggregated.json` y `data/summary.json` |
| `entrenar_modelos.py` | Entrena y evalúa los cuatro modelos; genera figuras y `resultados.json` |
| `dataset_desastres.csv` | 6,071 filas (país, año, tipo de desastre) con impacto y región |
| `figuras/` | Matrices de confusión, importancia de variables, regresión y comparación |
| `modelos/` | Modelos entrenados (`.joblib`) listos para reutilizar |
| `resultados.json` | Métricas finales en formato legible por máquina |
| `informe_clasificacion_*.txt` | Reporte de precisión/recall/F1 por clase |

## Tareas

1. **Clasificación del tipo de desastre.** A partir del año, la región y el
   perfil de impacto (totales y ratios por evento, en escala logarítmica), el
   modelo predice el tipo de desastre. Los tipos con menos de 20 registros se
   agrupan en *Otros desastres (raros)*, quedando **11 clases**.
2. **Predicción de los daños económicos.** A partir del año, el tipo, la región
   y el impacto humano, el modelo predice `log1p(daños)` (regresión).

En ambas tareas se comparan **XGBoost** (ajustado con `GridSearchCV`) y un
**perceptrón multicapa** (`MLPClassifier`/`MLPRegressor` de scikit-learn) con la
misma partición entrenamiento/prueba (75/25, semilla 42) y validación cruzada
estratificada de 5 pliegues.

## Resultados (2000–2025)

| Métrica | XGBoost | Red neuronal |
|---|---|---|
| Clasificación · exactitud | **0.551** | **0.551** |
| Clasificación · F1 macro | **0.421** | 0.392 |
| Clasificación · F1 macro (CV 5 pliegues) | 0.409 ± 0.023 | 0.377 ± 0.024 |
| Regresión de daños · R² | **0.316** | 0.309 |
| Regresión de daños · R² (CV 5 pliegues) | 0.302 ± 0.073 | 0.286 ± 0.070 |

Con 11 clases, una exactitud de ~0.55 está muy por encima del azar (≈ 0.09) y
confirma que el perfil de impacto es informativo del tipo de desastre. Los
ratios por evento (víctimas y daños por evento) son las señales más
distintivas; el XGBoost ajustado supera ligeramente a la red neuronal.

## Reproducibilidad

```bash
python ml/preparar_dataset.py      # genera dataset_desastres.csv
python ml/entrenar_modelos.py      # entrena, evalúa y dibuja figuras
```

Requisitos (ver `requirements.txt`): `pandas`, `numpy`, `scikit-learn`,
`xgboost`, `matplotlib`. En macOS, `xgboost` requiere el runtime OpenMP
(`libomp`); se puede instalar con `brew install libomp` o colocando
`libomp.dylib` junto a `libxgboost.dylib` (ver `ml/lib/`).

> **Nota de honestidad metodológica.** Los datos son agregados por país, año y
> tipo; no se inventan valores. Los resultados son una demostración de la
> técnica, no un modelo de producción: la agregación reduce la varianza y la
> predicción de daños está limitada por la cobertura de la métrica (30.9 % de
> los eventos informa daños).
