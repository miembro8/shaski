# El modelo simple de 50 variables

**Equipo Deepthink · Data League 2026 · Reto 1: «Anticipa quién tomará un crédito»**

Es el modelo que presentamos: el más parsimonioso de los que probamos. Usa 50 variables (el más fuerte usa 156)
y pierde solo 0,0017 de AUC en el ranking privado.

| | |
|---|---|
| **Qué predice** | La probabilidad de que un cliente tome un crédito el mes siguiente (`TARGET = 1`) |
| **Métrica** | ROC AUC, la de la competencia |
| **Validación** | Temporal, hacia adelante: aprende con **mayo, junio y julio** y predice **agosto** |
| **AUC en agosto** | **0,73640** |
| **Envío a Kaggle** | `20_simple_50_dos_formas.csv`: **público 0,728046 · privado 0,732328** (6.º de 19 si hubiera sido nuestro único envío) |
| **Qué es** | El promedio de 6 partes: 3 modelos de árboles (2 LightGBM y 1 CatBoost), cada uno entrenado de 2 formas. Son 75 modelos en total |
| **Código** | [`notebooks/deepthink_simple_50.ipynb`](notebooks/deepthink_simple_50.ipynb). La ficha técnica está en [`models/modelo_simple_50.json`](models/modelo_simple_50.json) |

---

## 1. El problema

**Pregunta del banco:** si este mes solo podemos llamar a una parte de los clientes, ¿a quiénes llamamos primero?

- Cada fila es un cliente en un mes. `TARGET = 1` si tomó un crédito el mes siguiente.
- Hay 4 meses con respuesta (mayo a agosto de 2025). Septiembre viene sin respuesta: es el que hay que predecir.
- **La métrica es ROC AUC.** Si tomamos al azar un cliente que sí tomó crédito y uno que no, el AUC dice con qué frecuencia
  el modelo le da más probabilidad al que sí lo tomó. **0,5** es tirar una moneda y **1,0** es ordenar perfecto.
  Solo importa **el orden** de los clientes, y por eso el modelo sirve para decidir a quién llamar primero.

## 2. Los datos

| Mes | Clientes | Toman crédito | % |
|---|--:|--:|--:|
| Mayo | 67.069 | 12.177 | 18,2% |
| Junio | 68.622 | 12.497 | 18,2% |
| Julio | 68.525 | 19.460 | **28,4%** |
| Agosto | 68.514 | 13.267 | 19,4% |
| Septiembre (a predecir) | 68.248 | — | — |

- Hay 47 variables: datos del cliente (edad, ingreso, estado civil…), sus créditos en la entidad y su deuda en todo el
  sistema financiero.
- **Calidad.** Casi no hay vacíos: el que más tiene es nivel educativo, con 1,1%. Ningún ID se repite y septiembre
  no trae categorías nuevas.
- **Estabilidad.** El PSI de las 43 variables numéricas queda por debajo de 0,10 en todos los pasos entre meses.
  El mayor es 0,044. Septiembre se parece a los meses con los que aprende el modelo.
- **Ninguna variable sola pasa de AUC 0,67.** La mejor es en cuántas entidades tiene deuda de consumo (0,661).
  Para llegar a 0,73 hay que juntar muchas señales.
- **Julio es raro: 28,4%**, contra 18-19% de los otros meses. Lo explicamos en la sección 5.3.

## 3. Cómo lo validamos: hacia adelante (mayo, junio y julio → agosto)

Septiembre no tiene respuesta, así que simulamos esa misma tarea un mes antes. **El modelo aprende solo con el pasado y
predice un mes que no vio**, igual que cuando aprende con mayo a agosto para predecir septiembre.

| | Meses | Filas |
|---|---|--:|
| **Aprende con** | mayo, junio y julio | 204.216 |
| **Se mide en** | agosto | 68.514 |

**Reglas para que no se filtre información:**

- **Nada de agosto ni de septiembre entra a aprender**: ni sus respuestas ni sus clientes como referencia.
- **El `TARGET` nunca es una variable.**
- **Dos variables comparan al cliente con otros clientes**: su ingreso contra el de gente de su edad y educación, y su
  puesto en uso de tarjeta dentro de su nivel educativo. Mientras medimos, esas comparaciones se hacen **solo contra mayo a julio**.
  De ellas, el simple usa solo una: el cambio en un mes de su ingreso contra sus pares.
