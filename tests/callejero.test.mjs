// Tests del callejero: carga de datos, simulacro (reparto, puntuación y no repetición) y retirada por avisos.
// Ejecutar con: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  PRUEBA, REPARTO, REPARTO_RESERVA, TIPOS, cargarBanco, prepararBanco, esIdBanco, elegirSimulacro, sumarUsos, notaPrueba,
  corregirSimulacro, elegirPractica, fmtNota, falladas, retiradasDeAvisos, idsRetirados, filasProgreso, usosDeProgreso, progresoDelBanco, azar, avance,
} from "../src/lib/callejero.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const resumen = JSON.parse(readFileSync(join(RAIZ, "src/data/callejero-resumen.json"), "utf8"));
const rutaPublica = (url) => join(RAIZ, "public", url);
const fetchLocal = (contador) => async (url) => {
  contador && contador.n++;
  if (!existsSync(rutaPublica(url))) return { ok: false, status: 404 };
  return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(rutaPublica(url), "utf8")) };
};
const banco = prepararBanco(JSON.parse(readFileSync(rutaPublica(resumen.banco), "utf8")));
const Q = banco.preguntas;
const sinPisarse = (qs) => {
  for (let i = 0; i < qs.length; i++) for (let j = i + 1; j < qs.length; j++) {
    const a = new Set(qs[i].entidades);
    if (qs[j].entidades.filter((e) => a.has(e)).length >= 2) return false;
  }
  return true;
};

/* ---------- carga de datos ---------- */
test("el banco se carga del fichero de public/datos, una sola vez", async () => {
  const c = { n: 0 };
  const f = fetchLocal(c);
  const [a, b] = await Promise.all([cargarBanco(resumen.banco, f), cargarBanco(resumen.banco, f)]);
  assert.equal(a, b);
  assert.equal(c.n, 1);
  assert.equal(a.preguntas.length, resumen.total);
  assert.equal(resumen.total, Object.values(resumen.porTipo).reduce((x, y) => x + y, 0));
  for (const t of TIPOS) assert.equal(a.preguntas.filter((q) => q.tipo === t).length, resumen.porTipo[t]);
});

test("si la descarga falla, se puede volver a intentar", async () => {
  let fallar = true;
  const f = async (url) => (fallar ? { ok: false, status: 503 } : fetchLocal()(url));
  await assert.rejects(cargarBanco(`${resumen.banco}?x=1`, f), /503/);
  fallar = false;
  // la URL con ?x=1 no existe en disco: basta con que vuelva a llamar a fetch (no se queda con el error en caché)
  await assert.rejects(cargarBanco(`${resumen.banco}?x=1`, f), /404/);
});

test("cada pregunta trae lo que usa la pantalla y su id cabe en progreso_callejero", () => {
  const ids = new Set();
  for (const q of Q) {
    assert.ok(esIdBanco(q.id), q.id);
    assert.ok(q.id.length <= 40);
    assert.ok(!ids.has(q.id)); ids.add(q.id);
    assert.ok(TIPOS.includes(q.tipo));
    assert.equal(q.opciones.length, 3);
    assert.ok([0, 1, 2].includes(q.correcta));
    assert.ok(q.pregunta && q.explicacion && q.subtipo);
    assert.equal(q.tema, "Callejero");
    assert.match(q.origen, /^Origen de los datos: Ayuntamiento de Zaragoza/);
  }
});

test("los datos no van en el paquete inicial", () => {
  const ficheros = readdirSync(join(RAIZ, "public/datos"));
  assert.ok(ficheros.includes(resumen.banco.split("/").pop()));
  assert.ok(ficheros.includes(resumen.estudio.split("/").pop()));
  assert.ok(statSync(rutaPublica(resumen.banco)).size < 1.5 * 1024 * 1024, "el banco recortado debe ocupar menos de 1,5 MB");
  assert.ok(statSync(join(RAIZ, "src/data/callejero-resumen.json")).size < 20 * 1024, "el resumen va en el paquete: tiene que ser pequeño");
  // ni la lógica ni el cargador importan el banco: se descarga con fetch
  for (const f of ["src/lib/callejero.js", "src/lib/callejeroDatos.js", "src/components/Callejero.jsx", "src/components/juego/formato.js"]) {
    const src = readFileSync(join(RAIZ, f), "utf8");
    assert.doesNotMatch(src, /import[^;]*callejero-(banco|estudio)/, f);
    assert.doesNotMatch(src, /data\/callejero\.json/, f);
  }
  // la página /callejero usa el anexo (solo servidor); la portada solo el resumen
  assert.doesNotMatch(readFileSync(join(RAIZ, "src/app/page.jsx"), "utf8"), /callejero-anexo/);
});

