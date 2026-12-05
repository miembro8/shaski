# Paso 3 de 3: entrenar el simple de 50 con mayo a agosto y predecir septiembre (secciones 9 y 10 del cuaderno)
# Entrena 75 modelos (unos 65 minutos en Kaggle) y deja todo en models/:
#   modelo_simple_50_septiembre.csv (el archivo para Kaggle), modelo_simple_50.json (la ficha)
#   y modelo_simple_50_modelos/ (los 75 modelos)
from preparar import *
from modelo import *

PRUEBA_RAPIDA = False   # True: una semilla por parte, solo para revisar que todo corre
os.makedirs(os.path.join(RAIZ, 'models'), exist_ok=True)
os.chdir(os.path.join(RAIZ, 'models'))   # todo lo que sale queda en models/

ENTRENO = ~ES_SEPTIEMBRE   # mayo, junio, julio y agosto

LGB = [42] + list(range(1, 20))    # 20 semillas
CAT = [42] + list(range(1, 10))    # 10
AZAR = list(range(21, 31))         # 10

# nombre: (modelo, variables, ajustes, semillas, forma de entrenar). Igual al notebook del envío
# feature_fraction dice qué parte de las variables mira cada árbol
MODELOS = {
    # con las respuestas como vinieron
    'LightGBM 40, como siempre': (lightgbm, LA_SIMPLE, {'feature_fraction': 0.5}, LGB, 'Como siempre'),
    'CatBoost 40, como siempre': (catboost, LA_SIMPLE, {}, CAT, 'Como siempre'),
    'LightGBM al azar 30, como siempre': (lightgbm, LAS_30, {'extra_trees': True, 'feature_fraction': 21 / 30}, AZAR[:5], 'Como siempre'),
    # con julio corregido (forma A)
    'LightGBM 40, julio corregido': (lightgbm, LA_SIMPLE, {'feature_fraction': 0.5}, LGB, 'Julio corregido'),
    'CatBoost 40, julio corregido': (catboost, LA_SIMPLE, {}, CAT, 'Julio corregido'),
    'LightGBM al azar 30, julio corregido': (lightgbm, LAS_30, {'extra_trees': True, 'feature_fraction': 21 / 30}, AZAR, 'Julio corregido'),
}
CORTO = {   # nombres cortos para los archivos
    'LightGBM 40, como siempre': 'L40_siempre', 'CatBoost 40, como siempre': 'C40_siempre', 'LightGBM al azar 30, como siempre': 'Azar30_siempre',
    'LightGBM 40, julio corregido': 'L40_julio', 'CatBoost 40, julio corregido': 'C40_julio', 'LightGBM al azar 30, julio corregido': 'Azar30_julio',
}
assert set().union(*[lista for _, lista, *_ in MODELOS.values()]) == set(VARIABLES_DEL_SIMPLE)

CARPETA = 'modelo_simple_50_modelos'
os.makedirs(CARPETA, exist_ok=True)
predicciones = todo.loc[ES_SEPTIEMBRE, ['ID_REGISTRO']].copy()
ARCHIVOS = {}
reloj_total = time.time()
for nombre, (usar_modelo, lista, ajustes, semillas, forma) in MODELOS.items():
    if PRUEBA_RAPIDA:
        semillas = semillas[:1]
    reloj = time.time()
    extension = 'txt' if usar_modelo is lightgbm else 'cbm'
    ARCHIVOS[nombre] = [f'{CARPETA}/{CORTO[nombre]}_semilla_{semilla}.{extension}' for semilla in semillas]
    predicciones[nombre] = sum(usar_modelo(lista, ajustes, forma, ENTRENO, ES_SEPTIEMBRE, semilla, guardar=archivo)
                               for semilla, archivo in zip(semillas, ARCHIVOS[nombre])) / len(semillas)
    print(f'{nombre:38s} | {len(lista):3d} variables | {len(semillas):2d} semillas | {(time.time() - reloj) / 60:.0f} minutos', flush=True)
    # Guardamos después de cada parte, para no perder nada si algo falla
    predicciones.round(6).to_csv('modelo_simple_50_partes.csv', index=False)

