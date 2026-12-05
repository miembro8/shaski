# Deepthink · Data League 2026, Reto 1: «Anticipa quién tomará un crédito»

**El problema.** Cada mes el banco solo puede llamar a una parte de sus clientes. Queremos saber a quiénes llamar primero:
los que tienen más probabilidad de tomar un crédito el mes siguiente.

**La solución.** Un modelo de árboles, el **simple de 50 variables**, que ordena a los clientes según esa probabilidad,
y **Chaski**, una app web donde el gestor ve a quién llamar y anota cómo le fue.

## La métrica

| | |
|---|---|
| **Métrica** | **ROC AUC**, la de la competencia |
| **Envío a Kaggle que reproduce este código** | `20_simple_50_dos_formas.csv` |
| **Ranking privado** | **0,732328** |
| **Ranking público** | 0,728046 |
| **Validación temporal** (aprende con mayo, junio y julio; predice agosto) | 0,73640 |

Una corrida completa en Kaggle volvió a dar el archivo enviado, fila por fila (diferencia máxima 0,000001).
Su huella: 68.248 filas y probabilidad promedio **0,192798**.

Nuestro 3.er puesto (privado 0,733995) fue con el modelo grande de 156 variables. Aquí va el **simple de 50**, el más
parsimonioso: un tercio de las variables, la mitad del tiempo y 0,0017 menos de AUC. Cómo funciona, cómo se validó y por qué
lo elegimos: **[MODELO.md](MODELO.md)**.

## Qué hay en cada carpeta

| Carpeta o archivo | Qué tiene |
|---|---|
| [`data/`](data/) | Vacía. Aquí van `entrenamiento.csv` y `prueba.csv` de la competencia ([cómo](data/README.md)). Los datos no se publican. |
| [`notebooks/`](notebooks/) | `deepthink_simple_50.ipynb`: el análisis completo (problema, EDA, vacíos y atípicos, pipeline, validación hacia adelante, modelos probados, las 50 variables) y el entrenamiento final. Es el que corrimos en Kaggle. |
| [`src/`](src/) | El mismo código del cuaderno, separado en pasos y sin gráficos: `preparar.py` (datos y variables), `modelo.py` (LightGBM y CatBoost), `validar.py` (mayo a julio → agosto) y `entrenar_y_predecir.py` (75 modelos y predicción de septiembre). |
| [`models/`](models/) | `modelo_simple_50.json`: la ficha del modelo (variables, partes, semillas, parámetros y cómo combinarlos). Al entrenar aquí quedan también los 75 modelos y el archivo para Kaggle. |
| [`requirements.txt`](requirements.txt) | Las librerías y sus versiones. |
| [`MODELO.md`](MODELO.md) | El modelo explicado en detalle. |
| [`app/`](app/) | Chaski, la app web del MVP (HTML, CSS y JavaScript, sin compilar). |
| [`supabase/`](supabase/) | El SQL que crea la base de datos de la app: tablas, permisos, registro y costos de las llamadas. |
| [`scripts/`](scripts/) | Pasan las predicciones del modelo a la base de datos y a las cifras de la app. |
| `wrangler.jsonc` | Le dice a Cloudflare que publique `app/`. |

## Cómo reproducir el envío, paso a paso

### Opción A: en Kaggle (la que usamos)

1. Crea un cuaderno en Kaggle con [`notebooks/deepthink_simple_50.ipynb`](notebooks/deepthink_simple_50.ipynb)
   (*File → Import Notebook*).
2. Agrega los datos de la competencia (*Add Input* → la competencia del Reto 1). El cuaderno busca `entrenamiento.csv`
   solo en `/kaggle/input`.
3. Las celdas que tardan (validación y entrenamiento) vienen comentadas para poder presentar el cuaderno rápido.
   Selecciona cada una y presiona `Ctrl + /` para activarla. Están en las secciones 5, 7.5, 9 y 10.
4. Deja `PRUEBA_RAPIDA = False` y corre todo (*Run All*). Tarda unos 65 minutos con CPU.
5. Sale `modelo_simple_50_septiembre.csv`. Su promedio debe dar 0,192798. Ese archivo es el que se sube a la competencia.

### Opción B: en tu computadora, con `src/`

```
git clone https://github.com/miembro8/shaski.git
cd shaski
python -m venv .venv
.venv\Scripts\activate            # en Mac o Linux: source .venv/bin/activate
pip install -r requirements.txt
```

Pon `entrenamiento.csv` y `prueba.csv` en `data/`. Después:

```
python src/validar.py               # validación: aprende con mayo a julio y mide agosto. Debe dar AUC 0,73640
python src/entrenar_y_predecir.py   # entrena los 75 modelos con mayo a agosto y predice septiembre
```

