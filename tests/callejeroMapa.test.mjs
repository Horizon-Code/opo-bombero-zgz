// Tests del mapa 3D del callejero: datos, recorrido de una calle, colores de una pregunta y enlaces a Street View.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { prepararBanco, retiradasDeAvisos } from "../src/lib/callejero.js";
import { prepararMapa, metros, rumbo, giro, lineaPrincipal, puntoEn, miraEn, largo, papeles, caja, urlStreetView, urlStreetViewIncrustado, sugerenciaMapa, esSugerenciaMapa } from "../src/lib/callejeroMapa.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (r) => JSON.parse(readFileSync(join(RAIZ, r), "utf8"));
const resumen = leer("src/data/callejero-resumen.json");
const mapa = prepararMapa(leer(`public${resumen.mapa}`));
const estudio = leer(`public${resumen.estudio}`);
const banco = prepararBanco(leer(`public${resumen.banco}`));

test("todas las vías y puntos de las fichas están en el mapa, con el mismo nombre y dentro de Zaragoza", () => {
  for (const v of estudio.vias) assert.equal(mapa.porId[v.id]?.nom, estudio.nombres[v.id]);
  for (const p of estudio.puntos) assert.equal(mapa.porId[p.id]?.nom, p.nom);
  const [[o, s], [e, n]] = caja([...mapa.vias, ...mapa.puntos, ...mapa.poligonos]);
  assert.ok(o > -1.35 && e < -0.55 && s > 41.4 && n < 41.95, `${o} ${s} ${e} ${n}`);
});

test("los polígonos sin ubicación oficial no se sitúan", () => {
  for (const p of estudio.poligonos) assert.equal(!!mapa.porId[p.id], p.confianza !== "baja", p.nom);
});

test("rumbo, giro y distancia", () => {
  const a = [-0.88, 41.65];
  assert.ok(Math.abs(rumbo(a, [-0.88, 41.66])) < 0.01);
  assert.ok(Math.abs(rumbo(a, [-0.87, 41.65]) - 90) < 0.01);
  assert.equal(giro(350, 10), 20);
  assert.equal(giro(10, 350), -20);
  assert.ok(Math.abs(metros(a, [-0.88, 41.66]) - 1112) < 1);
});

test("los trozos de una calle se encadenan aunque vengan desordenados o al revés", () => {
  const p = [0, 1, 2, 3].map((k) => [-0.88, 41.65 + k * 0.001]);
  const l = lineaPrincipal([[p[2], p[3]], [p[1], p[0]], [p[1], p[2]]]);
  assert.equal(l.length, 4);
  assert.ok(Math.abs(largo(l) - metros(p[0], p[3])) < 0.01);
});

test("con dos calzadas paralelas no se vuelve por la otra", () => {
  const ida = [[-0.88, 41.65], [-0.88, 41.66]], vuelta = [[-0.8801, 41.66], [-0.8801, 41.65]];
  assert.equal(lineaPrincipal([ida, vuelta]).length, 2);
});

test("cualquier vía del mapa se puede recorrer de punta a punta", () => {
  for (const v of mapa.vias) {
    const l = lineaPrincipal(v.g), t = largo(l);
    assert.ok(l.length >= 2 && t > 0, v.nom);
    for (const m of [0, t / 2, t]) {
      assert.ok(puntoEn(l, m).every(Number.isFinite), v.nom);
      assert.ok(Number.isFinite(miraEn(l, m, t)), v.nom);
    }
    assert.ok(metros(puntoEn(l, t), l[l.length - 1]) < 0.5, v.nom);
  }
});

test("colores de una pregunta: si la opción correcta nombra una vía o un punto, sale en verde y lo del enunciado no", () => {
  const sin = [];
  for (const q of banco.preguntas) {
    const r = papeles(q, mapa);
    const nombraCorrecta = q.entidades.some((id) => mapa.porId[id] && q.opciones[q.correcta] === mapa.porId[id].nom);
    if (nombraCorrecta && !Object.values(r).includes("correcta")) sin.push(q.id);
  }
  assert.deepEqual(sin, []);
  const q = { pregunta: "La Calle San Juan de la Peña se cruza con:", opciones: ["Calle San Juan", "Calle Ávila", "Calle Uno"], correcta: 0, entidades: ["a", "b", "c", "d"] };
  const m = { porId: { a: { id: "a", nom: "Calle San Juan de la Peña" }, b: { id: "b", nom: "Calle San Juan" }, c: { id: "c", nom: "Calle Ávila" } } };
  assert.deepEqual(papeles(q, m), { a: "enunciado", b: "correcta", c: "opcion" });
});

test("enlaces a Street View: latitud primero y rumbo entre −180 y 180", () => {
  assert.match(urlStreetView([-0.88, 41.65], 270), /map_action=pano&viewpoint=41\.650000,-0\.880000&heading=-90/);
  assert.match(urlStreetViewIncrustado([-0.88, 41.65], 90, "a b"), /streetview\?key=a%20b&location=41\.650000,-0\.880000&heading=90/);
});

test("sugerencias del mapa: caben en la tabla, cada una con su id, y no retiran preguntas", () => {
  const a = sugerenciaMapa({ motivo: "otro", comentario: "Más zoom", lugar: mapa.vias[0] }, 1, () => 0);
  const b = sugerenciaMapa({ motivo: "errata", comentario: "Falta una calle", preguntaId: "CJ-UBI-000001" }, 1, () => 0.5);
  for (const s of [a, b]) {
    assert.ok(esSugerenciaMapa(s.preguntaId) && s.preguntaId.length <= 120);
    assert.ok(JSON.stringify(s.contexto).length < 4000);
  }
  assert.notEqual(a.preguntaId, b.preguntaId);
  assert.equal(a.contexto.lugar, mapa.vias[0].id);
  const filas = [a, b].map((s, i) => ({ pregunta_id: s.preguntaId, user_id: `u${i}`, estado: "pendiente" }));
  assert.equal(retiradasDeAvisos(filas).size, 0);
});
