# data/

Esta carpeta va vacía en el repositorio: los datos de la competencia no se publican.

Descarga los dos archivos de la competencia **Data League 2026 · Reto 1: «Anticipa quién tomará un crédito»** (Kaggle)
y ponlos aquí, con estos nombres:

| Archivo | Qué tiene | Filas |
|---|---|--:|
| `entrenamiento.csv` | Mayo a agosto de 2025, con la respuesta `TARGET` | 272.730 |
| `prueba.csv` | Septiembre de 2025, sin respuesta | 68.248 |

Columnas: `ID_REGISTRO`, `FECHA`, `TARGET` (solo en entrenamiento) y las 47 variables del cliente.

```
data/
├── entrenamiento.csv
└── prueba.csv
```

`src/preparar.py` los busca aquí. En Kaggle no hace falta copiarlos: se agregan los datos de la competencia al cuaderno y
el código los busca en `/kaggle/input`.