print(f'\nModelos entrenados: {sum(len(a) for a in ARCHIVOS.values())} | tiempo: {(time.time() - reloj_total) / 60:.0f} minutos')

# El simple: el promedio de sus 3 modelos entrenados como siempre y con julio corregido. Todos pesan igual
SIMPLE_50 = [
    'LightGBM 40, como siempre', 'CatBoost 40, como siempre', 'LightGBM al azar 30, como siempre',
    'LightGBM 40, julio corregido', 'CatBoost 40, julio corregido', 'LightGBM al azar 30, julio corregido',
]
envio = predicciones[['ID_REGISTRO']].copy()
envio['PROBABILIDAD'] = (sum(predicciones[parte] for parte in SIMPLE_50) / len(SIMPLE_50)).round(6)
envio.to_csv('modelo_simple_50_septiembre.csv', index=False)
print(f"modelo_simple_50_septiembre.csv | {len(envio)} filas | vacías: {int(envio['PROBABILIDAD'].isna().sum())} | promedio {envio['PROBABILIDAD'].mean():.6f}")

# La huella del archivo que enviamos a Kaggle (20_simple_50_dos_formas.csv): su promedio y 6 clientes
ENVIO_OFICIAL = {
    'filas': 68248, 'promedio': 0.192798,
    'CLIENTE_1': 0.223734, 'CLIENTE_2': 0.128984, 'CLIENTE_3': 0.512831,   # los 3 primeros del archivo
    'CLIENTE_4': 0.857122, 'CLIENTE_5': 0.828336, 'CLIENTE_6': 0.824552,   # los 3 con más probabilidad
}
por_cliente = envio.set_index('ID_REGISTRO')['PROBABILIDAD']
huella = pd.DataFrame({
    'enviado a Kaggle': {k: v for k, v in ENVIO_OFICIAL.items() if k.startswith('DL')},
    'este notebook': {k: por_cliente[k] for k in ENVIO_OFICIAL if k.startswith('DL')},
})
huella.loc['promedio'] = [ENVIO_OFICIAL['promedio'], round(envio['PROBABILIDAD'].mean(), 6)]
huella['diferencia'] = (huella['este notebook'] - huella['enviado a Kaggle']).abs()
print(huella)
COINCIDE = len(envio) == ENVIO_OFICIAL['filas'] and huella['diferencia'].max() <= 1.5e-6
if COINCIDE:
    print('✅ Coincide con el archivo que enviamos a Kaggle (diferencias de redondeo de 0,000001 como máximo)')
elif PRUEBA_RAPIDA:
    print('Prueba rápida: con una semilla por parte no tiene por qué coincidir')
else:
    print('⚠️ No coincide con el archivo enviado: revisar')

# Para el banco: si llama al 20% de septiembre con más probabilidad
llamadas = int(len(envio) * 0.2)
los_de_arriba = envio.nlargest(llamadas, 'PROBABILIDAD')
print(f'Llamadas: {llamadas:,} | créditos esperados según el modelo: {los_de_arriba["PROBABILIDAD"].sum():,.0f} '
      f'| llamando al azar: {llamadas * envio["PROBABILIDAD"].mean():,.0f}')

