"""Clasificación y predicción de desastres con XGBoost y una red neuronal.

Cumple la "Actividad adicional" del enunciado: integrar clasificación/predicción
de desastres mediante redes neuronales y XGBoost.

Dos tareas sobre ``ml/dataset_desastres.csv``:

1. Clasificación del tipo de desastre (11 clases) a partir del año, la región y
   el perfil de impacto (totales y ratios por evento).
2. Predicción (regresión) de los daños económicos a partir del año, el tipo de
   desastre, la región y el impacto humano.

Cada modelo se evalúa con validación cruzada estratificada de 5 pliegues y con
una partición de prueba independiente. XGBoost se ajusta con una rejilla de
hiperparámetros (``GridSearchCV``) y la red neuronal (perceptrón multicapa) con
parada temprana. Genera figuras en ``ml/figuras/`` y un resumen en
``ml/resultados.json``.

Uso:
    python ml/entrenar_modelos.py
"""
from __future__ import annotations

import json
import warnings
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    r2_score,
)
from sklearn.model_selection import GridSearchCV, cross_val_score, train_test_split
from sklearn.neural_network import MLPClassifier, MLPRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from xgboost import XGBClassifier, XGBRegressor

warnings.filterwarnings("ignore")

RAIZ = Path(__file__).resolve().parents[1]
ML = RAIZ / "ml"
FIGURAS = ML / "figuras"
MODELOS = ML / "modelos"
FIGURAS.mkdir(parents=True, exist_ok=True)
MODELOS.mkdir(parents=True, exist_ok=True)

RANDOM_STATE = 42
PLIEGUES = 5

NUMERICAS = [
    "anio",
    "eventos",
    "log_fallecimientos",
    "log_afectados",
    "log_danos",
    "ratio_muertes",
    "ratio_afectados",
    "ratio_danos",
]
BINARIAS = ["tiene_fallecimientos", "tiene_afectados", "tiene_danos"]
CATEGORICAS = ["region"]


def cargar() -> pd.DataFrame:
    ruta = ML / "dataset_desastres.csv"
    if not ruta.exists():
        raise SystemExit(
            "No existe el dataset. Ejecuta primero: python ml/preparar_dataset.py"
        )
    df = pd.read_csv(ruta)
    # log1p suaviza las colas (daños y afectados tienen mucha dispersión).
    df["log_fallecimientos"] = np.log1p(df["fallecimientos"].fillna(0))
    df["log_afectados"] = np.log1p(df["afectados"].fillna(0))
    df["log_danos"] = np.log1p(df["danos_miles_usd"].fillna(0))
    # Ratios por evento: capturan la "intensidad" típica de cada tipo de
    # desastre (un terremoto deja más víctimas por evento que una inundación).
    eventos = df["eventos"].clip(lower=1)
    df["ratio_muertes"] = np.log1p(df["fallecimientos"] / eventos)
    df["ratio_afectados"] = np.log1p(df["afectados"] / eventos)
    df["ratio_danos"] = np.log1p(df["danos_miles_usd"] / eventos)
    df["tiene_fallecimientos"] = (df["fallecimientos"] > 0).astype(int)
    df["tiene_afectados"] = (df["afectados"] > 0).astype(int)
    df["tiene_danos"] = (df["danos_miles_usd"] > 0).astype(int)
    return df


def agrupar_raras(df: pd.DataFrame, umbral: int = 20) -> pd.DataFrame:
    df = df.copy()
    conteo = df["tipo"].value_counts()
    comunes = set(conteo[conteo >= umbral].index)
    df["tipo"] = df["tipo"].where(df["tipo"].isin(comunes), "Otros desastres (raros)")
    return df


def preprocesador() -> ColumnTransformer:
    return ColumnTransformer(
        [
            ("num", StandardScaler(), NUMERICAS + BINARIAS),
            ("cat", OneHotEncoder(handle_unknown="ignore"), CATEGORICAS),
        ]
    )


def guardar_matriz_confusion(nombre, y_real, y_pred, etiquetas) -> None:
    cm = confusion_matrix(y_real, y_pred, labels=range(len(etiquetas)))
    cm_norm = cm.astype(float) / cm.sum(axis=1, keepdims=True).clip(min=1)
    fig, ax = plt.subplots(figsize=(7, 6))
    im = ax.imshow(cm_norm, cmap="Blues")
    ax.set_xticks(range(len(etiquetas)))
    ax.set_yticks(range(len(etiquetas)))
    ax.set_xticklabels(etiquetas, rotation=45, ha="right", fontsize=8)
    ax.set_yticklabels(etiquetas, fontsize=8)
    ax.set_xlabel("Predicción")
    ax.set_ylabel("Real")
    ax.set_title(f"Matriz de confusión · {nombre}")
    fig.colorbar(im, fraction=0.046)
    fig.tight_layout()
    fig.savefig(FIGURAS / f"confusion_{nombre}.png", dpi=150)
    plt.close(fig)


