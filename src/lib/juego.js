// Motor del juego: focos (los 40 temas), liebre (¿voy a llegar?), cisterna (¿he hecho
// suficiente esta semana?), racha de semanas e hitos.
// Diseño: claude/gamificacion-diseno.md. Funciones puras: sin red, sin JSON y sin fechas
// del sistema (el «hoy» siempre llega como argumento), para poder probarlas con npm test.
import { sumarDias, diasEntre, lunesDe } from "./fisicas.js";

export { sumarDias, diasEntre, lunesDe };

export const ESTADO = { SIN_VER: 0, EN_ESTUDIO: 1, ESTUDIADO: 2, DOMINADO: 3, IMBATIBLE: 4, COMANDANTE: 5, REBROTE: 6 };
export const NOMBRE_ESTADO = ["Sin ver", "En estudio", "Estudiado", "Dominado", "Imbatible", "Comandante de bombero", "Rebrote"];
export const esDominado = (e) => e === ESTADO.DOMINADO || e === ESTADO.IMBATIBLE || e === ESTADO.COMANDANTE;

// Todos los números del diseño, con nombre, para poder retocarlos con datos reales.
export const CFG = {
  TEMAS: 40,
  // Niveles de un tema. Los tres últimos van sobre el TOTAL de preguntas del tema:
  // cuántas tienes bien (la última vez que las contestaste), no cuántas has contestado.
  RECORRIDO: 0.5,             // contestadas para dar el tema por estudiado sin marcar casillas
  DOMINADO: 0.85,             // «al menos el 85» → tema terminado para la liebre
  IMBATIBLE: 0.95,            // «más del 95»
  COMANDANTE: 0.99,           // «el 99»
  // Cuánto del tema cuenta cada cosa
  CRED_EN_ESTUDIO: 0.2,       // tema empezado
  CRED_ESTUDIADO: 0.4,        // leído y esquematizado, o medio tema contestado
  CRED_TESTS: 0.6,            // lo que se gana poco a poco con preguntas bien, hasta dominarlo
  CRED_REBROTE: 0.5,
  // Repasos de un tema dominado (diseño: claude/planificador-diseno.md, punto 4.2)
  REPASO_PCT: 0.02, REPASO_MIN: 10, REPASO_MAX: 40, // tamaño: el 2 % del tema, entre 10 y 40 preguntas
  REPASO_OK: 80,              // % para superarlo
  REPASO_PRIMERO: 7,          // días hasta el primer repaso (y tras apagar un rebrote)
  REPASO_PROP: 0.15,          // los siguientes: el 15 % de los días que faltan para la fecha…
  REPASO_INT_MIN: 14, REPASO_INT_MAX: 45, // …entre 14 y 45 días
  REPASO_INT_DEFECTO: 30,     // sin fecha objetivo, o en repasos guardados antes de este cambio
  REPASO_PREMIO: 1.3, REPASO_PREMIO_PCT: 90, // si sale al 90 % o más, el siguiente se aleja un 30 %
  GRACIA_REPASO: 7,           // días de retraso antes del rebrote
  // Litros
  L_MINUTO: 1, L_PREGUNTA: 1.5, L_SIMULACRO_EXTRA: 50, L_REPASO: 20, L_ESTUDIADO: 30, L_DOMINADO: 60, L_GALON: 30,
  CRONO_MAX_MIN: 240,         // minutos seguidos de cronómetro que se guardan como mucho
  SEMANA_CORTA: 0.7,          // con el 70 % la racha no se rompe
  DETRAS_SUBE: 7,             // días por detrás a partir de los que la liebre se pone en rojo
  DETRAS_RECALCULAR: 21,
  FINAL_MIN_DIAS: 21, FINAL_PCT: 0.15, FINAL_MAX_DIAS: 60, // tramo final reservado a simulacros: entre 3 semanas y 2 meses
  COMODIN_CADA: 6, COMODIN_MAX: 2,
  LLEGADA_MIN_DIAS: 14, LLEGADA_VENTANA: 28,
  // Planificador (claude/planificador-diseno.md, punto 5.1). Todo es decisión de diseño salvo donde se cita.
  VUELTA_FINAL_DIAS: 21,      // en las 3 últimas semanas, cada tema dominado recibe un último repaso
  DIAS_LIGEROS: 2,            // los 2 últimos días: solo falladas y descansar
  LIGERO_PREGUNTAS: 30,
  P_DEFECTO: 0.65, P_MIN: 0.5, P_MAX: 0.95, P_MUESTRA: 200,       // acierto personal
  SEG_DEFECTO: 60, SEG_MIN: 30, SEG_MAX: 150, SEG_MUESTRA: 300,   // segundos por pregunta
  CALLEJERO_PCT: 0.15, CALLEJERO_META: 0.85, // cuota diaria de callejero y su meta (la mitad al llegar)
  TAREA_MIN: 10,              // preguntas mínimas de una tarea
  LECTURA_MIN: 45,            // minutos de lectura por tema nuevo, si el alumno la activa
  CUMPLIMIENTO_AVISO: 0.9, CUMPLIMIENTO_SEMANAS: 4, CUMPLIMIENTO_MIN_SEMANAS: 2,
  SIMULACRO_CADA: 28, SIMULACRO_CADA_FINAL: 7, SIMULACRO_DESDE: 10, SIMULACRO_MIN: 75, SIMULACRO_PREGUNTAS: 100,
  HORAS_K_MAX: 6,             // para «necesitas X horas»: se prueba hasta 6 veces tu tiempo actual
  HORIZONTE_MAX: 2200,        // días como mucho que se simulan
};

