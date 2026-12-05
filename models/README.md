# models/

| Archivo | Qué es |
|---|---|
| `modelo_simple_50.json` | La ficha del modelo simple de 50: las 50 variables, las 6 partes, sus semillas y parámetros, los nombres de los 75 archivos y cómo combinarlos. Viene de la corrida completa en Kaggle. |

Los 75 modelos entrenados (`.txt` de LightGBM y `.cbm` de CatBoost) no están en el repositorio. Se crean aquí, en
`models/modelo_simple_50_modelos/`, al correr `python src/entrenar_y_predecir.py`, o en la salida del cuaderno en Kaggle.
Ese paso también deja aquí `modelo_simple_50_septiembre.csv`, el archivo para la competencia.

**Cómo predecir con los modelos guardados** (lo mismo que hace `predecir_con_lo_guardado` en `src/entrenar_y_predecir.py`):

1. Cada modelo da un puntaje interno (`raw score`) y se pasa a probabilidad: `1 / (1 + exp(−puntaje))`.
2. Cada parte promedia las probabilidades de sus semillas.
3. La probabilidad final es el promedio de las 6 partes de `promedio_de`.