def clasificar(df: pd.DataFrame) -> list[dict]:
    print("\n=== Tarea 1: clasificación del tipo de desastre (11 clases) ===")
    df = agrupar_raras(df)
    X = df[NUMERICAS + BINARIAS + CATEGORICAS]
    y = df["tipo"]
    etiquetas = sorted(y.unique())
    codigo = {nombre: i for i, nombre in enumerate(etiquetas)}
    y_cod = y.map(codigo)

    X_ent, X_pr, y_ent, y_pr = train_test_split(
        X, y_cod, test_size=0.25, random_state=RANDOM_STATE, stratify=y_cod
    )
    pre = preprocesador()

    # XGBoost con rejilla de hiperparámetros + validación cruzada.
    xgb = Pipeline(
        [
            ("pre", pre),
            (
                "modelo",
                XGBClassifier(
                    eval_metric="mlogloss", n_jobs=4, random_state=RANDOM_STATE
                ),
            ),
        ]
    )
    rejilla = {
        "modelo__n_estimators": [300, 500],
        "modelo__max_depth": [4, 6, 8],
        "modelo__learning_rate": [0.05, 0.1],
    }
    print("  ajustando XGBoost con GridSearchCV (5 pliegues)…")
    busqueda = GridSearchCV(
        xgb, rejilla, cv=PLIEGUES, scoring="f1_macro", n_jobs=1, verbose=0
    )
    busqueda.fit(X_ent, y_ent)
    xgb_best = busqueda.best_estimator_

    # Red neuronal (perceptrón multicapa) con validación cruzada.
    nn = Pipeline(
        [
            ("pre", pre),
            (
                "modelo",
                MLPClassifier(
                    hidden_layer_sizes=(128, 64),
                    activation="relu",
                    max_iter=800,
                    early_stopping=True,
                    random_state=RANDOM_STATE,
                ),
            ),
        ]
    )
    print("  evaluando red neuronal con validación cruzada (5 pliegues)…")
    cv_nn = cross_val_score(nn, X_ent, y_ent, cv=PLIEGUES, scoring="f1_macro", n_jobs=1)

    resultados = []
    for nombre, modelo in (("xgboost", xgb_best), ("red_neuronal", nn)):
        cv = cross_val_score(modelo, X_ent, y_ent, cv=PLIEGUES, scoring="f1_macro", n_jobs=1)
        modelo.fit(X_ent, y_ent)
        y_pred = modelo.predict(X_pr)
        r = {
            "modelo": nombre,
            "f1_macro_cv_media": round(float(cv.mean()), 4),
            "f1_macro_cv_desv": round(float(cv.std()), 4),
            "accuracy": round(float(accuracy_score(y_pr, y_pred)), 4),
            "f1_macro": round(float(f1_score(y_pr, y_pred, average="macro")), 4),
            "f1_weighted": round(float(f1_score(y_pr, y_pred, average="weighted")), 4),
        }
        resultados.append(r)
        guardar_matriz_confusion(nombre, y_pr, y_pred, etiquetas)
        informe = classification_report(
            y_pr, y_pred, target_names=etiquetas, digits=3
        )
        (ML / f"informe_clasificacion_{nombre}.txt").write_text(informe, encoding="utf-8")
        print(
            f"  {nombre:14s} CV f1_macro={r['f1_macro_cv_media']:.3f}±{r['f1_macro_cv_desv']:.3f}  "
            f"test acc={r['accuracy']:.3f} f1_macro={r['f1_macro']:.3f}"
        )
        import joblib

        joblib.dump(modelo, MODELOS / f"clasificador_{nombre}.joblib")

    if "xgboost" in busqueda.best_params_ or True:
        print(f"  mejores hiperparámetros XGBoost: {busqueda.best_params_}")

    # Importancia de variables del mejor XGBoost.
    xgb_modelo = xgb_best.named_steps["modelo"]
    nombres = (
        NUMERICAS
        + BINARIAS
        + list(
            xgb_best.named_steps["pre"]
            .named_transformers_["cat"]
            .get_feature_names_out(CATEGORICAS)
        )
    )
    importancia = xgb_modelo.feature_importances_
    orden = np.argsort(importancia)[::-1][:14]
    fig, ax = plt.subplots(figsize=(7.5, 5))
    ax.barh([nombres[i] for i in orden][::-1], importancia[orden][::-1], color="#2e7d5b")
    ax.set_xlabel("Importancia")
    ax.set_title("Importancia de variables · XGBoost (clasificación)")
    fig.tight_layout()
    fig.savefig(FIGURAS / "importancia_xgboost.png", dpi=150)
    plt.close(fig)

    return resultados


