// Motor del juego: focos (los 40 temas), liebre (¿voy a llegar?), cisterna (¿he hecho
// suficiente esta semana?), racha de semanas e hitos.
// Diseño: claude/gamificacion-diseno.md. Funciones puras: sin red, sin JSON y sin fechas
// del sistema (el «hoy» siempre llega como argumento), para poder probarlas con npm test.
import { sumarDias, diasEntre, lunesDe } from "./fisicas.js";

export { sumarDias, diasEntre, lunesDe };

export const ESTADO = { SIN_VER: 0, EN_ESTUDIO: 1, ESTUDIADO: 2, CONTROLADO: 3, EXTINGUIDO: 4, REBROTE: 5 };
export const NOMBRE_ESTADO = ["Sin ver", "En estudio", "Estudiado", "Controlado", "Extinguido", "Rebrote"];

// Todos los números del diseño, con nombre, para poder retocarlos con datos reales.
export const CFG = {
  CREDITO: [0, 0.2, 0.4, 0.7, 1, 0.5],  // cuánto del tema cuenta cada estado
  TEMAS: 40,
  MIN_VISTAS_APARTADO: 3,     // preguntas contestadas para dar un apartado por preguntado
  ACIERTO_VERDE: 80,          // % de acierto de un subtema para estar en verde (el de las bolitas)
  REPASO_MIN: 10,             // preguntas del tema que hacen falta para que cuente como repaso
  REPASO_OK: 80,              // % para superar un repaso
  EXTINGUIDO_PCT: 90,         // % del último repaso para extinguir
  REPASOS_DIAS: [1, 7, 30],   // días desde que se controla el tema
  REPASOS_PARA_EXTINGUIR: 2,  // con el repaso de los 7 días superado
  REPASO_CADA: 30,            // después del tercero, uno cada 30 días
  GRACIA_REPASO: 7,           // días de retraso antes del rebrote
  L_MINUTO: 1, L_PREGUNTA: 1.5, L_SIMULACRO_EXTRA: 50, L_REPASO: 20, L_SUBE: 30, L_EXTINGUE: 60,
  TOPE_MANO_DIA: 180,         // litros al día de estudio apuntado a mano
  SEMANA_CORTA: 0.7,          // con el 70 % la racha no se rompe
  DETRAS_SUBE: 7,             // días por detrás a partir de los que crece la cisterna
  SUBE: 0.1, SUBE_TOPE: 0.25,
  DETRAS_RECALCULAR: 21,
  FINAL_MIN_DIAS: 21, FINAL_PCT: 0.15, // tramo final reservado a simulacros
  COMODIN_CADA: 6, COMODIN_MAX: 2,
  LLEGADA_MIN_DIAS: 14, LLEGADA_VENTANA: 28,
};

const REG_VACIO = {
  lectura: false, esquema: false, estudiado_el: null, controlado_el: null, extinguido_el: null,
  repasos: 0, ultimo_repaso: null, ultimo_pct: null,
};
export const regVacio = () => ({ ...REG_VACIO });
const CAMPOS_REG = Object.keys(REG_VACIO);
const mayor = (a, b) => (!a ? b : !b ? a : a > b ? a : b);

/* ---------- focos ---------- */

// Día a partir del que cuenta el siguiente repaso de un tema controlado
export function fechaRepaso(reg) {
  if (!reg.controlado_el) return null;
  const k = reg.repasos || 0;
  const base = k < CFG.REPASOS_DIAS.length
    ? sumarDias(reg.controlado_el, CFG.REPASOS_DIAS[k])
    : sumarDias(reg.ultimo_repaso || reg.controlado_el, CFG.REPASO_CADA);
  return reg.ultimo_repaso ? mayor(base, sumarDias(reg.ultimo_repaso, 1)) : base;
}

