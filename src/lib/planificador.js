// El planificador: qué toca cada día desde hoy hasta la fecha objetivo.
// Diseño: claude/planificador-diseno.md (proyecto de Claude).
//
// Es una sola simulación: parte del estado real de hoy, avanza día a día con valores esperados
// y devuelve las tareas de cada día. De ella salen el plan de hoy, la semana, el calendario hasta
// el examen y la liebre, así que las cuatro pantallas nunca se contradicen.
//
// Funciones puras: sin red, sin JSON y con el «hoy» siempre como argumento.
import { CFG, sumarDias, diasEntre, lunesDe, plan as planFechas, intervaloRepaso } from "./juego.js";

const acotar = (x, a, b) => Math.min(b, Math.max(a, x));
export const diaDeSemana = (f) => diasEntre(lunesDe(f), f); // 0 = lunes … 6 = domingo
export const NOMBRE_TAREA = {
  callejero: "Callejero", rebrote: "Apagar rebrote", repaso: "Repaso", simulacro: "Simulacro",
  lectura: "Lectura", avance: "Avanzar", pulido: "Pulir", falladas: "Repaso de falladas",
};

/* ---------- tiempo disponible ---------- */

// Minutos de un día: los de ese día en concreto (dias[fecha]) o los de su día de la semana.
export function minutosDe(fecha, ctx) {
  const o = ctx.dias?.[fecha];
  if (o != null) return Math.max(0, Number(o) || 0);
  return Math.max(0, Number(ctx.minutosDia?.[diaDeSemana(fecha)]) || 0);
}

// Reparto por defecto de las horas de la semana: a partes iguales de lunes a sábado.
export function minutosPorDefecto(horasSemana) {
  const m = Math.round(((Number(horasSemana) || 0) * 60) / 6);
  return [m, m, m, m, m, m, 0];
}

// El día de la semana con más minutos (para el simulacro). -1 si ninguno llega a 75 minutos.
export function diaSimulacro(minutosDia) {
  let mejor = -1;
  (minutosDia || []).forEach((m, i) => { if (m >= CFG.SIMULACRO_MIN && (mejor < 0 || m >= minutosDia[mejor])) mejor = i; });
  return mejor;
}

/* ---------- el ritmo de cada alumno ---------- */

// p: probabilidad de acertar una pregunta que aún no tienes bien. seg: segundos por pregunta.
// Hasta tener datos suficientes se usan valores por defecto.
//   progreso: filas de progreso por pregunta ({ vistas, aciertos })
//   resultados: tests guardados ({ preguntas, segundos })
export function ritmoPersonal({ progreso = [], resultados = [] } = {}) {
  let vistas = 0, aciertos = 0;
  for (const x of progreso) { vistas += Number(x.vistas) || 0; aciertos += Number(x.aciertos) || 0; }
  let segs = 0, preg = 0;
  for (const r of resultados) {
    const n = Number(r.preguntas) || 0, sg = Number(r.segundos) || 0;
    if (n > 0 && sg > 0) { segs += Math.min(sg, n * CFG.SEG_MAX); preg += n; } // un test olvidado abierto no infla la media
  }
  const medidoP = vistas >= CFG.P_MUESTRA, medidoSeg = preg >= CFG.SEG_MUESTRA;
  return {
    p: medidoP ? acotar(aciertos / vistas, CFG.P_MIN, CFG.P_MAX) : CFG.P_DEFECTO,
    seg: medidoSeg ? acotar(segs / preg, CFG.SEG_MIN, CFG.SEG_MAX) : CFG.SEG_DEFECTO,
    medidoP, medidoSeg, respuestas: vistas, preguntasCronometradas: preg,
  };
}

/* ---------- estado y contexto ---------- */

// temas: [{ n, total, bien, vistas, metaDom, metaImb, dominadoEl, toca, rebrote, tamRep, ultimoRepaso, leido, minLeidos }]
//   dominadoEl: fecha si el tema está dominado ahora (null si no). toca: fecha del siguiente repaso.
// callejero: { total, bien } o null. ultimoSimulacro: fecha del último simulacro completo.
export function estadoInicial({ temas, callejero = null, ultimoSimulacro = null }) {
  return {
    temas: temas.map((t) => ({ rebrote: false, ultimoRepaso: null, leido: false, minLeidos: 0, ...t })),
    callejero: callejero && callejero.total > 0 ? { ...callejero } : null,
    ultimoSimulacro, simulacroDesde: null,
  };
}
const clonar = (st) => ({ ...st, temas: st.temas.map((t) => ({ ...t })), callejero: st.callejero ? { ...st.callejero } : null });

