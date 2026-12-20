// Callejero: segunda prueba del primer ejercicio (base 9.4.C). Banco fijo de preguntas sobre el Anexo III
// vigente (rectificación del BOPZ nº 277, de 1/12/2026), la malla básica y los puntos de referencia.
// Funciones puras (sin React ni Supabase) para poder probarlas con `npm test`. Los datos no van en el
// paquete: se descargan al abrir la pestaña (ver cargarBanco y src/lib/callejeroDatos.js).

/* ---------------- formato de la prueba (base 9.4.C y examen del 29/03/2025) ---------------- */
export const PRUEBA = {
  preguntas: 50, reserva: 5, minutos: 30,
  acierto: 0.1, fallo: 0.025, maximo: 5, minimo: 2.5,
};
// Reparto del examen de 2025: 24 ubicación, 17 disposición, 8 trayecto y 1 «otro» (código de carretera).
// El banco no tiene «otro»: ese hueco lo cubre una de ubicación. Reserva: 2 + 2 + 1.
export const REPARTO = { ubicacion: 25, disposicion: 17, trayecto: 8 };
export const REPARTO_RESERVA = { ubicacion: 2, disposicion: 2, trayecto: 1 };
export const TIPOS = ["ubicacion", "disposicion", "trayecto"];
export const NOMBRE_TIPO = { ubicacion: "Ubicación", disposicion: "Disposición", trayecto: "Trayecto" };
export const NOMBRE_SUBTIPO = {
  direccion_de_punto: "Dirección de un punto de referencia",
  distrito_de_punto: "Distrito de un punto de referencia",
  distrito_de_via: "Distrito de una vía",
  via_en_distrito: "Qué vía está en un distrito",
  via_mas_proxima_a_punto: "Vía más próxima a un punto",
  via_mas_proxima_a_via: "Vía más próxima a otra vía",
  orientacion_relativa: "Qué está más al norte, sur, este u oeste",
  poligono_mas_cercano: "Polígono más cercano a un punto",
  poligono_situacion: "Situación de un polígono",
  poligono_distrito: "Distrito de un polígono",
  poligono_barrio: "Barrio rural de un polígono",
  cruza_con: "Con qué vía se cruza",
  no_cruza: "Qué vía no se cruza",
  interseccion: "Con qué vía forma intersección",
  desemboca_en: "Dónde desemboca",
  empieza_o_acaba: "Qué vía empieza o acaba en otra",
  paralela: "Vías paralelas",
  perpendicular: "Vías perpendiculares",
  malla_basica: "Malla básica",
  sentido: "Sentido de circulación",
  calle_intermedia: "Por qué calle pasar",
  recorrido_posible: "Recorrido posible sin contravenir las normas",
};
export const nombreSubtipo = (s) => NOMBRE_SUBTIPO[s] || s.replace(/_/g, " ");

// Los ids del banco nuevo empiezan por «CJ-» (CJ-UBI-000001…). El progreso del callejero anterior
// (ids «entrada:c012», «ruta:…») sigue en la tabla, pero ya no se usa.
export const esIdBanco = (id) => typeof id === "string" && /^CJ-[A-Z][A-Z0-9]*-\d+$/.test(id); // CJ-UBI-…, CJ-TRY2-…
export const PREFIJO_AVISO = "callejero:";

/* ---------------- carga de datos ---------------- */
export const ORIGEN = "Origen de los datos: Ayuntamiento de Zaragoza (2024)";
export const AVISO_SENTIDOS = "Los sentidos de circulación son los de la capa municipal de jerarquía viaria actualizada el 22/04/2025 (datos hasta el 31/08/2024): pueden haber cambiado desde entonces. En el examen valen los del Servicio de Movilidad en la fecha de la prueba.";

// Pregunta del fichero (campos cortos) → pregunta de la app (la que entienden Quiz y los avisos)
export function aPregunta(r, capas = {}) {
  const fuentes = (r.f || []).map((k) => capas[k]).filter(Boolean);
  const sentidos = (r.f || []).includes("jerarquia") || (r.f || []).includes("grafo");
  return {
    id: r.id, tipo: r.t, subtipo: r.s, pregunta: r.p, opciones: r.o, correcta: r.c, explicacion: r.e,
    entidades: r.en || [], examen2025: r.x || null,
    tema: "Callejero", etiqueta: `Callejero · ${NOMBRE_TIPO[r.t] || r.t} · ${nombreSubtipo(r.s)}`,
    origen: `${ORIGEN}: ${fuentes.map((c) => `${c.capa} (${c.fecha})`).join("; ")}.${sentidos ? " Sentidos de 2024-2025: pueden haber cambiado." : ""}`,
  };
}