const REG_VACIO = {
  lectura: false, esquema: false, estudiado_el: null, dominado_el: null, imbatible_el: null, comandante_el: null,
  repasos: 0, ultimo_repaso: null, ultimo_pct: null, intervalo: null, rebrote: false,
};
export const regVacio = () => ({ ...REG_VACIO });
const CAMPOS_REG = Object.keys(REG_VACIO);

/* ---------- focos ---------- */

// Preguntas que hay que tener bien para cada nivel, en un tema de `total` preguntas
export function metas(total) {
  return {
    recorrido: Math.ceil(CFG.RECORRIDO * total),
    dominado: Math.ceil(CFG.DOMINADO * total),
    imbatible: Math.min(total, Math.floor(CFG.IMBATIBLE * total) + 1), // «más del 95»
    comandante: Math.ceil(CFG.COMANDANTE * total),
  };
}

const acotar = (x, a, b) => Math.min(b, Math.max(a, x));

// Preguntas de un repaso: el 2 % del tema, entre 10 y 40 (y nunca más que el tema entero)
export function tamanoRepaso(total) {
  if (!(total > 0)) return CFG.REPASO_MIN;
  return Math.min(total, acotar(Math.ceil(CFG.REPASO_PCT * total), CFG.REPASO_MIN, CFG.REPASO_MAX));
}

// Días hasta el siguiente repaso: el 15 % de los que faltan para la fecha, entre 14 y 45.
// Si el repaso salió al 90 % o más, se alarga un 30 % (sin pasar de 45).
// Base: Cepeda et al. (2008), el hueco óptimo es una fracción del tiempo hasta el examen.
export function intervaloRepaso({ diasHasta = null, pct = null } = {}) {
  const base = diasHasta == null ? CFG.REPASO_INT_DEFECTO : acotar(Math.round(CFG.REPASO_PROP * diasHasta), CFG.REPASO_INT_MIN, CFG.REPASO_INT_MAX);
  return pct != null && pct >= CFG.REPASO_PREMIO_PCT ? Math.min(CFG.REPASO_INT_MAX, Math.round(base * CFG.REPASO_PREMIO)) : base;
}

// Día a partir del que cuenta el siguiente repaso de un tema dominado
export function fechaRepaso(reg) {
  if (!reg.dominado_el) return null;
  if (!reg.repasos || !reg.ultimo_repaso) return sumarDias(reg.dominado_el, CFG.REPASO_PRIMERO);
  return sumarDias(reg.ultimo_repaso, reg.intervalo || CFG.REPASO_INT_DEFECTO);
}