- **Los cambios solo miran hacia atrás**: el dato de este mes menos el del mes anterior.
- **El AUC se calcula con las respuestas de agosto tal como vinieron.**
- **Julio entra como vino.** Para corregirlo hacen falta las respuestas de agosto, y agosto es el examen.

**Semillas.** Para que alcance el tiempo, la validación usa 5 semillas en el LightGBM 40, 2 en el CatBoost 40 y 5 en el
LightGBM al azar. El modelo final usa más.

### 3.1 Resultado

| | Variables | Semillas | AUC en agosto |
|---|--:|--:|--:|
| LightGBM 40 | 40 | 5 | 0,73272 |
| CatBoost 40 | 40 | 2 | 0,73465 |
| LightGBM al azar 30 | 30 | 5 | 0,73452 |
| **Simple de 50 (promedio de los 3)** | **50** | | **0,73640** |

- **El promedio le gana a cada modelo solo:** 0,00175 más que el mejor de los tres. Los tres se equivocan en clientes distintos.
- **La validación ordena a nuestros 3 finalistas igual que el ranking privado de Kaggle:**

| | Agosto, hacia adelante | Público | Privado |
|---|--:|--:|--:|
| Grande nuevo (156 variables) | 0,73864 | 0,729353 | 0,733995 |
| Grande anterior (143) | 0,73780 | 0,728614 | 0,733065 |
| **Simple de 50** | **0,73640** | **0,728046** | **0,732328** |

- La nota de agosto sale más alta que la del privado (0,7364 contra 0,7323). Por eso un modelo se compara con otros
  medidos igual, no con el número suelto.

### 3.2 Qué significa para el banco

Partimos a los clientes de agosto en 10 grupos iguales según la probabilidad del modelo, del 1 (menos probable) al 10 (más probable):

| Grupo | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| **% que tomó crédito** | 3,6 | 6,2 | 9,0 | 11,1 | 14,7 | 18,0 | 21,6 | 25,9 | 33,6 | **49,9** |

- **Si el banco llama al 20% con más probabilidad, de cada 100 toman 42.** Llamando al azar serían 19.
  Ese 20% reúne al **43% de todos los que tomaron crédito**.
- Los 10 grupos suben en escalera: del 3,6% al 49,9%, unas 14 veces más.
- **El modelo ordena mejor cuando reconoce a la persona en el mes anterior** (sección 4.2): AUC 0,7440 con pareja en julio
  (57.483 clientes) y 0,6966 sin pareja (11.031).

### 3.3 Lo que hay que tener en cuenta

- **Es un solo mes de examen.** Una diferencia chica entre dos modelos podría cambiar con otro mes.
- **No mide la forma «julio corregido»**, que el modelo final usa en la mitad de sus partes (sección 5.3).
- **Julio tal como vino trae créditos de agosto** de unas 8.198 personas. Al aprender con julio, el modelo puede ver parte
  de la respuesta de agosto de esas personas por otro camino. Eso puede subir un poco la nota de agosto, y no se puede
  evitar sin mirar las respuestas de agosto.
- **Cómo elegimos.** Durante el concurso medíamos repartiendo a los clientes en 2 grupos. Para medir junio y julio, esa forma
  aprendía con meses posteriores, así que la dejamos. La medida que vale es esta validación hacia adelante.

## 4. Qué mira el modelo: las 50 variables

```
47 variables del mes
 └─ variables creadas: preguntas de un asesor (¿cuánto paga al mes?, ¿cuánto debe afuera?…)
     └─ reconocer a la misma persona en el mes anterior
         └─ cambios: el dato de este mes menos el del mes anterior (EN_UN_MES_…)
             └─ 50 variables: 23 originales + 13 creadas + 1 cruce + 13 cambios
```

### 4.1 Variables creadas

Todas se calculan con datos del mismo mes. Si una división da infinito, queda vacía.