// ctx: { ruta, minutosDia[7], dias {fecha: minutos}, fechaObjetivo, fechaTemario, p, seg, leeAntes }
export function contexto({ perfil, ruta, minutosDia, dias = {}, p, seg, leeAntes = false }) {
  const pf = planFechas(perfil);
  return {
    ruta, minutosDia, dias, p, seg, leeAntes,
    fechaObjetivo: perfil.fecha_objetivo, fechaTemario: pf.fechaTemario,
    diaSimulacro: diaSimulacro(minutosDia),
  };
}

/* ---------- un día ---------- */

const todosDominados = (st) => st.temas.every((t) => t.dominadoEl);
const nDominados = (st) => st.temas.filter((t) => t.dominadoEl).length;
const num = (x) => Math.round(x).toLocaleString("es-ES");

function tocaSimulacro(st, fecha, ctx, min) {
  if (min < CFG.SIMULACRO_MIN || nDominados(st) < CFG.SIMULACRO_DESDE) return false;
  if (!st.simulacroDesde) st.simulacroDesde = fecha;
  const cada = fecha >= ctx.fechaTemario ? CFG.SIMULACRO_CADA_FINAL : CFG.SIMULACRO_CADA;
  const desde = st.ultimoSimulacro ? sumarDias(st.ultimoSimulacro, cada) : st.simulacroDesde;
  if (fecha < desde) return false;
  // el día de la semana con más tiempo; si en una semana no ha cabido, el primero que tenga 75 minutos
  return ctx.diaSimulacro < 0 || diaDeSemana(fecha) === ctx.diaSimulacro || diasEntre(desde, fecha) >= 6;
}

