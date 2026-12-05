# Paso 2 de 3: validación hacia adelante (sección 5 del cuaderno)
# Aprende con mayo, junio y julio y mide el AUC en agosto, como al predecir septiembre con mayo a agosto.
# Resultado de nuestra corrida en Kaggle: AUC 0,73640 en agosto. Tarda unos 6 minutos.
from preparar import *
from modelo import *

APRENDE = es_mes[MAYO] | es_mes[JUNIO] | es_mes[JULIO]
EXAMEN = es_mes[AGOSTO]
print('Aprende con', int(APRENDE.sum()), 'filas | se mide en', int(EXAMEN.sum()), 'filas de agosto')

# Su ingreso contra la mediana de la gente de su misma década de edad y educación, pero solo de mayo a julio
mediana_pares = todo[APRENDE].groupby(pares[APRENDE])['INGRESO'].median()
ingreso_vs_pares = (ingreso / pares.map(mediana_pares)).replace([np.inf, -np.inf], np.nan)


def puesto_contra_el_pasado(a, b):
    # Qué parte de los clientes de mayo a julio de su mismo grupo tiene un valor menor o igual (0 = el más bajo, 1 = el más alto)
    puesto = pd.Series(np.nan, index=todo.index)
    for valor_grupo, filas in todo.groupby(b).groups.items():
        referencia = np.sort(todo.loc[APRENDE & (todo[b] == valor_grupo), a].dropna().to_numpy())
        if len(referencia) > 0:   # un grupo que no existía de mayo a julio se queda vacío
            puesto[filas] = np.searchsorted(referencia, todo.loc[filas, a].to_numpy(), side='right') / len(referencia)
    puesto[todo[a].isna()] = np.nan
    return puesto


def cambio(valores, id_otro):
    # Como en 4.3: el dato de este mes menos el de su pareja
    del_otro = id_otro.map(pd.Series(valores.to_numpy(), index=todo['ID_REGISTRO']))
    return (valores - del_otro).replace([np.inf, -np.inf], np.nan).astype('float32')


SOLO_PASADO = {
    'INGRESO_VS_PARES': ingreso_vs_pares,
    'MTOUSO_TARJETA_RCC__EN_SU__NIVEL_EDUCATIVO': puesto_contra_el_pasado('MTOUSO_TARJETA_RCC', 'NIVEL_EDUCATIVO'),
}
for nombre in list(SOLO_PASADO):
    SOLO_PASADO['EN_UN_MES_' + nombre] = cambio(SOLO_PASADO[nombre], id_antes)
    SOLO_PASADO['EN_DOS_MESES_' + nombre] = cambio(SOLO_PASADO[nombre], id_hace_2)
SOLO_PASADO = {nombre: valores for nombre, valores in SOLO_PASADO.items() if nombre in USADAS}   # las que usa algún modelo

# ¿Cuánto cambian? Su correlación con la versión de siempre, en los clientes de agosto
parecido = pd.Series({nombre: valores[EXAMEN].corr(todo.loc[EXAMEN, nombre]) for nombre, valores in SOLO_PASADO.items()})
print('Correlación con la versión de siempre, en agosto:')
print(parecido.round(4).to_string())

# Mientras medimos, el modelo usa las versiones que solo miran mayo a julio
for nombre, valores in SOLO_PASADO.items():
    datos_lgb[nombre] = valores
    datos_cat[nombre] = valores

LGB_MEDIR = [42, 1, 2, 3, 4]        # 5 semillas
CAT_MEDIR = [42, 1]                 # 2
AZAR_MEDIR = [21, 22, 23, 24, 25]   # 5

# nombre: (modelo, variables, ajustes, semillas, forma de entrenar). Las mismas del envío
PARTES_MEDIR = {
    # Los 3 modelos del simple. Para septiembre cada uno se entrena como vino y con julio corregido; aquí, solo como vino
    'LightGBM 40, como vino': (lightgbm, LA_SIMPLE, {'feature_fraction': 0.5}, LGB_MEDIR, 'Como siempre'),
    'CatBoost 40, como vino': (catboost, LA_SIMPLE, {}, CAT_MEDIR, 'Como siempre'),
    'LightGBM al azar 30, como vino': (lightgbm, LAS_30, {'extra_trees': True, 'feature_fraction': 21 / 30}, AZAR_MEDIR, 'Como siempre'),
}

reloj_total = time.time()
adelante = todo.loc[EXAMEN, ['ID_REGISTRO']].copy()   # la predicción de agosto de cada parte
filas = []
for nombre, (usar_modelo, lista, ajustes, semillas, forma) in PARTES_MEDIR.items():
    reloj = time.time()
    adelante[nombre] = sum(usar_modelo(lista, ajustes, forma, APRENDE, EXAMEN, semilla) for semilla in semillas) / len(semillas)
    auc = roc_auc_score(y[EXAMEN], adelante[nombre])
    filas.append({'parte': nombre, 'variables': len(lista), 'semillas': len(semillas), 'AUC agosto': round(auc, 5),
                  'minutos': round((time.time() - reloj) / 60, 1)})
    print(f'{nombre:32s} | {len(lista):3d} variables | {len(semillas)} semillas | AUC agosto {auc:.5f} | {(time.time() - reloj) / 60:.0f} minutos', flush=True)

# Terminamos de medir: volvemos a las variables de siempre, las que usa el modelo de septiembre
for nombre in SOLO_PASADO:
    datos_lgb[nombre] = todo[nombre]
    datos_cat[nombre] = todo[nombre]
assert all(datos_lgb[nombre].equals(todo[nombre]) and datos_cat[nombre].equals(todo[nombre]) for nombre in SOLO_PASADO)

partes_adelante = pd.DataFrame(filas).set_index('parte')
print(f'Listo en {(time.time() - reloj_total) / 60:.0f} minutos')
print(partes_adelante)

# El simple es el promedio de sus 3 modelos, como en su envío
SUS_PARTES = ['LightGBM 40, como vino', 'CatBoost 40, como vino', 'LightGBM al azar 30, como vino']
adelante['Simple de 50'] = sum(adelante[parte] for parte in SUS_PARTES) / len(SUS_PARTES)

resultado_adelante = pd.DataFrame({
    'hacia adelante (agosto)': [round(roc_auc_score(y[EXAMEN], adelante['Simple de 50']), 5)],
    'privado de Kaggle': [0.732328],
}, index=['Simple de 50'])
print(resultado_adelante)

auc_modelo = resultado_adelante['hacia adelante (agosto)'].iloc[0]
cada_una = pd.concat([partes_adelante['AUC agosto'], resultado_adelante['hacia adelante (agosto)']])
print(f"El modelo completo contra su mejor parte sola: {auc_modelo - partes_adelante['AUC agosto'].max():+.5f}")

# ¿Qué significa para el banco? Agosto, con el simple de 50 medido hacia adelante, partido en 10 grupos según su probabilidad
prob = adelante['Simple de 50']
tomo = y[EXAMEN]
grupo_prob = pd.qcut(prob.rank(method='first'), 10, labels=range(1, 11))
tasa_grupo = tomo.groupby(grupo_prob).mean() * 100
print('% que tomó crédito en cada grupo (1 = menos probable … 10 = más probable):')
print(tasa_grupo.round(1).to_string())


arriba = prob >= prob.quantile(0.8)
print(f'Llamando al 20% con más probabilidad: toman {tomo[arriba].mean():.0%}, y encontramos al '
      f'{tomo[arriba].sum() / tomo.sum():.0%} de todos los que tomaron. Al azar: {tomo.mean():.0%}.')
