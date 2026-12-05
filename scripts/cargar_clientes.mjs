// Sube los clientes a Supabase por la API, en lotes de 2000.
// Usa el permiso temporal de supabase/1_crear_tablas.sql, que pide el encabezado x-carga y vence solo.
//
// Uso (Node 18 o más nuevo):
//   node cargar_clientes.mjs <url_del_proyecto> <llave_publicable> <token_de_carga> <clientes.json>
//
// Después de cargar, corre supabase/2_terminar_carga.sql para cerrar el permiso.
import { readFileSync } from 'node:fs';

const [, , url, llave, token, archivo] = process.argv;
const filas = JSON.parse(readFileSync(archivo, 'utf8'));
const LOTE = 2000;
const encabezados = { apikey: llave, 'Content-Type': 'application/json', Prefer: 'return=minimal', 'x-carga': token };
if (llave.startsWith('eyJ')) encabezados.Authorization = `Bearer ${llave}`;   // llaves antiguas (anon)

const reloj = Date.now();
for (let i = 0; i < filas.length; i += LOTE) {
  const r = await fetch(`${url}/rest/v1/chaski_clientes`, { method: 'POST', headers: encabezados, body: JSON.stringify(filas.slice(i, i + LOTE)) });
  if (!r.ok) {
    console.error(`\nFalló el lote que empieza en ${i}: ${r.status} ${await r.text()}`);
    process.exit(1);
  }
  process.stdout.write(`\r${Math.min(i + LOTE, filas.length)} / ${filas.length}`);
}
console.log(`\nListo en ${((Date.now() - reloj) / 1000).toFixed(0)} segundos`);