// Llena un día con tareas, en orden de prioridad, hasta agotar sus minutos. Cambia `st` con el
// efecto esperado de cada tarea (para que el día siguiente parta de ahí).
// Orden: rebrotes · repasos que tocan (y la vuelta final) · simulacro · callejero · lectura · avance · pulido.
export function llenarDia(st, fecha, ctx) {
  const total = minutosDe(fecha, ctx);
  const tareas = [];
  let min = total;
  const { p, seg } = ctx;
  const minDe = (q) => (q * seg) / 60;
  const qDe = (m) => Math.floor((m * 60) / seg + 1e-9);
  const add = (t) => {
    const litros = Math.round((t.preguntas || 0) * CFG.L_PREGUNTA + (t.tipo === "simulacro" ? CFG.L_SIMULACRO_EXTRA : 0) + (t.tipo === "lectura" ? t.minutos * CFG.L_MINUTO : 0));
    tareas.push({ tema: null, preguntas: 0, ...t, litros });
    min -= t.minutos;
  };
  const diasAlFinal = diasEntre(fecha, ctx.fechaObjetivo);

  // Repasos que se pasan de la gracia se convierten en rebrote (en la simulación de días futuros)
  for (const t of st.temas) if (t.dominadoEl && !t.rebrote && t.toca && diasEntre(t.toca, fecha) > CFG.GRACIA_REPASO) t.rebrote = true;
  if (total <= 0) return { fecha, minutos: 0, tareas };

  // El día del examen no hay plan; los dos anteriores, solo lo fallado, y descansar
  if (diasAlFinal === 0) return { fecha, minutos: total, tareas, examen: true };
  if (diasAlFinal > 0 && diasAlFinal <= CFG.DIAS_LIGEROS) {
    const q = Math.min(CFG.LIGERO_PREGUNTAS, qDe(min));
    if (q >= CFG.TAREA_MIN) add({ tipo: "falladas", preguntas: q, minutos: minDe(q), motivo: "Último repaso suave antes del examen: solo lo que has fallado. Y descansa." });
    return { fecha, minutos: total, tareas };
  }

  // 1-2. Rebrotes y repasos que tocan, del más urgente al menos
  const inicioVuelta = sumarDias(ctx.fechaObjetivo, -CFG.VUELTA_FINAL_DIAS);
  const finVuelta = sumarDias(ctx.fechaObjetivo, -CFG.DIAS_LIGEROS); // la vuelta acaba antes de los días ligeros
  const pendientes = st.temas
    .filter((t) => t.dominadoEl && (t.rebrote || (t.toca && t.toca <= fecha)))
    .sort((a, b) => (b.rebrote - a.rebrote) || (a.toca < b.toca ? -1 : a.toca > b.toca ? 1 : a.n - b.n));
  // Vuelta final: cada tema dominado, un último repaso antes del examen (los que llevan más sin tocarse, antes)
  if (fecha >= inicioVuelta && fecha < finVuelta) {
    const faltan = st.temas
      .filter((t) => t.dominadoEl && !(t.ultimoRepaso && t.ultimoRepaso >= inicioVuelta) && !pendientes.includes(t))
      .sort((a, b) => ((a.ultimoRepaso || a.dominadoEl) < (b.ultimoRepaso || b.dominadoEl) ? -1 : 1));
    const quedan = Math.max(1, diasEntre(fecha, finVuelta));
    for (const t of faltan.slice(0, Math.ceil(faltan.length / quedan))) { t.vuelta = true; pendientes.push(t); }
  }
  for (const t of pendientes) {
    const q = t.tamRep;
    if (minDe(q) > min + 1e-9) continue; // no cabe: pasa a mañana
    const atraso = t.toca ? diasEntre(t.toca, fecha) : 0;
    const motivo = t.rebrote ? "Se le pasó el repaso o lo fallaste y cuenta la mitad. Con el 80 % vuelve a contar entero."
      : t.vuelta ? "Vuelta final: último repaso de este tema antes del examen."
      : atraso > 0 ? `Repaso con ${atraso} día${atraso === 1 ? "" : "s"} de retraso: si pasa de ${CFG.GRACIA_REPASO}, rebrota.`
      : "Le toca repaso para no olvidarlo.";
    add({ tipo: t.rebrote ? "rebrote" : "repaso", tema: t.n, preguntas: q, minutos: minDe(q), motivo });
    // efecto esperado: repaso superado sin premio
    t.toca = sumarDias(fecha, t.rebrote ? CFG.REPASO_PRIMERO : intervaloRepaso({ diasHasta: diasEntre(fecha, ctx.fechaObjetivo) }));
    t.ultimoRepaso = fecha; t.rebrote = false; t.vuelta = false;
  }

  // 3. Simulacro
  let simulacro = false;
  if (tocaSimulacro(st, fecha, ctx, min)) {
    add({ tipo: "simulacro", preguntas: CFG.SIMULACRO_PREGUNTAS, minutos: CFG.SIMULACRO_MIN, motivo: "Toca simulacro: 100 preguntas en 75 minutos, como el examen." });
    st.ultimoSimulacro = fecha; simulacro = true;
  }

  // 4. Callejero: una cuota del día (la mitad cuando ya está al 85 %). El día de simulacro no hay.
  const c = st.callejero;
  if (c && !simulacro) {
    const meta = Math.ceil(CFG.CALLEJERO_META * c.total);
    const mant = c.bien >= meta;
    // en mantenimiento, al menos una tarea mínima para no perderlo
    const q = Math.min(Math.max(mant ? CFG.TAREA_MIN : 0, qDe(total * CFG.CALLEJERO_PCT * (mant ? 0.5 : 1))), qDe(min));
    if (q >= CFG.TAREA_MIN) {
      add({ tipo: "callejero", preguntas: q, minutos: minDe(q), motivo: mant ? "Ya lo tienes al 85 %: un poco para no perderlo." : "Es la segunda prueba del primer ejercicio: un poco cada día." });
      if (!mant) c.bien = Math.min(c.total, c.bien + q * p);
    }
  }

  // 5-6. Lectura (si el alumno la activa) y avance por la ruta
  const porN = Object.fromEntries(st.temas.map((t) => [t.n, t]));
  for (const n of ctx.ruta) {
    if (min <= 1e-9) break;
    const t = porN[n];
    if (!t || t.dominadoEl) continue;
    if (ctx.leeAntes && !t.leido && t.vistas === 0) {
      const falta = CFG.LECTURA_MIN - (t.minLeidos || 0);
      if (falta > 0) {
        const m = Math.min(falta, Math.floor(min));
        if (m >= 5) {
          add({ tipo: "lectura", tema: n, minutos: m, motivo: `Leer el tema antes de hacer tests (${num((t.minLeidos || 0) + m)} de ${CFG.LECTURA_MIN} minutos). Con el cronómetro.` });
          t.minLeidos = (t.minLeidos || 0) + m;
        }
        if (t.minLeidos < CFG.LECTURA_MIN) break;
      }
      t.leido = true;
    }
    const faltan = Math.max(0, t.metaDom - t.bien);
    const necesita = Math.ceil(faltan / p - 1e-9);
    const q = Math.min(necesita, qDe(min));
    if (q <= 0 || (q < CFG.TAREA_MIN && q < necesita)) break;
    add({ tipo: "avance", tema: n, preguntas: q, minutos: minDe(q), motivo: `Es el siguiente de tu ruta: te faltan ${num(faltan)} preguntas bien para dominarlo.` });
    t.bien = Math.min(t.total, t.bien + q * p);
    t.vistas += q;
    if (t.bien >= t.metaDom - 1e-6) { t.dominadoEl = fecha; t.toca = sumarDias(fecha, CFG.REPASO_PRIMERO); t.rebrote = false; t.ultimoRepaso = null; }
    else break;
  }

  // 7. Pulido: con todo dominado, subir a Imbatible los temas más flojos
  if (todosDominados(st)) {
    const flojos = st.temas.filter((t) => t.bien < t.metaImb).sort((a, b) => a.bien / a.total - b.bien / b.total);
    for (const t of flojos) {
      if (qDe(min) < CFG.TAREA_MIN) break;
      const q = Math.min(Math.ceil((t.metaImb - t.bien) / p), qDe(min));
      if (q < CFG.TAREA_MIN) continue;
      add({ tipo: "pulido", tema: t.n, preguntas: q, minutos: minDe(q), motivo: "Todo dominado: ahora a subirlo a Imbatible." });
      t.bien = Math.min(t.total, t.bien + q * p);
    }
  }
  return { fecha, minutos: total, tareas };
}