# La ficha del modelo: todo lo necesario para usar los 75 archivos sin este notebook
ficha = {
    'modelo': 'Deepthink: modelo simple, 50 variables',
    'competencia': 'Data League 2026, Reto 1: Anticipa quién tomará un crédito',
    'que_predice': 'Probabilidad de que el cliente tome un crédito el mes siguiente (TARGET = 1)',
    'entrenado_con': [MES_ES[mes] for mes in MESES],
    'predice': MES_ES[SEPTIEMBRE],
    'prueba_rapida': PRUEBA_RAPIDA,
    'variables': VARIABLES_DEL_SIMPLE,
    'texto': {'columnas': [col for col in TEXTO if col in VARIABLES_DEL_SIMPLE], 'lightgbm': 'tipo category de pandas', 'catboost': "texto, con los vacíos como 'SIN_DATO'"},
    'parametros_lightgbm': {**PARAMS_LGB, 'rondas': 300, 'rondas_al_azar': 800},
    'parametros_catboost': {'iterations': 1200, 'learning_rate': 0.05, 'depth': 6, 'loss_function': 'Logloss'},
    'como_predecir': 'Cada modelo da puntos (raw score). Probabilidad = 1 / (1 + exp(-(puntos + base_promedio))). '
                     'Cada parte promedia sus semillas y el simple promedia las 6 partes de promedio_de.',
    'partes': [],
    'promedio_de': SIMPLE_50,
    'validacion_hacia_adelante': {'aprende_con': 'mayo a julio', 'se_mide_en': 'agosto', 'auc': 0.7364, 'fuente': 'sección 5'},
    'leaderboard': {'publico': 0.728046, 'privado': 0.732328, 'puesto_si_fuera_el_unico': '6 de 19', 'archivo_enviado': '20_simple_50_dos_formas.csv'},
    'huella': {'filas': len(envio), 'promedio': round(float(envio['PROBABILIDAD'].mean()), 6), 'coincide_con_el_envio': bool(COINCIDE)},
}
for nombre, (usar_modelo, lista, ajustes, semillas, forma) in MODELOS.items():
    base = punto_de_partida(forma, ENTRENO)
    ficha['partes'].append({
        'nombre': nombre, 'archivo_corto': CORTO[nombre],
        'modelo': 'LightGBM' if usar_modelo is lightgbm else 'CatBoost',
        'forma': forma, 'variables': lista, 'ajustes': ajustes,
        'semillas': semillas[:1] if PRUEBA_RAPIDA else semillas,
        'archivos': ARCHIVOS[nombre],
        'base_promedio': 0.0 if base is None else float(base.mean()),
    })
with open('modelo_simple_50.json', 'w', encoding='utf-8') as f:
    json.dump(ficha, f, indent=2, ensure_ascii=False)
print('modelo_simple_50.json |', len(ficha['partes']), 'partes |', sum(len(p['archivos']) for p in ficha['partes']), 'modelos |',
      len(ficha['variables']), 'variables')

def predecir_con_lo_guardado(ficha, filas):
    # Carga cada modelo desde su archivo y repite la cuenta de la ficha
    por_parte = {}
    for parte in ficha['partes']:
        suma = 0
        for archivo in parte['archivos']:
            if parte['modelo'] == 'LightGBM':
                puntos = lgb.Booster(model_file=archivo).predict(datos_lgb.loc[filas, parte['variables']], raw_score=True)
            else:
                puntos = CatBoostClassifier().load_model(archivo).predict(datos_cat.loc[filas, parte['variables']], prediction_type='RawFormulaVal')
            suma = suma + 1 / (1 + np.exp(-(puntos + parte['base_promedio'])))
        por_parte[parte['nombre']] = suma / len(parte['archivos'])
    return sum(por_parte[nombre] for nombre in ficha['promedio_de']) / len(ficha['promedio_de'])


reloj = time.time()
otra_vez = np.round(predecir_con_lo_guardado(json.load(open('modelo_simple_50.json', encoding='utf-8')), ES_SEPTIEMBRE), 6)
diferencia = np.abs(otra_vez - envio['PROBABILIDAD'].to_numpy()).max()
print(f'Cargando los modelos guardados: diferencia máxima con la predicción {diferencia:.7f} ({(time.time() - reloj) / 60:.1f} minutos)')
print('✅ Lo guardado reproduce la predicción' if diferencia <= 1e-6 else '⚠️ Lo guardado no reproduce la predicción')