// datos: lo que la app sabe del tema hoy
//   { total, vistas, bien, estudio, respuestas: [[fecha, acertada], …] }
//   total = preguntas del tema; vistas = contestadas alguna vez; bien = con la última respuesta correcta;
//   respuestas = la última respuesta de cada pregunta contestada.
// reg: lo guardado del tema (casillas, fechas y repasos).
// ctx: { fechaObjetivo } para calcular el intervalo del siguiente repaso.
// Devuelve el estado, cuánto cuenta el tema (credito, de 0 a 1) y el reg actualizado
// (cambiado = true si hay que guardarlo).
export function evaluarTema(datos, regGuardado, hoy, ctx = {}) {
  const r = { ...REG_VACIO, ...(regGuardado || {}) };
  const m = metas(datos.total);
  const hay = datos.total > 0;
  const nivel = !hay ? 0
    : datos.bien >= m.comandante ? ESTADO.COMANDANTE
    : datos.bien >= m.imbatible ? ESTADO.IMBATIBLE
    : datos.bien >= m.dominado ? ESTADO.DOMINADO : 0;
  const recorrido = hay && datos.vistas >= m.recorrido;
  const tamRep = tamanoRepaso(datos.total);
  const info = { toca: null, vencido: false, fallado: false, repasoN: 0, repasoPct: null, metas: m, tamRep };

  // fechas de la primera vez que se llega a cada nivel (dan litros una sola vez)
  if (nivel && !r.dominado_el) { r.dominado_el = hoy; r.repasos = 0; r.ultimo_repaso = null; r.ultimo_pct = null; r.intervalo = null; r.rebrote = false; }
  if (nivel >= ESTADO.IMBATIBLE && !r.imbatible_el) r.imbatible_el = hoy;
  if (nivel === ESTADO.COMANDANTE && !r.comandante_el) r.comandante_el = hoy;
  const estudiado = nivel > 0 || (r.lectura && r.esquema) || recorrido;
  if (estudiado && !r.estudiado_el) r.estudiado_el = hoy;

  // Repasos: desde que se domina por primera vez. Cuentan las respuestas dadas desde el día en que toca.
  if (r.dominado_el) {
    for (let i = 0; i < 6; i++) {
      const toca = fechaRepaso(r);
      const resp = datos.respuestas.filter(([f]) => f && f >= toca);
      const n = resp.length;
      const pct = n ? Math.round((100 * resp.filter(([, ok]) => ok).length) / n) : null;
      info.repasoN = n; info.repasoPct = pct;
      if (n >= tamRep && pct >= CFG.REPASO_OK) {
        r.repasos = (r.repasos || 0) + 1;
        r.ultimo_repaso = resp.reduce((mx, [f]) => (f > mx ? f : mx), toca);
        r.ultimo_pct = pct;
        // tras un rebrote se vuelve a empezar por 7 días; si no, el intervalo depende de lo que falte
        r.intervalo = r.rebrote ? CFG.REPASO_PRIMERO
          : intervaloRepaso({ diasHasta: ctx.fechaObjetivo ? diasEntre(r.ultimo_repaso, ctx.fechaObjetivo) : null, pct });
        r.rebrote = false;
        continue;
      }
      info.fallado = n >= tamRep;
      break;
    }
    info.toca = fechaRepaso(r);
    info.vencido = diasEntre(info.toca, hoy) > CFG.GRACIA_REPASO;
    if (info.fallado || info.vencido) r.rebrote = true;
  }

  let estado, credito;
  if (info.fallado || info.vencido) { estado = ESTADO.REBROTE; credito = CFG.CRED_REBROTE; }
  else if (nivel) { estado = nivel; credito = 1; }
  else {
    const empezado = datos.vistas > 0 || datos.estudio || r.lectura || r.esquema;
    estado = estudiado ? ESTADO.ESTUDIADO : empezado ? ESTADO.EN_ESTUDIO : ESTADO.SIN_VER;
    const base = estudiado ? CFG.CRED_ESTUDIADO : empezado ? CFG.CRED_EN_ESTUDIO : 0;
    // sube poco a poco: cada pregunta bien acerca el tema a Dominado
    credito = base + CFG.CRED_TESTS * (hay ? Math.min(1, datos.bien / m.dominado) : 0);
    credito = Math.min(0.99, credito);
  }

  const antes = { ...REG_VACIO, ...(regGuardado || {}) };
  const cambiado = CAMPOS_REG.some((k) => r[k] !== antes[k]);
  return { estado, credito, reg: r, cambiado, ...info };
}

