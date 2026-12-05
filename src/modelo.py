# Las funciones que entrenan LightGBM y CatBoost (sección 4.5 del cuaderno)
# Devuelven la probabilidad: 1 / (1 + exp(-puntos)), promediada luego por semillas y por partes
from preparar import *

PARAMS_LGB = {
    'objective': 'binary',
    'learning_rate': 0.05,
    'num_leaves': 31,
    'min_child_samples': 200,
    'bagging_fraction': 0.8,
    'bagging_freq': 1,
    'verbose': -1,
}


def punto_de_partida(forma, entreno):
    # La tasa de cada mes, en la escala que usa el modelo por dentro. Sin base, todos parten igual
    respuestas, con_base = FORMAS[forma]
    if not con_base:
        return None
    tasa = respuestas[entreno].groupby(todo.loc[entreno, 'FECHA']).transform('mean')
    return np.log(tasa / (1 - tasa)).to_numpy()


def a_probabilidad(puntos, base):
    # El mes nuevo no tiene tasa conocida: le ponemos la del promedio
    return 1 / (1 + np.exp(-(puntos + (0 if base is None else base.mean()))))


def lightgbm(lista, ajustes, forma, entreno, nuevos, semilla, guardar=None):
    base = punto_de_partida(forma, entreno)
    rondas = 800 if ajustes.get('extra_trees') else 300
    partes = lgb.Dataset(datos_lgb.loc[entreno, lista], FORMAS[forma][0][entreno], init_score=base)
    modelo = lgb.train({**PARAMS_LGB, **ajustes, 'seed': semilla}, partes, num_boost_round=rondas)
    if guardar:   # nuevo: guardamos el modelo para poder usarlo después
        modelo.save_model(guardar)
    return a_probabilidad(modelo.predict(datos_lgb.loc[nuevos, lista], raw_score=True), base)


def catboost(lista, ajustes, forma, entreno, nuevos, semilla, guardar=None):
    base = punto_de_partida(forma, entreno)
    modelo = CatBoostClassifier(iterations=1200, loss_function='Logloss', learning_rate=0.05, depth=6, random_seed=semilla, **ajustes,
                                cat_features=[col for col in TEXTO if col in lista], allow_writing_files=False, verbose=False)
    modelo.fit(datos_cat.loc[entreno, lista], FORMAS[forma][0][entreno], baseline=base)
    if guardar:   # nuevo: guardamos el modelo para poder usarlo después
        modelo.save_model(guardar)
    return a_probabilidad(modelo.predict(datos_cat.loc[nuevos, lista], prediction_type='RawFormulaVal'), base)