El segundo deja en `models/` el archivo `modelo_simple_50_septiembre.csv` para Kaggle, la ficha y los 75 modelos.
Al final carga los modelos guardados, predice otra vez y compara.

`src/` tiene el mismo código del cuaderno; la corrida que comprobamos fila por fila es la del cuaderno en Kaggle (opción A).

---

## El MVP: Chaski · ¿a quién llamar este mes?

App web para el gestor del banco. **Chaski**, la mascota de Deepthink, ordena a los clientes de septiembre con la
probabilidad del simple de 50, muestra por qué conviene llamar a cada uno y deja registrar el resultado de cada llamada.

**En línea:** https://shaski.jennylojan2014.workers.dev (se entra con cuenta; solo pueden registrarse los correos del equipo).

**Aquí no hay datos de clientes.** Los datos de la competencia y las predicciones por cliente viven solo en
Supabase, detrás del inicio de sesión. La app publicada solo tiene la interfaz y cifras totales.

### Cómo funciona

```
Kaggle (cuaderno del modelo) ──► probabilidades.csv ──► scripts/armar_clientes.py ──► clientes.json ──► Supabase
                                                                         └──► resumen.json ──► app/datos.js
GitHub (main) ──► Cloudflare publica app/ ──► el gestor entra con su cuenta ──► lee y guarda en Supabase (con permisos por fila)
```

- **Supabase** guarda `chaski_clientes` (solo lectura), `chaski_gestiones` (el resultado de cada llamada),
  `chaski_gestores` (quién puede ver datos) y `chaski_costos` (cuánto cuesta cada llamada, en 3 escenarios).
- **Óptimo de llamadas** (pantalla *Campaña*): con la tabla de costos y una ganancia por crédito que pone el gestor,
  la app calcula la ganancia neta = créditos esperados × ganancia − costo de las llamadas, y el % de clientes donde es
  máxima. Conviene llamar a un cliente mientras su probabilidad sea al menos *costo por cliente contactado ÷ ganancia*.
- **Registro**: la primera vez cada gestor crea su cuenta con su nombre, correo y contraseña. Solo pueden registrarse
  los correos que están en la **lista del equipo** (`chaski_gestores`); con otro correo la cuenta no se crea.
- Las tablas tienen RLS: sin sesión, o con una cuenta que no es gestor, no se ve ningún cliente.

### Puesta en marcha

1. **Supabase** (proyecto nuevo):
   - En `supabase/1_crear_tablas.sql` pon los correos de tu equipo en la lista (donde dice `gestor1@ejemplo.com`),
     y cambia `CAMBIA-ESTE-TOKEN` y la fecha de vencimiento. Pega el archivo en *SQL Editor* y dale **Run**.
   - Para agregar a alguien después: `insert into public.chaski_gestores (email) values ('su_correo@ejemplo.com');`
   - En *Authentication → Sign In / Providers → Email*, apaga **Confirm email** (si no, cada gestor tiene que confirmar su correo).
2. **Cargar los clientes** (desde tu computadora, con los datos que no están en el repositorio):
   ```
   python scripts/armar_clientes.py <prueba.csv> <probabilidades.csv> salida/
   node scripts/cargar_clientes.mjs https://<proyecto>.supabase.co <llave_publicable> <token> salida/clientes.json
   ```
   Después corre `supabase/2_terminar_carga.sql` para cerrar el permiso de carga, y `supabase/3_tabla_costos.sql`
   para la tabla de costos de las llamadas.
3. **App**: pon la URL del proyecto y la llave publicable (`sb_publishable_...`) en `app/config.js`.
   Si cambian las predicciones, rehaz las cifras con `python scripts/armar_datos_js.py salida/resumen.json app/datos.js`.
4. **Cloudflare**: la web es el Worker `shaski` conectado a este repositorio.
   En *Workers & Pages → shaski → Settings → Builds → Connect* se elige este repo y la rama `main`,
   sin comando de build y con el de deploy por defecto (`npx wrangler deploy`). `wrangler.jsonc` le dice que publique `app/`.
   Desde ahí, **cada cambio que se sube a `main` se publica solo**.

Para probar en tu computadora: `python -m http.server 8787 --directory app` y abre http://localhost:8787.

### Cada mes

1. Corre el cuaderno de `notebooks/` en Kaggle con el mes nuevo y descarga las probabilidades.
2. Repite el paso 2 de la puesta en marcha (vacía antes `chaski_clientes` y `chaski_gestiones` si es un mes nuevo).
3. Rehaz `app/datos.js` y súbelo a GitHub: Cloudflare publica la web nueva solo.