/* ---------- la simulación ---------- */

// Repite «llenar un día» desde `desde` hasta `hasta`. minutosHoy: minutos que quedan hoy (si ya se ha
// trabajado algo). paraEnFin: para en cuanto los 40 temas están dominados.
export function simular(st0, ctx, { desde, hasta, paraEnFin = false, minutosHoy = null } = {}) {
  const st = clonar(st0);
  const dias = [];
  const dominadoEl = {};
  for (const t of st.temas) if (t.dominadoEl) dominadoEl[t.n] = t.dominadoEl;
  const yaHecho = todosDominados(st);
  let fin = yaHecho ? desde : null;
  const tope = sumarDias(desde, CFG.HORIZONTE_MAX);
  const ultimo = hasta && hasta < tope ? hasta : tope;
  for (let f = desde; f <= ultimo; f = sumarDias(f, 1)) {
    const c = f === desde && minutosHoy != null ? { ...ctx, dias: { ...ctx.dias, [f]: minutosHoy } } : ctx;
    dias.push(llenarDia(st, f, c));
    for (const t of st.temas) if (t.dominadoEl && !dominadoEl[t.n]) dominadoEl[t.n] = t.dominadoEl;
    if (!fin && todosDominados(st)) fin = f;
    if (paraEnFin && fin) break;
  }
  const dominadosEnFecha = Object.values(dominadoEl).filter((f) => f <= ctx.fechaObjetivo).length;
  return { dias, finTemario: fin, yaHecho, dominadoEl, dominadosEnFecha, estadoFinal: st };
}

// El plan de hoy: el primer día de la simulación, con todos los minutos de hoy
export const planHoy = (st, ctx, hoy) => llenarDia(clonar(st), hoy, ctx);

// Minutos por semana y tipo de tarea, para ver cómo crece el repaso
export function cargaSemanal(dias) {
  const por = new Map();
  for (const d of dias) {
    const l = lunesDe(d.fecha);
    const s = por.get(l) || { semana: l, repaso: 0, avance: 0, callejero: 0, simulacro: 0, otros: 0, total: 0 };
    for (const t of d.tareas) {
      const k = t.tipo === "rebrote" || t.tipo === "repaso" ? "repaso" : t.tipo === "avance" || t.tipo === "lectura" ? "avance"
        : t.tipo === "callejero" || t.tipo === "simulacro" ? t.tipo : "otros";
      s[k] += t.minutos; s.total += t.minutos;
    }
    por.set(l, s);
  }
  return [...por.values()];
}

