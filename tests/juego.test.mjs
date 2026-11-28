// Tests del motor del juego (focos, liebre, cisterna, racha). Ejecutar con: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CFG, ESTADO, regVacio, fechaRepaso, evaluarTema, avance, plan, liebre, llegada,
  litrosSemana, cisternaBase, tamanoCisterna, resultadoSemana, racha, hitos, siguienteAccion, sumarDias,
} from "../src/lib/juego.js";

const HOY = "2026-12-29";
const cerca = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} no está cerca de ${b}`);
const datos = (x = {}) => ({ apartados: 10, preguntados: 0, subtemasFlojos: 0, vistas: 0, estudio: false, respuestas: [], ...x });
const resp = (fecha, n, ok) => Array.from({ length: n }, (_, i) => [fecha, i < ok]);

/* ---------- focos ---------- */
test("foco: sin ver, en estudio y estudiado", () => {
  assert.equal(evaluarTema(datos(), null, HOY).estado, ESTADO.SIN_VER);
  assert.equal(evaluarTema(datos({ estudio: true }), null, HOY).estado, ESTADO.EN_ESTUDIO);
  assert.equal(evaluarTema(datos({ vistas: 4, preguntados: 1, subtemasFlojos: 3 }), null, HOY).estado, ESTADO.EN_ESTUDIO);
  assert.equal(evaluarTema(datos(), { lectura: true }, HOY).estado, ESTADO.EN_ESTUDIO);
  const e = evaluarTema(datos(), { lectura: true, esquema: true }, HOY);
  assert.equal(e.estado, ESTADO.ESTUDIADO);
  assert.equal(e.reg.estudiado_el, HOY);
  assert.equal(e.cambiado, true);
  assert.equal(e.credito, 0.4);
});
test("foco: el estudio sin test no pasa del 40 %", () => {
  const e = evaluarTema(datos({ estudio: true, vistas: 0 }), { lectura: true, esquema: true }, HOY);
  assert.equal(e.estado, ESTADO.ESTUDIADO);
  assert.equal(e.reg.controlado_el, null);
});
test("foco: recorrido entero sin verde es estudiado; con verde, controlado", () => {
  const a = evaluarTema(datos({ preguntados: 10, subtemasFlojos: 2, vistas: 40 }), null, HOY);
  assert.equal(a.estado, ESTADO.ESTUDIADO);
  const b = evaluarTema(datos({ preguntados: 10, subtemasFlojos: 0, vistas: 40 }), null, HOY);
  assert.equal(b.estado, ESTADO.CONTROLADO);
  assert.equal(b.reg.controlado_el, HOY);
  assert.equal(b.toca, sumarDias(HOY, 1));
});
test("foco: controlado se queda aunque luego bajen las bolitas; mandan los repasos", () => {
  const reg = { ...regVacio(), controlado_el: "2026-12-27" };
  assert.equal(evaluarTema(datos({ preguntados: 10, subtemasFlojos: 3 }), reg, HOY).estado, ESTADO.CONTROLADO);
});
test("repasos: fechas a 1, 7 y 30 días y después cada 30", () => {
  const c = "2026-12-01";
  assert.equal(fechaRepaso({ controlado_el: c, repasos: 0 }), "2026-12-02");
  assert.equal(fechaRepaso({ controlado_el: c, repasos: 1, ultimo_repaso: "2026-12-02" }), "2026-12-08");
  assert.equal(fechaRepaso({ controlado_el: c, repasos: 2, ultimo_repaso: "2026-12-08" }), "2026-12-31");
  assert.equal(fechaRepaso({ controlado_el: c, repasos: 3, ultimo_repaso: "2026-12-31" }), "2027-01-30");
  // un repaso hecho tarde no vale también para el siguiente
  assert.equal(fechaRepaso({ controlado_el: c, repasos: 1, ultimo_repaso: "2026-12-10" }), "2026-12-11");
});
test("repasos: superar, extinguir, fallar y vencer", () => {
  const c = "2026-12-01";
  const base = { ...regVacio(), controlado_el: c };
  // repaso del día 1 superado
  let e = evaluarTema(datos({ respuestas: resp("2026-12-02", 12, 11) }), base, "2026-12-02");
  assert.equal(e.estado, ESTADO.CONTROLADO);
  assert.equal(e.reg.repasos, 1);
  assert.equal(e.reg.ultimo_repaso, "2026-12-02");
  assert.equal(e.toca, "2026-12-08");
  // las mismas respuestas no cuentan dos veces
  e = evaluarTema(datos({ respuestas: resp("2026-12-02", 12, 11) }), e.reg, "2026-12-03");
  assert.equal(e.reg.repasos, 1);
  assert.equal(e.cambiado, false);
  // repaso de los 7 días al 90 %: extinguido
  e = evaluarTema(datos({ respuestas: resp("2026-12-08", 10, 9) }), e.reg, "2026-12-08");
  assert.equal(e.estado, ESTADO.EXTINGUIDO);
  assert.equal(e.reg.extinguido_el, "2026-12-08");
  // superado con menos del 90 %: sigue controlado
  const r1 = { ...base, repasos: 1, ultimo_repaso: "2026-12-02", ultimo_pct: 92 };
  assert.equal(evaluarTema(datos({ respuestas: resp("2026-12-08", 10, 8) }), r1, "2026-12-08").estado, ESTADO.CONTROLADO);
  // fallado: rebrote, y se apaga al volver a pasar del 80 %
  e = evaluarTema(datos({ respuestas: resp("2026-12-08", 10, 6) }), r1, "2026-12-08");
  assert.equal(e.estado, ESTADO.REBROTE);
  assert.equal(e.fallado, true);
  e = evaluarTema(datos({ respuestas: resp("2026-12-09", 10, 9) }), r1, "2026-12-09");
  assert.equal(e.estado, ESTADO.EXTINGUIDO);
  // menos de 10 preguntas no es un repaso
  assert.equal(evaluarTema(datos({ respuestas: resp("2026-12-08", 9, 2) }), r1, "2026-12-08").estado, ESTADO.CONTROLADO);
  // vencido más de 7 días
  assert.equal(evaluarTema(datos(), r1, "2026-12-15").estado, ESTADO.CONTROLADO);
  const v = evaluarTema(datos(), r1, "2026-12-16");
  assert.equal(v.estado, ESTADO.REBROTE);
  assert.equal(v.vencido, true);
  assert.equal(v.credito, 0.5);
});

/* ---------- liebre: ejemplo del documento ---------- */
const PERFIL = { fecha_inicio: "2026-12-01", fecha_objetivo: "2027-03-30", avance_inicial: 0 };
test("plan: 119 días, 21 de tramo final, temario el 9 de marzo", () => {
  const p = plan(PERFIL);
  assert.equal(p.total, 119);
  assert.equal(p.diasTemario, 98);
  assert.equal(p.fechaTemario, "2027-03-09");
});
test("liebre: el día 28 con 6,6 créditos vas 12 días por detrás", () => {
  const E = ESTADO;
  const estados = [E.EXTINGUIDO, ...Array(4).fill(E.CONTROLADO), ...Array(5).fill(E.ESTUDIADO), ...Array(4).fill(E.EN_ESTUDIO), ...Array(26).fill(E.SIN_VER)];
  const A = avance(estados);
  cerca(A, 0.165, 0.0001);
  const l = liebre(PERFIL, A, "2026-12-29");
  assert.equal(l.dia, 28);
  cerca(l.esperado, 28 / 98, 0.0001);
  assert.equal(l.dias, -12);
  assert.equal(l.tono, "rojo");
  assert.equal(l.recalcular, false);
  cerca(l.diasPorTema, 2.45, 0.001);
});
test("liebre: tonos y salida desde el avance del día de alta", () => {
  assert.equal(liebre(PERFIL, 0.5, "2026-12-29").tono, "ok");
  assert.equal(liebre(PERFIL, 0.25, "2026-12-29").tono, "ambar");
  assert.equal(liebre(PERFIL, 0, "2027-01-05").recalcular, true);
  // quien empieza con el 50 % hecho y no avanza va por detrás, no por delante
  const p = { ...PERFIL, avance_inicial: 0.5 };
  assert.equal(liebre(p, 0.5, "2026-12-01").dias, 0);
  assert.ok(liebre(p, 0.5, "2026-12-29").dias < 0);
  cerca(liebre(p, 0.75, "2027-01-19").ventaja, 0, 0.001); // mitad del camino en la mitad del tiempo
});
test("llegada: ritmo de las últimas semanas", () => {
  assert.equal(llegada(PERFIL, 0.1, "2026-12-10").fecha, null); // menos de 14 días de datos
  const l = llegada(PERFIL, 0.165, "2026-12-29");
  assert.equal(l.fecha, sumarDias("2026-12-29", Math.ceil((1 - 0.165) / (0.165 / 28))));
  assert.equal(llegada(PERFIL, 0, "2026-12-29").motivo, "parado");
  // con fotos semanales usa la más cercana a 28 días
  const f = llegada(PERFIL, 0.5, "2027-02-01", [{ fecha: "2027-01-04", avance: 0.3 }, { fecha: "2027-01-25", avance: 0.48 }]);
  assert.equal(f.fecha, sumarDias("2027-02-01", Math.ceil(0.5 / (0.2 / 28))));
  assert.equal(llegada(PERFIL, 1, "2027-02-01").hecho, true);
});

/* ---------- cisterna ---------- */
test("litros: estudio, preguntas, simulacro y extras", () => {
  const lunes = "2026-12-28";
  const l = litrosSemana({
    lunes,
    estudio: [
      { fecha: "2026-12-28", minutos: 30, origen: "crono" },
      { fecha: "2026-12-29", minutos: 200, origen: "mano" },   // tope de 180 a mano
      { fecha: "2026-12-29", minutos: 20, origen: "crono" },
      { fecha: "2026-12-27", minutos: 90, origen: "crono" },   // semana anterior: no cuenta
    ],
    preguntas: 40, simulacros: 1,
    regs: [{ controlado_el: "2026-12-30" }, { extinguido_el: "2027-01-03", ultimo_repaso: "2027-01-03" }, { estudiado_el: "2026-12-20" }],
  });
  assert.equal(l.estudio, 230);
  assert.equal(l.preguntas, 110);
  assert.equal(l.extra, 110);
  assert.equal(l.total, 450);
  // lo que ya estaba conseguido el día de alta no da extras
  const alta = litrosSemana({ lunes, extrasDesde: "2026-12-30", regs: [{ controlado_el: "2026-12-30" }, { controlado_el: "2026-12-31" }] });
  assert.equal(alta.extra, 30);
});
test("cisterna: base, crecimiento y tope", () => {
  assert.equal(cisternaBase(8), 480);
  assert.equal(tamanoCisterna(480, 480, -7), 480);
  assert.equal(tamanoCisterna(480, 480, -8), 528);
  assert.equal(tamanoCisterna(480, 528, -8), 581);
  assert.equal(tamanoCisterna(480, 581, -30), 600);
  assert.equal(tamanoCisterna(480, 600, 2), 480);
});
test("semana: cumplida, corta y perdida", () => {
  assert.equal(resultadoSemana({ litros: 480, tanque: 480, hechas: 4, plan: 4 }), "cumplida");
  assert.equal(resultadoSemana({ litros: 480, tanque: 480, hechas: 3, plan: 4 }), "corta");
  assert.equal(resultadoSemana({ litros: 336, tanque: 480, hechas: 4, plan: 4 }), "corta");
  assert.equal(resultadoSemana({ litros: 335, tanque: 480, hechas: 4, plan: 4 }), "perdida");
  assert.equal(resultadoSemana({ litros: 480, tanque: 480, hechas: 2, plan: 4 }), "perdida");
  assert.equal(resultadoSemana({ litros: 480, tanque: 480 }), "cumplida"); // sin físicas
});

/* ---------- racha ---------- */
test("racha: comodines, semanas cortas y huecos", () => {
  const L = (i) => sumarDias("2026-11-30", 7 * i);
  const fila = (i, resultado) => ({ semana: L(i), resultado });
  const seis = [0, 1, 2, 3, 4, 5].map((i) => fila(i, "cumplida"));
  let r = racha(seis, L(0), L(6));
  assert.equal(r.racha, 6); assert.equal(r.comodines, 1); assert.equal(r.cumplidas, 6);
  // corta: ni suma ni rompe
  r = racha([...seis, fila(6, "corta")], L(0), L(7));
  assert.equal(r.racha, 6);
  // perdida con comodín: se salva
  r = racha([...seis, fila(6, "perdida")], L(0), L(7));
  assert.equal(r.racha, 6); assert.equal(r.comodines, 0); assert.equal(r.detalle[6].comodin, true);
  // sin fila = perdida; la segunda ya no tiene comodín
  r = racha(seis, L(0), L(8));
  assert.equal(r.racha, 0); assert.equal(r.mejor, 6);
  // la semana del alta no rompe nada
  r = racha([fila(1, "cumplida")], L(0), L(2));
  assert.equal(r.racha, 1);
  assert.equal(r.detalle[0].resultado, "corta");
  // tope de dos comodines
  r = racha(Array.from({ length: 18 }, (_, i) => fila(i, "cumplida")), L(0), L(18));
  assert.equal(r.comodines, CFG.COMODIN_MAX);
});

/* ---------- hitos y siguiente acción ---------- */
test("hitos", () => {
  const E = ESTADO;
  const estados = [...Array(8).fill(E.CONTROLADO), E.EXTINGUIDO, ...Array(31).fill(E.SIN_VER)];
  const h = Object.fromEntries(hitos({ estados, notasSimulacro: [4.2, 5.5], hayTest: true, cumplidas: 4, aptasFisicas: 2,
    callejero: { vistas: 100, total: 1100, acierto: 95 } }).map((x) => [x.id, x.hecho]));
  assert.deepEqual(h, { salida: true, foco1: true, parte1: true, medio: false, controlado: false, extinguido: false,
    sim5: true, sim7: false, callejero: false, aptos: false, g4: true, g12: false, g24: false });
});
test("siguiente acción: orden de prioridad", () => {
  const E = ESTADO;
  const t = (n, estado, toca = null) => ({ n, estado, toca });
  assert.deepEqual(siguienteAccion([t(1, E.CONTROLADO, "2027-01-05"), t(2, E.ESTUDIADO), t(3, E.REBROTE)], HOY).tema, 3);
  assert.equal(siguienteAccion([t(1, E.CONTROLADO, HOY), t(2, E.ESTUDIADO)], HOY).tema, 1);
  assert.equal(siguienteAccion([t(1, E.CONTROLADO, "2027-01-05"), t(2, E.EN_ESTUDIO), t(3, E.ESTUDIADO)], HOY).tema, 3);
  assert.equal(siguienteAccion([t(1, E.EXTINGUIDO, "2027-01-05"), t(2, E.SIN_VER), t(3, E.EN_ESTUDIO)], HOY).tema, 3);
  assert.equal(siguienteAccion([t(1, E.EXTINGUIDO, "2027-01-05"), t(2, E.SIN_VER)], HOY).tipo, "tema");
  assert.equal(siguienteAccion([t(1, E.EXTINGUIDO, "2027-01-05")], HOY).tipo, "simulacro");
});
