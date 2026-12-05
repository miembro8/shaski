# El modelo simple de 50 variables

| Archivo | Qué es |
|---|---|
| `deepthink_simple_50.ipynb` | El cuaderno completo: datos, EDA, variables, validación hacia adelante, entrenamiento final y predicción de septiembre. Se corre en Kaggle con los datos de la competencia. |
| `modelo_simple_50.json` | La ficha técnica: las 50 variables, las 6 partes, sus semillas y parámetros, y cómo se combinan. |

## Qué predice

La probabilidad de que el cliente tome un crédito el mes siguiente (`TARGET = 1`).
Aprende de mayo, junio, julio y agosto de 2025, y predice septiembre.

## Cómo está hecho

Es el promedio de 6 partes. Cada parte promedia varias semillas:

| Parte | Modelo | Variables |
|---|---|---|
| LightGBM 40 | LightGBM | 40 |
| CatBoost 40 | CatBoost | 40 |
| LightGBM al azar 30 | LightGBM con `extra_trees` | 30 |

Cada una se entrena de 2 formas: "como siempre" y "julio corregido". En total suman 50 variables distintas.

## Qué tan bueno es

- **Validación hacia adelante**: aprende de mayo a julio y se mide en agosto, como al predecir septiembre. **AUC 0,7364.**
- **Leaderboard de la competencia**: público 0,728046 y privado **0,732328**.
- **Agosto, por grupos de 10%**: el grupo más bajo tomó crédito en un 3,6% y el más alto en un 49,9%.
  El 20% prioritario reunió al 43% de todos los que tomaron.

Durante el concurso medíamos repartiendo a los clientes en 2 grupos. Para medir junio y julio, esa forma aprendía con
meses posteriores, y eso no es correcto para un modelo que tiene que predecir el futuro. Por eso la dejamos: la medida
que vale es la validación hacia adelante. La ficha técnica todavía guarda esos números viejos en `validacion_2_grupos`,
solo como registro.

## Notas

- El cuaderno no trae salidas. En el repositorio se reemplazaron 6 códigos de clientes por `CLIENTE_1` … `CLIENTE_6`.
  Están en las celdas que comparan el archivo enviado a Kaggle, que es solo un registro.
- Los modelos entrenados (`.txt` de LightGBM y `.cbm` de CatBoost) quedan en la salida del cuaderno en Kaggle, que es privada.
- Las señales de la ficha del cliente en la app no salen del modelo. Son reglas simples (`scripts/senales.py`) y no usan edad ni género.
