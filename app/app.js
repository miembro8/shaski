// Chaski: la app del gestor para saber a quién llamar este mes
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { DATOS } from './datos.js';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const app = document.getElementById('app');
const menu = document.getElementById('menu');
const POR_PAGINA = 40;

let usuario = null;     // el usuario de Supabase
let nombre = null;      // su nombre en la tabla gestores ('' si no tiene; null si aún no lo leímos)
let bienvenida = null;  // mensaje para la pantalla de entrar después de registrarse: { correo, texto }

// ---------- Utilidades ----------
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const miles = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const decimal = (x, d = 1) => x.toFixed(d).replace('.', ',');
const pct = (p) => `${Math.round(p * 100)}%`;
const soles = (x) => (x == null ? '—' : `S/ ${miles(x)}`);
const dato = (x, sufijo = '') => (x == null || x === '' ? '—' : `${esc(x)}${sufijo}`);

function avisar(texto) {
  const a = document.getElementById('aviso');
  a.textContent = texto;
  a.hidden = false;
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => { a.hidden = true; }, 2600);
}

// Íconos (trazo simple)
const I = {
  inicio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>',
  clientes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/></svg>',
  campana: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  chaski: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12Z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/></svg>',
  flecha: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
  derecha: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  atras: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  buscar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  salir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/></svg>',
  telefono: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
  sube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  baja: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  escudo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>',
  diana: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
  escalera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h4v-5h4v-5h4V5h6"/></svg>',
  reloj: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/></svg>',
  equis: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  moneda: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.5 0-2.5.8-2.5 2 0 2.8 5.2 1.4 5.2 4.2 0 1.1-1.1 1.9-2.7 1.9-1.2 0-2.2-.5-2.7-1.4M12 6.5V8M12 16v1.5"/></svg>',
  estrella: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z"/></svg>',
};

// Estados de la gestión: cada uno con ícono y texto
const ESTADOS = {
  pendiente: { texto: 'Pendiente', icono: I.reloj },
  llamado: { texto: 'Llamado', icono: I.telefono },
  interesado: { texto: 'Interesado', icono: I.estrella },
  no_interesado: { texto: 'No interesado', icono: I.equis },
  credito: { texto: 'Tomó crédito', icono: I.moneda },
};
const etiqueta = (e) => `<span class="estado estado--${e}">${ESTADOS[e].icono}${ESTADOS[e].texto}</span>`;

// Señales: reglas simples con el % de clientes así que tomó crédito en mayo, junio y agosto de 2025 (promedio 18,6%)
const SENALES = {
  tarjetas: { texto: 'Usa tarjeta en 2 o más entidades', tasa: 41.3, sube: true },
  consumo: { texto: 'Tiene deuda de consumo en 3 o más entidades', tasa: 32.3, sube: true },
  entidades: { texto: 'Debe en 4 o más entidades', tasa: 22.6, sube: true },
  termina: { texto: 'Le quedan 3 meses o menos para terminar de pagarnos', tasa: 25.7, sube: true },
  reparte: { texto: 'Menos de la mitad de su deuda está con nosotros', tasa: 24.3, sube: true },
  frecuente: { texto: 'Tomó 6 o más créditos con nosotros en 5 años', tasa: 23.8, sube: true },
  solo_aqui: { texto: 'Toda su deuda está con nosotros', tasa: 9.7, sube: false },
  sin_consumo: { texto: 'No tiene deuda de consumo', tasa: 7.3, sube: false },
};

const claseGrupo = (g) => (g >= 9 ? 'grupo--alto' : g >= 7 ? 'grupo--medio' : '');

// ---------- Rutas ----------
function ruta() {
  const [camino, consulta] = location.hash.replace(/^#\/?/, '').split('?');
  return { partes: camino.split('/').filter(Boolean), params: new URLSearchParams(consulta || '') };
}
function ir(hash) { location.hash = hash; }

function pintarMenu(activo) {
  const items = [['inicio', 'Inicio', I.inicio], ['clientes', 'Clientes', I.clientes], ['campana', 'Campaña', I.campana], ['chaski', 'Chaski', I.chaski]];
  menu.innerHTML = items.map(([id, t, ic]) => `<a href="#/${id}" ${id === activo ? 'aria-current="page"' : ''}>${ic}${t}</a>`).join('');
  menu.hidden = false;
}

function cabecera() {
  return `<header class="cabecera">
    <a class="marca" href="#/inicio" aria-label="Chaski, inicio"><img class="marca__chaski" src="chaski.png" alt=""><span>chas<span class="marca__ki">ki</span></span></a>
    <button class="boton-icono" id="salir" title="Salir" aria-label="Salir">${I.salir}</button>
  </header>`;
}
function activarSalir() {
  document.getElementById('salir')?.addEventListener('click', async () => { await sb.auth.signOut(); ir('#/entrar'); });
}

async function mostrar() {
  const { partes, params } = ruta();
  const { data: { session } } = await sb.auth.getSession();
  usuario = session?.user ?? null;
  window.scrollTo(0, 0);
  if (!usuario) { menu.hidden = true; return partes[0] === 'registro' ? vistaRegistro() : vistaEntrar(); }
  if (nombre === null) {
    const { data } = await sb.from('chaski_gestores').select('nombre').maybeSingle();
    if (!data) { menu.hidden = true; return vistaSinPermiso(); }
    nombre = data.nombre || '';
  }
  const vista = partes[0] || 'inicio';
  if (vista === 'clientes') return vistaClientes(params);
  if (vista === 'cliente') return vistaFicha(decodeURIComponent(partes[1] || ''));
  if (vista === 'campana') return vistaCampana();
  if (vista === 'chaski') return vistaChaski();
  return vistaInicio();
}

// ---------- Entrar ----------
function mostrarError(texto) {
  const caja = document.getElementById('error');
  caja.textContent = texto;
  caja.hidden = false;
  caja.scrollIntoView({ block: 'center', behavior: 'smooth' });   // que se vea aunque el botón esté abajo
}

function vistaEntrar() {
  app.innerHTML = `<section class="entrada">
    <img class="entrada__chaski" src="chaski.png" alt="Chaski, la mascota de Deepthink">
    <h1>Hola, soy Chaski</h1>
    <p>Cada mes te traigo la lista de clientes<br>que están por pedir un crédito.</p>
    <form id="form-entrar" novalidate>
      ${bienvenida ? `<div class="exito" role="status">${I.check}<span>${esc(bienvenida.texto)}</span></div>` : ''}
      <div id="error" class="error" hidden></div>
      <label class="campo"><span>Correo</span><input type="email" name="correo" autocomplete="username" value="${esc(bienvenida?.correo || '')}" required></label>
      <label class="campo"><span>Contraseña</span><input type="password" name="clave" autocomplete="current-password" required></label>
      <button class="boton boton--ancho" type="submit">Entrar ${I.derecha}</button>
    </form>
    <p class="cambio">¿Primera vez? <a href="#/registro">Crea tu cuenta</a></p>
    <p class="pie">Solo para el equipo de gestores · Deepthink</p>
  </section>`;
  if (bienvenida?.correo) document.querySelector('#form-entrar [name=clave]').focus();
  document.getElementById('form-entrar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const boton = e.target.querySelector('button');
    boton.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: String(f.get('correo')).trim(), password: String(f.get('clave')) });
    boton.disabled = false;
    if (error) {
      const m = error.message || '';
      mostrarError(m.includes('Invalid login') ? 'El correo o la contraseña no coinciden.'
        : m.includes('not confirmed') ? 'Primero confirma tu correo: revisa tu bandeja de entrada.'
        : 'No pudimos entrar. Intenta de nuevo.');
      return;
    }
    bienvenida = null;
    ir('#/inicio');
    mostrar();
  });
}

