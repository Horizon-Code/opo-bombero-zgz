// Tests del planificador (claude/planificador-diseno.md, punto 9). Ejecutar con: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CFG, sumarDias, diasEntre, tamanoRepaso, metas, rutaCortosPrimero, plan as planFechas } from "../src/lib/juego.js";
import {
  minutosDe, minutosPorDefecto, diaSimulacro, ritmoPersonal, estadoInicial, llenarDia, simular, planHoy,
  cargaSemanal, litrosPlan, horasNecesarias, fechaParaLlegar, cumplimiento, proyeccion, progresoTareas, minutosHechos, diaDeSemana,
} from "../src/lib/planificador.js";

const LUNES = "2027-01-04";
const tema = (n, total, x = {}) => {
  const m = metas(total);
  return { n, total, bien: 0, vistas: 0, metaDom: m.dominado, metaImb: m.imbatible, dominadoEl: null, toca: null, tamRep: tamanoRepaso(total), ...x };
};
const ctxBase = (x = {}) => ({
  ruta: [1, 2, 3], minutosDia: [30, 30, 30, 30, 30, 30, 30], dias: {}, p: 0.5, seg: 60, leeAntes: false,
  fechaObjetivo: "2030-01-01", fechaTemario: "2029-12-01", diaSimulacro: -1, ...x,
});
const resumen = (d) => d.tareas.map((t) => [t.tipo, t.tema, t.preguntas]);

/* ---------- tiempo ---------- */
test("minutos de cada día", () => {
  const ctx = ctxBase({ minutosDia: [10, 20, 30, 40, 50, 60, 70], dias: { "2027-01-06": 0, "2027-01-07": 120 } });
  assert.equal(minutosDe(LUNES, ctx), 10);
  assert.equal(minutosDe("2027-01-05", ctx), 20);
  assert.equal(minutosDe("2027-01-06", ctx), 0);   // «hoy no puedo»
  assert.equal(minutosDe("2027-01-07", ctx), 120); // «hoy tengo más tiempo»
  assert.equal(minutosDe("2027-01-10", ctx), 70);
  assert.deepEqual(minutosPorDefecto(8), [80, 80, 80, 80, 80, 80, 0]);
  assert.equal(diaSimulacro([60, 60, 60, 60, 60, 120, 120]), 6);
  assert.equal(diaSimulacro([60, 60, 60, 60, 60, 60, 0]), -1);
  assert.equal(diaDeSemana(LUNES), 0);
});

test("ritmo personal: valores por defecto y medidos", () => {
  const r0 = ritmoPersonal({ progreso: [{ vistas: 10, aciertos: 9 }], resultados: [{ preguntas: 20, segundos: 600 }] });
  assert.equal(r0.p, CFG.P_DEFECTO);
  assert.equal(r0.seg, CFG.SEG_DEFECTO);
  const r1 = ritmoPersonal({
    progreso: [{ vistas: 150, aciertos: 120 }, { vistas: 100, aciertos: 55 }],
    resultados: [{ preguntas: 200, segundos: 9000 }, { preguntas: 150, segundos: 99999 }],
  });
  assert.equal(r1.p, 0.7);
  // el segundo test se queda en 150 s por pregunta como mucho: (9000 + 22500) / 350
  assert.equal(r1.seg, 90);
  assert.equal(ritmoPersonal({ progreso: [{ vistas: 300, aciertos: 10 }] }).p, CFG.P_MIN);
});

/* ---------- un día ---------- */
test("llenar un día: el orden de prioridad", () => {
  const st = estadoInicial({
    temas: [
      tema(5, 300, { bien: 280, dominadoEl: "2026-12-01", toca: "2026-12-20", rebrote: true }),
      tema(6, 300, { bien: 280, dominadoEl: "2026-12-01", toca: LUNES }),
      tema(7, 300),
    ],
    callejero: { total: 1000, bien: 0 },
  });
  const ctx = ctxBase({ ruta: [5, 6, 7], minutosDia: Array(7).fill(120), p: 0.7 });
  const d = llenarDia(st, LUNES, ctx);
  assert.deepEqual(d.tareas.map((t) => [t.tipo, t.tema]), [["rebrote", 5], ["repaso", 6], ["callejero", null], ["avance", 7]]);
  assert.equal(d.tareas[2].preguntas, 18); // el 15 % de 120 minutos a 60 s por pregunta
  assert.ok(d.tareas.reduce((a, t) => a + t.minutos, 0) <= 120 + 1e-9);
  assert.equal(st.temas[0].rebrote, false);
  assert.equal(st.temas[0].toca, sumarDias(LUNES, 7));          // tras un rebrote, 7 días
  assert.equal(st.temas[1].toca, sumarDias(LUNES, 45));         // la fecha está lejos: 45 días
  assert.ok(st.callejero.bien > 0);
});