// creditos: lo que cuenta cada tema (0 a 1), los 40.
// pesos: el trabajo que pide cada tema (preguntas bien para dominarlo). Con pesos, el avance mide
// trabajo hecho y no número de temas: un tema de 2.000 preguntas pesa más que uno de 150. Así la
// liebre no engaña cuando se estudian primero los temas cortos.
export function avance(creditos, pesos = null) {
  if (!pesos) return creditos.reduce((a, c) => a + c, 0) / (creditos.length || 1);
  const total = pesos.reduce((a, p) => a + p, 0);
  return total ? creditos.reduce((a, c, i) => a + c * pesos[i], 0) / total : 0;
}

/* ---------- ruta: en qué orden se estudian los temas ---------- */

// Qué tema conviene tener hecho antes de cuál. Sale de los apartados compartidos de estructura.json
// (comparten 80 preguntas o más, o el 10 % del tema), más dos de criterio: hidráulica antes que
// bombas (29 → 30) y vehículos I antes que vehículos II (12 → 13).
export const REQUISITOS = { 13: [12], 14: [17], 15: [14], 16: [14], 19: [14], 24: [21, 33], 30: [29], 38: [8], 39: [9], 40: [9] };

// Ruta recomendada: primero los temas cortos, respetando los requisitos. En cada paso elige el tema
// disponible que menos preguntas NUEVAS pide para dominarse (las compartidas con temas ya hechos no
// cuentan). Así, a igual trabajo, se llevan dominados muchos más temas.
// temas: [{ n, ids: [ids de sus preguntas] }]
export function rutaCortosPrimero(temas, requisitos = REQUISITOS) {
  const hechas = new Set();
  const pend = new Map(temas.map((t) => [t.n, { n: t.n, ids: [...t.ids] }]));
  const ruta = [];
  while (pend.size) {
    let mejor = null;
    for (const t of pend.values()) {
      if ((requisitos[t.n] || []).some((r) => pend.has(r))) continue;
      let ya = 0;
      for (const id of t.ids) if (hechas.has(id)) ya++;
      const nuevas = Math.max(0, Math.ceil(CFG.DOMINADO * t.ids.length) - ya);
      if (!mejor || nuevas < mejor.nuevas || (nuevas === mejor.nuevas && t.n < mejor.t.n)) mejor = { t, nuevas };
    }
    if (!mejor) mejor = { t: pend.values().next().value }; // requisitos en círculo: no debería pasar
    for (const id of mejor.t.ids) hechas.add(id);
    pend.delete(mejor.t.n);
    ruta.push(mejor.t.n);
  }
  return ruta;
}
export const rutaOficial = (n = CFG.TEMAS) => Array.from({ length: n }, (_, i) => i + 1);
// Una ruta vale si tiene los 40 temas, una vez cada uno
export function rutaValida(ruta, n = CFG.TEMAS) {
  return Array.isArray(ruta) && ruta.length === n && new Set(ruta).size === n && ruta.every((x) => Number.isInteger(x) && x >= 1 && x <= n);
}
// Temas que en esa ruta van antes de uno que conviene haber hecho primero: [{ tema, antes }]
export function avisosRuta(ruta, requisitos = REQUISITOS) {
  const pos = Object.fromEntries(ruta.map((n, i) => [n, i]));
  const out = [];
  for (const [t, reqs] of Object.entries(requisitos)) for (const r of reqs) if (pos[t] < pos[r]) out.push({ tema: Number(t), antes: r });
  return out.sort((a, b) => pos[a.tema] - pos[b.tema]);
}