// datos: lo que la app sabe del tema hoy
//   { apartados, preguntados, subtemasFlojos, vistas, estudio, respuestas: [[fecha, acertada], …] }
//   (respuestas = la última respuesta de cada pregunta del tema que se ha contestado alguna vez)
// reg: lo guardado del tema (casillas, fechas y repasos).
// Devuelve el estado y el reg actualizado (cambiado = true si hay que guardarlo).
export function evaluarTema(datos, regGuardado, hoy) {
  const r = { ...REG_VACIO, ...(regGuardado || {}) };
  const recorrido = datos.apartados > 0 && datos.preguntados >= datos.apartados;
  const info = { toca: null, vencido: false, fallado: false, repasoN: 0, repasoPct: null, recorrido };
  let estado;

  if (!r.controlado_el && recorrido && datos.subtemasFlojos === 0) {
    r.controlado_el = hoy; r.repasos = 0; r.ultimo_repaso = null; r.ultimo_pct = null;
    if (!r.estudiado_el) r.estudiado_el = hoy;
  }

  if (!r.controlado_el) {
    if ((r.lectura && r.esquema) || recorrido) {
      estado = ESTADO.ESTUDIADO;
      if (!r.estudiado_el) r.estudiado_el = hoy;
    } else {
      estado = datos.vistas > 0 || datos.estudio || r.lectura || r.esquema ? ESTADO.EN_ESTUDIO : ESTADO.SIN_VER;
    }
  } else {
    // Repasos: cuentan las respuestas dadas desde el día en que toca
    for (let i = 0; i < 6; i++) {
      const toca = fechaRepaso(r);
      const resp = datos.respuestas.filter(([f]) => f && f >= toca);
      const n = resp.length;
      const pct = n ? Math.round((100 * resp.filter(([, ok]) => ok).length) / n) : null;
      info.toca = toca; info.repasoN = n; info.repasoPct = pct;
      if (n >= CFG.REPASO_MIN && pct >= CFG.REPASO_OK) {
        r.repasos = (r.repasos || 0) + 1;
        r.ultimo_repaso = resp.reduce((m, [f]) => (f > m ? f : m), toca);
        r.ultimo_pct = pct;
        continue;
      }
      info.fallado = n >= CFG.REPASO_MIN;
      break;
    }
    info.toca = fechaRepaso(r);
    info.vencido = diasEntre(info.toca, hoy) > CFG.GRACIA_REPASO;
    if (info.fallado || info.vencido) estado = ESTADO.REBROTE;
    else if (r.repasos >= CFG.REPASOS_PARA_EXTINGUIR && r.ultimo_pct >= CFG.EXTINGUIDO_PCT) {
      estado = ESTADO.EXTINGUIDO;
      if (!r.extinguido_el) r.extinguido_el = hoy;
    } else estado = ESTADO.CONTROLADO;
  }

  const antes = { ...REG_VACIO, ...(regGuardado || {}) };
  const cambiado = CAMPOS_REG.some((k) => r[k] !== antes[k]);
  return { estado, reg: r, cambiado, ...info, credito: CFG.CREDITO[estado] };
}

export const avance = (estados) => estados.reduce((a, e) => a + CFG.CREDITO[e], 0) / (estados.length || 1);

/* ---------- liebre ---------- */