| Variable | Fórmula | Qué dice |
|---|---|---|
| `PAGO_DEL_MES` | `SALCAP_TOT_RCC × SOW_ENT / 100 − SALDO_VIGENTE` | Cuánto bajó su deuda aquí en el último mes |
| `CUOTA_ESTIMADA` | `saldo × i / (1 − (1 + i)^(−n))`, con `i = (1 + TASA_MAXIMA_ACTUAL_ENT/100)^(1/12) − 1` y `n = MESES_PENDIENTES_MAX` (mínimo 1) | Cuánto paga al mes aquí |
| `PARTE_DE_SU_HISTORIA_AQUI` | `ANTIGUEDAD_PRIMER_DESEM_ENT / ANTIGUEDAD_SF` | Qué parte de su vida financiera ha sido con nosotros |
| `DEUDA_POR_ENTIDAD` | `SALCAP_TOT_RCC / NROENT_TOT_RCC` | Su deuda dividida entre sus entidades |
| `PARTE_CONSUMO` | `SALDO_CONSUMO_PROM_RCC_ULT3M / SALCAP_TOT_RCC` | Qué parte de su deuda es de consumo |
| `PARTE_CONVENIO` | `SALDO_CONVENIO_PROM_RCC_ULT12M / SALCAP_TOT_RCC` | Qué parte de su deuda es por convenio |
| `OTRA_DEUDA` | `SALCAP_TOT_RCC − SALDO_CONSUMO_PROM_RCC_ULT3M − SALDO_CONVENIO_PROM_RCC_ULT12M` | Deuda que no es de consumo ni de convenio (negocio, vivienda). Es aproximada: a veces sale negativa |
| `DEUDA_FUERA` | `SALCAP_TOT_RCC − SALCAP_TOT_RCC × SOW_ENT / 100` | Cuánto debe fuera de nuestra entidad |
| `DEUDA_OTRAS_CAJAS` | `SALCAP_TOT_RCC × (SALDO_CMAC_ENTRE_SALDOTOT − SOW_ENT) / 100` | Cuánto debe en otras cajas municipales |
| `EDAD_AL_ENTRAR_SF` | `EDAD − ANTIGUEDAD_SF / 12` | A qué edad empezó en el sistema financiero |
| `MESES_SIN_CREDITO` | `min(max(ANTIGUEDAD_PRIMER_DESEM_ENT, 1), 60) − NRO_MESES_ACTIVO_ENT_ULT60M` | Cuántos meses estuvo sin crédito aquí (en 5 años) |
| `CREDITO_EN_SUELDOS` | `SALDO_VIGENTE / (1 − AVANCE_MONTO_MAX/100) / INGRESO` | El monto original de su crédito, medido en sueldos |
| `PLAZO_VS_COSTUMBRE` | `(PLAZO_MESES_MIN_ORI / 30,4) / PLAZO_PROM_MESES_ENT` | El plazo de su crédito contra el que suele tomar (el primero viene en días) |
| `SOW_ENT__ENTRE__MESES_PENDIENTES_MAX` *(cruce)* | `SOW_ENT / MESES_PENDIENTES_MAX` | Qué % de su deuda está aquí, entre los meses que le faltan |

Dos creadas entran solo como cambio contra el mes anterior:

- `INGRESO_VS_PARES` = su ingreso / la mediana del ingreso de la gente de su misma década de edad y nivel educativo.
- `PRESTAMO_TIPICO_EN_SUELDOS` = `PROM_INC_RCC_ULT60M / INGRESO`: cuánto suele crecer su deuda, medido en sueldos.

### 4.2 Reconocer a la misma persona: los cambios

Los IDs nunca se repiten entre meses, pero **del 83 al 85% de los clientes de cada mes ya estaba el mes anterior con otro ID**.
Lo reconocemos por su **perfil**, datos que no cambian de un mes a otro:

1. **Ficha 1:** día de su primer crédito con la entidad (sale de `ANTIGUEDAD_PRIMER_DESEM_ENT` y la fecha) + género + total que le prestamos.
2. **Ficha 2**, para los que faltan: día de su primer crédito + género + mes en que entró al sistema + edad + educación.
3. Solo aceptamos parejas **únicas**: si la ficha se repite dentro de un mes, no se empareja.

**Prueba de que es la misma persona:** con datos que no usamos para buscar la pareja, el ingreso coincide en el 99,6% de
las parejas (entre clientes al azar, 0,0%). El estado civil y el tipo de vivienda coinciden en el 99,9% (al azar, 53% y 45%).

Con la pareja calculamos **cuánto cambió cada dato en un mes**: `EN_UN_MES_X = X de este mes − X de su pareja del mes anterior`.
Si no tiene pareja, el cambio queda vacío. No inventamos su historia.

