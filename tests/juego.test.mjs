// Tests del motor del juego (focos, liebre, cisterna, racha). Ejecutar con: npm test
import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  CFG, ESTADO, regVacio, metas, fechaRepaso, evaluarTema, tamanoRepaso, intervaloRepaso, avance, plan, liebre, llegada,
  litrosSemana, cisternaBase, tamanoCisterna, resultadoSemana, racha, hitos, siguienteAccion, planAcciones, sumarDias,
  rutaCortosPrimero, rutaOficial, rutaValida, avisosRuta, REQUISITOS,
} from "../src/lib/juego.js";

const HOY = "2026-12-29";
const E = ESTADO;
const cerca = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} no está cerca de ${b}`);
// Tema de 261 preguntas, como el tema 1
const datos = (x = {}) => ({ total: 261, vistas: 0, bien: 0, estudio: false, respuestas: [], ...x });
const resp = (fecha, n, ok) => Array.from({ length: n }, (_, i) => [fecha, i < ok]);

/* ---------- focos ---------- */
test("metas del tema 1 (261 preguntas)", () => {
  assert.deepEqual(metas(261), { recorrido: 131, dominado: 222, imbatible: 248, comandante: 259 });
  // «más del 95»: con 100 preguntas hacen falta 96, no 95
  assert.deepEqual(metas(100), { recorrido: 50, dominado: 85, imbatible: 96, comandante: 99 });
});
test("foco: sin ver, en estudio y estudiado", () => {
  assert.equal(evaluarTema(datos(), null, HOY).estado, E.SIN_VER);
  assert.equal(evaluarTema(datos(), null, HOY).credito, 0);
  const emp = evaluarTema(datos({ estudio: true }), null, HOY);
  assert.equal(emp.estado, E.EN_ESTUDIO);
  assert.equal(emp.credito, 0.2);
  assert.equal(evaluarTema(datos(), { lectura: true }, HOY).estado, E.EN_ESTUDIO);
  const e = evaluarTema(datos(), { lectura: true, esquema: true }, HOY);
  assert.equal(e.estado, E.ESTUDIADO);
  assert.equal(e.reg.estudiado_el, HOY);
  assert.equal(e.cambiado, true);
  assert.equal(e.credito, 0.4); // el estudio sin tests no pasa del 40 %
  // con la mitad de las preguntas contestadas también es estudiado
  assert.equal(evaluarTema(datos({ vistas: 130, bien: 0 }), null, HOY).estado, E.EN_ESTUDIO);
  assert.equal(evaluarTema(datos({ vistas: 131, bien: 0 }), null, HOY).estado, E.ESTUDIADO);
});
test("foco: sube poco a poco con las preguntas bien", () => {
  // leído y esquematizado, con 111 bien de las 222 que piden: mitad del camino → 70 %
  cerca(evaluarTema(datos({ vistas: 120, bien: 111 }), { lectura: true, esquema: true }, HOY).credito, 0.7, 0.001);
  // sin leer y con menos de medio tema contestado: 20 % + 60 % × mitad del camino
  cerca(evaluarTema(datos({ vistas: 120, bien: 111 }), null, HOY).credito, 0.5, 0.001);
  // una pregunta antes de dominarlo sigue sin ser el 100 %
  const casi = evaluarTema(datos({ vistas: 261, bien: 221 }), null, HOY);
  assert.equal(casi.estado, E.ESTUDIADO);
  assert.ok(casi.credito < 1 && casi.credito > 0.98);
});
test("foco: dominado, imbatible y comandante van sobre el total del tema", () => {
  const d = evaluarTema(datos({ vistas: 230, bien: 222 }), null, HOY);
  assert.equal(d.estado, E.DOMINADO);
  assert.equal(d.credito, 1);
  assert.equal(d.reg.dominado_el, HOY);
  assert.equal(d.reg.estudiado_el, HOY);
  assert.equal(d.toca, sumarDias(HOY, 7));
  assert.equal(evaluarTema(datos({ vistas: 250, bien: 247 }), null, HOY).estado, E.DOMINADO);
  const i = evaluarTema(datos({ vistas: 250, bien: 248 }), null, HOY);
  assert.equal(i.estado, E.IMBATIBLE);
  assert.equal(i.reg.imbatible_el, HOY);
  assert.equal(evaluarTema(datos({ vistas: 261, bien: 258 }), null, HOY).estado, E.IMBATIBLE);
  const c = evaluarTema(datos({ vistas: 261, bien: 259 }), null, HOY);
  assert.equal(c.estado, E.COMANDANTE);
  assert.equal(c.reg.comandante_el, HOY);
  assert.equal(c.credito, 1);
  // acertar el 100 % de lo contestado no basta si queda medio tema sin ver
  assert.equal(evaluarTema(datos({ vistas: 130, bien: 130 }), null, HOY).estado, E.EN_ESTUDIO);
});
test("foco: si bajas del 85 % dejas de estar dominado, sin rebrote", () => {
  const reg = { ...regVacio(), estudiado_el: "2026-12-20", dominado_el: "2026-12-27" };
  const e = evaluarTema(datos({ vistas: 261, bien: 200 }), reg, HOY);
  assert.equal(e.estado, E.ESTUDIADO);
  cerca(e.credito, 0.4 + 0.6 * (200 / 222), 0.001);
  assert.equal(e.cambiado, false);
});
test("repaso: tamaño proporcional al tema", () => {
  assert.equal(tamanoRepaso(139), 10);
  assert.equal(tamanoRepaso(261), 10);
  assert.equal(tamanoRepaso(1037), 21);
  assert.equal(tamanoRepaso(2372), 40);
  assert.equal(tamanoRepaso(6), 6);   // nunca más que el tema
  assert.equal(tamanoRepaso(0), 10);
});
test("repaso: intervalo según lo que falta para la fecha", () => {
  assert.equal(intervaloRepaso({ diasHasta: 300 }), 45);
  assert.equal(intervaloRepaso({ diasHasta: 120 }), 18);
  assert.equal(intervaloRepaso({ diasHasta: 120, pct: 92 }), 23);
  assert.equal(intervaloRepaso({ diasHasta: 120, pct: 89 }), 18);
  assert.equal(intervaloRepaso({ diasHasta: 60 }), 14);
  assert.equal(intervaloRepaso({ diasHasta: -5 }), 14);
  assert.equal(intervaloRepaso({ diasHasta: 1000, pct: 95 }), 45);
  assert.equal(intervaloRepaso({}), 30);
});
test("repasos: el primero a los 7 días y luego el intervalo guardado", () => {
  const c = "2026-12-01";
  assert.equal(fechaRepaso({ dominado_el: c, repasos: 0 }), "2026-12-08");
  assert.equal(fechaRepaso({ dominado_el: c, repasos: 1, ultimo_repaso: "2026-12-08", intervalo: 18 }), "2026-12-26");
  assert.equal(fechaRepaso({ dominado_el: c, repasos: 2, ultimo_repaso: "2026-12-26" }), "2027-01-25"); // sin intervalo guardado: 30
  assert.equal(fechaRepaso({ dominado_el: null }), null);
});
test("repasos: superar, fallar, apagar el rebrote y vencer", () => {
  const base = { ...regVacio(), estudiado_el: "2026-11-20", dominado_el: "2026-12-01" };
  const dom = { vistas: 261, bien: 230 };
  const ctx = { fechaObjetivo: "2027-04-07" }; // 120 días después del 8 de diciembre
  // antes de que toque, lo contestado no cuenta como repaso
  let e = evaluarTema(datos({ ...dom, respuestas: resp("2026-12-05", 20, 5) }), base, "2026-12-05", ctx);
  assert.equal(e.estado, E.DOMINADO);
  assert.equal(e.tamRep, 10);
  // repaso de los 7 días superado al 92 %: intervalo con premio
  e = evaluarTema(datos({ ...dom, respuestas: resp("2026-12-08", 12, 11) }), base, "2026-12-08", ctx);
  assert.equal(e.estado, E.DOMINADO);
  assert.equal(e.reg.repasos, 1);
  assert.equal(e.reg.ultimo_repaso, "2026-12-08");
  assert.equal(e.reg.ultimo_pct, 92);
  assert.equal(e.reg.intervalo, 23);
  assert.equal(e.toca, "2026-12-31");
  // las mismas respuestas no cuentan dos veces
  const otra = evaluarTema(datos({ ...dom, respuestas: resp("2026-12-08", 12, 11) }), e.reg, "2026-12-09", ctx);
  assert.equal(otra.reg.repasos, 1);
  assert.equal(otra.cambiado, false);
  // fallado: rebrote, cuenta la mitad y queda marcado
  e = evaluarTema(datos({ ...dom, respuestas: resp("2026-12-08", 10, 6) }), base, "2026-12-08", ctx);
  assert.equal(e.estado, E.REBROTE);
  assert.equal(e.fallado, true);
  assert.equal(e.credito, 0.5);
  assert.equal(e.reg.rebrote, true);
  // al apagarlo, el siguiente repaso vuelve a 7 días
  e = evaluarTema(datos({ ...dom, respuestas: resp("2026-12-09", 10, 9) }), e.reg, "2026-12-09", ctx);
  assert.equal(e.estado, E.DOMINADO);
  assert.equal(e.reg.rebrote, false);
  assert.equal(e.reg.intervalo, 7);
  assert.equal(e.toca, "2026-12-16");
  // menos preguntas de las que pide el repaso no es un repaso
  assert.equal(evaluarTema(datos({ ...dom, respuestas: resp("2026-12-08", 9, 2) }), base, "2026-12-08", ctx).estado, E.DOMINADO);
  // un tema grande pide más preguntas
  const grande = { total: 2372, vistas: 2372, bien: 2100 };
  const g = evaluarTema(datos({ ...grande, respuestas: resp("2026-12-08", 30, 30) }), base, "2026-12-08", ctx);
  assert.equal(g.tamRep, 40);
  assert.equal(g.reg.repasos, 0);
  // vencido más de 7 días
  assert.equal(evaluarTema(datos(dom), base, "2026-12-15", ctx).estado, E.DOMINADO);
  const v = evaluarTema(datos(dom), base, "2026-12-16", ctx);
  assert.equal(v.estado, E.REBROTE);
  assert.equal(v.vencido, true);
  // un imbatible también rebrota si no se repasa
  assert.equal(evaluarTema(datos({ vistas: 261, bien: 260 }), base, "2026-12-16", ctx).estado, E.REBROTE);
});

/* ---------- liebre: ejemplo del documento ---------- */
const PERFIL = { fecha_inicio: "2026-12-01", fecha_objetivo: "2027-03-30", avance_inicial: 0 };
test("plan: 119 días, 21 de tramo final, temario el 9 de marzo", () => {
  const p = plan(PERFIL);
  assert.equal(p.total, 119);
  assert.equal(p.diasTemario, 98);
  assert.equal(p.fechaTemario, "2027-03-09");
  // con una fecha a años vista, el tramo final no pasa de dos meses
  const lejos = plan({ fecha_inicio: "2026-11-29", fecha_objetivo: "2030-06-16", avance_inicial: 0 });
  assert.equal(lejos.total, 1295);
  assert.equal(lejos.fechaTemario, "2030-04-17");
});
test("liebre: el día 28 con 6,6 temas hechos vas 12 días por detrás", () => {
  const creditos = [...Array(5).fill(1), ...Array(4).fill(0.4), ...Array(31).fill(0)];
  const A = avance(creditos);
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
test("litros: estudio cronometrado, preguntas, simulacro y extras", () => {
  const lunes = "2026-12-28";
  const l = litrosSemana({
    lunes,
    estudio: [
      { fecha: "2026-12-28", minutos: 30 },
      { fecha: "2026-12-29", minutos: 200 },
      { fecha: "2026-12-27", minutos: 90 },   // semana anterior: no cuenta
    ],
    preguntas: 40, simulacros: 1,
    regs: [
      { dominado_el: "2026-12-30" },                                  // +60
      { imbatible_el: "2027-01-03", ultimo_repaso: "2027-01-03" },    // +30 +20
      { comandante_el: "2026-12-31", estudiado_el: "2026-12-20" },    // +30 (estudiado fue otra semana)
      { estudiado_el: "2026-12-28" },                                 // +30
    ],
  });
  assert.equal(l.estudio, 230);
  assert.equal(l.preguntas, 110);
  assert.equal(l.extra, 170);
  assert.equal(l.total, 510);
  // lo que ya estaba conseguido el día de alta no da extras
  const alta = litrosSemana({ lunes, extrasDesde: "2026-12-30", regs: [{ dominado_el: "2026-12-30" }, { dominado_el: "2026-12-31" }] });
  assert.equal(alta.extra, 60);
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
  const estados = [...Array(7).fill(E.DOMINADO), E.IMBATIBLE, E.REBROTE, ...Array(31).fill(E.SIN_VER)];
  const h = Object.fromEntries(hitos({ estados, notasSimulacro: [4.2, 5.5], hayTest: true, cumplidas: 4, aptasFisicas: 2,
    callejero: { vistas: 100, total: 1100, acierto: 95 } }).map((x) => [x.id, x.hecho]));
  assert.deepEqual(h, { salida: true, dom1: true, parte1: true, medio: false, temario: false, imbatible1: true, comandante1: false,
    sim5: true, sim7: false, callejero: false, aptos: false, g4: true, g12: false, g24: false });
  // un rebrote no cuenta como dominado ni como imbatible
  const r = Object.fromEntries(hitos({ estados: [E.REBROTE, ...Array(39).fill(E.SIN_VER)] }).map((x) => [x.id, x.hecho]));
  assert.equal(r.dom1, false); assert.equal(r.imbatible1, false);
});
test("siguiente acción: rebrotes, repasos y luego la ruta del alumno", () => {
  const t = (n, estado, toca = null, faltan = undefined) => ({ n, estado, toca, faltan });
  // rebrote antes que nada
  assert.equal(siguienteAccion([t(1, E.DOMINADO, "2027-01-05"), t(2, E.ESTUDIADO), t(3, E.REBROTE)], HOY).tema, 3);
  // repaso que toca, antes que seguir la ruta
  assert.equal(siguienteAccion([t(1, E.COMANDANTE, HOY), t(2, E.ESTUDIADO)], HOY).tema, 1);
  const temas = [t(1, E.DOMINADO, "2027-01-05"), t(2, E.EN_ESTUDIO, null, 300), t(3, E.ESTUDIADO, null, 11), t(4, E.SIN_VER, null, 200), t(5, E.EN_ESTUDIO, null, 40)];
  // sin ruta: orden oficial, saltando los dominados
  assert.deepEqual(planAcciones(temas, HOY).map((x) => x.tema), [2, 3, 4, 5]);
  // con ruta: manda la ruta, aunque haya temas más avanzados
  const p = planAcciones(temas, HOY, 4, [4, 1, 5, 3, 2]);
  assert.deepEqual(p.map((x) => x.tema), [4, 5, 3, 2]);
  assert.equal(p[0].texto, "Empezar el tema 4");
  assert.equal(p[0].motivo, "Es el siguiente de tu ruta. Te faltan 200 preguntas bien para dominarlo.");
  assert.equal(p[1].texto, "Test del tema 5 para dominarlo");
  assert.match(p[1].motivo, /^Va después en tu ruta\./);
  // todo dominado y sin repasos: simulacro
  assert.equal(siguienteAccion([t(1, E.DOMINADO, "2027-01-05")], HOY).tipo, "simulacro");
  assert.equal(planAcciones(temas, HOY, 2).length, 2);
});

/* ---------- ruta ---------- */
test("avance por trabajo: un tema largo pesa más que uno corto", () => {
  cerca(avance([1, 0], [100, 900]), 0.1, 0.0001);
  cerca(avance([0, 1], [100, 900]), 0.9, 0.0001);
  cerca(avance([1, 0]), 0.5, 0.0001); // sin pesos, cada tema cuenta igual
});
test("ruta: cortos primero, respetando requisitos y descontando lo compartido", () => {
  const ids = (a, n) => Array.from({ length: n }, (_, i) => `${a}${i}`);
  const temas = [
    { n: 1, ids: ids("a", 300) },
    { n: 2, ids: ids("b", 100) },
    { n: 3, ids: ids("c", 50) },                       // el más corto, pero pide el 1 antes
    { n: 4, ids: [...ids("a", 300), ...ids("d", 40)] }, // largo, pero casi todo compartido con el 1
  ];
  assert.deepEqual(rutaCortosPrimero(temas, { 3: [1] }), [2, 1, 4, 3]);
  assert.deepEqual(rutaCortosPrimero(temas, {}), [3, 2, 1, 4]);
});
test("ruta recomendada del temario real", () => {
  const e = JSON.parse(readFileSync(new URL("../src/data/estructura.json", import.meta.url), "utf8"));
  const bloque = {};
  for (const t of e.temas) for (const nd of t.nodos) for (const b of nd.bloques) bloque[b.id] = b.ids;
  const temas = e.temas.map((t) => ({ n: t.n, ids: [...new Set([...t.nodos.flatMap((nd) => nd.bloques.flatMap((b) => b.ids)), ...t.compartidos.flatMap((c) => bloque[c.id] || [])])] }));
  const ruta = rutaCortosPrimero(temas);
  assert.ok(rutaValida(ruta));
  assert.deepEqual(avisosRuta(ruta), []);
  assert.deepEqual(ruta.slice(0, 5), [32, 33, 20, 1, 34]); // empieza por los más cortos
  assert.equal(ruta[39], 23);                              // y acaba por el más largo
});
test("ruta: validez y avisos", () => {
  assert.ok(rutaValida(rutaOficial()));
  assert.ok(!rutaValida([1, 2, 3]));
  assert.ok(!rutaValida([...rutaOficial().slice(0, 39), 1]));
  assert.ok(!rutaValida(null));
  // en el orden oficial, el 14 va antes que el 17, que conviene hacer primero
  assert.deepEqual(avisosRuta(rutaOficial()), [{ tema: 14, antes: 17 }, { tema: 24, antes: 33 }]);
  assert.deepEqual(REQUISITOS[24], [21, 33]);
});