// Litros planificados entre dos fechas (ambas incluidas)
export const litrosPlan = (dias, desde, hasta) =>
  dias.filter((d) => d.fecha >= desde && d.fecha <= hasta).reduce((a, d) => a + d.tareas.reduce((b, t) => b + t.litros, 0), 0);

/* ---------- ¿llego? ---------- */

const escalar = (ctx, k) => ({
  ...ctx,
  minutosDia: ctx.minutosDia.map((m) => m * k),
  dias: Object.fromEntries(Object.entries(ctx.dias || {}).map(([f, m]) => [f, (Number(m) || 0) * k])),
});
const horasDe = (ctx) => ctx.minutosDia.reduce((a, m) => a + (Number(m) || 0), 0) / 60;

// Horas por semana que harían falta para dominar el temario antes de `necesaria`.
// null si ni con 6 veces el tiempo actual se llega (o si no hay tiempo puesto).
export function horasNecesarias(st, ctx, { desde, necesaria }) {
  if (horasDe(ctx) <= 0) return null;
  const llega = (k) => { const r = simular(st, escalar(ctx, k), { desde, hasta: necesaria, paraEnFin: true }); return !!r.finTemario && r.finTemario <= necesaria; };
  if (llega(1)) return { horas: Math.ceil(horasDe(ctx) * 2) / 2, k: 1 };
  if (!llega(CFG.HORAS_K_MAX)) return null;
  let a = 1, b = CFG.HORAS_K_MAX;
  for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (llega(m)) b = m; else a = m; }
  return { horas: Math.ceil(horasDe(ctx) * b * 2) / 2, k: b };
}

// Si con tu tiempo no llegas: cuándo acabarías el temario y qué fecha objetivo te daría margen
export function fechaParaLlegar(st, ctx, { desde, inicio }) {
  const lejos = sumarDias(desde, CFG.HORIZONTE_MAX);
  const c = { ...ctx, fechaObjetivo: lejos, fechaTemario: lejos };
  const r = simular(st, c, { desde, hasta: lejos, paraEnFin: true });
  if (!r.finTemario) return null;
  let obj = sumarDias(r.finTemario, CFG.FINAL_MIN_DIAS);
  for (let i = 0; i < 200 && planFechas({ fecha_inicio: inicio, fecha_objetivo: obj }).fechaTemario < r.finTemario; i++) obj = sumarDias(obj, 1);
  return { finTemario: r.finTemario, fechaObjetivo: obj };
}

// Lo dicho contra lo hecho: litros hechos / litros planificados de las últimas semanas cerradas
export function cumplimiento(semanas, { desdeLunes, hastaLunes }) {
  const cerradas = semanas
    .filter((s) => desdeLunes && s.semana >= desdeLunes && s.semana < hastaLunes && Number(s.tanque) > 0)
    .sort((a, b) => (a.semana < b.semana ? -1 : 1))
    .slice(-CFG.CUMPLIMIENTO_SEMANAS);
  if (cerradas.length < CFG.CUMPLIMIENTO_MIN_SEMANAS) return null;
  const plan = cerradas.reduce((a, s) => a + Number(s.tanque), 0);
  const hecho = cerradas.reduce((a, s) => a + Math.min(Number(s.litros) || 0, Number(s.tanque)), 0);
  return { ratio: plan ? hecho / plan : 1, semanas: cerradas.length };
}

