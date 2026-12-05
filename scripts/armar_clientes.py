# Arma las filas de la tabla chaski_clientes y las cifras resumen de la app.
#
# Uso:
#   python armar_clientes.py <prueba.csv> <probabilidades.csv> <carpeta_salida>
#
#   prueba.csv         : los clientes del mes a predecir (datos de la competencia: NO se suben al repositorio)
#   probabilidades.csv : ID_REGISTRO,PROBABILIDAD del modelo simple de 50 (sale del cuaderno de modelo/)
#
# Deja en la carpeta de salida:
#   clientes.json : una fila por cliente, para subir a Supabase con cargar_clientes.mjs (NO va al repositorio)
#   resumen.json  : solo totales, para armar app/datos.js con armar_datos_js.py
import csv, json, os, sys
from senales import num, senales

sys.stdout.reconfigure(encoding='utf-8')
prueba, probabilidades, salida = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(salida, exist_ok=True)

with open(probabilidades, encoding='utf-8') as f:
    prob = {r['ID_REGISTRO']: float(r['PROBABILIDAD']) for r in csv.DictReader(f)}
with open(prueba, encoding='utf-8') as f:
    clientes = list(csv.DictReader(f))
assert len(clientes) == len(prob) and {c['ID_REGISTRO'] for c in clientes} == set(prob), 'los dos archivos no tienen los mismos clientes'

# Orden de prioridad: puesto 1 = el de mayor probabilidad
orden = sorted(prob, key=lambda i: (-prob[i], i))
puesto = {i: k for k, i in enumerate(orden, start=1)}
n = len(orden)
llamar = int(n * 0.20)   # el 20% prioritario


def entero(x):
    v = num(x)
    return None if v is None else int(round(v))


def dinero(x):
    v = num(x)
    return None if v is None else round(v, 2)


filas = []
for c in clientes:
    i = c['ID_REGISTRO']
    p = puesto[i]
    filas.append({
        'id_registro': i,
        'probabilidad': round(prob[i], 6),
        'puesto': p,
        'grupo': 10 - (p - 1) * 10 // n,          # 10 = el 10% más alto
        'llamar': p <= llamar,
        'edad': entero(c['EDAD']),
        'estado_civil': c['ESTADO_CIVIL'].strip().capitalize() or None,
        'nivel_educativo': c['NIVEL_EDUCATIVO'].strip() or None,
        'tipo_vivienda': c['TIPO_VIVIENDA'].strip() or None,
        'ingreso': dinero(c['INGRESO']),
        'deuda_sistema': dinero(c['SALCAP_TOT_RCC']),
        'saldo_aqui': dinero(c['SALDO_VIGENTE']),
        'parte_aqui': dinero(c['SOW_ENT']),
        'entidades_deuda': entero(c['NROENT_TOT_RCC']),
        'entidades_consumo': entero(c['NROENT_DIR_CONSUMO_RCC_3M']),
        'entidades_tarjeta': entero(c['NROENT_USO_TARJ_RCC']),
        'uso_tarjeta': dinero(c['MTOUSO_TARJETA_RCC']),
        'meses_pendientes': entero(c['MESES_PENDIENTES_MAX']),
        'creditos_5_anios': entero(c['NRO_DESEMBOLSOS_ENT_ULT60M']),
        'senales': senales(c),
    })
filas.sort(key=lambda f: f['puesto'])
with open(os.path.join(salida, 'clientes.json'), 'w', encoding='utf-8') as f:
    json.dump(filas, f, ensure_ascii=False)

# Cifras resumen (solo totales): créditos esperados si llamas al 1%, 2%, ... 100% en orden
p_orden = [prob[i] for i in orden]
curva = []
for k in range(1, 101):
    m = int(n * k / 100)
    curva.append([k, m, round(sum(p_orden[:m]), 1)])
promedio = sum(p_orden) / n
resumen = {
    'clientes': n, 'llamar': llamar, 'promedio': round(promedio, 6),
    'esperados_llamar': round(sum(p_orden[:llamar])), 'esperados_azar': round(promedio * llamar),
    'curva': curva,
}
with open(os.path.join(salida, 'resumen.json'), 'w', encoding='utf-8') as f:
    json.dump(resumen, f, ensure_ascii=False)

print('clientes', n, '| prioritarios', llamar, '| promedio', round(promedio, 6))
print('créditos esperados llamando al 20%:', resumen['esperados_llamar'], '| al azar:', resumen['esperados_azar'])
