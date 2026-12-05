# Paso 1 de 3: preparar los datos (secciones 1 y 4 del cuaderno, sin gráficos)
# Lee entrenamiento.csv y prueba.csv de la carpeta data/, crea las variables, reconoce a la misma persona
# en el mes anterior y calcula los cambios. Los otros pasos lo usan con: from preparar import *
import glob
import json
import os
import sys
import time
import numpy as np
import pandas as pd
import lightgbm as lgb
from catboost import CatBoostClassifier
from sklearn.metrics import roc_auc_score

print('Versiones | python', sys.version.split()[0], '| numpy', np.__version__, '| pandas', pd.__version__,
      '| lightgbm', lgb.__version__, '| catboost', __import__('catboost').__version__,
      '| scikit-learn', __import__('sklearn').__version__)

# Buscamos los archivos de la competencia: primero en data/ del repositorio y, si corre en Kaggle, en /kaggle/input
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
encontrados = (glob.glob(os.path.join(RAIZ, 'data', '**', 'entrenamiento.csv'), recursive=True)
               + glob.glob('/kaggle/input/**/entrenamiento.csv', recursive=True))
if not encontrados:
    sys.exit('Falta entrenamiento.csv: pon entrenamiento.csv y prueba.csv en la carpeta data/ (ver data/README.md)')
carpeta = os.path.dirname(encontrados[0])

train = pd.read_csv(os.path.join(carpeta, 'entrenamiento.csv'))
test = pd.read_csv(os.path.join(carpeta, 'prueba.csv'))

# Juntamos todo en una tabla para preparar las variables una sola vez
todo = pd.concat([train, test], ignore_index=True)

# Quitamos la Ü del nombre de esta columna para que sea más fácil de escribir
todo = todo.rename(columns={'ANTIGÜEDAD_SF': 'ANTIGUEDAD_SF'})

# La calificación viene como texto ('0.NORMAL', '1.CPP', ...). Nos quedamos con el número
todo['PEOR_CALIFICACION_RCC_ULT12M'] = pd.to_numeric(todo['PEOR_CALIFICACION_RCC_ULT12M'].str[0], errors='coerce')

LAS_47 = [col for col in todo.columns if col not in ['ID_REGISTRO', 'FECHA', 'TARGET']]
TEXTO = ['TIPO_VIVIENDA', 'ESTADO_CIVIL', 'NIVEL_EDUCATIVO', 'GENERO']

y = todo['TARGET']
ES_SEPTIEMBRE = y.isna()   # los de septiembre son los que no tienen respuesta
MESES = sorted(train['FECHA'].unique())
MAYO, JUNIO, JULIO, AGOSTO = MESES
SEPTIEMBRE = test['FECHA'].iloc[0]
print('Entrenamiento:', train.shape, '| Prueba:', test.shape)

CINCO_MESES = MESES + [SEPTIEMBRE]
MES_ES = dict(zip(CINCO_MESES, ['Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre']))

# ---------- 4.1 Las variables de hoy ----------
saldo = todo['SALDO_VIGENTE']
deuda = todo['SALCAP_TOT_RCC']
ingreso = todo['INGRESO']
tasa_mes = (1 + todo['TASA_MAXIMA_ACTUAL_ENT'] / 100) ** (1 / 12) - 1
meses_faltan = todo['MESES_PENDIENTES_MAX'].clip(lower=1)
historia_5_anios = todo['ANTIGUEDAD_PRIMER_DESEM_ENT'].clip(lower=1, upper=60)
deuda_aqui_antes = deuda * todo['SOW_ENT'] / 100   # lo que debía aquí el mes pasado
monto_original = saldo / (1 - todo['AVANCE_MONTO_MAX'] / 100)