export function prepararBanco(json) {
  if (!json || !Array.isArray(json.preguntas)) throw new Error("El fichero del callejero no tiene preguntas");
  const preguntas = json.preguntas.map((r) => aPregunta(r, json.capas));
  return { version: json.version, preguntas, porId: Object.fromEntries(preguntas.map((q) => [q.id, q])) };
}

// Descarga el banco una sola vez por sesión (el fichero lleva su huella en el nombre: la caché del navegador lo guarda)
const cache = new Map();
export function cargarBanco(url, fetchImpl = globalThis.fetch) {
  if (!cache.has(url)) {
    const p = fetchImpl(url)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status} al cargar ${url}`); return r.json(); })
      .then(prepararBanco);
    p.catch(() => cache.delete(url)); // si falla, el siguiente intento vuelve a pedirlo
    cache.set(url, p);
  }
  return cache.get(url);
}
export function cargarJson(url, fetchImpl = globalThis.fetch) {
  if (!cache.has(url)) {
    const p = fetchImpl(url).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status} al cargar ${url}`); return r.json(); });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return cache.get(url);
}

/* ---------------- retirada automática por avisos ---------------- */
export const UMBRAL_RETIRADA = 2; // avisos pendientes de usuarios distintos
// Lo mismo que hace la función callejero_retiradas() de la migración 14, para los tests y por si se
// necesita calcular a partir de las filas: { pregunta_id, user_id, estado }
export function retiradasDeAvisos(filas, umbral = UMBRAL_RETIRADA) {
  const usuarios = new Map();
  for (const a of filas || []) {
    if (typeof a.pregunta_id !== "string" || !a.pregunta_id.startsWith(PREFIJO_AVISO)) continue;
    if (a.estado !== "pendiente" && a.estado !== "revisada") continue;
    const id = a.pregunta_id.slice(PREFIJO_AVISO.length);
    if (!usuarios.has(id)) usuarios.set(id, new Set());
    usuarios.get(id).add(a.user_id);
  }
  return new Set([...usuarios].filter(([, u]) => u.size >= umbral).map(([id]) => id));
}
// Respuesta de la RPC (lista de ids, con o sin prefijo; o filas { id }) → Set de ids del banco
export function idsRetirados(respuesta) {
  const out = new Set();
  for (const x of respuesta || []) {
    const id = typeof x === "string" ? x : x?.id ?? x?.callejero_retiradas ?? x?.pregunta_id;
    if (typeof id === "string") out.add(id.startsWith(PREFIJO_AVISO) ? id.slice(PREFIJO_AVISO.length) : id);
  }
  return out;
}
export const visibles = (preguntas, retiradas = new Set()) => preguntas.filter((q) => !retiradas.has(q.id));