/* ---------- liebre ---------- */

// perfil: { fecha_inicio, fecha_objetivo, avance_inicial }
export function plan(perfil) {
  const total = Math.max(1, diasEntre(perfil.fecha_inicio, perfil.fecha_objetivo));
  const final = Math.min(total - 1, Math.min(CFG.FINAL_MAX_DIAS, Math.max(CFG.FINAL_MIN_DIAS, Math.round(CFG.FINAL_PCT * total))));
  const diasTemario = Math.max(1, total - Math.max(0, final));
  return { total, diasTemario, fechaTemario: sumarDias(perfil.fecha_inicio, diasTemario) };
}

// La liebre sale de donde estabas el día de alta (avance_inicial) y llega al 100 % en fechaTemario.
export function liebre(perfil, A, hoy) {
  const p = plan(perfil);
  const a0 = Math.min(0.999, Math.max(0, Number(perfil.avance_inicial) || 0));
  const dia = Math.max(0, diasEntre(perfil.fecha_inicio, hoy));
  const frac = Math.min(1, dia / p.diasTemario);
  const esperado = a0 + (1 - a0) * frac;
  const ventaja = ((A - esperado) / (1 - a0)) * p.diasTemario;
  const r = Math.round(ventaja);
  const tono = r >= 0 ? "ok" : r >= -CFG.DETRAS_SUBE ? "ambar" : "rojo";
  return {
    ...p, dia, esperado, ventaja, dias: r, tono,
    recalcular: r < -CFG.DETRAS_RECALCULAR,
    // posición de cada uno en la pista, en días desde el inicio
    posLiebre: frac * p.diasTemario,
    posTu: Math.max(0, ((A - a0) / (1 - a0)) * p.diasTemario),
    diasPorTema: p.diasTemario / (CFG.TEMAS * (1 - a0)),
  };
}

// Fecha en que acabarías el temario a tu ritmo reciente. fotos: [{ fecha, avance }] (una por semana).
export function llegada(perfil, A, hoy, fotos = []) {
  if (A >= 1) return { fecha: hoy, hecho: true };
  const puntos = [{ fecha: perfil.fecha_inicio, avance: Number(perfil.avance_inicial) || 0 }, ...fotos]
    .filter((f) => f.fecha && f.avance != null && diasEntre(f.fecha, hoy) >= CFG.LLEGADA_MIN_DIAS);
  if (!puntos.length) return { fecha: null, motivo: "pronto" };
  const ref = puntos.reduce((m, f) =>
    Math.abs(diasEntre(f.fecha, hoy) - CFG.LLEGADA_VENTANA) < Math.abs(diasEntre(m.fecha, hoy) - CFG.LLEGADA_VENTANA) ? f : m);
  const dias = diasEntre(ref.fecha, hoy);
  const ritmo = (A - Number(ref.avance)) / dias;
  if (ritmo <= 0) return { fecha: null, motivo: "parado" };
  return { fecha: sumarDias(hoy, Math.ceil((1 - A) / ritmo)), ritmo };
}

/* ---------- cisterna ---------- */