// La liebre por proyección: la fecha en que acabarías el temario (con el tiempo que dices) frente a
// la fecha en que lo necesitas. Devuelve también la simulación entera para el resto de pantallas.
export function proyeccion(st, ctx, { hoy, perfil, minutosHoy = null, cumpl = null }) {
  const pf = planFechas(perfil);
  const vencida = hoy > perfil.fecha_objetivo;
  const hasta = vencida ? sumarDias(hoy, 30) : perfil.fecha_objetivo;
  const c = vencida ? { ...ctx, fechaObjetivo: hasta, fechaTemario: hoy } : ctx;
  const sim = simular(st, c, { desde: hoy, hasta, minutosHoy });
  const llega = !!sim.finTemario && sim.finTemario <= pf.fechaTemario;
  let prevista = sim.finTemario, alternativa = null, necesarias = null;
  if (!sim.finTemario || !llega) {
    alternativa = sim.finTemario ? null : fechaParaLlegar(st, c, { desde: hoy, inicio: perfil.fecha_inicio });
    if (!prevista) prevista = alternativa?.finTemario || null;
    if (!vencida) necesarias = horasNecesarias(st, ctx, { desde: hoy, necesaria: pf.fechaTemario });
  }
  const ventaja = prevista ? diasEntre(prevista, pf.fechaTemario) : -CFG.HORIZONTE_MAX;
  const dias = Math.round(ventaja);
  // Al ritmo real (si cumples menos del 90 % de lo planificado)
  let real = null;
  if (cumpl && cumpl.ratio < CFG.CUMPLIMIENTO_AVISO && !sim.yaHecho) {
    const r = fechaParaLlegar(st, escalar(ctx, Math.max(0.05, cumpl.ratio)), { desde: hoy, inicio: perfil.fecha_inicio });
    real = { ratio: cumpl.ratio, finTemario: r?.finTemario || null };
  }
  const diaN = Math.max(0, diasEntre(perfil.fecha_inicio, hoy));
  return {
    ...pf, sim, vencida, llega, prevista, ventaja, dias,
    tono: dias >= 0 ? "ok" : dias >= -CFG.DETRAS_SUBE ? "ambar" : "rojo",
    recalcular: vencida || !llega || dias < -CFG.DETRAS_RECALCULAR,
    horasNecesarias: necesarias, fechaAlternativa: alternativa?.fechaObjetivo || null,
    dominadosEnFecha: sim.dominadosEnFecha, real,
    // la pista: la liebre va donde toca hoy; tú, tantos días por delante o por detrás como tu ventaja
    dia: diaN, posLiebre: Math.min(diaN, pf.total), posTu: acotar(diaN + ventaja, 0, pf.total),
    carga: cargaSemanal(sim.dias),
  };
}

/* ---------- el plan de hoy: cuánto llevas ---------- */

// hecho: lo que has hecho hoy, contado por la app:
//   { porTema: { n: preguntas }, callejero: n, simulacro: bool, lectura: { n: minutos }, total: n }
// Las respuestas de un tema se reparten entre las tareas de ese tema en orden. t.base es lo que ya
// llevabas hecho cuando se hizo el plan (al rehacerlo a media tarde), y no cuenta para la tarea.
export const claveTarea = (t) => (t.tipo === "callejero" ? "callejero" : t.tipo === "lectura" ? `l${t.tema}` : t.tipo === "falladas" ? "total" : t.tipo === "simulacro" ? "simulacro" : `t${t.tema}`);
export function valorHecho(hecho, k) {
  if (k === "callejero") return hecho.callejero || 0;
  if (k === "total") return hecho.total || 0;
  if (k === "simulacro") return hecho.simulacro ? 1 : 0;
  if (k[0] === "l") return hecho.lectura?.[k.slice(1)] || 0;
  return hecho.porTema?.[k.slice(1)] || 0;
}
export function progresoTareas(tareas, hecho) {
  const usado = {};
  const tomar = (k, disponible, objetivo) => {
    const ya = usado[k] || 0;
    const x = Math.max(0, Math.min(objetivo, (disponible || 0) - ya));
    usado[k] = ya + x;
    return x;
  };
  return tareas.map((t) => {
    const objetivo = t.tipo === "lectura" ? t.minutos : t.preguntas;
    const k = claveTarea(t);
    const h = t.tipo === "simulacro" ? (valorHecho(hecho, k) > (t.base || 0) ? objetivo : 0)
      : tomar(k, valorHecho(hecho, k) - (t.base || 0), objetivo);
    return { ...t, hecho: h, completa: h >= objetivo - 1e-9 };
  });
}
export const minutosHechos = (tareas) => tareas.reduce((a, t) => a + (t.tipo === "lectura" ? t.hecho : t.preguntas ? (t.hecho / t.preguntas) * t.minutos : 0), 0);