// perfil: { fecha_inicio, fecha_objetivo, avance_inicial }
export function plan(perfil) {
  const total = Math.max(1, diasEntre(perfil.fecha_inicio, perfil.fecha_objetivo));
  const final = Math.min(total - 1, Math.max(CFG.FINAL_MIN_DIAS, Math.round(CFG.FINAL_PCT * total)));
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
//   estudio: [{ fecha, minutos, origen: 'crono' | 'mano' }]
//   preguntas: nº de preguntas contestadas esa semana (temario + callejero)
//   simulacros: nº de simulacros completos esa semana
//   regs: los reg de los 40 temas (para los extras por subir de estado y por repasar)
//   extrasDesde: día de alta. Lo que ya estaba conseguido ese día no da extras: se premia lo que sube después.
export function litrosSemana({ lunes, estudio = [], preguntas = 0, simulacros = 0, regs = [], extrasDesde = null }) {
  const fin = sumarDias(lunes, 6);
  const dentro = (f) => !!f && f >= lunes && f <= fin;
  const premia = (f) => dentro(f) && (!extrasDesde || f > extrasDesde);
  const porDia = {};
  for (const s of estudio) {
    if (!dentro(s.fecha)) continue;
    const d = (porDia[s.fecha] ||= { crono: 0, mano: 0 });
    d[s.origen === "crono" ? "crono" : "mano"] += Number(s.minutos) || 0;
  }
  let lEstudio = 0;
  for (const d of Object.values(porDia)) lEstudio += (d.crono + Math.min(CFG.TOPE_MANO_DIA, d.mano)) * CFG.L_MINUTO;
  const lPreguntas = preguntas * CFG.L_PREGUNTA + simulacros * CFG.L_SIMULACRO_EXTRA;
  let lExtra = 0;
  for (const r of regs) {
    if (premia(r.estudiado_el)) lExtra += CFG.L_SUBE;
    if (premia(r.controlado_el)) lExtra += CFG.L_SUBE;
    if (premia(r.extinguido_el)) lExtra += CFG.L_EXTINGUE;
    if (premia(r.ultimo_repaso)) lExtra += CFG.L_REPASO;
  }
  const r = (x) => Math.round(x);
  return { total: r(lEstudio + lPreguntas + lExtra), estudio: r(lEstudio), preguntas: r(lPreguntas), extra: r(lExtra) };
}

export const cisternaBase = (horasSemana) => Math.round((Number(horasSemana) || 0) * 60 * CFG.L_MINUTO);

// Cisterna de la semana nueva: crece un 10 % si vas más de 7 días por detrás (tope +25 %); si no, la base.
export function tamanoCisterna(base, anterior, ventaja) {
  if (ventaja >= -CFG.DETRAS_SUBE) return base;
  return Math.min(Math.round(base * (1 + CFG.SUBE_TOPE)), Math.round(Math.max(base, anterior || base) * (1 + CFG.SUBE)));
}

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
  const dom = (e) => e === ESTADO.CONTROLADO || e === ESTADO.EXTINGUIDO;
  const controlados = estados.filter(dom).length;
  const extinguidos = estados.filter((e) => e === ESTADO.EXTINGUIDO).length;
  const mejorNota = notasSimulacro.length ? Math.max(...notasSimulacro) : null;
  return [
    { id: "salida", titulo: "Línea de salida", detalle: "Primer test hecho", hecho: hayTest },
    { id: "foco1", titulo: "Primer foco extinguido", hecho: extinguidos >= 1 },
    { id: "parte1", titulo: "Parte I controlada", detalle: "Temas 1 a 8", hecho: estados.slice(0, 8).every(dom) },
    { id: "medio", titulo: "Medio temario controlado", detalle: "20 temas", hecho: controlados >= 20 },
    { id: "controlado", titulo: "Temario controlado", detalle: "40 temas", hecho: controlados >= CFG.TEMAS },
    { id: "extinguido", titulo: "Temario extinguido", detalle: "40 temas", hecho: extinguidos >= CFG.TEMAS },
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

// temas: [{ n, estado, toca }] en orden. Devuelve qué hacer ahora y con qué tema.
export function siguienteAccion(temas, hoy) {
  const primero = (f) => temas.find(f);
  let t = primero((x) => x.estado === ESTADO.REBROTE);
  if (t) return { tipo: "test", tema: t.n, texto: `Apagar el rebrote del tema ${t.n}` };
  t = primero((x) => (x.estado === ESTADO.CONTROLADO || x.estado === ESTADO.EXTINGUIDO) && x.toca && x.toca <= hoy);
  if (t) return { tipo: "test", tema: t.n, texto: `Repaso del tema ${t.n}: te toca hoy` };
  t = primero((x) => x.estado === ESTADO.ESTUDIADO);
  if (t) return { tipo: "test", tema: t.n, texto: `Test del tema ${t.n} para controlarlo` };
  t = primero((x) => x.estado === ESTADO.EN_ESTUDIO);
  if (t) return { tipo: "tema", tema: t.n, texto: `Seguir con el tema ${t.n}` };
  t = primero((x) => x.estado === ESTADO.SIN_VER);
  if (t) return { tipo: "tema", tema: t.n, texto: `Abrir el tema ${t.n}` };
  return { tipo: "simulacro", tema: null, texto: "Simulacro de 100 preguntas" };
}