// Litros de la semana que empieza en `lunes`.
//   estudio: [{ fecha, minutos }] (solo lo cronometrado en la app)
//   preguntas: nº de preguntas contestadas esa semana (temario + callejero)
//   simulacros: nº de simulacros completos esa semana
//   regs: los reg de los 40 temas (para los extras por subir de nivel y por repasar)
//   extrasDesde: día de alta. Lo que ya estaba conseguido ese día no da extras: se premia lo que sube después.
export function litrosSemana({ lunes, estudio = [], preguntas = 0, simulacros = 0, regs = [], extrasDesde = null }) {
  const fin = sumarDias(lunes, 6);
  const dentro = (f) => !!f && f >= lunes && f <= fin;
  const premia = (f) => dentro(f) && (!extrasDesde || f > extrasDesde);
  let lEstudio = 0;
  for (const s of estudio) if (dentro(s.fecha)) lEstudio += (Number(s.minutos) || 0) * CFG.L_MINUTO;
  const lPreguntas = preguntas * CFG.L_PREGUNTA + simulacros * CFG.L_SIMULACRO_EXTRA;
  let lExtra = 0;
  for (const r of regs) {
    if (premia(r.estudiado_el)) lExtra += CFG.L_ESTUDIADO;
    if (premia(r.dominado_el)) lExtra += CFG.L_DOMINADO;
    if (premia(r.imbatible_el)) lExtra += CFG.L_GALON;
    if (premia(r.comandante_el)) lExtra += CFG.L_GALON;
    if (premia(r.ultimo_repaso)) lExtra += CFG.L_REPASO;
  }
  const r = (x) => Math.round(x);
  return { total: r(lEstudio + lPreguntas + lExtra), estudio: r(lEstudio), preguntas: r(lPreguntas), extra: r(lExtra) };
}

export const cisternaBase = (horasSemana) => Math.round((Number(horasSemana) || 0) * 60 * CFG.L_MINUTO);

// plan = 0 → quien no usa las físicas juega solo con la cisterna
export function resultadoSemana({ litros, tanque, hechas = 0, plan: planFis = 0 }) {
  const cabeza = tanque > 0 ? litros / tanque : 0;
  const cuerpo = planFis > 0 ? hechas / planFis : 1;
  if (cabeza >= 1 && cuerpo >= 1) return "cumplida";
  if (cabeza >= CFG.SEMANA_CORTA && cuerpo >= CFG.SEMANA_CORTA) return "corta";
  return "perdida";
}

/* ---------- racha de semanas ---------- */

// semanas: [{ semana (lunes), resultado }] ya cerradas. Las que falten entre la primera y
// `hastaLunes` (sin incluir) cuentan como perdidas. La semana del alta nunca rompe la racha.
export function racha(semanas, primerLunes, hastaLunes) {
  const por = Object.fromEntries(semanas.filter((s) => s.resultado).map((s) => [s.semana, s.resultado]));
  let n = 0, comodines = 0, cumplidas = 0, mejor = 0;
  const detalle = [];
  for (let l = primerLunes; l && l < hastaLunes; l = sumarDias(l, 7)) {
    let res = por[l] || "perdida";
    if (l === primerLunes && res === "perdida") res = "corta";
    let comodin = false;
    if (res === "cumplida") {
      n++; cumplidas++;
      if (n % CFG.COMODIN_CADA === 0 && comodines < CFG.COMODIN_MAX) comodines++;
    } else if (res === "perdida") {
      if (comodines > 0) { comodines--; comodin = true; } else n = 0;
    }
    mejor = Math.max(mejor, n);
    detalle.push({ semana: l, resultado: res, comodin, racha: n });
  }
  return { racha: n, comodines, cumplidas, mejor, detalle };
}

/* ---------- hitos ---------- */