test("llenar un día: lo que no cabe pasa al siguiente, tarea mínima y día a cero", () => {
  const st = estadoInicial({ temas: [tema(1, 1000, { bien: 900, dominadoEl: "2026-12-01", toca: LUNES, tamRep: 20 }), tema(2, 1000)] });
  const ctx = ctxBase({ ruta: [1, 2], dias: { [LUNES]: 15, "2027-01-05": 30 } });
  const r = simular(st, ctx, { desde: LUNES, hasta: "2027-01-05" });
  assert.deepEqual(resumen(r.dias[0]), [["avance", 2, 15]]);
  assert.deepEqual(resumen(r.dias[1]), [["repaso", 1, 20], ["avance", 2, 10]]);
  // con 5 minutos no se crea una tarea de 5 preguntas
  assert.deepEqual(llenarDia(estadoInicial({ temas: [tema(1, 1000)] }), LUNES, ctxBase({ ruta: [1], dias: { [LUNES]: 5 } })).tareas, []);
  // día sin tiempo
  assert.deepEqual(llenarDia(estadoInicial({ temas: [tema(1, 1000)] }), LUNES, ctxBase({ ruta: [1], dias: { [LUNES]: 0 } })).tareas, []);
});

/* ---------- la simulación ---------- */
test("simulación: caso pequeño hecho a mano", () => {
  // p = 0,5 y 60 s por pregunta: 30 minutos son 30 preguntas y cada una suma media pregunta bien
  const st = estadoInicial({
    temas: [
      { n: 1, total: 20, bien: 0, vistas: 0, metaDom: 10, metaImb: 20, dominadoEl: null, toca: null, tamRep: 10 },
      { n: 2, total: 30, bien: 0, vistas: 0, metaDom: 15, metaImb: 29, dominadoEl: null, toca: null, tamRep: 10 },
      { n: 3, total: 10, bien: 0, vistas: 0, metaDom: 5, metaImb: 10, dominadoEl: null, toca: null, tamRep: 10 },
    ],
  });
  const r = simular(st, ctxBase(), { desde: LUNES, hasta: "2027-01-12" });
  assert.deepEqual(resumen(r.dias[0]), [["avance", 1, 20], ["avance", 2, 10]]); // el 1 se domina; el 2 empieza
  assert.deepEqual(resumen(r.dias[1]), [["avance", 2, 20], ["avance", 3, 10]]); // se dominan el 2 y el 3
  assert.equal(r.finTemario, "2027-01-05");
  assert.deepEqual(r.dominadoEl, { 1: LUNES, 2: "2027-01-05", 3: "2027-01-05" });
  // con todo dominado, a pulir
  assert.deepEqual(resumen(r.dias[2]), [["pulido", 1, 20], ["pulido", 2, 10]]);
  // el primer repaso del tema 1, a los 7 días
  assert.deepEqual(resumen(r.dias[7])[0], ["repaso", 1, 10]);
  for (const d of r.dias) assert.ok(d.tareas.reduce((a, t) => a + t.minutos, 0) <= d.minutos + 1e-9);
});

const diezTemas = () => estadoInicial({ temas: Array.from({ length: 10 }, (_, i) => tema(i + 1, 118)) }); // 100 bien cada uno
test("simulación: llega, no llega, más tiempo y peor acierto", () => {
  const ruta = Array.from({ length: 10 }, (_, i) => i + 1);
  const ctx = (x) => ctxBase({ ruta, minutosDia: Array(7).fill(60), fechaObjetivo: "2027-04-04", fechaTemario: "2027-03-14", ...x });
  const a = simular(diezTemas(), ctx(), { desde: LUNES, hasta: "2027-04-04" });
  assert.ok(a.finTemario && a.finTemario <= "2027-03-14", `acaba el ${a.finTemario}`);
  const b = simular(diezTemas(), ctx({ minutosDia: Array(7).fill(90) }), { desde: LUNES, hasta: "2027-04-04" });
  assert.ok(b.finTemario < a.finTemario);
  const c = simular(diezTemas(), ctx({ p: 0.4 }), { desde: LUNES, hasta: "2027-04-04" });
  assert.ok(c.finTemario > a.finTemario);
  const corto = simular(diezTemas(), ctx({ fechaObjetivo: "2027-01-20", fechaTemario: "2027-01-12" }), { desde: LUNES, hasta: "2027-01-20" });
  assert.equal(corto.finTemario, null);
  assert.ok(corto.dominadosEnFecha > 0 && corto.dominadosEnFecha < 10);
});

