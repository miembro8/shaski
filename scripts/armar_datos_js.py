# Arma app/datos.js: solo cifras resumen, nada de clientes.
#
# Uso:
#   python armar_datos_js.py <resumen.json> <app/datos.js>
#
# Las cifras de agosto vienen de la validación hacia adelante del simple de 50
# (aprende de mayo a julio y se mide en agosto). Ver modelo/LEEME.md.
import json, sys

r = json.load(open(sys.argv[1], encoding='utf-8'))
datos = {
    'clientes': r['clientes'], 'llamar': r['llamar'], 'promedio': r['promedio'],
    'esperadosLlamar': r['esperados_llamar'], 'esperadosAzar': r['esperados_azar'],
    'curva': r['curva'],
    'aucAgosto': 0.7364, 'aucPrivado': 0.732328,
    'agostoGrupos': [3.58, 6.22, 9.05, 11.11, 14.73, 17.97, 21.63, 25.94, 33.56, 49.87],
    'agostoPromedio': 19.4, 'agostoToman20': 42, 'agostoEncuentra20': 43, 'agostoAzar20': 19,
    'tasaBase': 18.6,   # % que tomó crédito en mayo, junio y agosto (base de las señales)
}
with open(sys.argv[2], 'w', encoding='utf-8') as f:
    f.write('// Cifras resumen del simple de 50 (sin datos de clientes). Generado desde resumen.json\n')
    f.write('export const DATOS = ' + json.dumps(datos, ensure_ascii=False) + ';\n')
print('datos.js listo')