def predecir_danos(df: pd.DataFrame) -> list[dict]:
    print("\n=== Tarea 2: predicción de los daños económicos (regresión) ===")
    sub = df[df["tiene_danos"] == 1].copy()
    caracteristicas = [
        "anio", "eventos", "log_fallecimientos", "log_afectados", "tipo", "region",
    ]
    X = sub[caracteristicas]
    y = sub["log_danos"]

    pre = ColumnTransformer(
        [
            (
                "num",
                StandardScaler(),
                ["anio", "eventos", "log_fallecimientos", "log_afectados"],
            ),
            ("cat", OneHotEncoder(handle_unknown="ignore"), ["tipo", "region"]),
        ]
    )
    X_ent, X_pr, y_ent, y_pr = train_test_split(
        X, y, test_size=0.25, random_state=RANDOM_STATE
    )

    xgb = Pipeline(
        [
            ("pre", pre),
            (
                "modelo",
                XGBRegressor(n_jobs=4, random_state=RANDOM_STATE),
            ),
        ]
    )
    rejilla = {
        "modelo__n_estimators": [300, 500],
        "modelo__max_depth": [4, 6],
        "modelo__learning_rate": [0.05, 0.1],
    }
    print("  ajustando XGBoost con GridSearchCV (5 pliegues)…")
    busqueda = GridSearchCV(xgb, rejilla, cv=PLIEGUES, scoring="r2", n_jobs=1)
    busqueda.fit(X_ent, y_ent)
    xgb_best = busqueda.best_estimator_

    nn = Pipeline(
        [
            ("pre", pre),
            (
                "modelo",
                MLPRegressor(
                    hidden_layer_sizes=(128, 64),
                    max_iter=800,
                    early_stopping=True,
                    random_state=RANDOM_STATE,
                ),
            ),
        ]
    )

    resultados = []
    for nombre, modelo in (("xgboost", xgb_best), ("red_neuronal", nn)):
        cv = cross_val_score(modelo, X_ent, y_ent, cv=PLIEGUES, scoring="r2", n_jobs=1)
        modelo.fit(X_ent, y_ent)
        y_pred = modelo.predict(X_pr)
        r2 = r2_score(y_pr, y_pred)
        r = {
            "modelo": nombre,
            "r2_cv_media": round(float(cv.mean()), 4),
            "r2_cv_desv": round(float(cv.std()), 4),
            "r2": round(float(r2), 4),
            "rmse": round(float(np.sqrt(mean_squared_error(y_pr, y_pred))), 3),
            "mae": round(float(mean_absolute_error(y_pr, y_pred)), 3),
        }
        resultados.append(r)
        print(
            f"  {nombre:14s} CV R²={r['r2_cv_media']:.3f}±{r['r2_cv_desv']:.3f}  "
            f"test R²={r['r2']:.3f} RMSE={r['rmse']:.3f}"
        )

        fig, ax = plt.subplots(figsize=(5.5, 5))
        ax.scatter(y_pr, y_pred, s=12, alpha=0.4, color="#2e7d5b")
        limite = [min(y_pr.min(), y_pred.min()), max(y_pr.max(), y_pred.max())]
        ax.plot(limite, limite, "--", color="#c0392b", lw=1.2)
        ax.set_xlabel("Real (log1p daños)")
        ax.set_ylabel("Predicción (log1p daños)")
        ax.set_title(f"Daños predichos vs reales · {nombre}")
        fig.tight_layout()
        fig.savefig(FIGURAS / f"regresion_{nombre}.png", dpi=150)
        plt.close(fig)

        import joblib

        joblib.dump(modelo, MODELOS / f"regresor_{nombre}.joblib")

    print(f"  mejores hiperparámetros XGBoost: {busqueda.best_params_}")
    return resultados


def comparar(resultados_clas: list, resultados_reg: list) -> None:
    nombres = [r["modelo"] for r in resultados_clas]
    f1 = [r["f1_macro"] for r in resultados_clas]
    acc = [r["accuracy"] for r in resultados_clas]
    r2 = [r["r2"] for r in resultados_reg]

    fig, ax = plt.subplots(1, 2, figsize=(10, 4))
    x = np.arange(len(nombres))
    ax[0].bar(x - 0.18, acc, 0.36, label="Exactitud (test)", color="#2e7d5b")
    ax[0].bar(x + 0.18, f1, 0.36, label="F1 macro (test)", color="#7f8c8d")
    ax[0].set_xticks(x)
    ax[0].set_xticklabels(nombres)
    ax[0].set_ylim(0, 1)
    ax[0].set_title("Clasificación del tipo de desastre")
    ax[0].legend()

    ax[1].bar(x, r2, 0.5, color="#c0392b")
    ax[1].set_xticks(x)
    ax[1].set_xticklabels(nombres)
    ax[1].set_title("Regresión de daños (R², test)")
    fig.tight_layout()
    fig.savefig(FIGURAS / "comparacion_modelos.png", dpi=150)
    plt.close(fig)


def main() -> None:
    df = cargar()
    resultados_clas = clasificar(df)
    resultados_reg = predecir_danos(df)
    comparar(resultados_clas, resultados_reg)

    salida = {"clasificacion": resultados_clas, "regresion": resultados_reg}
    (ML / "resultados.json").write_text(
        json.dumps(salida, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print("\nResultados guardados en ml/resultados.json y figuras en ml/figuras/.")


if __name__ == "__main__":
    main()
