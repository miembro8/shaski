# Chaski · ¿a quién llamar este mes?

App para el gestor del banco que atiende a los clientes con más chance de pedir un crédito el mes siguiente.
**Chaski**, la mascota de Deepthink, es el ayudante: ordena a los clientes de septiembre con la probabilidad
del modelo simple de 50 variables y deja registrar el resultado de cada llamada.

Equipo **Deepthink** · Data League 2026, Reto 1 (3.er puesto de 19 con el modelo grande; este MVP usa el simple de 50).

## Qué hay aquí

| Carpeta | Qué tiene |
|---|---|
| `app/` | La app web (HTML, CSS y JavaScript, sin compilar). Es lo que publica Cloudflare. |
| `wrangler.jsonc` | Le dice a Cloudflare que publique la carpeta `app/` en el Worker `shaski`. |
| `supabase/` | El SQL que crea las tablas, el acceso y el registro de usuarios en Supabase. |
| `modelo/` | El cuaderno del modelo simple de 50 (se corre en Kaggle) y su ficha técnica. |
| `scripts/` | Pasan las predicciones del modelo a la base de datos y a las cifras de la app. |

**Aquí no hay datos de clientes.** Los datos de la competencia y las predicciones por cliente viven solo en
Supabase, detrás del inicio de sesión. La app publicada solo tiene la interfaz y cifras totales.

## Cómo funciona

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
  Después entra con su correo y contraseña.
- Las tablas tienen RLS: sin sesión, o con una cuenta que no es gestor, no se ve ningún cliente.

## Puesta en marcha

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

## El modelo

El simple de 50 es el promedio de 6 partes: 3 modelos de árboles (dos LightGBM y un CatBoost), cada uno
entrenado de 2 formas. Aprende de mayo a agosto de 2025 y predice septiembre.

- Validación hacia adelante (aprende de mayo a julio y se mide en agosto): **AUC 0,7364**.
- En el leaderboard privado de la competencia: **0,732328**.
- En agosto, del 20% que el modelo marcaba primero tomaron crédito 42 de cada 100 (al azar, 19).

Detalles en [`modelo/LEEME.md`](modelo/LEEME.md).

## Cada mes

1. Corre el cuaderno de `modelo/` en Kaggle con el mes nuevo y descarga las probabilidades.
2. Repite el paso 2 de la puesta en marcha (vacía antes `chaski_clientes` y `chaski_gestiones` si es un mes nuevo).
3. Rehaz `app/datos.js` y súbelo a GitHub: Cloudflare publica la web nueva solo.