test("coherencia: el plan de hoy es el primer día de la simulación", () => {
  const st = estadoInicial({ temas: [tema(1, 300, { bien: 280, dominadoEl: "2026-12-01", toca: LUNES }), tema(2, 500), tema(3, 200)], callejero: { total: 800, bien: 100 } });
  const ctx = ctxBase({ minutosDia: Array(7).fill(90) });
  const hoy = planHoy(st, ctx, LUNES);
  const sim = simular(st, ctx, { desde: LUNES, hasta: "2027-01-10" });
  assert.deepEqual(hoy, sim.dias[0]);
  // planHoy no cambia el estado de partida
  assert.equal(st.temas[1].bien, 0);
});

test("vuelta final y días ligeros", () => {
  const obj = "2027-02-13";
  const temas = Array.from({ length: 8 }, (_, i) => tema(i + 1, 200, { bien: 180, dominadoEl: "2026-12-01", toca: "2027-06-01" }));
  const r = simular(estadoInicial({ temas }), ctxBase({ ruta: temas.map((t) => t.n), minutosDia: Array(7).fill(60), fechaObjetivo: obj, fechaTemario: "2027-01-23" }), { desde: LUNES, hasta: obj });
  const inicio = sumarDias(obj, -CFG.VUELTA_FINAL_DIAS), fin = sumarDias(obj, -CFG.DIAS_LIGEROS);
  const repasados = new Set(r.dias.filter((d) => d.fecha >= inicio && d.fecha < fin).flatMap((d) => d.tareas.filter((t) => t.tipo === "repaso").map((t) => t.tema)));
  assert.equal(repasados.size, 8);
  for (const d of r.dias.filter((x) => x.fecha >= fin && x.fecha < obj)) assert.ok(d.tareas.length && d.tareas.every((t) => t.tipo === "falladas"), d.fecha);
  assert.deepEqual(r.dias.at(-1).tareas, []); // el día del examen, nada
  assert.equal(r.dias.at(-1).examen, true);
});

test("simulacros: el día con más tiempo, cada 28 días y cada 7 en el tramo final", () => {
  const obj = "2027-05-04";
  const temas = Array.from({ length: 12 }, (_, i) => tema(i + 1, 200, { bien: 180, dominadoEl: "2026-12-01", toca: "2027-01-20" }));
  const minutosDia = [60, 60, 60, 60, 60, 150, 0];
  const pf = planFechas({ fecha_inicio: LUNES, fecha_objetivo: obj });
  const ctx = ctxBase({ ruta: temas.map((t) => t.n), minutosDia, fechaObjetivo: obj, fechaTemario: pf.fechaTemario, diaSimulacro: diaSimulacro(minutosDia) });
  const r = simular(estadoInicial({ temas }), ctx, { desde: LUNES, hasta: obj });
  const fechas = r.dias.filter((d) => d.tareas.some((t) => t.tipo === "simulacro")).map((d) => d.fecha);
  assert.ok(fechas.length >= 4, fechas.join(" "));
  assert.ok(fechas.every((f) => diaDeSemana(f) === 5), "todos en sábado");
  for (let i = 1; i < fechas.length; i++) {
    const hueco = diasEntre(fechas[i - 1], fechas[i]);
    if (fechas[i] < pf.fechaTemario) assert.ok(hueco >= 28, `${fechas[i - 1]} → ${fechas[i]}`);
    else if (fechas[i - 1] >= pf.fechaTemario) assert.equal(hueco, 7);
  }
  assert.ok(fechas.at(-1) < sumarDias(obj, -CFG.DIAS_LIGEROS + 1));
  // sin ningún día de 75 minutos no hay simulacros
  const sin = simular(estadoInicial({ temas }), { ...ctx, minutosDia: Array(7).fill(60), diaSimulacro: -1 }, { desde: LUNES, hasta: obj });
  assert.equal(sin.dias.flatMap((d) => d.tareas).filter((t) => t.tipo === "simulacro").length, 0);
});