test("fichas de estudio: solo vías del anexo y sin relaciones dudosas", () => {
  const e = JSON.parse(readFileSync(rutaPublica(resumen.estudio), "utf8"));
  assert.equal(e.vias.length >= resumen.anexo.vias, true);
  assert.equal(e.puntos.length, 43);
  assert.equal(e.poligonos.length, resumen.anexo.poligonos);
  for (const v of e.vias) for (const id of [...v.cruza, ...v.desemboca, ...v.reciben, ...v.paralelas]) assert.ok(e.nombres[id], `${v.id} → ${id} sin nombre`);
  // polígonos de confianza baja: sin ubicación
  for (const p of e.poligonos.filter((x) => x.confianza === "baja")) assert.equal(p.accesos, undefined);
});

/* ---------- simulacro: reparto ---------- */
test("simulacro: 50 + 5 con el reparto del examen de 2025", () => {
  const s = elegirSimulacro({ preguntas: Q, rnd: azar(1) });
  assert.equal(s.length, PRUEBA.preguntas + PRUEBA.reserva);
  const tit = s.filter((q) => !q.reserva), res = s.filter((q) => q.reserva);
  assert.equal(tit.length, 50);
  assert.equal(res.length, 5);
  assert.deepEqual(s.slice(50).map((q) => q.reserva), [true, true, true, true, true]); // la reserva, al final
  for (const t of TIPOS) {
    assert.equal(tit.filter((q) => q.tipo === t).length, REPARTO[t]);
    assert.equal(res.filter((q) => q.tipo === t).length, REPARTO_RESERVA[t]);
  }
  assert.deepEqual(REPARTO, { ubicacion: 25, disposicion: 17, trayecto: 8 }); // 24 + 1 de «otro»
  assert.equal(new Set(s.map((q) => q.id)).size, 55);
  assert.ok(sinPisarse(s), "dos preguntas del simulacro comparten dos o más vías o puntos");
  assert.match(res[0].etiqueta, /^Reserva R1 · /);
});

/* ---------- simulacro: no repetición ---------- */
test("simulacro: no se repite ninguna pregunta hasta agotar las de su tipo", () => {
  const rnd = azar(7);
  let usos = {};
  const vistas = Object.fromEntries(TIPOS.map((t) => [t, new Set()]));
  const tam = Object.fromEntries(TIPOS.map((t) => [t, Q.filter((q) => q.tipo === t).length]));
  const porSim = Object.fromEntries(TIPOS.map((t) => [t, REPARTO[t] + REPARTO_RESERVA[t]]));
  const vueltas = Math.max(...TIPOS.map((t) => Math.ceil(tam[t] / porSim[t]))) + 3;
  for (let k = 0; k < vueltas; k++) {
    const s = elegirSimulacro({ preguntas: Q, usos, rnd });
    for (const t of TIPOS) {
      const ids = s.filter((q) => q.tipo === t).map((q) => q.id);
      // mientras queden sin usar las suficientes, ninguna repetida
      if (vistas[t].size + porSim[t] <= tam[t]) for (const id of ids) assert.ok(!vistas[t].has(id), `${id} repetida en el simulacro ${k + 1}`);
      // al agotarse, se gastan primero las que faltaban
      else for (const q of Q.filter((x) => x.tipo === t && !vistas[t].has(x.id))) assert.ok(ids.includes(q.id) || vistas[t].size + ids.length > tam[t]);
      for (const id of ids) vistas[t].add(id);
    }
    usos = sumarUsos(usos, s);
  }
  // tras varias vueltas, el uso está repartido: ninguna pregunta ha salido 2 veces más que otra de su tipo
  for (const t of TIPOS) {
    const n = Q.filter((q) => q.tipo === t).map((q) => usos[q.id] || 0);
    assert.ok(Math.max(...n) - Math.min(...n) <= 1, `${t}: usos entre ${Math.min(...n)} y ${Math.max(...n)}`);
  }
});

