# Para cada señal: qué % de clientes la cumple y qué % de ellos tomó crédito.
# Usa mayo, junio y agosto (julio no, por su respuesta rara). Son las tasas que muestra la ficha.
#
# Uso:
#   python tasas_senales.py <entrenamiento.csv>
import csv, sys
from senales import senales

sys.stdout.reconfigure(encoding='utf-8')
cuenta, toma, total, base = {}, {}, 0, 0
with open(sys.argv[1], encoding='utf-8') as f:
    for r in csv.DictReader(f):
        if r['FECHA'].startswith('2025-07'):
            continue
        total += 1
        t = int(r['TARGET'])
        base += t
        for s in senales(r):
            cuenta[s] = cuenta.get(s, 0) + 1
            toma[s] = toma.get(s, 0) + t
print(f'promedio {base / total:.1%} ({total} clientes)')
for s in cuenta:
    print(f'{s:12s} {cuenta[s] / total:6.1%} de los clientes | toman {toma[s] / cuenta[s]:.1%}')