### 4.3 La lista completa

**«De menos a más»**: ordenamos a los clientes de menor a mayor en la variable. 1,00 es lo normal. `0,59 → 2,02` quiere decir
que los de abajo toman crédito 0,59 veces lo normal y los de arriba 2,02 veces. ⭐ marca las creadas.
**Lista 40** la usan el LightGBM 40 y el CatBoost 40. **Lista 30** la usa el LightGBM al azar.

| Variable | Qué dice | De menos a más | Por qué ayuda | 40 | 30 |
|---|---|---|---|:-:|:-:|
| `NROENT_DIR_CONSUMO_RCC_3M` | En cuántas entidades tuvo deuda de consumo (3 meses) | 0,59 → 2,02 | El que ya se presta en varios sitios se vuelve a prestar | ✅ | ✅ |
| `MTOUSO_TARJETA_RCC` | Cuánto tiene usado de sus tarjetas | 0,72 → 1,69 | Usar la tarjeta ya es usar crédito. El 71% no la usa | ✅ | ✅ |
| `NROENT_USO_TARJ_RCC` | En cuántas entidades usa tarjeta | 0,72 → 1,69 | Lo mismo, contado en entidades | ✅ | ✅ |
| `SOW_ENT` | Qué % de su deuda está con nosotros | 1,36 → 0,62 | El que solo trabaja con nosotros toma menos | ✅ | ✅ |
| `PROM_INC_RCC_ULT60M` | Cuánto creció su deuda en promedio (60 meses) | 1,25 → 0,59 | El de créditos chicos vuelve rápido | ✅ | ✅ |
| `TASA_MAXIMA_ACTUAL_ENT` | La tasa más alta que paga hoy aquí | 0,88 → 1,21 | Tasas altas = créditos chicos y cortos, que se renuevan | ✅ | ✅ |
| `RATIOSALDO_RCC_3M` | Si su deuda total subió o bajó en 3 meses | 1,04 → 1,37 | El que no la bajó sigue tomando crédito | ✅ | ✅ |
| `SALCAP_TOT_RCC` | Su deuda total en el sistema | 0,86 → 1,32 | El que más debe más se mueve con crédito | ✅ | ✅ |
| `SALDO_CMAC_ENTRE_SALDOTOT` | Qué % de su deuda está en cajas municipales | 1,17 → 0,96 | El que también debe a bancos toma más | ✅ | ✅ |
| `AVANCE_MONTO_MAX` | Qué % de su crédito ya pagó | 0,96 → 1,11 | El que ya casi termina vuelve a pedir | ✅ | ✅ |
| `MESES_VIG_CREORI_MIN` | Hace cuántos meses tomó su crédito más nuevo | 1,08 → 0,78 | El que no pide hace mucho sigue sin pedir | ✅ | ✅ |
| `NRO_DESEMBOLSOS_ENT_ULT60M` | Cuántos créditos tomó aquí (60 meses) | 0,93 → 1,21 | El que pidió seguido sigue pidiendo | ✅ | ✅ |
| `NRO_MESES_ACTIVO_ENT_ULT60M` | Cuántos meses tuvo crédito aquí (de 60) | 1,06 → 0,90 | El que siempre tuvo crédito suele tener uno largo | ✅ | ✅ |
| `INGRESO` | Su ingreso mensual | 0,87 → 1,18 | Con más ingreso le prestan más fácil | ✅ | ✅ |
| `ESTADO_CIVIL` | Su estado civil | conviviente 0,79 · casado 0,90 · soltero 1,05 | Cambia un poco entre grupos | ✅ | ✅ |
| `PEOR_ATRASO_RCC` | Su peor atraso, en días | 1,00 → 0,96 | El 98% no tiene atraso. Suma poco | ✅ | ✅ |
| `PAGO_DEL_MES` ⭐ | Cuánto bajó su deuda aquí en el mes | 0,89 → 1,53 | El que pagó de golpe queda listo para otro crédito | ✅ | ✅ |
| `CUOTA_ESTIMADA` ⭐ | Cuánto paga al mes aquí | 1,13 → 0,88 | Con una cuota grande le queda menos espacio | ✅ | ✅ |
| `PARTE_DE_SU_HISTORIA_AQUI` ⭐ | Qué parte de su vida financiera fue con nosotros | 1,12 → 0,84 | El que solo ha estado con nosotros toma menos | ✅ | ✅ |
| `OTRA_DEUDA` ⭐ | Deuda que no es de consumo ni convenio | 0,65 → 1,55 | Un negocio pide capital seguido | ✅ | ✅ |
| `DEUDA_FUERA` ⭐ | Cuánto debe fuera de nuestra entidad | 0,62 → 1,39 | El que debe afuera toma más | ✅ | |
| `DEUDA_POR_ENTIDAD` ⭐ | Deuda total entre sus entidades | 1,01 → 0,98 | Sola no separa. Sirve junto a las demás | ✅ | |
| `EDAD_AL_ENTRAR_SF` ⭐ | A qué edad empezó en el sistema | 1,19 → 0,74 | El que empezó joven está acostumbrado al crédito | ✅ | |
| `PARTE_CONSUMO` ⭐ | Qué parte de su deuda es de consumo | 0,81 → 0,80 | Toma más el que mezcla consumo con otra deuda (1,32) | ✅ | |
| `PARTE_CONVENIO` ⭐ | Qué parte de su deuda es por convenio | 1,03 → 0,94 | Los créditos por convenio son largos | ✅ | |
| `PLAZO_PROM_MESES_ENT` | Plazo promedio de sus créditos aquí | 1,22 → 0,84 | Con créditos cortos se vuelve a pedir antes | ✅ | |
| `SOW_ENT__ENTRE__MESES_PENDIENTES_MAX` ⭐ | % de deuda aquí entre meses que le faltan | 1,22 → 0,91 | Bajo en quien debe afuera y tiene un crédito largo aquí | ✅ | |
| `SALDO_CONSUMO_PROM_RCC_ULT3M` | Su deuda de consumo promedio (3 meses) | 0,66 → 1,19 | El que casi no tiene consumo toma mucho menos | | ✅ |
| `SALDO_CONVENIO_PROM_RCC_ULT12M` | Su deuda por convenio promedio (12 meses) | 1,03 → 0,94 | Se descuenta de planilla y es larga | | ✅ |
| `MONTO_DESEMBOLSADO_ENT` | Cuánto le hemos prestado en total | 1,13 → 0,94 | Los montos grandes tardan en pagarse | | ✅ |
| `EDAD` | Su edad | 1,12 → 0,81 | Los jóvenes piden más | | ✅ |
| `MESES_PENDIENTES_MAX` | Cuántos meses le faltan para terminar | 1,19 → 0,90 | Le falta poco, entonces renueva | | ✅ |
| `PLAZO_MESES_MIN_ORI` | Plazo original más corto (en días) | 1,21 → 0,84 | Con créditos cortos se vuelve a pedir antes | | ✅ |
| `MESES_SIN_CREDITO` ⭐ | Meses sin crédito aquí | 1,03 → 0,97 | Suma poco sola | | ✅ |
| `DEUDA_OTRAS_CAJAS` ⭐ | Cuánto debe en otras cajas municipales | 0,59 → 1,42 | Ya trabaja con la competencia | | ✅ |
| `CREDITO_EN_SUELDOS` ⭐ | Su crédito medido en sueldos | 1,27 → 0,78 | Debe pocos sueldos: le queda espacio | | ✅ |
| `PLAZO_VS_COSTUMBRE` ⭐ | Plazo de hoy contra el que suele tomar | 1,09 → 0,93 | Suma poco sola | | ✅ |