test("lectura previa antes de empezar un tema", () => {
  const st = estadoInicial({ temas: [tema(1, 500)] });
  const r = simular(st, ctxBase({ ruta: [1], leeAntes: true }), { desde: LUNES, hasta: "2027-01-05" });
  assert.deepEqual(r.dias[0].tareas.map((t) => [t.tipo, t.minutos]), [["lectura", 30]]);
  assert.deepEqual(resumen(r.dias[1]), [["lectura", 1, 0], ["avance", 1, 15]]);
  assert.equal(r.dias[1].tareas[0].minutos, 15);
  // sin activarla, directo a los tests
  assert.equal(llenarDia(estadoInicial({ temas: [tema(1, 500)] }), LUNES, ctxBase({ ruta: [1] })).tareas[0].tipo, "avance");
});

/* ---------- ¿llego? ---------- */
test("horas necesarias y fecha para llegar", () => {
  const ruta = Array.from({ length: 10 }, (_, i) => i + 1);
  const ctx = ctxBase({ ruta, minutosDia: Array(7).fill(30), fechaObjetivo: "2027-03-01", fechaTemario: "2027-02-08" });
  const h = horasNecesarias(diezTemas(), ctx, { desde: LUNES, necesaria: "2027-02-08" });
  assert.ok(h && h.k > 1, JSON.stringify(h));
  const conMas = simular(diezTemas(), { ...ctx, minutosDia: ctx.minutosDia.map((m) => m * h.k) }, { desde: LUNES, hasta: "2027-02-08", paraEnFin: true });
  assert.ok(conMas.finTemario && conMas.finTemario <= "2027-02-08");
  assert.equal(h.horas, Math.ceil(3.5 * h.k * 2) / 2);
  const f = fechaParaLlegar(diezTemas(), ctx, { desde: LUNES, inicio: LUNES });
  assert.ok(f.finTemario > "2027-02-08");
  assert.ok(planFechas({ fecha_inicio: LUNES, fecha_objetivo: f.fechaObjetivo }).fechaTemario >= f.finTemario);
  // sin tiempo puesto no hay cálculo
  assert.equal(horasNecesarias(diezTemas(), { ...ctx, minutosDia: Array(7).fill(0) }, { desde: LUNES, necesaria: "2027-02-08" }), null);
});

test("proyección: la liebre compara la fecha prevista con la necesaria", () => {
  const ruta = Array.from({ length: 10 }, (_, i) => i + 1);
  const perfil = { fecha_inicio: LUNES, fecha_objetivo: "2027-06-01" };
  const pf = planFechas(perfil);
  const ctx = ctxBase({ ruta, minutosDia: Array(7).fill(60), fechaObjetivo: perfil.fecha_objetivo, fechaTemario: pf.fechaTemario });
  const ok = proyeccion(diezTemas(), ctx, { hoy: LUNES, perfil });
  assert.ok(ok.llega && ok.dias > 0 && ok.tono === "ok");
  assert.equal(ok.dias, diasEntre(ok.prevista, pf.fechaTemario));
  assert.equal(ok.posTu, Math.min(pf.total, ok.dia + ok.ventaja));
  const mal = proyeccion(diezTemas(), { ...ctx, minutosDia: Array(7).fill(10) }, { hoy: LUNES, perfil });
  assert.ok(!mal.llega && mal.dias < 0 && mal.recalcular);
  assert.ok(mal.horasNecesarias && mal.horasNecesarias.horas > 70 / 60);
  // al ritmo real
  const real = proyeccion(diezTemas(), ctx, { hoy: LUNES, perfil, cumpl: { ratio: 0.5, semanas: 4 } });
  assert.ok(real.real && real.real.finTemario > real.prevista);
});