test("el progreso guarda en cuántos simulacros ha salido cada pregunta", () => {
  const [a, b] = Q;
  const f1 = filasProgreso([{ q: a, r: a.correcta }, { q: b, r: null }], {}, "2026-12-20", { simulacro: true });
  assert.deepEqual(f1.map((f) => [f.pregunta_id, f.vistas, f.aciertos, f.ultimo_resultado, f.en_simulacros]), [[a.id, 1, 1, true, 1], [b.id, 1, 0, false, 1]]);
  const prev = Object.fromEntries(f1.map((f) => [f.pregunta_id, f]));
  const f2 = filasProgreso([{ q: a, r: (a.correcta + 1) % 3 }], prev, "2026-12-21");
  assert.deepEqual([f2[0].vistas, f2[0].aciertos, f2[0].ultimo_resultado, f2[0].en_simulacros], [2, 1, false, 1]);
  assert.deepEqual(usosDeProgreso({ ...prev, x: { en_simulacros: 0 } }), { [a.id]: 1, [b.id]: 1 });
});

/* ---------- puntuación ---------- */
test("nota sobre 5: +0,10, −0,025, en blanco 0, mínimo 2,5", () => {
  assert.deepEqual(notaPrueba(50, 0), { nota: 5, apto: true });
  assert.deepEqual(notaPrueba(25, 0), { nota: 2.5, apto: true });
  assert.deepEqual(notaPrueba(26, 4), { nota: 2.5, apto: true });
  assert.deepEqual(notaPrueba(25, 1), { nota: 2.475, apto: false });
  assert.deepEqual(notaPrueba(30, 20), { nota: 2.5, apto: true });
  assert.deepEqual(notaPrueba(0, 50), { nota: 0, apto: false }); // nunca negativa
  assert.deepEqual([fmtNota(3.275), fmtNota(2.5), fmtNota(2.7), fmtNota(2.475), fmtNota(notaPrueba(27, 1).nota)], ["3,275", "2,50", "2,70", "2,475", "2,675"]);
});

test("corregir un simulacro: la reserva no puntúa", () => {
  const s = elegirSimulacro({ preguntas: Q, rnd: azar(3) });
  // 30 bien, 10 mal, 10 en blanco; la reserva, toda bien
  const resp = s.map((q, i) => (q.reserva ? q.correcta : i < 30 ? q.correcta : i < 40 ? (q.correcta + 1) % 3 : null));
  const r = corregirSimulacro(s, resp);
  assert.equal(r.aciertos, 30); assert.equal(r.fallos, 10); assert.equal(r.blancos, 10); assert.equal(r.total, 50);
  assert.equal(r.nota, 2.75); assert.equal(r.apto, true);
  assert.deepEqual(r.reserva, { aciertos: 5, fallos: 0, blancos: 0, total: 5 });
  assert.equal(TIPOS.reduce((a, t) => a + r.porTipo[t].total, 0), 50);
  assert.equal(TIPOS.reduce((a, t) => a + r.porTipo[t].aciertos, 0), 30);
});

/* ---------- retirada por avisos ---------- */
const U1 = "u1", U2 = "u2", U3 = "u3";
test("retirada: avisos abiertos de 2 o más usuarios distintos", () => {
  const filas = [
    { pregunta_id: "callejero:CJ-UBI-000001", user_id: U1, estado: "pendiente" },
    { pregunta_id: "callejero:CJ-UBI-000001", user_id: U2, estado: "revisada" },    // retirada
    { pregunta_id: "callejero:CJ-DIS-000002", user_id: U1, estado: "pendiente" },    // 1 usuario: sigue
    { pregunta_id: "callejero:CJ-TRA-000005", user_id: U1, estado: "pendiente" },
    { pregunta_id: "callejero:CJ-TRA-000005", user_id: U2, estado: "corregida" },    // resuelto: no cuenta
    { pregunta_id: "callejero:CJ-UBI-000002", user_id: U3, estado: "pendiente" },
    { pregunta_id: "callejero:CJ-UBI-000002", user_id: U3, estado: "pendiente" },    // mismo usuario dos veces
    { pregunta_id: "tema-01-0001", user_id: U1, estado: "pendiente" },
    { pregunta_id: "tema-01-0001", user_id: U2, estado: "pendiente" },              // no es del callejero
  ];
  assert.deepEqual([...retiradasDeAvisos(filas)], ["CJ-UBI-000001"]);
  assert.deepEqual([...idsRetirados(["CJ-UBI-000001", "callejero:CJ-DIS-000009", { callejero_retiradas: "CJ-TRA-000001" }])], ["CJ-UBI-000001", "CJ-DIS-000009", "CJ-TRA-000001"]);
  assert.equal(idsRetirados(null).size, 0);
});