// ---------- Registro (solo la primera vez) ----------
function errorRegistro(error) {
  const m = `${error.code || ''} ${error.message || ''}`;
  if (m.includes('Database error')) return 'Ese correo no está en la lista del equipo. Pide a quien administra Chaski que lo agregue.';   // lo rechaza la base al crear la cuenta
  if (m.includes('already')) return 'Ese correo ya tiene cuenta. Entra con tu contraseña.';
  if (m.includes('weak_password') || m.includes('Password should')) return 'La contraseña es muy débil. Usa al menos 8 caracteres, con letras y números.';
  if (m.includes('email_address_invalid') || m.includes('invalid')) return 'Revisa el correo: parece que no es válido.';
  if (m.includes('rate limit') || m.includes('over_')) return 'Hubo muchos intentos seguidos. Espera unos minutos e intenta de nuevo.';
  if (m.includes('signup_disabled') || m.includes('not allowed')) return 'El registro está apagado por ahora.';
  return 'No pudimos crear la cuenta. Intenta de nuevo.';
}

function vistaRegistro() {
  bienvenida = null;
  app.innerHTML = `<section class="entrada entrada--registro">
    <img class="entrada__chaski" src="chaski.png" alt="Chaski">
    <h1>Crea tu cuenta</h1>
    <p>Solo la primera vez y con el correo que<br>está en la lista del equipo.</p>
    <form id="form-registro" novalidate>
      <div id="error" class="error" hidden></div>
      <label class="campo"><span>Tu nombre</span><input name="nombre" autocomplete="given-name" maxlength="60" required></label>
      <label class="campo"><span>Correo</span><input type="email" name="correo" autocomplete="email" required></label>
      <label class="campo"><span>Crea una contraseña</span><input type="password" name="clave" autocomplete="new-password" minlength="8" required><small>Mínimo 8 caracteres</small></label>
      <label class="campo"><span>Repite la contraseña</span><input type="password" name="clave2" autocomplete="new-password" required></label>
      <button class="boton boton--ancho" type="submit">Crear cuenta ${I.derecha}</button>
    </form>
    <p class="cambio">¿Ya tienes cuenta? <a href="#/entrar">Entra aquí</a></p>
  </section>`;
  document.getElementById('form-registro').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const nombreNuevo = String(f.get('nombre')).trim();
    const correo = String(f.get('correo')).trim().toLowerCase();
    const clave = String(f.get('clave'));
    if (!nombreNuevo) return mostrarError('Escribe tu nombre.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return mostrarError('Revisa el correo: parece que no es válido.');
    if (clave.length < 8) return mostrarError('La contraseña debe tener al menos 8 caracteres.');
    if (clave !== String(f.get('clave2'))) return mostrarError('Las dos contraseñas no son iguales.');

    const boton = e.target.querySelector('button');
    boton.disabled = true;
    const { data, error } = await sb.auth.signUp({ email: correo, password: clave, options: { data: { nombre: nombreNuevo } } });
    boton.disabled = false;
    if (error) return mostrarError(errorRegistro(error));
    // Si Supabase pide confirmar correos y el correo ya existía, devuelve un usuario sin identidades
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return mostrarError('Ese correo ya tiene cuenta. Entra con tu contraseña.');
    }

    // La cuenta quedó creada: pasa a la pantalla de entrar con su correo ya escrito
    bienvenida = data.session
      ? { correo, texto: `¡Listo, ${nombreNuevo}! Tu cuenta quedó creada. Ahora entra con tu contraseña.` }
      : { correo, texto: 'Tu cuenta quedó creada. Te enviamos un correo para confirmarla: confírmalo y luego entra aquí.' };
    history.replaceState(null, '', '#/entrar');
    if (data.session) await sb.auth.signOut();   // al cerrar la sesión la app vuelve a pintar la pantalla de entrar
    else mostrar();
  });
}

function vistaSinPermiso() {
  app.innerHTML = `<section class="entrada">
    <img class="entrada__chaski" src="chaski.png" alt="">
    <h1>Aún no tienes acceso</h1>
    <p>Tu cuenta existe, pero todavía no está habilitada como gestor.<br>Pide a quien administra Chaski que agregue tu correo.</p>
    <button class="boton boton--suave boton--ancho" id="salir">Salir</button>
  </section>`;
  activarSalir();
}