todo['PAGO_DEL_MES'] = deuda_aqui_antes - saldo
todo['CUOTA_ESTIMADA'] = saldo * tasa_mes / (1 - (1 + tasa_mes) ** (-meses_faltan))
todo['PARTE_DE_SU_HISTORIA_AQUI'] = todo['ANTIGUEDAD_PRIMER_DESEM_ENT'] / todo['ANTIGUEDAD_SF']
todo['CUOTA_SOBRE_INGRESO'] = todo['CUOTA_ESTIMADA'] / ingreso
todo['CREDITO_ACTUAL_VS_PROMEDIO'] = monto_original / todo['TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL']
todo['LE_TOCA_PEDIR'] = todo['MESES_VIG_CREORI_MIN'] / (historia_5_anios / todo['NRO_DESEMBOLSOS_ENT_ULT60M'])
todo['DEUDA_POR_ENTIDAD'] = deuda / todo['NROENT_TOT_RCC']
todo['PARTE_TARJETA'] = todo['MTOUSO_TARJETA_RCC'] / deuda
todo['PARTE_CONSUMO'] = todo['SALDO_CONSUMO_PROM_RCC_ULT3M'] / deuda
todo['PRESTAMO_TIPICO_EN_SUELDOS'] = todo['PROM_INC_RCC_ULT60M'] / ingreso
deuda_hace_3_meses = deuda / (todo['RATIOSALDO_RCC_3M'] / 100)
todo['CAMBIO_DEUDA_3M'] = deuda - deuda_hace_3_meses
todo['EDAD_AL_ENTRAR_SF'] = todo['EDAD'] - todo['ANTIGUEDAD_SF'] / 12
pares = (todo['EDAD'] // 10).astype(str) + ' ' + todo['NIVEL_EDUCATIVO'].astype(str)   # misma década de edad y educación
todo['INGRESO_VS_PARES'] = ingreso / todo.groupby(pares)['INGRESO'].transform('median')

LAS_3 = ['PAGO_DEL_MES', 'CUOTA_ESTIMADA', 'PARTE_DE_SU_HISTORIA_AQUI']
DEL_ASESOR = LAS_3 + [
    'CUOTA_SOBRE_INGRESO', 'CREDITO_ACTUAL_VS_PROMEDIO', 'LE_TOCA_PEDIR', 'DEUDA_POR_ENTIDAD', 'PARTE_TARJETA', 'PARTE_CONSUMO',
    'PRESTAMO_TIPICO_EN_SUELDOS', 'CAMBIO_DEUDA_3M', 'EDAD_AL_ENTRAR_SF', 'INGRESO_VS_PARES',
]

# ---------- el pago del mes, de cerca ----------
baja_normal = todo['CUOTA_ESTIMADA'] - saldo * tasa_mes   # de la cuota, solo lo que baja la deuda
promedio_6m = todo['SALDO_STDDEV_ENT_ULT6M'] / todo['SALDO_COEF_VAR_ENT_ULT6M']
promedio_24m = todo['SALDO_STDDEV_ENT_ULT24M'] / todo['SALDO_COEF_VAR_ENT_ULT24M']
todo['PAGO_EN_CUOTAS'] = todo['PAGO_DEL_MES'] / baja_normal
todo['PARTE_PAGADA'] = todo['PAGO_DEL_MES'] / deuda_aqui_antes
todo['PAGO_EN_SUELDOS'] = todo['PAGO_DEL_MES'] / ingreso
todo['SALDO_PROMEDIO_6M'] = promedio_6m
todo['DEUDA_AQUI_VS_PROMEDIO'] = deuda_aqui_antes / promedio_6m
todo['SALDO_HOY_VS_6M'] = saldo / promedio_6m
todo['SALDO_6M_VS_24M'] = promedio_6m / promedio_24m
todo['MOVIMIENTO_6M_VS_60M'] = todo['SALDO_STDDEV_ENT_ULT6M'] / todo['SALDO_STDDEV_ENT_ULT60M']
todo['DEUDA_FUERA'] = deuda - deuda_aqui_antes
todo['CAMBIO_FUERA_3M'] = todo['DEUDA_FUERA'] - (deuda_hace_3_meses - (deuda_aqui_antes + 3 * baja_normal))
todo['PARTE_CONVENIO'] = todo['SALDO_CONVENIO_PROM_RCC_ULT12M'] / deuda

DEL_PAGO = [
    'PAGO_EN_CUOTAS', 'PARTE_PAGADA', 'PAGO_EN_SUELDOS', 'SALDO_PROMEDIO_6M', 'DEUDA_AQUI_VS_PROMEDIO', 'SALDO_HOY_VS_6M',
    'SALDO_6M_VS_24M', 'MOVIMIENTO_6M_VS_60M', 'DEUDA_FUERA', 'CAMBIO_FUERA_3M', 'PARTE_CONVENIO',
]

# ---------- cómo le va con su crédito y qué debe en otros lados ----------
cuotas_pagadas = todo['NRO_CUO_PAG_MIN']
avance_normal = ((1 + tasa_mes) ** cuotas_pagadas - 1) / ((1 + tasa_mes) ** (cuotas_pagadas + meses_faltan) - 1) * 100
todo['CUOTAS_ADELANTADAS'] = cuotas_pagadas - todo['MESES_VIG_CREORI_MIN']
todo['PAGO_DE_MAS'] = todo['AVANCE_MONTO_MAX'] - avance_normal
todo['INTERES_DEL_MES'] = saldo * tasa_mes
todo['PAGO_EXTRA'] = todo['PAGO_DEL_MES'] - baja_normal
todo['MESES_SIN_CREDITO'] = historia_5_anios - todo['NRO_MESES_ACTIVO_ENT_ULT60M']
todo['CREDITOS_POR_ANIO'] = todo['NRO_DESEMBOLSOS_ENT_ULT60M'] / (historia_5_anios / 12)
todo['DEUDA_OTRAS_CAJAS'] = deuda * (todo['SALDO_CMAC_ENTRE_SALDOTOT'] - todo['SOW_ENT']) / 100
todo['DEUDA_BANCOS'] = deuda * (100 - todo['SALDO_CMAC_ENTRE_SALDOTOT']) / 100
todo['DEUDA_POR_OTRA_ENTIDAD'] = deuda * (100 - todo['SOW_ENT']) / 100 / (todo['NROENT_TOT_RCC'] - 1)
todo['CAMBIO_CAJAS_SOLES'] = deuda * (todo['SALDO_CMAC_ENTRE_SALDOTOT'] - todo['SALDO_CMAC_ENTRE_SALDOTOT_3M']) / 100
todo['OTRA_DEUDA'] = deuda - todo['SALDO_CONSUMO_PROM_RCC_ULT3M'] - todo['SALDO_CONVENIO_PROM_RCC_ULT12M']
todo['CONSUMO_SIN_TARJETA'] = todo['SALDO_CONSUMO_PROM_RCC_ULT3M'] - todo['MTOUSO_TARJETA_RCC']
todo['CREDITO_EN_SUELDOS'] = monto_original / ingreso
todo['EDAD_AL_TERMINAR'] = todo['EDAD'] + meses_faltan / 12
todo['LO_QUE_LE_QUEDA'] = ingreso - todo['CUOTA_ESTIMADA']
todo['PLAZO_VS_COSTUMBRE'] = (todo['PLAZO_MESES_MIN_ORI'] / 30.4) / todo['PLAZO_PROM_MESES_ENT']   # el primero viene en días

DE_SUS_DEUDAS = [
    'CUOTAS_ADELANTADAS', 'PAGO_DE_MAS', 'INTERES_DEL_MES', 'PAGO_EXTRA', 'MESES_SIN_CREDITO', 'CREDITOS_POR_ANIO',
    'DEUDA_OTRAS_CAJAS', 'DEUDA_BANCOS', 'DEUDA_POR_OTRA_ENTIDAD', 'CAMBIO_CAJAS_SOLES', 'OTRA_DEUDA', 'CONSUMO_SIN_TARJETA',
    'CREDITO_EN_SUELDOS', 'EDAD_AL_TERMINAR', 'LO_QUE_LE_QUEDA', 'PLAZO_VS_COSTUMBRE',
]

# ---------- cruces de dos variables ----------
CRUCES = [
    'MESES_VIG_CREORI_MIN__POR__PEOR_ATRASO_RCC',
    'MESES_VIG_CREORI_MIN__ENTRE__PLAZO_MESES_MIN_ORI',
    'AVANCE_MONTO_MAX__ENTRE__TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL',
    'CUOTA_ESTIMADA__MENOS__TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL',
    'PROM_INC_RCC_ULT60M__MENOS__SALDO_VIGENTE',
    'PARTE_DE_SU_HISTORIA_AQUI__ENTRE__PLAZO_PROM_MESES_ENT',
    'PROM_INC_RCC_ULT60M__POR__MESES_PENDIENTES_MAX',
    'EDAD__ENTRE__PLAZO_MESES_MIN_ORI',
    'MONTO_DESEMBOLSADO_ENT__ENTRE__SALDO_COEF_VAR_ENT_ULT12M',
    'AVANCE_MONTO_MAX__ENTRE__PLAZO_PROM_MESES_ENT',
    'MONTO_DESEMBOLSADO_ENT__ENTRE__SALDO_COEF_VAR_ENT_ULT24M',
    'SOW_ENT__ENTRE__MESES_PENDIENTES_MAX',
    'NROENT_DIR_CONSUMO_RCC_3M__POR__MESES_PENDIENTES_MAX',
    'INGRESO__POR__SALDO_VIGENTE',
    'INGRESO__POR__TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL',
    'MTOUSO_TARJETA_RCC__EN_SU__NIVEL_EDUCATIVO',
    'PARTE_DE_SU_HISTORIA_AQUI__POR__MESES_PENDIENTES_MAX',
    'MESES_VIG_CREORI_MIN__ENTRE__MESES_PENDIENTES_MAX',
    'SALDO_CONSUMO_PROM_RCC_ULT3M__ENTRE__SALDO_COEF_VAR_ENT_ULT12M',
    'MONTO_DESEMBOLSADO_ENT__ENTRE__SALDO_COEF_VAR_ENT_ULTTOTAL',
]
for nombre in CRUCES:
    # El nombre trae la receta: la de adentro, la operación y la de afuera
    a, operacion, b = nombre.split('__')
    if operacion == 'ENTRE':
        todo[nombre] = todo[a] / todo[b]
    elif operacion == 'POR':
        todo[nombre] = todo[a] * todo[b]
    elif operacion == 'MENOS':
        todo[nombre] = todo[a] - todo[b]
    else:   # EN_SU: su puesto entre los clientes de su mismo grupo
        todo[nombre] = todo.groupby(b)[a].rank(pct=True)

# Dividir entre cero da infinito: lo dejamos vacío
CREADAS = DEL_ASESOR + DEL_PAGO + DE_SUS_DEUDAS + CRUCES
todo[CREADAS] = todo[CREADAS].replace([np.inf, -np.inf], np.nan)

# La lista de 85: las 107 menos 22 que no hacían falta (las quitamos de a pocos, midiendo)
SALEN_DE_LAS_107 = [
    'MTOUSO_TARJETA_RCC__EN_SU__NIVEL_EDUCATIVO', 'DEUDA_OTRAS_CAJAS', 'ANTIGUEDAD_SF', 'PAGO_EN_CUOTAS', 'PLAZO_MESES_MIN_ORI',
    'RATIOSALDO_RCC_3M', 'CREDITO_ACTUAL_VS_PROMEDIO', 'EDAD_AL_TERMINAR', 'CUOTA_SOBRE_INGRESO', 'PARTE_DE_SU_HISTORIA_AQUI',
    'MESES_VIG_CREORI_MIN__ENTRE__PLAZO_MESES_MIN_ORI', 'PARTE_DE_SU_HISTORIA_AQUI__ENTRE__PLAZO_PROM_MESES_ENT',
    'MONTO_DESEMBOLSADO_ENT__ENTRE__SALDO_COEF_VAR_ENT_ULT24M', 'MONTO_DESEMBOLSADO_ENT', 'CUOTA_ESTIMADA',
    'SALDO_COEF_VAR_ENT_ULTTOTAL', 'TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL', 'ANTIGUEDAD_PRIMER_DESEM_ENT', 'SALDO_STDDEV_ENT_ULT60M',
    'NRO_CUO_PAG_MIN', 'SALDO_PROMEDIO_6M', 'DEUDA_BANCOS',
]
LAS_85 = [var for var in LAS_47 + CREADAS if var not in SALEN_DE_LAS_107]

# La lista de 46: quedaron al quitar de una en una lo que menos falta hacía
LAS_46 = [
    'NROENT_DIR_CONSUMO_RCC_3M', 'MTOUSO_TARJETA_RCC', 'SOW_ENT', 'PROM_INC_RCC_ULT60M', 'TASA_MAXIMA_ACTUAL_ENT',
    'RATIOSALDO_RCC_3M', 'SALCAP_TOT_RCC', 'NROENT_USO_TARJ_RCC', 'SALDO_CONSUMO_PROM_RCC_ULT3M', 'SALDO_CMAC_ENTRE_SALDOTOT',
    'SALDO_CONVENIO_PROM_RCC_ULT12M', 'AVANCE_MONTO_MAX', 'NRO_DESEMBOLSOS_ENT_ULT60M', 'NRO_MESES_ACTIVO_ENT_ULT60M',
    'MONTO_DESEMBOLSADO_ENT', 'INGRESO', 'EDAD', 'ESTADO_CIVIL', 'PAGO_DEL_MES', 'CUOTA_ESTIMADA', 'PEOR_ATRASO_RCC',
    'MESES_PENDIENTES_MAX', 'PLAZO_MESES_MIN_ORI', 'OTRA_DEUDA', 'MESES_SIN_CREDITO', 'DEUDA_OTRAS_CAJAS', 'DEUDA_POR_OTRA_ENTIDAD',
    'CREDITO_EN_SUELDOS', 'NIVEL_EDUCATIVO', 'PLAZO_VS_COSTUMBRE', 'MESES_VIG_CREORI_MIN__POR__PEOR_ATRASO_RCC',
    'MESES_VIG_CREORI_MIN__ENTRE__PLAZO_MESES_MIN_ORI', 'AVANCE_MONTO_MAX__ENTRE__TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL',
    'CUOTA_ESTIMADA__MENOS__TICKET_PROMEDIO_DESEM_ENT_ULTTOTAL', 'PROM_INC_RCC_ULT60M__MENOS__SALDO_VIGENTE',
    'PARTE_DE_SU_HISTORIA_AQUI__ENTRE__PLAZO_PROM_MESES_ENT', 'EDAD__ENTRE__PLAZO_MESES_MIN_ORI',
    'MONTO_DESEMBOLSADO_ENT__ENTRE__SALDO_COEF_VAR_ENT_ULT12M', 'AVANCE_MONTO_MAX__ENTRE__PLAZO_PROM_MESES_ENT',
    'MONTO_DESEMBOLSADO_ENT__ENTRE__SALDO_COEF_VAR_ENT_ULT24M', 'SOW_ENT__ENTRE__MESES_PENDIENTES_MAX',
    'NROENT_DIR_CONSUMO_RCC_3M__POR__MESES_PENDIENTES_MAX', 'INGRESO__POR__SALDO_VIGENTE',
    'MTOUSO_TARJETA_RCC__EN_SU__NIVEL_EDUCATIVO', 'SALDO_CONSUMO_PROM_RCC_ULT3M__ENTRE__SALDO_COEF_VAR_ENT_ULT12M',
    'MONTO_DESEMBOLSADO_ENT__ENTRE__SALDO_COEF_VAR_ENT_ULTTOTAL',
]

# La lista simple: 27 datos de hoy y 13 cambios contra el mes anterior (se calculan en la sección 5)
SIMPLE_DE_HOY = [
    'NROENT_DIR_CONSUMO_RCC_3M', 'MTOUSO_TARJETA_RCC', 'SOW_ENT', 'PROM_INC_RCC_ULT60M', 'TASA_MAXIMA_ACTUAL_ENT',
    'RATIOSALDO_RCC_3M', 'SALCAP_TOT_RCC', 'NROENT_USO_TARJ_RCC', 'SALDO_CMAC_ENTRE_SALDOTOT', 'AVANCE_MONTO_MAX',
    'MESES_VIG_CREORI_MIN', 'NRO_DESEMBOLSOS_ENT_ULT60M', 'NRO_MESES_ACTIVO_ENT_ULT60M', 'INGRESO', 'ESTADO_CIVIL',
    'PAGO_DEL_MES', 'PARTE_DE_SU_HISTORIA_AQUI', 'CUOTA_ESTIMADA', 'PARTE_CONSUMO', 'OTRA_DEUDA', 'DEUDA_POR_ENTIDAD',
    'EDAD_AL_ENTRAR_SF', 'DEUDA_FUERA', 'SOW_ENT__ENTRE__MESES_PENDIENTES_MAX', 'PLAZO_PROM_MESES_ENT', 'PARTE_CONVENIO',
    'PEOR_ATRASO_RCC',
]
SIMPLE_DE_HISTORIA = [
    'EN_UN_MES_NROENT_DIR_CONSUMO_RCC_3M', 'EN_UN_MES_MTOUSO_TARJETA_RCC', 'EN_UN_MES_SOW_ENT',
    'EN_UN_MES_RATIOSALDO_RCC_3M', 'EN_UN_MES_NROENT_USO_TARJ_RCC', 'EN_UN_MES_SALDO_CONSUMO_PROM_RCC_ULT3M',
    'EN_UN_MES_SALDO_CONVENIO_PROM_RCC_ULT12M', 'EN_UN_MES_MESES_VIG_CREORI_MIN', 'EN_UN_MES_INGRESO',
    'EN_UN_MES_PAGO_DEL_MES', 'EN_UN_MES_INGRESO_VS_PARES', 'EN_UN_MES_PRESTAMO_TIPICO_EN_SUELDOS',
    'EN_UN_MES_PEOR_ATRASO_RCC',
]
LA_SIMPLE = SIMPLE_DE_HOY + SIMPLE_DE_HISTORIA
print('Variables por lista:', len(LAS_46), len(LAS_85), len(LA_SIMPLE))   # deben ser 46, 85 y 40

# ---------- 4.2 La misma persona en el mes anterior ----------
fecha = pd.to_datetime(todo['FECHA'])
numero_de_mes = fecha.dt.year * 12 + fecha.dt.month   # para poder restar meses

# Día del primer crédito en el banco: no cambia nunca, por eso sirve para reconocer al cliente.
# Los decimales de la antigüedad son partes de 31 días
dias = (todo['ANTIGUEDAD_PRIMER_DESEM_ENT'] * 31).round()
mes_origen = numero_de_mes - dias // 31
dia_origen = (fecha.dt.day - dias % 31).clip(upper=30)

fichas = todo[['ID_REGISTRO', 'FECHA', 'GENERO', 'MONTO_DESEMBOLSADO_ENT', 'EDAD']].copy()
fichas['PRIMER_CREDITO'] = mes_origen * 100 + dia_origen
fichas['INICIO_SF'] = numero_de_mes - todo['ANTIGUEDAD_SF']
fichas['EDUCACION'] = todo['NIVEL_EDUCATIVO'].fillna('SIN_DATO')

FICHA_1 = ['PRIMER_CREDITO', 'GENERO', 'MONTO_DESEMBOLSADO_ENT']
FICHA_2 = ['PRIMER_CREDITO', 'GENERO', 'INICIO_SF', 'EDAD', 'EDUCACION']


def buscar_parejas(hoy, antes, ficha):
    # Nos quedamos con las fichas completas y que no se repiten dentro de su mes
    hoy = hoy.dropna(subset=ficha).drop_duplicates(ficha, keep=False)
    antes = antes.dropna(subset=ficha).drop_duplicates(ficha, keep=False)
    return hoy.merge(antes, on=ficha, suffixes=('', '_ANTES'))[['ID_REGISTRO', 'ID_REGISTRO_ANTES']]


def emparejar(mes, mes_anterior):
    hoy = fichas[fichas['FECHA'] == mes]
    antes = fichas[fichas['FECHA'] == mes_anterior]
    paso_1 = buscar_parejas(hoy, antes, FICHA_1)

    # El paso 2 solo mira a los que no encontraron pareja en el paso 1
    faltan_hoy = hoy[~hoy['ID_REGISTRO'].isin(paso_1['ID_REGISTRO'])]
    faltan_antes = antes[~antes['ID_REGISTRO'].isin(paso_1['ID_REGISTRO_ANTES'])]
    return pd.concat([paso_1, buscar_parejas(faltan_hoy, faltan_antes, FICHA_2)])


TODOS_LOS_MESES = MESES + [SEPTIEMBRE]
parejas = pd.concat([emparejar(mes, mes_anterior) for mes_anterior, mes in zip(TODOS_LOS_MESES[:-1], TODOS_LOS_MESES[1:])])
id_antes = todo['ID_REGISTRO'].map(parejas.set_index('ID_REGISTRO')['ID_REGISTRO_ANTES'])

print('% de clientes con pareja en el mes anterior (mayo no tiene mes anterior)')
print((id_antes.notna().groupby(todo['FECHA']).mean() * 100).round(1).to_string())

ingreso_antes = id_antes.map(todo.set_index('ID_REGISTRO')['INGRESO'])
con_los_dos = ingreso_antes.notna() & todo['INGRESO'].notna()
print('% de parejas con el mismo ingreso:', round((todo['INGRESO'] == ingreso_antes)[con_los_dos].mean() * 100, 1))

# ---------- 4.3 Cuánto cambió cada dato ----------
NUMEROS = [col for col in LAS_47 + CREADAS if col not in TEXTO]

# Los datos del mes anterior, puestos en la fila del mes actual
del_mes_anterior = todo[['ID_REGISTRO']].assign(ID_ANTES=id_antes).merge(
    todo[['ID_REGISTRO'] + NUMEROS].rename(columns={'ID_REGISTRO': 'ID_ANTES'}), on='ID_ANTES', how='left')[NUMEROS]

cambios = (todo[NUMEROS] - del_mes_anterior).replace([np.inf, -np.inf], np.nan).astype('float32').add_prefix('EN_UN_MES_')
todo = pd.concat([todo, cambios], axis=1)

# Los cambios que usan los modelos grandes: los de sus 46 variables que son números, y el del número de entidades
PRIMEROS = ['EN_UN_MES_SALCAP_TOT_RCC', 'EN_UN_MES_MTOUSO_TARJETA_RCC', 'EN_UN_MES_NROENT_TOT_RCC']
HISTORIA = PRIMEROS + [f'EN_UN_MES_{col}' for col in LAS_46 if col not in TEXTO and f'EN_UN_MES_{col}' not in PRIMEROS]
print('Cambios de los modelos grandes:', len(HISTORIA))   # deben ser 45

# ---------- lo mismo, contra hace 2 meses ----------
parejas_2 = pd.concat([emparejar(mes, hace_2) for hace_2, mes in zip(TODOS_LOS_MESES[:-2], TODOS_LOS_MESES[2:])])
id_hace_2 = todo['ID_REGISTRO'].map(parejas_2.set_index('ID_REGISTRO')['ID_REGISTRO_ANTES'])
print('% de clientes con pareja hace 2 meses (mayo y junio no tienen)')
print((id_hace_2.notna().groupby(todo['FECHA']).mean() * 100).round(1).to_string())

de_hace_2 = todo[['ID_REGISTRO']].assign(ID_ANTES=id_hace_2).merge(
    todo[['ID_REGISTRO'] + NUMEROS].rename(columns={'ID_REGISTRO': 'ID_ANTES'}), on='ID_ANTES', how='left')[NUMEROS]
cambios_2 = (todo[NUMEROS] - de_hace_2).replace([np.inf, -np.inf], np.nan).astype('float32').add_prefix('EN_DOS_MESES_')
todo = pd.concat([todo, cambios_2], axis=1)

# Los mismos cambios que ya usamos, pero contra hace 2 meses
HISTORIA_2 = [col.replace('EN_UN_MES_', 'EN_DOS_MESES_') for col in HISTORIA]                       # 45
HISTORIA_2_CORTA = [col.replace('EN_UN_MES_', 'EN_DOS_MESES_') for col in SIMPLE_DE_HISTORIA]       # 13

LAS_30 = [   # el tercer modelo de la simple: sin cruces y sin mirar otros meses
    'NROENT_DIR_CONSUMO_RCC_3M', 'MTOUSO_TARJETA_RCC', 'SOW_ENT', 'PROM_INC_RCC_ULT60M', 'TASA_MAXIMA_ACTUAL_ENT', 'RATIOSALDO_RCC_3M',
    'SALCAP_TOT_RCC', 'NROENT_USO_TARJ_RCC', 'SALDO_CONSUMO_PROM_RCC_ULT3M', 'SALDO_CMAC_ENTRE_SALDOTOT', 'SALDO_CONVENIO_PROM_RCC_ULT12M',
    'AVANCE_MONTO_MAX', 'MESES_VIG_CREORI_MIN', 'NRO_DESEMBOLSOS_ENT_ULT60M', 'NRO_MESES_ACTIVO_ENT_ULT60M', 'MONTO_DESEMBOLSADO_ENT', 'INGRESO',
    'EDAD', 'ESTADO_CIVIL', 'PAGO_DEL_MES', 'PARTE_DE_SU_HISTORIA_AQUI', 'CUOTA_ESTIMADA', 'PEOR_ATRASO_RCC', 'MESES_PENDIENTES_MAX',
    'PLAZO_MESES_MIN_ORI', 'OTRA_DEUDA', 'MESES_SIN_CREDITO', 'DEUDA_OTRAS_CAJAS', 'CREDITO_EN_SUELDOS', 'PLAZO_VS_COSTUMBRE',
]

# Para LightGBM, el texto marcado como categoría. Para CatBoost, el texto tal cual y el vacío con nombre
USADAS = list(dict.fromkeys(LAS_46 + LAS_85 + HISTORIA + LA_SIMPLE + HISTORIA_2_CORTA + LAS_30))
datos_lgb = todo[USADAS].astype({col: 'category' for col in TEXTO})
datos_cat = todo[USADAS].copy()
datos_cat[TEXTO] = datos_cat[TEXTO].fillna('SIN_DATO').astype(str)

# ---------- 4.4 Las respuestas para entrenar: como vino y julio corregido ----------
es_mes = {mes: todo['FECHA'] == mes for mes in MESES}

# Los que tienen 1 en agosto: ¿quiénes eran en julio?
tomo_en_agosto = es_mes[AGOSTO] & (y == 1) & id_antes.notna()
contado_dos_veces = es_mes[JULIO] & (y == 1) & todo['ID_REGISTRO'].isin(id_antes[tomo_en_agosto])
y_corregida = y.copy()
y_corregida[contado_dos_veces] = 0
print('Filas de julio que pasan de 1 a 0:', int(contado_dos_veces.sum()))
print('% de positivos por mes, antes y después')
print(pd.DataFrame({'como vino': y.groupby(todo['FECHA']).mean(), 'corregida': y_corregida.groupby(todo['FECHA']).mean()}).mul(100).round(1).dropna().to_string())

FORMAS = {   # nombre: (respuestas para entrenar, ¿cada mes con su base?)
    'Como siempre': (y, False),
    'Julio corregido': (y_corregida, False),
    'Cada mes con su base': (y, True),
}

# Las 50 variables del simple: la unión de sus dos listas
VARIABLES_DEL_SIMPLE = list(dict.fromkeys(LA_SIMPLE + LAS_30))
print('Variables del simple:', len(VARIABLES_DEL_SIMPLE))   # deben ser 50