**Los 13 cambios contra el mes anterior** (todos en la lista 40). Separamos a los clientes de junio y agosto con pareja en
3 grupos. Cada número dice cuántas veces el crédito promedio toma ese grupo. Usamos junio y agosto porque julio viene inflado.

| Variable | Qué cambió | Bajó | No cambió | Subió |
|---|---|--:|--:|--:|
| `EN_UN_MES_NROENT_DIR_CONSUMO_RCC_3M` | Entidades con deuda de consumo | 1,36 | 0,94 | 1,42 |
| `EN_UN_MES_MTOUSO_TARJETA_RCC` | Uso de sus tarjetas | 1,65 | 0,71 | 1,72 |
| `EN_UN_MES_SOW_ENT` | % de su deuda con nosotros | 1,26 | 0,49 | 1,16 |
| `EN_UN_MES_RATIOSALDO_RCC_3M` | Deuda hoy contra hace 3 meses | 0,91 | 0,59 | 1,21 |
| `EN_UN_MES_NROENT_USO_TARJ_RCC` | Entidades donde usa tarjeta | 1,76 | 0,96 | 1,68 |
| `EN_UN_MES_SALDO_CONSUMO_PROM_RCC_ULT3M` | Deuda de consumo | 1,00 | 0,36 | 1,47 |
| `EN_UN_MES_SALDO_CONVENIO_PROM_RCC_ULT12M` | Deuda por convenio | 0,83 | 1,05 | 1,13 |
| `EN_UN_MES_MESES_VIG_CREORI_MIN` | Meses desde su crédito más nuevo | 1,02 | — | 1,00 |
| `EN_UN_MES_INGRESO` | Ingreso | 2,31 | 0,99 | 3,91 |
| `EN_UN_MES_PAGO_DEL_MES` | Cuánto pagó aquí en el mes | 1,06 | 0,26 | 0,95 |
| `EN_UN_MES_INGRESO_VS_PARES` | Su ingreso contra sus pares | 1,26 | 0,99 | 2,75 |
| `EN_UN_MES_PRESTAMO_TIPICO_EN_SUELDOS` | Cuánto suele crecer su deuda, en sueldos | 1,71 | 0,88 | 1,42 |
| `EN_UN_MES_PEOR_ATRASO_RCC` | Peor atraso | 0,97 | 1,00 | 1,08 |