// ---------- Inicio ----------
function saludo() {
  const h = new Date().getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

async function vistaInicio() {
  pintarMenu('inicio');
  const veces = DATOS.esperadosLlamar / DATOS.esperadosAzar;
  app.innerHTML = `${cabecera()}
    <section class="portada">
      <div>
        <p class="saludo">${saludo()}${nombre ? ', ' + esc(nombre) : ''}</p>
        <h1 class="titulo">Tus clientes de septiembre, <em>en orden</em></h1>
        <p class="bajada">Empieza por los que tienen más chance de pedir un crédito.</p>
      </div>
      <img class="portada__chaski" src="chaski.png" alt="Chaski">
    </section>
    <div class="burbuja" id="consejo"><div class="burbuja__cara"><img src="chaski.png" alt=""></div><p>Buscando tu siguiente llamada…</p></div>

    <section class="seccion">
      <h2 class="seccion__titulo">¿Qué quieres hacer?</h2>
      <a class="accion" href="#/clientes?f=llamar"><span class="accion__icono">${I.telefono}</span><span class="accion__texto"><b>Llamar a los prioritarios</b><span>${miles(DATOS.llamar)} clientes con más chance</span></span><span class="accion__flecha">${I.flecha}</span></a>
      <a class="accion" href="#/clientes?f=todos&buscar=1"><span class="accion__icono">${I.buscar}</span><span class="accion__texto"><b>Buscar un cliente</b><span>Por su código</span></span><span class="accion__flecha">${I.flecha}</span></a>
      <a class="accion" href="#/campana"><span class="accion__icono">${I.campana}</span><span class="accion__texto"><b>Planear la campaña</b><span>¿A cuántos llamo y cuántos créditos espero?</span></span><span class="accion__flecha">${I.flecha}</span></a>
    </section>

    <section class="seccion tarjeta-oscura">
      <p>Si llamas al 20% que elige Chaski</p>
      <div class="tarjeta-oscura__dato">${miles(DATOS.esperadosLlamar)} créditos</div>
      <p>esperados según el modelo, de ${miles(DATOS.llamar)} llamadas</p>
      <ul>
        <li>${I.check}Al azar serían ${miles(DATOS.esperadosAzar)}: ${decimal(veces)} veces menos</li>
        <li>${I.check}En agosto, de cada 100 llamados tomaron ${DATOS.agostoToman20}</li>
      </ul>
      <a class="boton boton--blanco" href="#/clientes?f=llamar">Ver la lista ${I.derecha}</a>
      <img class="tarjeta-oscura__chaski" src="chaski.png" alt="">
    </section>

    <section class="seccion">
      <h2 class="seccion__titulo">Tu avance</h2>
      <div class="avance" id="avance"><p class="nota">Cargando…</p></div>
    </section>

    <section class="seccion">
      <h2 class="seccion__titulo">¿Por qué confiar en Chaski?</h2>
      <div class="razones">
        <div class="razon"><div class="razon__icono">${I.escudo}</div><b>Probado en agosto</b><span>Aprendió de mayo a julio y ordenó bien agosto</span></div>
        <div class="razon"><div class="razon__icono">${I.diana}</div><b>${DATOS.agostoToman20} de cada 100</b><span>tomaron crédito en su 20% prioritario. Al azar, ${DATOS.agostoAzar20}</span></div>
        <div class="razon"><div class="razon__icono">${I.escalera}</div><b>Del 4% al 50%</b><span>Más prioridad, más crédito, grupo por grupo</span></div>
      </div>
    </section>`;
  activarSalir();

  // Avance de los prioritarios y el consejo de Chaski
  const [{ data: avance }, { data: siguiente }] = await Promise.all([
    sb.from('chaski_avance').select('estado,prioritarios,todos'),
    sb.from('chaski_vista_clientes').select('id_registro,probabilidad').eq('llamar', true).eq('estado', 'pendiente').order('puesto').limit(1).maybeSingle(),
  ]);
  const por = Object.fromEntries((avance || []).map((r) => [r.estado, r]));
  const gestionados = DATOS.llamar - (por.pendiente?.prioritarios ?? DATOS.llamar);
  const caja = document.getElementById('avance');
  if (caja) {
    caja.innerHTML = `<div class="avance__fila"><span>Prioritarios gestionados</span><b>${miles(gestionados)} <small style="font-size:14px;color:var(--gris);font-weight:500">de ${miles(DATOS.llamar)}</small></b></div>
      <div class="barra"><span style="width:${Math.max(0.6, (gestionados / DATOS.llamar) * 100)}%"></span></div>
      <div class="chips">${Object.keys(ESTADOS).filter((e) => e !== 'pendiente').map((e) => `<a href="#/clientes?f=todos&estado=${e}">${etiqueta(e)} <b style="font-size:13px">${miles(por[e]?.todos ?? 0)}</b></a>`).join('')}</div>`;
  }
  const consejo = document.getElementById('consejo');
  if (consejo) {
    consejo.querySelector('p').innerHTML = siguiente
      ? `Te sugiero empezar por <a href="#/cliente/${encodeURIComponent(siguiente.id_registro)}"><strong>${esc(siguiente.id_registro)}</strong></a>: tiene ${pct(siguiente.probabilidad)} de chance, ${decimal(siguiente.probabilidad / DATOS.promedio)} veces el promedio.`
      : '¡Llamaste a todos los prioritarios! Ahora puedes seguir con el grupo 8.';
  }
}

// ---------- Clientes ----------
async function vistaClientes(params) {
  pintarMenu('clientes');
  const f = params.get('f') || 'llamar';
  const estado = params.get('estado') || '';
  const grupo = params.get('grupo') || '';
  const q = (params.get('q') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const enlace = (cambios) => {
    const p = new URLSearchParams({ f, estado, grupo, q });
    Object.entries(cambios).forEach(([k, v]) => p.set(k, v));
    [...p.keys()].forEach((k) => { if (!p.get(k)) p.delete(k); });
    return `#/clientes?${p}`;
  };
  app.innerHTML = `${cabecera()}
    <h1 class="titulo" style="font-size:24px;margin-top:6px">Clientes de septiembre</h1>
    <form class="buscador" id="buscador" role="search"><span>${I.buscar}</span><input name="q" value="${esc(q)}" placeholder="Buscar por código (empieza con DL)" aria-label="Buscar por código"></form>
    <div class="filtros">
      <a class="filtro" href="${enlace({ f: 'llamar' })}" aria-pressed="${f === 'llamar'}">Prioritarios</a>
      <a class="filtro" href="${enlace({ f: 'todos' })}" aria-pressed="${f === 'todos'}">Todos</a>
      <select class="selector" id="grupo" aria-label="Grupo">
        <option value="">Todos los grupos</option>
        ${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((g) => `<option value="${g}" ${String(g) === grupo ? 'selected' : ''}>Grupo ${g}</option>`).join('')}
      </select>
    </div>
    <div class="filtros">
      <a class="filtro" href="${enlace({ estado: '' })}" aria-pressed="${!estado}">Cualquier estado</a>
      ${Object.keys(ESTADOS).map((e) => `<a class="filtro" href="${enlace({ estado: e })}" aria-pressed="${estado === e}">${ESTADOS[e].texto}</a>`).join('')}
    </div>
    <p class="cuenta" id="cuenta">Buscando…</p>
    <div id="lista"></div>
    <button class="boton boton--suave boton--ancho" id="mas" hidden>Ver más</button>`;
  activarSalir();
  document.getElementById('buscador').addEventListener('submit', (e) => { e.preventDefault(); ir(enlace({ q: new FormData(e.target).get('q') })); });
  document.getElementById('grupo').addEventListener('change', (e) => ir(enlace({ grupo: e.target.value })));
  if (params.get('buscar')) document.querySelector('#buscador input').focus();

  let pagina = 0;
  const cargar = async () => {
    let consulta = sb.from('chaski_vista_clientes')
      .select('id_registro,probabilidad,puesto,grupo,edad,estado_civil,nivel_educativo,estado', { count: 'exact' })
      .order('puesto').range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA - 1);
    if (f === 'llamar') consulta = consulta.eq('llamar', true);
    if (estado) consulta = consulta.eq('estado', estado);
    if (grupo) consulta = consulta.eq('grupo', Number(grupo));
    if (q) consulta = consulta.ilike('id_registro', `%${q}%`);
    const { data, count, error } = await consulta;
    if (error) { document.getElementById('cuenta').textContent = 'No pudimos cargar la lista.'; return; }
    document.getElementById('cuenta').textContent = `${miles(count ?? 0)} clientes · ordenados de más a menos chance`;
    const lista = document.getElementById('lista');
    if (!data.length && pagina === 0) {
      lista.innerHTML = `<div class="vacio"><img src="chaski.png" alt=""><p>No encontré clientes con esos filtros.</p></div>`;
    }
    lista.insertAdjacentHTML('beforeend', data.map((c) => `
      <a class="cliente" href="#/cliente/${encodeURIComponent(c.id_registro)}">
        <span class="grupo ${claseGrupo(c.grupo)}" title="Grupo ${c.grupo} de 10">${c.grupo}</span>
        <span class="cliente__texto"><b>${esc(c.id_registro)}</b><span>#${miles(c.puesto)} · ${dato(c.edad, ' años')} · ${dato(c.estado_civil)} · ${dato(c.nivel_educativo)}</span></span>
        <span class="cliente__lado"><span class="cliente__prob">${pct(c.probabilidad)}</span>${etiqueta(c.estado)}</span>
      </a>`).join(''));
    document.getElementById('mas').hidden = (pagina + 1) * POR_PAGINA >= (count ?? 0);
  };
  document.getElementById('mas').addEventListener('click', () => { pagina += 1; cargar(); });
  await cargar();
}

// ---------- Ficha del cliente ----------
function consejoFicha(c) {
  const s = new Set(c.senales || []);
  const partes = [];
  if (c.grupo === 10) partes.push('Es de los que más chance tienen: <strong>llámalo hoy</strong>.');
  else if (c.grupo >= 8) partes.push('Tiene buena chance: inclúyelo en las llamadas de esta semana.');
  else partes.push('Su chance es menor: prioriza primero a los grupos 9 y 10.');
  if (s.has('termina')) partes.push('Está por terminar de pagarnos: es buen momento para ofrecerle un nuevo crédito.');
  if (s.has('consumo') || s.has('reparte') || s.has('entidades')) partes.push('Tiene deuda en otras entidades: una oferta para juntar sus deudas con nosotros puede interesarle.');
  if (s.has('tarjetas') && partes.length < 3) partes.push('Usa tarjetas en varias entidades: pregúntale si necesita liquidez.');
  return partes.join(' ');
}

async function vistaFicha(id) {
  pintarMenu('clientes');
  app.innerHTML = `<div class="cargando"><img src="chaski.png" alt="" class="cargando__chaski"><p>Abriendo la ficha…</p></div>`;
  const [{ data: c }, { data: g }] = await Promise.all([
    sb.from('chaski_clientes').select('*').eq('id_registro', id).maybeSingle(),
    sb.from('chaski_gestiones').select('estado,nota,actualizado').eq('id_registro', id).maybeSingle(),
  ]);
  if (!c) { app.innerHTML = `${cabecera()}<div class="vacio"><img src="chaski.png" alt=""><p>No encontré a ${esc(id)}.</p></div>`; activarSalir(); return; }
  let estado = g?.estado || 'pendiente';
  const veces = c.probabilidad / DATOS.promedio;
  const senales = (c.senales || []).map((k) => SENALES[k]).filter(Boolean);
  app.innerHTML = `<button class="volver" id="volver">${I.atras}Volver</button>
    <section class="ficha">
      <div class="ficha__cabeza">
        <div><h1 class="ficha__id">${esc(c.id_registro)}</h1><div class="ficha__puesto">Puesto ${miles(c.puesto)} de ${miles(DATOS.clientes)}</div></div>
        <span class="grupo ${claseGrupo(c.grupo)}" title="Grupo ${c.grupo} de 10">${c.grupo}</span>
      </div>
      <div class="ficha__prob"><b>${pct(c.probabilidad)}</b><span>de chance de pedir un crédito<br>${decimal(veces)} veces el promedio (${pct(DATOS.promedio)})</span></div>
      <div class="medidor" role="img" aria-label="Probabilidad ${pct(c.probabilidad)} frente al promedio ${pct(DATOS.promedio)}"><span style="width:${c.probabilidad * 100}%"></span><i style="left:${DATOS.promedio * 100}%"></i></div>
      <div class="medidor__leyenda"><span>0%</span><span>la raya es el promedio</span><span>100%</span></div>
      <div style="margin-top:12px">${c.llamar ? '<span class="estado estado--interesado">' + I.estrella + 'Prioritario: está en el 20% más alto</span>' : '<span class="estado estado--pendiente">Fuera del 20% prioritario</span>'}</div>
    </section>

    <div class="burbuja"><div class="burbuja__cara"><img src="chaski.png" alt=""></div><p>${consejoFicha(c)}</p></div>

    <section class="seccion">
      <h2 class="seccion__titulo">Señales para la conversación</h2>
      <div class="avance">${senales.length ? senales.map((s) => `
        <div class="senal ${s.sube ? 'senal--sube' : 'senal--baja'}"><span class="senal__icono">${s.sube ? I.sube : I.baja}</span>
          <div><b>${s.texto}</b><span>De los clientes así, ${decimal(s.tasa)}% tomó crédito (promedio ${decimal(DATOS.tasaBase)}%)</span></div></div>`).join('')
        : '<p class="nota" style="margin:0">Sin señales fuertes: su chance viene de la mezcla de sus 50 datos.</p>'}
      </div>
      <p class="nota">Las señales son reglas simples para conversar con el cliente. La probabilidad la calcula el modelo con sus 50 datos.</p>
    </section>

    <section class="seccion">
      <h2 class="seccion__titulo">Su perfil</h2>
      <div class="perfil">
        <div><span>Edad</span><b>${dato(c.edad, ' años')}</b></div>
        <div><span>Estado civil</span><b>${dato(c.estado_civil)}</b></div>
        <div><span>Educación</span><b>${dato(c.nivel_educativo)}</b></div>
        <div><span>Vivienda</span><b>${dato(c.tipo_vivienda)}</b></div>
        <div><span>Ingreso mensual</span><b>${soles(c.ingreso)}</b></div>
        <div><span>Deuda en el sistema</span><b>${soles(c.deuda_sistema)}</b></div>
        <div><span>Nos debe hoy</span><b>${soles(c.saldo_aqui)}</b></div>
        <div><span>Parte de su deuda con nosotros</span><b>${c.parte_aqui == null ? '—' : Math.round(c.parte_aqui) + '%'}</b></div>
        <div><span>Entidades donde debe</span><b>${dato(c.entidades_deuda)}</b></div>
        <div><span>Con deuda de consumo</span><b>${dato(c.entidades_consumo)}</b></div>
        <div><span>Usa tarjeta en</span><b>${c.entidades_tarjeta == null ? '—' : c.entidades_tarjeta + (c.entidades_tarjeta === 1 ? ' entidad' : ' entidades')}</b></div>
        <div><span>Uso de tarjetas</span><b>${soles(c.uso_tarjeta)}</b></div>
        <div><span>Meses para terminar de pagarnos</span><b>${dato(c.meses_pendientes)}</b></div>
        <div><span>Créditos con nosotros en 5 años</span><b>${dato(c.creditos_5_anios)}</b></div>
      </div>
    </section>

    <section class="seccion">
      <h2 class="seccion__titulo">Resultado de la gestión</h2>
      <div class="opciones" id="opciones">${Object.keys(ESTADOS).map((e) => `<button class="opcion" data-estado="${e}" aria-pressed="${e === estado}">${ESTADOS[e].icono}${ESTADOS[e].texto}</button>`).join('')}</div>
      <textarea id="nota" placeholder="Nota de la llamada (opcional)" maxlength="500">${esc(g?.nota || '')}</textarea>
      <p class="nota" id="ultima">${g?.actualizado ? 'Última actualización: ' + new Date(g.actualizado).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' }) : 'Aún sin gestión.'}</p>
      <div class="fila-botones">
        <button class="boton" id="guardar">${I.check}Guardar</button>
        <button class="boton boton--suave" id="siguiente">Siguiente ${I.derecha}</button>
      </div>
    </section>`;

  document.getElementById('volver').addEventListener('click', () => (history.length > 1 ? history.back() : ir('#/clientes')));
  document.querySelectorAll('.opcion').forEach((b) => b.addEventListener('click', () => {
    estado = b.dataset.estado;
    document.querySelectorAll('.opcion').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  document.getElementById('guardar').addEventListener('click', async (e) => {
    const boton = e.currentTarget;   // se guarda antes del await: después, currentTarget ya no existe
    boton.disabled = true;
    const { error } = await sb.from('chaski_gestiones').upsert({
      id_registro: c.id_registro, estado, nota: document.getElementById('nota').value.trim() || null,
      gestor: usuario.id, actualizado: new Date().toISOString(),
    });
    boton.disabled = false;
    if (error) { avisar('No se pudo guardar. Intenta de nuevo.'); return; }
    document.getElementById('ultima').textContent = 'Guardado ahora.';
    avisar('Guardado ✓');
  });
  document.getElementById('siguiente').addEventListener('click', async () => {
    const { data } = await sb.from('chaski_vista_clientes').select('id_registro').eq('llamar', true).eq('estado', 'pendiente')
      .gt('puesto', c.puesto).order('puesto').limit(1).maybeSingle();
    if (data) ir(`#/cliente/${encodeURIComponent(data.id_registro)}`);
    else avisar('No quedan prioritarios pendientes después de este.');
  });
}

// ---------- Campaña ----------
function graficoCurva(k) {
  // Créditos esperados según cuántos llamas: con el orden de Chaski y al azar
  const total = DATOS.curva[99][2];
  const W = 360, H = 200, m = { i: 40, d: 12, a: 14, b: 26 };
  const x = (p) => m.i + (p / 100) * (W - m.i - m.d);
  const y = (v) => H - m.b - (v / total) * (H - m.a - m.b);
  const linea = 'M' + [[0, 0], ...DATOS.curva.map((c) => [c[0], c[2]])].map(([p, v]) => `${x(p).toFixed(1)},${y(v).toFixed(1)}`).join('L');
  const punto = DATOS.curva[k - 1];
  const rejilla = [0, 4000, 8000, 12000].map((v) => `<line class="rejilla" x1="${m.i}" x2="${W - m.d}" y1="${y(v)}" y2="${y(v)}"/><text class="eje" x="${m.i - 6}" y="${y(v) + 4}" text-anchor="end">${v / 1000}k</text>`).join('');
  const ejeX = [0, 20, 40, 60, 80, 100].map((p) => `<text class="eje" x="${x(p)}" y="${H - 8}" text-anchor="middle">${p}%</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Créditos esperados según el porcentaje de clientes llamados">
    ${rejilla}${ejeX}
    <line x1="${x(0)}" y1="${y(0)}" x2="${x(100)}" y2="${y(total)}" stroke="#8A949B" stroke-width="2" stroke-dasharray="5 5"/>
    <path d="${linea}" fill="none" stroke="#1F6F5C" stroke-width="2.5" stroke-linejoin="round"/>
    <line x1="${x(k)}" x2="${x(k)}" y1="${m.a}" y2="${H - m.b}" stroke="#15232B" stroke-width="1" stroke-dasharray="2 3"/>
    <circle cx="${x(k)}" cy="${y(punto[2])}" r="5.5" fill="#1F6F5C" stroke="#fff" stroke-width="2"/>
    <circle cx="${x(k)}" cy="${y(total * k / 100)}" r="5" fill="#8A949B" stroke="#fff" stroke-width="2"/>
    <text class="etiqueta" x="${x(60) - 4}" y="${y(DATOS.curva[59][2]) - 10}" text-anchor="end">Con Chaski</text>
    <text class="eje" x="${x(66)}" y="${y(total * 0.66) + 18}">Al azar</text>
  </svg>`;
}

function graficoGrupos() {
  // Lo que pasó en agosto (validación hacia adelante): % que tomó crédito en cada grupo
  const W = 360, H = 190, m = { i: 30, d: 6, a: 22, b: 26 };
  const max = 55, n = 10, paso = (W - m.i - m.d) / n, ancho = paso - 6;
  const y = (v) => H - m.b - (v / max) * (H - m.a - m.b);
  const rejilla = [0, 25, 50].map((v) => `<line class="rejilla" x1="${m.i}" x2="${W - m.d}" y1="${y(v)}" y2="${y(v)}"/><text class="eje" x="${m.i - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('');
  const barras = DATOS.agostoGrupos.map((v, i) => {
    const x0 = m.i + i * paso + 3, alto = H - m.b - y(v), r = Math.min(4, alto / 2);
    const d = `M${x0},${H - m.b}V${y(v) + r}Q${x0},${y(v)} ${x0 + r},${y(v)}H${x0 + ancho - r}Q${x0 + ancho},${y(v)} ${x0 + ancho},${y(v) + r}V${H - m.b}Z`;
    const etiqueta = i === 0 || i === n - 1 ? `<text class="etiqueta" x="${x0 + ancho / 2}" y="${y(v) - 6}" text-anchor="middle">${Math.round(v)}%</text>` : '';
    return `<g class="barra-grafico" data-i="${i}"><rect class="zona" x="${m.i + i * paso}" y="${m.a}" width="${paso}" height="${H - m.a - m.b}"/><path d="${d}" fill="${i >= 8 ? '#1F6F5C' : '#8CC2B1'}"/>${etiqueta}<text class="eje" x="${x0 + ancho / 2}" y="${H - 8}" text-anchor="middle">${i + 1}</text></g>`;
  }).join('');
  const prom = `<line x1="${m.i}" x2="${W - m.d}" y1="${y(DATOS.agostoPromedio)}" y2="${y(DATOS.agostoPromedio)}" stroke="#15232B" stroke-width="1" stroke-dasharray="4 4"/><text class="eje" x="${m.i + 4}" y="${y(DATOS.agostoPromedio) - 5}">promedio ${decimal(DATOS.agostoPromedio)}%</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Porcentaje que tomó crédito en agosto por grupo, del 4% en el grupo 1 al 50% en el grupo 10">${rejilla}${barras}${prom}</svg>`;
}

// ---------- Costos y óptimo de llamadas ----------
const ESCENARIOS = [['bajo', 'Bajo'], ['medio', 'Medio'], ['alto', 'Alto']];
const GANANCIA_INICIAL = 10;   // S/ por crédito colocado: es un supuesto, el gestor lo cambia en la pantalla

// Lo que cuesta llamar a los primeros n clientes en un escenario de la tabla de costos
function costoDeLlamar(costos, esc, n) {
  const v = (clave) => Number(costos[clave][esc]);
  const intentos = n / v('contestan');                          // hace falta más de un intento por cliente
  const horas = intentos / v('intentos_hora');
  const horasMes = (v('costo_mensual') * 1000) / v('costo_hora'); // horas productivas de un asesor al mes
  return { total: n * v('costo_contacto'), horas, asesores: horas / horasMes };
}

// El % de clientes a llamar que deja más ganancia: ganancia por crédito × créditos esperados − costo
function optimoLlamadas(costoContacto, ganancia) {
  let mejor = { k: 1, neto: -Infinity };
  DATOS.curva.forEach(([k, n, e]) => {
    const neto = ganancia * e - costoContacto * n;
    if (neto > mejor.neto) mejor = { k, neto };
  });
  return mejor;
}

const solesCorto = (v) => `${v < 0 ? '−' : ''}S/ ${miles(Math.abs(v))}`;

function graficoNeto(costoContacto, ganancia, k, opt) {
  // Ganancia neta según a cuántos llamas: sube mientras cada llamada se paga, después baja
  const W = 360, H = 210, m = { i: 46, d: 12, a: 16, b: 26 };
  const puntos = [[0, 0], ...DATOS.curva.map(([p, n, e]) => [p, ganancia * e - costoContacto * n])];
  const valores = puntos.map((p) => p[1]);
  const pasos = [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000];
  const rango = Math.max(...valores) - Math.min(...valores, 0) || 1;
  const paso = pasos.find((s) => rango / s <= 4) || pasos[pasos.length - 1];
  const min = Math.floor(Math.min(...valores, 0) / paso) * paso, max = Math.ceil(Math.max(...valores, 0) / paso) * paso || paso;
  const x = (p) => m.i + (p / 100) * (W - m.i - m.d);
  const y = (v) => H - m.b - ((v - min) / (max - min)) * (H - m.a - m.b);
  const marcas = [];
  for (let v = min; v <= max + 1; v += paso) marcas.push(v);
  const rejilla = marcas.map((v) => `<line class="rejilla" x1="${m.i}" x2="${W - m.d}" y1="${y(v)}" y2="${y(v)}"/><text class="eje" x="${m.i - 6}" y="${y(v) + 4}" text-anchor="end">${v === 0 ? '0' : (v / 1000) + 'k'}</text>`).join('');
  const ejeX = [0, 20, 40, 60, 80, 100].map((p) => `<text class="eje" x="${x(p)}" y="${H - 8}" text-anchor="middle">${p}%</text>`).join('');
  const linea = 'M' + puntos.map(([p, v]) => `${x(p).toFixed(1)},${y(v).toFixed(1)}`).join('L');
  const yk = puntos[k][1];
  const marcaOpt = opt.neto > 0
    ? `<circle cx="${x(opt.k)}" cy="${y(opt.neto)}" r="5.5" fill="#E8673C" stroke="#fff" stroke-width="2"/>
       <text class="etiqueta" x="${x(opt.k) + (opt.k > 70 ? -8 : 8)}" y="${y(opt.neto) - 8}" text-anchor="${opt.k > 70 ? 'end' : 'start'}">Óptimo ${opt.k}%</text>`
    : '';
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ganancia neta según el porcentaje de clientes llamados. El óptimo es llamar al ${opt.k}%">
    ${rejilla}${ejeX}
    <line x1="${m.i}" x2="${W - m.d}" y1="${y(0)}" y2="${y(0)}" stroke="#8A949B" stroke-width="1"/>
    <path d="${linea}" fill="none" stroke="#1F6F5C" stroke-width="2.5" stroke-linejoin="round"/>
    <line x1="${x(k)}" x2="${x(k)}" y1="${m.a}" y2="${H - m.b}" stroke="#15232B" stroke-width="1" stroke-dasharray="2 3"/>
    <circle cx="${x(k)}" cy="${y(yk)}" r="5" fill="#1F6F5C" stroke="#fff" stroke-width="2"/>
    ${marcaOpt}
    <rect class="zona" id="zona-neto" x="${m.i}" y="${m.a}" width="${W - m.i - m.d}" height="${H - m.a - m.b}"/>
    <line id="cruz-neto" y1="${m.a}" y2="${H - m.b}" stroke="#15232B" stroke-width="1" visibility="hidden" pointer-events="none"/>
  </svg>`;
}

function tablaCostos(filas, escenario) {
  const formato = (r, v) => {
    v = Number(v);
    // La unidad va debajo del nombre, así que en la celda solo va el número
    if (r.unidad === 'proporción') return pct(v);
    if (r.unidad.startsWith('miles')) return miles(v * 1000);
    if (r.unidad.startsWith('intentos')) return String(Math.round(v));
    return decimal(v, 2);
  };
  const unidad = (r) => (r.unidad.startsWith('miles de ') ? r.unidad.replace('miles de ', '') : r.unidad);
  const fuertes = new Set(['total_intento', 'costo_contacto']);
  return `<table class="tabla">
    <thead><tr><th scope="col">Componente</th>${ESCENARIOS.map(([e, t]) => `<th scope="col" class="${e === escenario ? 'sel' : ''}">${t}</th>`).join('')}</tr></thead>
    <tbody>${filas.map((r) => `<tr class="${fuertes.has(r.clave) ? 'fuerte' : ''}">
      <th scope="row">${esc(r.componente)}<small>${esc(unidad(r))}</small></th>
      ${ESCENARIOS.map(([e]) => `<td class="${e === escenario ? 'sel' : ''}">${formato(r, r[e])}</td>`).join('')}</tr>`).join('')}
    </tbody></table>`;
}

function vistaCampana() {
  pintarMenu('campana');
  app.innerHTML = `${cabecera()}
    <h1 class="titulo" style="font-size:24px;margin-top:6px">Planear la campaña</h1>
    <p class="bajada">Mueve la barra: ¿a qué parte de los clientes vas a llamar?</p>
    <section class="seccion control">
      <label for="porcentaje">Llamar al <b id="k-texto">20%</b></label>
      <input type="range" id="porcentaje" min="1" max="100" value="20" aria-describedby="cifras">
      <div class="medidor__leyenda"><span>1%</span><span>100%</span></div>
    </section>
    <div class="cifras" id="cifras"></div>
    <section class="seccion grafico">
      <h3>Créditos esperados según a cuántos llamas</h3>
      <p>Con el orden de Chaski, los créditos llegan antes que al azar.</p>
      <div id="curva"></div>
    </section>

    <section class="seccion">
      <h2 class="seccion__titulo">Las llamadas cuestan: ¿a cuántos conviene llamar?</h2>
      <div class="control control--costos">
        <div class="fila-control"><span>Escenario de costos</span>
          <div class="filtros filtros--sin-margen" id="escenarios">${ESCENARIOS.map(([e, t]) => `<button class="filtro" data-esc="${e}" aria-pressed="${e === 'medio'}">${t}</button>`).join('')}</div></div>
        <label class="fila-control" for="ganancia"><span>Ganancia por crédito colocado</span>
          <span class="moneda">S/ <input type="number" id="ganancia" min="1" max="100000" step="1" value="${GANANCIA_INICIAL}" inputmode="numeric"></span></label>
      </div>
      <div id="costos"><p class="nota">Cargando la tabla de costos…</p></div>
    </section>

    <section class="seccion grafico" id="caja-grupos">
      <h3>Lo que pasó en agosto, grupo por grupo</h3>
      <p>% que tomó crédito. Chaski aprendió de mayo a julio y no había visto agosto. Pasa el dedo o el mouse por las barras.</p>
      ${graficoGrupos()}
      <div class="punta" id="punta" hidden></div>
    </section>
    <p class="nota">Los créditos esperados son la suma de las probabilidades del modelo: es lo que espera el modelo, no una promesa. Septiembre todavía no tiene respuestas.</p>`;
  activarSalir();
  const estado = { k: 20, esc: 'medio', ganancia: GANANCIA_INICIAL, costos: null, filas: [] };
  const barra = document.getElementById('porcentaje');

  // Punta (tooltip) de la línea de ganancia neta
  const activarPuntaNeto = (C, ganancia) => {
    const caja = document.getElementById('caja-neto');
    const zona = document.getElementById('zona-neto');
    const cruz = document.getElementById('cruz-neto');
    const punta = document.getElementById('punta-neto');
    if (!zona) return;
    const ver = (ev) => {
      const r = zona.getBoundingClientRect(), base = caja.getBoundingClientRect();
      const p = Math.min(100, Math.max(1, Math.round(((ev.clientX - r.left) / r.width) * 100)));
      const [, n, e] = DATOS.curva[p - 1];
      const xs = Number(zona.getAttribute('x')) + (p / 100) * Number(zona.getAttribute('width'));
      cruz.setAttribute('x1', xs);
      cruz.setAttribute('x2', xs);
      cruz.setAttribute('visibility', 'visible');
      punta.innerHTML = `<b>Llamar al ${p}%</b> · ganancia neta ${solesCorto(ganancia * e - C * n)}`;
      punta.style.left = `${r.left - base.left + (p / 100) * r.width}px`;
      punta.style.top = `${r.top - base.top}px`;
      punta.hidden = false;
    };
    zona.addEventListener('pointermove', ver);
    zona.addEventListener('pointerdown', ver);
    zona.addEventListener('pointerleave', () => { punta.hidden = true; cruz.setAttribute('visibility', 'hidden'); });
  };

  // Costos, ganancia neta y óptimo para el % elegido (necesita la tabla de costos de Supabase)
  const pintarCostos = () => {
    const caja = document.getElementById('costos');
    if (!caja || !estado.costos) return;
    const { k, esc: e, ganancia, costos } = estado;
    const [, n, esperados] = DATOS.curva[k - 1];
    const C = Number(costos.costo_contacto[e]);
    const c = costoDeLlamar(costos, e, n);
    const neto = ganancia * esperados - c.total;
    const opt = optimoLlamadas(C, ganancia);
    const nOpt = DATOS.curva[opt.k - 1][1];
    const top1 = DATOS.curva[0][2] / DATOS.curva[0][1];
    caja.innerHTML = `
      <div class="cifras">
        <div class="cifra"><span>Costo de llamar al ${k}%</span><b>${solesCorto(c.total)}</b><small>${miles(n)} clientes × S/ ${decimal(C, 2)}</small></div>
        <div class="cifra"><span>Costo por crédito</span><b>S/ ${decimal(c.total / esperados, 2)}</b><small>al azar: S/ ${decimal(C / DATOS.promedio, 2)}</small></div>
        <div class="cifra ${neto >= 0 ? 'cifra--fuerte' : 'cifra--baja'}"><span>Ganancia neta</span><b>${solesCorto(neto)}</b><small>${miles(esperados)} créditos × S/ ${miles(ganancia)} − costo</small></div>
        <div class="cifra"><span>Horas de asesor</span><b>${miles(c.horas)} h</b><small>≈ ${decimal(c.asesores)} asesores por un mes</small></div>
      </div>
      <div class="optimo">
        <img src="chaski.png" alt="">
        <div>${opt.neto > 0
          ? `<p><b>Lo óptimo: llamar al ${opt.k}%</b>, ${miles(nOpt)} clientes, con ${solesCorto(opt.neto)} de ganancia neta.
             Conviene llamar a un cliente mientras su chance sea al menos ${pct(C / ganancia)}: ahí la llamada se paga sola.</p>
             ${opt.k !== k ? `<button class="boton boton--suave" id="ir-optimo">Ir al óptimo ${I.derecha}</button>` : '<p class="nota">Estás en el óptimo.</p>'}`
          : `<p><b>Con estos números no conviene llamar.</b> Ni el 1% con más chance (${pct(top1)}) paga su llamada: harían falta al menos S/ ${decimal(C / top1, 2)} de ganancia por crédito.</p>`}</div>
      </div>
      <section class="seccion grafico" id="caja-neto">
        <h3>Ganancia neta según a cuántos llamas</h3>
        <p>Créditos esperados × ganancia por crédito − costo de las llamadas. Pasa el dedo o el mouse por la línea.</p>
        ${graficoNeto(C, ganancia, k, opt)}
        <div class="punta" id="punta-neto" hidden></div>
      </section>
      <section class="seccion">
        <h3 class="subtitulo">Tabla de costos por llamada</h3>
        <div class="tabla-caja">${tablaCostos(estado.filas, e)}</div>
        <p class="nota">Del archivo CostoLlamada.xlsx, guardado en Supabase. El costo por cliente contactado suma los intentos de quienes no contestan.
          La ganancia por crédito es un supuesto: cámbiala con el dato del banco. Se supone que cada crédito esperado entre los llamados se coloca gracias a la llamada.</p>
      </section>`;
    document.getElementById('ir-optimo')?.addEventListener('click', () => { barra.value = String(opt.k); pintar(opt.k); });
    activarPuntaNeto(C, ganancia);
  };

  const pintar = (k) => {
    estado.k = k;
    const [, n, esperados] = DATOS.curva[k - 1];
    const azar = DATOS.promedio * n;
    document.getElementById('k-texto').textContent = `${k}%`;
    document.getElementById('cifras').innerHTML = `
      <div class="cifra"><span>Clientes a llamar</span><b>${miles(n)}</b></div>
      <div class="cifra cifra--fuerte"><span>Créditos esperados</span><b>${miles(esperados)}</b></div>
      <div class="cifra"><span>Al azar serían</span><b>${miles(azar)}</b></div>
      <div class="cifra"><span>Cada 100 llamadas</span><b>${Math.round((esperados / n) * 100)} créditos</b></div>`;
    document.getElementById('curva').innerHTML = graficoCurva(k);
    pintarCostos();
  };
  barra.addEventListener('input', () => pintar(Number(barra.value)));
  pintar(20);

  document.getElementById('escenarios').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-esc]');
    if (!b) return;
    estado.esc = b.dataset.esc;
    document.querySelectorAll('#escenarios [data-esc]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    pintarCostos();
  });
  document.getElementById('ganancia').addEventListener('input', (ev) => {
    const v = Number(ev.target.value);
    if (v > 0) { estado.ganancia = v; pintarCostos(); }
  });

  // La tabla de costos vive en Supabase (chaski_costos)
  sb.from('chaski_costos').select('clave,componente,unidad,bajo,medio,alto').order('orden').then(({ data: filas, error }) => {
    const caja = document.getElementById('costos');
    if (!caja) return;
    if (error || !filas?.length) {
      caja.innerHTML = '<p class="nota">Todavía no está la tabla de costos en Supabase (chaski_costos).</p>';
      return;
    }
    estado.filas = filas;
    estado.costos = Object.fromEntries(filas.map((r) => [r.clave, r]));
    pintarCostos();
  });

  // Punta (tooltip) de las barras de agosto
  const caja = document.getElementById('caja-grupos');
  const punta = document.getElementById('punta');
  caja.querySelectorAll('.barra-grafico').forEach((g) => {
    const verPunta = () => {
      const i = Number(g.dataset.i);
      const r = g.querySelector('path').getBoundingClientRect(), base = caja.getBoundingClientRect();
      punta.innerHTML = `<b>Grupo ${i + 1}</b> · ${decimal(DATOS.agostoGrupos[i])}% tomó crédito`;
      punta.style.left = `${r.left - base.left + r.width / 2}px`;
      punta.style.top = `${r.top - base.top}px`;
      punta.hidden = false;
    };
    g.addEventListener('pointerenter', verPunta);
    g.addEventListener('pointerdown', verPunta);
    g.addEventListener('pointerleave', () => { punta.hidden = true; });
  });
}

// ---------- Chaski ----------
function vistaChaski() {
  pintarMenu('chaski');
  const preguntas = [
    ['¿Quién es Chaski?', `<p>En el Tahuantinsuyo, los chaskis eran los mensajeros que corrían los caminos llevando noticias. Yo hago algo parecido: cada mes te traigo la lista de clientes que están por pedir un crédito, en orden.</p>`],
    ['¿Cómo sé quién pedirá un crédito?', `<p>Aprendí con los clientes de mayo a agosto de 2025: quién tomó un crédito y quién no. Miro 50 datos de cada cliente, por ejemplo su deuda en otras entidades, el uso de sus tarjetas, cuánto le falta para terminar de pagar y cómo cambió eso desde el mes anterior.</p><p>Con eso calculo una probabilidad para cada cliente de septiembre. Soy el promedio de 6 partes: 3 modelos de árboles (dos LightGBM y un CatBoost), cada uno entrenado de 2 formas.</p>`],
    ['¿Qué tan bueno soy?', `<p>Me probaron como si agosto fuera el mes que viene: aprendí solo con mayo, junio y julio, y ordené a los clientes de agosto con un AUC de ${decimal(DATOS.aucAgosto, 3)}.</p><p>En agosto, del 20% que yo marcaba primero, tomaron crédito ${DATOS.agostoToman20} de cada 100; al azar habrían sido ${DATOS.agostoAzar20}. Ese 20% reunía al ${DATOS.agostoEncuentra20}% de todos los que tomaron.</p><p>En el concurso, con datos que nadie había visto, saqué ${decimal(DATOS.aucPrivado, 3)}.</p>`],
    ['¿A quién llamo primero?', `<p>Empieza por la lista de prioritarios, que ya viene en orden: el puesto 1 es quien más chance tiene. Después de cada llamada, guarda el resultado y presiona <b>Siguiente</b>.</p>`],
    ['¿Qué significa la probabilidad?', `<p>Un 40% quiere decir que, de cada 100 clientes como él, unos 40 piden un crédito este mes. El promedio es ${pct(DATOS.promedio)}. No es una certeza sobre una persona: sirve para ordenar a quién llamar primero.</p>`],
    ['¿Qué cosas no sé?', `<p>No sé si el cliente quiere un crédito justo hoy, ni tengo su teléfono. Mis datos son de septiembre de 2025, así que hay que volver a entrenarme cada mes con los datos nuevos.</p><p>Las señales de la ficha son reglas simples para conversar: no usan edad ni género.</p>`],
  ];
  app.innerHTML = `${cabecera()}
    <section class="chaski-grande">
      <img src="chaski.png" alt="Chaski">
      <div><h1 class="titulo" style="font-size:25px">Hola, soy Chaski</h1><p class="bajada">Tu ayudante para saber a quién llamar. Pregúntame:</p></div>
    </section>
    ${preguntas.map(([p, r], i) => `<details class="pregunta" ${i === 0 ? 'open' : ''}><summary>${p}${I.flecha}</summary><div>${r}</div></details>`).join('')}
    <p class="pie">Modelo simple de 50 variables · Deepthink · Data League 2026</p>`;
  activarSalir();
}

// ---------- Arranque ----------
window.addEventListener('hashchange', mostrar);
sb.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT') { nombre = null; mostrar(); } });
mostrar();