test("una pregunta retirada no sale en simulacros, prácticas ni repasos", () => {
  const tray = Q.filter((q) => q.tipo === "trayecto");
  const ret = new Set(tray.slice(0, tray.length - 28).map((q) => q.id)); // quedan 28 trayectos, sea cual sea el tamaño del banco
  for (let k = 0; k < 5; k++) {
    const s = elegirSimulacro({ preguntas: Q, retiradas: ret, rnd: azar(k) });
    assert.ok(s.every((q) => !ret.has(q.id)));
  }
  const prog = Object.fromEntries(Q.slice(0, 300).map((q) => [q.id, { vistas: 1, aciertos: 0, ultimo_resultado: false }]));
  const p = elegirPractica({ preguntas: Q, tipo: "trayecto", n: 50, criterio: "azar", retiradas: ret, rnd: azar(9) });
  assert.equal(p.length, 28);
  assert.ok(p.every((q) => !ret.has(q.id)));
  assert.ok(falladas(Q, prog, ret).every((q) => !ret.has(q.id)));
  assert.equal(avance(Q, {}, ret).trayecto.total, 28);
  // si no quedan bastantes para el reparto, el simulacro lo dice en vez de salir cojo
  const todas = new Set(Q.filter((q) => q.tipo === "trayecto").map((q) => q.id));
  assert.throws(() => elegirSimulacro({ preguntas: Q, retiradas: todas }), /Trayecto/);
});

/* ---------- práctica ---------- */
test("práctica por tipo y subtipo; repaso de falladas", () => {
  const p = elegirPractica({ preguntas: Q, tipo: "disposicion", subtipo: "paralela", n: 20, rnd: azar(2) });
  assert.equal(p.length, 20);
  assert.ok(p.every((q) => q.tipo === "disposicion" && q.subtipo === "paralela"));
  const prog = { [Q[0].id]: { vistas: 2, aciertos: 1, ultimo_resultado: false }, [Q[1].id]: { vistas: 1, aciertos: 1, ultimo_resultado: true } };
  assert.deepEqual(elegirPractica({ preguntas: Q, n: 10, criterio: "falladas", progreso: prog }).map((q) => q.id), [Q[0].id]);
  assert.ok(!elegirPractica({ preguntas: Q, n: 3000, criterio: "nuevas", progreso: prog }).some((q) => q.id === Q[1].id));
});

test("el progreso del callejero anterior no cuenta", () => {
  const p = progresoDelBanco({ "entrada:c012": { vistas: 3 }, "ruta:a:b": { vistas: 1 }, "CJ-UBI-000001": { vistas: 1 } });
  assert.deepEqual(Object.keys(p), ["CJ-UBI-000001"]);
});

test("ids de la segunda tanda de trayectos (CJ-TRY2-…) son del banco", () => {
  assert.ok(esIdBanco("CJ-TRY2-000001"));
  assert.ok(esIdBanco("CJ-UBI-000001"));
  assert.ok(!esIdBanco("entrada:c167"));
});

test("práctica con todos los tipos: reparto del examen aunque el banco tenga más trayectos", async () => {
  const { elegirPractica, repartoPractica } = await import("../src/lib/callejero.js");
  assert.deepEqual(repartoPractica(50), { ubicacion: 25, disposicion: 17, trayecto: 8 });
  assert.deepEqual(repartoPractica(20), { ubicacion: 10, disposicion: 7, trayecto: 3 });
  const mk = (tipo, i) => ({ id: `CJ-X${tipo[0].toUpperCase()}-${i}`, tipo, subtipo: "s", entidades: [`${tipo}${i}`], opciones: ["a", "b", "c"], correcta: 0 });
  const preguntas = [...Array(100)].map((_, i) => mk("ubicacion", i)).concat([...Array(100)].map((_, i) => mk("disposicion", i)), [...Array(300)].map((_, i) => mk("trayecto", i)));
  const sel = elegirPractica({ preguntas, n: 20, criterio: "azar", rnd: (() => { let x = 1; return () => ((x = (x * 16807) % 2147483647) / 2147483647); })() });
  const c = sel.reduce((a, q) => ({ ...a, [q.tipo]: (a[q.tipo] || 0) + 1 }), {});
  assert.equal(sel.length, 20);
  assert.deepEqual(c, { ubicacion: 10, disposicion: 7, trayecto: 3 });
});