**Lo que dicen:** el cliente que se queda quieto toma menos, y moverse, para arriba o para abajo, avisa.
Con el mismo uso de tarjetas que el mes anterior toma 0,71 veces el promedio. Si lo subió, 1,72 veces.

## 5. Cómo está armado

### 5.1 Tres modelos de árboles

| Modelo | Variables | Ajustes |
|---|---|---|
| **LightGBM 40** | lista 40 (27 de hoy + 13 cambios) | 300 árboles. En cada árbol mira la mitad de las variables (`feature_fraction 0,5`) |
| **CatBoost 40** | lista 40 | 1.200 árboles de profundidad 6, `learning_rate 0,05`, `Logloss` |
| **LightGBM al azar 30** | lista 30 (datos de hoy, sin cruces ni cambios) | 800 árboles con cortes al azar (`extra_trees`). Mira 21 de 30 variables por árbol (`feature_fraction 0,7`) |

Los dos LightGBM comparten: `objective binary`, `learning_rate 0,05`, `num_leaves 31`, `min_child_samples 200`,
`bagging_fraction 0,8`, `bagging_freq 1`. La única columna de texto, `ESTADO_CIVIL`, va como `category` de pandas en LightGBM y
como texto en CatBoost, con los vacíos como `SIN_DATO`. Los demás vacíos se dejan vacíos: los árboles aprenden hacia
qué lado mandarlos. Los valores extremos no se recortan, porque los árboles cortan por orden.

**Por qué dos tipos de modelo:** LightGBM y CatBoost arman los árboles de forma distinta y se equivocan en clientes distintos.
El promedio se equivoca menos.

### 5.2 Dos formas de entrenar

- **Como vino:** las respuestas tal como vinieron.
- **Julio corregido:** si la misma persona tiene `TARGET = 1` en julio y también en agosto, el 1 de julio pasa a 0.
  Así ese crédito se cuenta una sola vez, en agosto.

**Por qué corregir julio.** De los que tomaron crédito en agosto, **el 74,7% ya tenía `TARGET = 1` en julio**
(8.198 de 10.975). Entre otros meses seguidos es el 21-22%. Lo más probable es que la respuesta de julio cuente también
créditos de agosto. No pudimos confirmarlo con el banco. Con la corrección, julio baja de 28,4% a 16,4%.
Solo cambian las respuestas con las que aprende el modelo; el AUC siempre se mide con el `TARGET` como vino.

### 5.3 Las 6 partes y los 75 modelos