// estados: los 40, en orden. notasSimulacro: notas sobre 10 de los simulacros completos.
export function hitos({ estados, notasSimulacro = [], callejero = null, aptasFisicas = 0, hayTest = false, cumplidas = 0 }) {
  const dominados = estados.filter(esDominado).length;
  const hay = (e) => estados.some((x) => x >= e && esDominado(x));
  const mejorNota = notasSimulacro.length ? Math.max(...notasSimulacro) : null;
  return [
    { id: "salida", titulo: "Línea de salida", detalle: "Primer test hecho", hecho: hayTest },
    { id: "dom1", titulo: "Primer tema dominado", hecho: dominados >= 1 },
    { id: "parte1", titulo: "Parte I dominada", detalle: "Temas 1 a 8", hecho: estados.slice(0, 8).every(esDominado) },
    { id: "medio", titulo: "Medio temario dominado", detalle: "20 temas", hecho: dominados >= 20 },
    { id: "temario", titulo: "Temario dominado", detalle: "40 temas", hecho: dominados >= CFG.TEMAS },
    { id: "imbatible1", titulo: "Primer tema imbatible", detalle: "Más del 95 % bien", hecho: hay(ESTADO.IMBATIBLE) },
    { id: "comandante1", titulo: "Primer Comandante de bombero", detalle: "El 99 % bien", hecho: hay(ESTADO.COMANDANTE) },
    { id: "sim5", titulo: "Simulacro con 5 o más", detalle: "Hito de la app, no nota de corte", hecho: mejorNota != null && mejorNota >= 5 },
    { id: "sim7", titulo: "Simulacro con 7 o más", detalle: "Hito de la app, no nota de corte", hecho: mejorNota != null && mejorNota >= 7 },
    { id: "callejero", titulo: "Callejero al 80 %", detalle: "Con todas las preguntas vistas", hecho: !!callejero && callejero.total > 0 && callejero.vistas >= callejero.total && callejero.acierto >= 80 },
    { id: "aptos", titulo: "Tres aptos físicos", detalle: "Cuerda, natación y carrera dentro del tiempo", hecho: aptasFisicas >= 3 },
    { id: "g4", titulo: "4 semanas cumplidas", hecho: cumplidas >= 4 },
    { id: "g12", titulo: "12 semanas cumplidas", hecho: cumplidas >= 12 },
    { id: "g24", titulo: "24 semanas cumplidas", hecho: cumplidas >= 24 },
  ];
}

/* ---------- siguiente mejor acción ---------- */

// temas: [{ n, estado, toca, faltan }] en orden (faltan = preguntas bien que le faltan para dominarlo).
// ruta: el orden de estudio del alumno (números de tema). Sin ruta, el orden oficial.
// Devuelve las próximas acciones, por orden, cada una con su porqué:
//   1.º rebrotes · 2.º repasos que tocan · 3.º el primer tema sin dominar de la ruta, y los siguientes
//   y si no queda nada, simulacro.
export function planAcciones(temas, hoy, cuantas = 4, ruta = null) {
  const out = [];
  const num = (x) => Number(x).toLocaleString("es-ES");
  const test = (t, texto, motivo) => out.push({ tipo: "test", tema: t.n, texto, motivo });
  for (const t of temas) if (t.estado === ESTADO.REBROTE)
    test(t, `Apagar el rebrote del tema ${t.n}`, "Se le pasó el repaso o lo fallaste, y ahora cuenta la mitad. Con un repaso al 80 % vuelve a contar entero.");
  for (const t of temas) if (esDominado(t.estado) && t.toca && t.toca <= hoy)
    test(t, `Repaso del tema ${t.n}`, "Le toca repaso. Si lo dejas pasar más de una semana, rebrota.");
  const por = Object.fromEntries(temas.map((t) => [t.n, t]));
  const orden = (ruta || temas.map((t) => t.n)).map((n) => por[n]).filter(Boolean);
  let primero = true;
  for (const t of orden) {
    if (t.estado !== ESTADO.SIN_VER && t.estado !== ESTADO.EN_ESTUDIO && t.estado !== ESTADO.ESTUDIADO) continue;
    const cuanto = t.faltan != null ? `Te faltan ${num(t.faltan)} preguntas bien para dominarlo.` : "";
    test(t, t.estado === ESTADO.SIN_VER ? `Empezar el tema ${t.n}` : `Test del tema ${t.n} para dominarlo`,
      `${primero ? "Es el siguiente de tu ruta." : "Va después en tu ruta."} ${cuanto}`.trim());
    primero = false;
  }
  if (!out.length) out.push({ tipo: "simulacro", tema: null, texto: "Simulacro de 100 preguntas", motivo: "Tienes todo el temario dominado y sin repasos pendientes." });
  return out.slice(0, cuantas);
}
export const siguienteAccion = (temas, hoy, ruta = null) => planAcciones(temas, hoy, 1, ruta)[0];