test("cumplimiento: lo hecho frente a lo planificado", () => {
  const s = (semana, litros, tanque) => ({ semana, litros, tanque });
  const semanas = [s("2027-01-04", 300, 600), s("2027-01-11", 700, 600), s("2027-01-18", 450, 600), s("2027-01-25", 100, 600)];
  assert.equal(cumplimiento(semanas, { desdeLunes: "2027-01-04", hastaLunes: "2027-01-11" }), null); // una sola semana cerrada
  const c = cumplimiento(semanas, { desdeLunes: "2027-01-04", hastaLunes: "2027-01-25" });
  assert.equal(c.semanas, 3);
  assert.equal(c.ratio, (300 + 600 + 450) / 1800); // lo que pasa del plan no compensa otra semana
  assert.equal(cumplimiento(semanas, { desdeLunes: null, hastaLunes: "2027-02-01" }), null);
});

/* ---------- cuánto llevas hoy ---------- */
test("progreso de las tareas de hoy", () => {
  const tareas = [
    { tipo: "repaso", tema: 4, preguntas: 10, minutos: 10 },
    { tipo: "avance", tema: 4, preguntas: 20, minutos: 20 },
    { tipo: "callejero", tema: null, preguntas: 9, minutos: 9 },
    { tipo: "simulacro", tema: null, preguntas: 100, minutos: 75 },
    { tipo: "lectura", tema: 7, preguntas: 0, minutos: 30 },
  ];
  const p = progresoTareas(tareas, { porTema: { 4: 14 }, callejero: 20, simulacro: false, lectura: { 7: 12 }, total: 30 });
  assert.deepEqual(p.map((t) => [t.hecho, t.completa]), [[10, true], [4, false], [9, true], [0, false], [12, false]]);
  assert.equal(minutosHechos(p), 10 + 4 + 9 + 0 + 12);
  // lo que ya llevabas al rehacer el plan no cuenta para las tareas nuevas
  const conBase = progresoTareas([{ tipo: "avance", tema: 4, preguntas: 20, minutos: 20, base: 14 }], { porTema: { 4: 20 } });
  assert.equal(conBase[0].hecho, 6);
});

test("carga por semana y litros planificados", () => {
  const dias = [
    { fecha: LUNES, tareas: [{ tipo: "repaso", minutos: 10, litros: 15 }, { tipo: "avance", minutos: 20, litros: 30 }] },
    { fecha: "2027-01-11", tareas: [{ tipo: "simulacro", minutos: 75, litros: 200 }] },
  ];
  const c = cargaSemanal(dias);
  assert.equal(c.length, 2);
  assert.equal(c[0].repaso, 10); assert.equal(c[0].avance, 20); assert.equal(c[1].simulacro, 75);
  assert.equal(litrosPlan(dias, LUNES, "2027-01-10"), 45);
});

/* ---------- el temario real ---------- */
test("temario real: un alumno a cero con 8 horas a la semana", () => {
  const e = JSON.parse(readFileSync(new URL("../src/data/estructura.json", import.meta.url), "utf8"));
  const bloque = {};
  for (const t of e.temas) for (const nd of t.nodos) for (const b of nd.bloques) bloque[b.id] = b.ids;
  const ids = e.temas.map((t) => [...new Set([...t.nodos.flatMap((nd) => nd.bloques.flatMap((b) => b.ids)), ...t.compartidos.flatMap((c) => bloque[c.id] || [])])]);
  const temas = e.temas.map((t, i) => tema(t.n, ids[i].length));
  const ruta = rutaCortosPrimero(e.temas.map((t, i) => ({ n: t.n, ids: ids[i] })));
  const lejos = sumarDias(LUNES, 2000);
  const ctx = ctxBase({ ruta, minutosDia: minutosPorDefecto(8), p: 0.7, seg: 60, fechaObjetivo: lejos, fechaTemario: lejos });
  const r = simular(estadoInicial({ temas }), ctx, { desde: LUNES, hasta: lejos, paraEnFin: true });
  assert.ok(r.finTemario, "acaba el temario");
  const avance = r.dias.flatMap((d) => d.tareas).filter((t) => t.tipo === "avance").reduce((a, t) => a + t.preguntas, 0);
  const esperado = temas.reduce((a, t) => a + t.metaDom, 0) / 0.7; // unas 35.500
  assert.ok(Math.abs(avance - esperado) / esperado < 0.1, `${avance} frente a ${Math.round(esperado)}`);
  // el orden sigue la ruta
  const orden = Object.entries(r.dominadoEl).sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).map(([n]) => Number(n));
  assert.equal(orden[0], ruta[0]);
});