| # | Parte | Forma | Semillas |
|--:|---|---|---|
| 1 | LightGBM 40 | como vino | 20 (42 y 1 a 19) |
| 2 | CatBoost 40 | como vino | 10 (42 y 1 a 9) |
| 3 | LightGBM al azar 30 | como vino | 5 (21 a 25) |
| 4 | LightGBM 40 | julio corregido | 20 (42 y 1 a 19) |
| 5 | CatBoost 40 | julio corregido | 10 (42 y 1 a 9) |
| 6 | LightGBM al azar 30 | julio corregido | 10 (21 a 30) |
| | **Total** | | **75 modelos** |

**Cómo se arma la probabilidad de cada cliente:**

1. Cada modelo da un puntaje interno (`raw score`). Se pasa a probabilidad: `p = 1 / (1 + e^(−puntaje))`.
2. Cada parte promedia las probabilidades de sus semillas. Cada semilla cambia qué clientes y qué variables mira cada árbol,
   y promediarlas quita la suerte.
3. **El simple de 50 es el promedio de las 6 partes, todas con el mismo peso.**

## 6. El modelo final y el envío a Kaggle

- **Aprende con mayo, junio, julio y agosto** (272.730 filas) y **predice septiembre** (68.248 clientes).
- Entrenar los 75 modelos toma unos 65 minutos en Kaggle. Los CatBoost son los lentos: unos 2 minutos por semilla.
- El archivo enviado fue `20_simple_50_dos_formas.csv`: **público 0,728046 y privado 0,732328**. El promedio de las
  probabilidades es 0,192798.
- **Reproducción comprobada:** una corrida completa del cuaderno en Kaggle volvió a dar el mismo archivo, fila por fila
  (diferencia máxima 0,000001).
- Los 75 modelos se guardan en su formato (`.txt` de LightGBM y `.cbm` de CatBoost). La ficha
  [`models/modelo_simple_50.json`](models/modelo_simple_50.json) tiene todo lo necesario para usarlos: variables, partes,
  semillas, parámetros y cómo combinarlos.

## 7. Por qué el de 50 y no el de 156

| | **Simple de 50** | Grande de 156 |
|---|---|---|
| Modelos distintos | 3 | 4 |
| Variables | **50** | 156 |
| Tiempo para entrenar en Kaggle | **unos 65 minutos** | unos 135 minutos |
| Validación hacia adelante (agosto) | 0,73640 | 0,73864 |
| Privado de Kaggle | 0,732328 (6.º si fuera el único) | 0,733995 (3.º, nuestro puesto) |

Con un tercio de las variables y la mitad del tiempo pierde 0,0017 de AUC en el privado. Es más fácil de explicar,
de mantener y de correr cada mes en el banco.

**Cómo llegamos a él** (puntajes de Kaggle de cada paso):

| Paso | Variables | Público | Privado |
|---|--:|--:|--:|
| LightGBM y CatBoost, sin historia del cliente | 23 | 0,721107 | 0,726325 |
| Los mismos, con sus 23 cambios contra el mes anterior | 46 | 0,725492 | 0,730399 |
| Una lista mejor elegida | 40 | 0,726712 | 0,731298 |
| Esa y un tercer modelo corto (LightGBM al azar 30) | 50 | 0,727366 | 0,731938 |
| **La misma, entrenada de 2 formas: el simple de 50** | **50** | **0,728046** | **0,732328** |

El salto más grande vino de reconocer a la persona y usar sus cambios: de 0,726325 a 0,730399 en el privado.

## 8. Cómo reproducirlo

1. En Kaggle, abre [`notebooks/deepthink_simple_50.ipynb`](notebooks/deepthink_simple_50.ipynb) y agrega los datos de la
   competencia (`entrenamiento.csv` y `prueba.csv`). El cuaderno los busca solo en `/kaggle/input`.
2. Las celdas que tardan (validación y entrenamiento) están comentadas, para poder presentar el cuaderno rápido.
   Para correr una, selecciónala y presiona `Ctrl + /`.
3. Corre todo. Con `PRUEBA_RAPIDA = False` se entrenan los 75 modelos (unos 65 minutos).
4. Sale `modelo_simple_50_septiembre.csv`, el archivo para Kaggle, junto con los 75 modelos y la ficha `modelo_simple_50.json`.
   Su promedio debe dar 0,192798.

Las secciones del cuaderno siguen este documento: problema, EDA, vacíos y atípicos, pipeline, validación hacia adelante,
modelos probados, la misma persona en varios meses, las 50 variables, entrenamiento y predicción.