/* ---------------- azar reproducible ---------------- */
export function azar(semilla = Date.now()) { // mulberry32
  let a = semilla >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const barajar = (arr, rnd = Math.random) => { const x = [...arr]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };

// Dos preguntas «se pisan» si comparten 2 o más vías o puntos (p. ej. tres preguntas con las mismas
// tres calles): en el mismo test, una daría pistas de la otra.
const sePisan = (a, b) => { let n = 0; const s = new Set(a.entidades); for (const e of b.entidades) if (s.has(e) && ++n >= 2) return true; return false; };

/* ---------------- simulacro ---------------- */
// usos: { [id]: nº de simulacros en que ya salió }. Se eligen primero las que han salido menos veces:
// ninguna se repite entre simulacros hasta que se agotan las de su tipo, y entonces empieza otra vuelta.
function elegirDeTipo(pool, n, usos, rnd, ya) {
  const porNivel = new Map();
  for (const q of barajar(pool, rnd)) { const k = usos[q.id] || 0; if (!porNivel.has(k)) porNivel.set(k, []); porNivel.get(k).push(q); }
  const out = [];
  for (const k of [...porNivel.keys()].sort((a, b) => a - b)) {
    const nivel = porNivel.get(k);
    for (const evitar of [true, false]) { // primero sin pisarse; si no llegan, aunque se pisen (antes que repetir)
      for (const q of nivel) {
        if (out.length >= n) return out;
        if (out.includes(q) || (evitar && [...ya, ...out].some((x) => sePisan(x, q)))) continue;
        out.push(q);
      }
    }
  }
  return out;
}

export function elegirSimulacro({ preguntas, usos = {}, retiradas = new Set(), rnd = Math.random, reparto = REPARTO, reserva = REPARTO_RESERVA }) {
  const disp = visibles(preguntas, retiradas);
  const titulares = [], reservas = [];
  for (const t of TIPOS) {
    const pool = disp.filter((q) => q.tipo === t);
    const quiero = (reparto[t] || 0) + (reserva[t] || 0);
    const elegidas = elegirDeTipo(pool, quiero, usos, rnd, [...titulares, ...reservas]);
    if (elegidas.length < quiero) throw new Error(`No hay bastantes preguntas de ${NOMBRE_TIPO[t]} para el simulacro (${elegidas.length} de ${quiero})`);
    titulares.push(...elegidas.slice(0, reparto[t] || 0));
    reservas.push(...elegidas.slice(reparto[t] || 0));
  }
  return [
    ...barajar(titulares, rnd).map((q) => ({ ...q, reserva: false })),
    ...barajar(reservas, rnd).map((q, i) => ({ ...q, reserva: true, etiqueta: `Reserva R${i + 1} · ${NOMBRE_TIPO[q.tipo]} · ${nombreSubtipo(q.subtipo)}` })),
  ];
}
export const sumarUsos = (usos, preguntas) => { const u = { ...usos }; for (const q of preguntas) u[q.id] = (u[q.id] || 0) + 1; return u; };

// Nota sobre 5 según la base 9.4.C: +0,10 por acierto, −0,025 por fallo, en blanco 0. Mínimo 2,5.
export function notaPrueba(aciertos, fallos) {
  const bruta = aciertos * PRUEBA.acierto - fallos * PRUEBA.fallo;
  const nota = Math.max(0, Math.round(bruta * 1000) / 1000);
  return { nota, apto: nota >= PRUEBA.minimo };
}
// Corrige un simulacro: las de reserva no puntúan (en el examen solo sustituyen a las que anule el tribunal)
export function corregirSimulacro(preguntas, respuestas) {
  const cuenta = () => ({ aciertos: 0, fallos: 0, blancos: 0, total: 0 });
  const titular = cuenta(), reserva = cuenta(), porTipo = Object.fromEntries(TIPOS.map((t) => [t, cuenta()]));
  preguntas.forEach((q, i) => {
    const r = respuestas[i];
    const k = r == null ? "blancos" : r === q.correcta ? "aciertos" : "fallos";
    const c = q.reserva ? reserva : titular;
    c[k]++; c.total++;
    if (!q.reserva) { porTipo[q.tipo][k]++; porTipo[q.tipo].total++; }
  });
  return { ...titular, ...notaPrueba(titular.aciertos, titular.fallos), porTipo, reserva };
}

/* ---------------- práctica y repaso ---------------- */
// progreso: { [id]: { vistas, aciertos, ultimo_resultado, ultima_fecha } }
export const CRITERIOS = [
  ["inteligente", "Inteligente (falladas y no vistas primero)"],
  ["nuevas", "Solo no vistas"],
  ["falladas", "Solo falladas"],
  ["azar", "Al azar"],
];
function peso(p, criterio) {
  if (criterio === "azar") return 1;
  if (!p || !p.vistas) return criterio === "falladas" ? 0 : 4;
  if (p.ultimo_resultado === false) return criterio === "nuevas" ? 0 : 6;
  if (criterio === "inteligente") return p.aciertos < p.vistas ? 2 : 1;
  return 0; // nuevas, falladas y pendientes: las que ya tienes bien no salen
}
// Con «todos los tipos», la práctica sigue el reparto del examen (25/17/8 de cada 50) aunque el banco tenga otra proporción.
export function repartoPractica(n, reparto = REPARTO) {
  const total = Object.values(reparto).reduce((a, b) => a + b, 0);
  const cuenta = Object.fromEntries(Object.entries(reparto).map(([t, k]) => [t, Math.floor((n * k) / total)]));
  let resto = n - Object.values(cuenta).reduce((a, b) => a + b, 0);
  for (const t of Object.keys(reparto).sort((a, b) => ((n * reparto[b]) / total % 1) - ((n * reparto[a]) / total % 1))) { if (resto-- <= 0) break; cuenta[t]++; }
  return cuenta;
}
export function elegirPractica(opciones) {
  const { tipo = null, subtipo = null, n = 20, rnd = Math.random } = opciones;
  if (tipo || subtipo) return elegirPracticaDe(opciones);
  const cuenta = repartoPractica(n);
  let out = [];
  for (const t of TIPOS) out = out.concat(elegirPracticaDe({ ...opciones, tipo: t, n: cuenta[t] }));
  if (out.length < n) { // si un tipo no da para su parte, se completa con los demás
    const ya = new Set(out.map((q) => q.id));
    out = out.concat(elegirPracticaDe({ ...opciones, n: n - out.length, preguntas: opciones.preguntas.filter((q) => !ya.has(q.id)) }));
  }
  return barajar(out, rnd);
}
function elegirPracticaDe({ preguntas, tipo = null, subtipo = null, n = 20, criterio = "inteligente", progreso = {}, retiradas = new Set(), rnd = Math.random }) {
  const pool = visibles(preguntas, retiradas).filter((q) => (!tipo || q.tipo === tipo) && (!subtipo || q.subtipo === subtipo));
  const orden = pool
    .map((q) => ({ q, w: peso(progreso[q.id], criterio) }))
    .filter((x) => x.w > 0)
    .map((x) => ({ q: x.q, k: Math.pow(rnd(), 1 / x.w) }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.q);
  const out = [];
  for (const evitar of [true, false]) for (const q of orden) {
    if (out.length >= n) break;
    if (out.includes(q) || (evitar && out.some((x) => sePisan(x, q)))) continue;
    out.push(q);
  }
  return barajar(out, rnd);
}
export const falladas = (preguntas, progreso, retiradas = new Set()) =>
  visibles(preguntas, retiradas).filter((q) => progreso[q.id]?.ultimo_resultado === false);

// Avance por tipo: vistas y bien (última respuesta correcta)
export function avance(preguntas, progreso, retiradas = new Set()) {
  const out = Object.fromEntries(TIPOS.map((t) => [t, { total: 0, vistas: 0, bien: 0, falladas: 0 }]));
  for (const q of visibles(preguntas, retiradas)) {
    const s = out[q.tipo]; if (!s) continue;
    s.total++;
    const p = progreso[q.id];
    if (p?.vistas) { s.vistas++; if (p.ultimo_resultado) s.bien++; else s.falladas++; }
  }
  return out;
}

// Solo el progreso del banco actual (el del callejero anterior se queda en la tabla sin usarse)
export const progresoDelBanco = (progreso) => Object.fromEntries(Object.entries(progreso || {}).filter(([id]) => esIdBanco(id)));

// Filas de progreso tras contestar: [{ q, r }] → filas para progreso_callejero
export function filasProgreso(pares, prev, fecha, { simulacro = false } = {}) {
  return pares.map(({ q, r }) => {
    const p = prev[q.id] || { vistas: 0, aciertos: 0, en_simulacros: 0 };
    const ok = r === q.correcta;
    return {
      pregunta_id: q.id, vistas: p.vistas + 1, aciertos: p.aciertos + (ok ? 1 : 0), ultimo_resultado: ok, ultima_fecha: fecha,
      en_simulacros: (p.en_simulacros || 0) + (simulacro ? 1 : 0),
    };
  });
}
export const usosDeProgreso = (progreso) => Object.fromEntries(Object.entries(progreso || {}).filter(([, p]) => p.en_simulacros > 0).map(([id, p]) => [id, p.en_simulacros]));

/* ---------------- texto ---------------- */
// 3,275 → «3,275»; 2,5 → «2,50» (la nota puede tener tres decimales: cada fallo resta 0,025)
export const fmtNota = (n) => { const r = Math.round(n * 1000) / 1000; return (Math.abs(r * 100 - Math.round(r * 100)) < 1e-6 ? r.toFixed(2) : r.toFixed(3)).replace(".", ","); };
export const fmtMiles = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const coincide = (texto, consulta) => { const q = norm(consulta).trim(); return !q || norm(texto).includes(q); };
