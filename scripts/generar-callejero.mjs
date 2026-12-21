// Genera los datos del callejero (Anexo III vigente, rectificación del BOPZ nº 277 de 1/12/2026)
// a partir del banco de preguntas revisado y de los datos de la fase 1.
//
//   node scripts/generar-callejero.mjs <banco.json> <carpeta fase 1> <carpeta investigación>
//
// p. ej. node scripts/generar-callejero.mjs ~/trabajo/callejero-banco/banco-v1.json ~/trabajo/callejero-fase1 ~/trabajo/callejero
//
// Escribe:
//   public/datos/callejero-banco.<huella>.json    preguntas recortadas a lo que usa la pantalla (se descarga
//                                                 solo al abrir la pestaña Callejero)
//   public/datos/callejero-estudio.<huella>.json  fichas del modo estudio (solo al abrir «Estudiar»)
//   public/datos/callejero-mapa.<huella>.json     geometría de vías, puntos y polígonos (solo al abrir el mapa 3D)
//   src/data/callejero-resumen.json               cifras, nombres de los ficheros y ejemplos (pequeño: va en el paquete)
//   src/data/callejero-anexo.json                 lista del Anexo III, malla y puntos para la página /callejero (solo servidor)
// Borra las versiones anteriores de los tres ficheros de public/datos. Añadir preguntas (p. ej. trayectos nuevos)
// es volver a ejecutarlo con el banco nuevo: los ids son estables y el progreso de cada usuario se conserva.
import { readFileSync, writeFileSync, readdirSync, unlinkSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const [bancoRuta, fase1, invest] = process.argv.slice(2);
if (!bancoRuta || !fase1 || !invest) {
  console.error("Uso: node scripts/generar-callejero.mjs <banco.json> <carpeta fase 1> <carpeta investigación>");
  process.exit(1);
}
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (r) => JSON.parse(readFileSync(r, "utf8"));
const csv = (r) => {
  const [cab, ...filas] = readFileSync(r, "utf8").trim().split(/\r?\n/);
  const k = cab.split(";");
  return filas.map((f) => Object.fromEntries(f.split(";").map((v, i) => [k[i], v])));
};

const banco = leer(bancoRuta);
const { vias } = leer(join(fase1, "vias.json"));
const rel = leer(join(fase1, "relaciones.json"));
const { puntos } = leer(join(fase1, "puntos.json"));
const { poligonos } = leer(join(fase1, "poligonos.json"));
const dudosos = leer(join(fase1, "casos_dudosos.json")).casos;
const anexoVias = csv(join(invest, "anexo3-vigente-vias.csv"));
const anexoPol = csv(join(invest, "anexo3-vigente-poligonos.csv"));
const mallaCsv = csv(join(invest, "malla-basica.csv"));

const TIPOS = ["ubicacion", "disposicion", "trayecto"];
const PREFIJO = { ubicacion: ["CJ-UBI-"], disposicion: ["CJ-DIS-"], trayecto: ["CJ-TRA-", "CJ-TRY2-"] }; // CJ-TRY2: 2.ª tanda de trayectos

/* ---------------- 1. banco ---------------- */
const capas = {};
const preguntas = banco.preguntas.map((q) => {
  if (!TIPOS.includes(q.tipo)) throw new Error(`${q.id}: tipo desconocido ${q.tipo}`);
  if (!(PREFIJO[q.tipo] || []).some((p) => q.id.startsWith(p))) throw new Error(`${q.id}: el id no corresponde al tipo ${q.tipo}`);
  if (q.id.length > 40) throw new Error(`${q.id}: id de más de 40 caracteres (no cabe en progreso_callejero)`);
  if (!Array.isArray(q.opciones) || q.opciones.length !== 3) throw new Error(`${q.id}: no tiene 3 opciones`);
  if (![0, 1, 2].includes(q.correcta)) throw new Error(`${q.id}: correcta fuera de rango`);
  for (const c of q.origen.capas) capas[c.id] ||= { capa: c.capa, fecha: c.fecha };
  const en = [...(q.entidades?.puntos || []), ...(q.entidades?.poligonos || []), ...(q.entidades?.vias || [])];
  const out = { id: q.id, t: q.tipo, s: q.subtipo, p: q.pregunta, o: q.opciones, c: q.correcta, e: q.explicacion, f: q.origen.capas.map((c) => c.id), en };
  if (q.replica_2025) out.x = q.replica_2025;   // pregunta del examen de 2025 (número)
  return out;
});
const ids = new Set();
for (const q of preguntas) { if (ids.has(q.id)) throw new Error(`id repetido ${q.id}`); ids.add(q.id); }

/* ---------------- 2. estudio (solo datos «sin duda») ---------------- */
const porId = Object.fromEntries(vias.map((v) => [v.id, v]));
const porNombre = new Map(vias.map((v) => [v.nombre_con_tipo, v.id]));
const par = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const contactoDudoso = new Set(dudosos.relacion_contacto_dudoso.map((x) => par(x.a, x.b)));
const paralelaDudosa = new Set(dudosos.paralela_dudosa.map((x) => par(x.a, x.b)));
const cruceSinConfirmar = new Set();
for (const c of dudosos.cortes_sin_confirmar) {
  const vs = c.vias.map((n) => porNombre.get(n)).filter(Boolean);
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) cruceSinConfirmar.add(par(vs[i], vs[j]));
}
for (const n of dudosos.nodos_distinto_nivel_posible) {
  const nombres = [...n.vias, ...String(n.motivo || "").replace(/^.*?en: /, "").split(/,\s*/)];
  const vs = [...new Set(vias.filter((v) => nombres.some((x) => x.toUpperCase() === v.nombre_con_tipo.toUpperCase() || x.toUpperCase() === v.nombre_publico)).map((v) => v.id))];
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) cruceSinConfirmar.add(par(vs[i], vs[j]));
}
const sentidoDudoso = new Set([...dudosos.sentido_contrario_osm.map((x) => x.via), ...dudosos.sentido_unico_municipal_doble_osm.map((x) => x.via)]);
const extremoNoCoherente = new Set(dudosos.entrada_salida_oficial_no_coherente.map((x) => `${x.via}|${x.campo}`));
const homonimasBarrio = new Map(dudosos.anexo_homonimas_por_barrio.map((x) => [Number(x.n_anexo), x]));
const tipoDistinto = new Map(dudosos.anexo_tipo_distinto_o_ambiguo.map((x) => [Number(x.n_anexo), x.nota]));
const mismoNombre = new Map(dudosos.mismo_nombre_otro_tipo.map((x) => [x.via, x.otras]));
const polBaja = new Set(dudosos.poligonos_confianza_baja.map((x) => x.poligono));
const puntoAviso = new Map(dudosos.puntos_con_aviso.map((x) => [x.punto, x.avisos]));

// Nombres que el paso a minúsculas o las fuentes escriben mal (se corrigen en todo lo que se publica)
const ERRATAS = [
  [/\bRoca I Junyent\b/g, "Roca i Junyent"],
  [/(?<!\p{L})(?:Ii|Iii|Iv|Vi|Vii|Viii|Ix|Xi|Xii|Xiii|Xiv|Xv|Xvi)(?!\p{L})/gu, (n) => n.toUpperCase()], // «Juan Pablo Ii» → «Juan Pablo II»
];
const corrige = (_k, v) => (typeof v === "string" ? ERRATAS.reduce((t, [re, bien]) => t.replace(re, bien), v) : v);

// «CIUDAD DEL TRANSPORTE» → «Ciudad del Transporte»
const MENORES = new Set(["de", "del", "la", "las", "los", "el", "y", "en"]);
const capital = (s) => String(s || "").toLowerCase().split(" ")
  .map((w, i) => (i > 0 && MENORES.has(w) ? w : w.replace(/^(\p{L})/u, (c) => c.toUpperCase()))).join(" ");
const nombrePol = (s) => capital(s.replace(/^(.*), (EL|LA|LAS|LOS)$/, "$2 $1"));

const nombres = {};
const usa = (id) => { if (porId[id]) nombres[id] = porId[id].nombre_con_tipo; return id; };
const limpio = (a, lista, dudoso) => [...new Set((lista || []).filter((b) => porId[b] && b !== a && !dudoso(par(a, b))))].map(usa);
const sinDudaContacto = (k) => contactoDudoso.has(k);
const sinDudaCruce = (k) => contactoDudoso.has(k) || cruceSinConfirmar.has(k);

const fichasVias = vias.filter((v) => v.en_anexo).map((v) => {
  const r = rel.por_via[v.id] || {};
  const n = v.anexo[0].n;
  let sentido = null;
  if (!sentidoDudoso.has(v.id)) sentido = { toda: "unico", ninguna: "doble", mixta: "mixto" }[v.red?.sentido_unico] || null;
  const extremo = (campo) => {
    const x = v[campo];
    if (!x?.id || !porId[x.id] || extremoNoCoherente.has(`${v.id}|${campo}`) || contactoDudoso.has(par(v.id, x.id))) return null;
    return usa(x.id);
  };
  const avisos = [];
  if (homonimasBarrio.has(n)) avisos.push(`El Anexo III dice solo «${v.anexo[0].tipo} ${v.anexo[0].nombre}» y hay una vía con ese nombre en varios barrios rurales; esta es la de ${capital(v.barrio_rural?.nombre) || "la ciudad"}.`);
  if (tipoDistinto.has(n)) avisos.push(`En el Anexo III figura como «${v.anexo[0].tipo} ${v.anexo[0].nombre}»; en el callejero oficial es ${v.nombre_con_tipo}.`);
  if (mismoNombre.has(v.id)) avisos.push(`No la confundas con: ${mismoNombre.get(v.id).join(", ")}.`);
  if (v.homonimas_mismo_tipo?.length) avisos.push(`Hay otra vía con el mismo nombre en ${v.homonimas_mismo_tipo.length === 1 ? "otro barrio rural" : `${v.homonimas_mismo_tipo.length} barrios rurales`}.`);
  return {
    id: usa(v.id), n, anexo: `${v.anexo[0].tipo} ${v.anexo[0].nombre}`, tipo: v.tipo_texto, barrio: v.barrio_rural ? capital(v.barrio_rural.nombre) : null,
    dist: (v.distritos || []).filter((d) => d.fraccion >= 0.05).map((d) => d.nombre),
    malla: !!v.malla_omu_2024, m97: !!v.tambien_lista_1997, sentido, m: v.longitud_m,
    empieza: extremo("entrada"), acaba: extremo("salida"),
    cruza: limpio(v.id, r.cruza_con, sinDudaCruce),
    desemboca: limpio(v.id, r.desemboca_en, sinDudaContacto),
    reciben: limpio(v.id, r.reciben, sinDudaContacto),
    paralelas: [...new Set((r.paralela_a || []).filter((p) => p.calidad === "clara" && porId[p.via] && !paralelaDudosa.has(par(v.id, p.via))).map((p) => p.via))].map(usa),
    puntos: (v.entorno_de || []).filter((e) => e.punto && e.distancia_m <= 300).sort((a, b) => a.distancia_m - b.distancia_m).map((e) => ({ id: e.punto, m: Math.round(e.distancia_m) })),
    avisos,
  };
});

const CATEGORIA = { parque_bomberos: "Parque de bomberos", junta_distrito: "Junta municipal de distrito", junta_vecinal: "Junta vecinal de barrio rural", hospital: "Hospital", transporte: "Transporte", deporte: "Instalación deportiva", institucional: "Institucional" };
const fichasPuntos = puntos.map((p) => ({
  id: p.id, cat: CATEGORIA[p.categoria] || p.categoria, nom: p.nombre, dir: p.direccion,
  dist: p.distrito?.nombre || null, junta: p.junta ? capital(p.junta) : null,
  via: p.via_direccion?.id && porId[p.via_direccion.id] ? usa(p.via_direccion.id) : null,
  // vías alrededor (a menos de 200 m del punto de la ficha), sin decir cuál es «la más cercana» si la ficha tiene avisos
  cerca: (p.vias_cercanas || []).filter((x) => x.distancia_m <= 200 && porId[x.id]).slice(0, 8).map((x) => ({ id: usa(x.id), m: Math.round(x.distancia_m) })),
  orden: !puntoAviso.has(p.id),
}));
const fichasPol = poligonos.map((p) => ({
  id: p.id, n: p.n_anexo, nom: nombrePol(p.denominacion), confianza: p.confianza,
  ...(polBaja.has(p.id) ? {} : {
    dist: p.distrito?.nombre || null, junta: p.junta ? capital(p.junta) : null,
    accesos: (p.vias_acceso || []).filter((x) => porId[x.id]).map((x) => usa(x.id)),
  }),
}));
const estudio = {
  version: banco.version,
  origen: "Origen de los datos: Ayuntamiento de Zaragoza (2024). Callejero oficial consultado el 19/12/2026; sentidos de la capa municipal actualizada el 22/04/2025.",
  vias: fichasVias, puntos: fichasPuntos, poligonos: fichasPol, nombres,
};

/* ---------------- 3. ficheros de public/datos ---------------- */
const dirDatos = join(RAIZ, "public", "datos");
mkdirSync(dirDatos, { recursive: true });
const escribirConHuella = (base, obj) => {
  const texto = JSON.stringify(obj, corrige);
  const huella = createHash("sha256").update(texto).digest("hex").slice(0, 10);
  const nombre = `${base}.${huella}.json`;
  for (const f of readdirSync(dirDatos)) if (f.startsWith(`${base}.`) && f !== nombre) unlinkSync(join(dirDatos, f));
  writeFileSync(join(dirDatos, nombre), texto);
  return { nombre, bytes: Buffer.byteLength(texto) };
};
const fBanco = escribirConHuella("callejero-banco", { version: banco.version, fuente: banco.fuente, capas, preguntas });
const fEstudio = escribirConHuella("callejero-estudio", estudio);

// Mapa 3D: geometría de las vías que salen en las fichas o en las preguntas, y situación de puntos y polígonos.
// Los polígonos sin ubicación oficial (confianza baja) no se ponen en el mapa.
const geoms = new Map(leer(join(fase1, "vias_geometria.geojson")).features.map((f) => [f.properties.id, f.geometry]));
const r5 = (p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5]; // 5 decimales: 1 m
const enMapa = new Set([...Object.keys(nombres), ...preguntas.flatMap((q) => q.en).filter((id) => porId[id])]);
const mapa = {
  version: banco.version,
  origen: estudio.origen,
  vias: vias.filter((v) => enMapa.has(v.id)).map((v) => {
    const g = geoms.get(v.id);
    if (!g) throw new Error(`${v.id}: sin geometría para el mapa`);
    return { id: v.id, nom: v.nombre_con_tipo, anexo: !!v.en_anexo, malla: !!v.malla_omu_2024, g: (g.type === "LineString" ? [g.coordinates] : g.coordinates).map((l) => l.map(r5)) };
  }),
  puntos: puntos.map((p) => ({ id: p.id, nom: p.nombre, cat: CATEGORIA[p.categoria] || p.categoria, dir: p.direccion, p: r5(p.lonlat) })),
  poligonos: poligonos.filter((p) => !polBaja.has(p.id) && p.lonlat).map((p) => ({ id: p.id, nom: `Polígono ${nombrePol(p.denominacion)}`, p: r5(p.lonlat) })),
};
const fMapa = escribirConHuella("callejero-mapa", mapa);

/* ---------------- 4. resumen (va en el paquete) y anexo (solo la página) ---------------- */
const cuenta = (f) => preguntas.reduce((m, q) => { const k = f(q); m[k] = (m[k] || 0) + 1; return m; }, {});
// Ejemplos fijos para la web (uno por tipo, riesgo bajo o ya revisados); si alguno desaparece del banco, el primero del tipo
const EJEMPLOS = { ubicacion: "CJ-UBI-000615", disposicion: "CJ-DIS-000648", trayecto: "CJ-TRA-000005" };
const original = Object.fromEntries(banco.preguntas.map((q) => [q.id, q]));
const ejemplos = TIPOS.map((t) => {
  const q = original[EJEMPLOS[t]] || banco.preguntas.find((x) => x.tipo === t && x.revision === "ok");
  return { id: q.id, tipo: t, subtipo: q.subtipo, pregunta: q.pregunta, opciones: q.opciones, correcta: q.correcta, explicacion: q.explicacion, capas: q.origen.capas.map((c) => c.id) };
});
const resumen = {
  version: banco.version,
  banco: `/datos/${fBanco.nombre}`,
  estudio: `/datos/${fEstudio.nombre}`,
  mapa: `/datos/${fMapa.nombre}`,
  total: preguntas.length,
  porTipo: cuenta((q) => q.t),
  porSubtipo: cuenta((q) => `${q.t}:${q.s}`),
  anexo: { vias: anexoVias.length, poligonos: anexoPol.length },
  capas,
  ejemplos,
};
writeFileSync(join(RAIZ, "src", "data", "callejero-resumen.json"), JSON.stringify(resumen, corrige, 1) + "\n");

const viasPorN = new Map();
for (const v of vias.filter((x) => x.en_anexo)) { const n = v.anexo[0].n; if (!viasPorN.has(n)) viasPorN.set(n, []); viasPorN.get(n).push(v); }
const anexo = {
  fuente: "Anexo III de las bases específicas, en la redacción de la rectificación publicada en el BOPZ nº 277, de 1 de diciembre de 2026",
  vias: anexoVias.map((a) => {
    const n = Number(a.n), vs = viasPorN.get(n) || [];
    const homon = homonimasBarrio.has(n);
    return {
      n, anexo: `${a.tipo} ${a.nombre}`,
      nombre: homon ? `${capital(a.tipo)} ${capital(a.nombre)}` : vs[0]?.nombre_con_tipo || `${capital(a.tipo)} ${capital(a.nombre)}`,
      barrios: homon ? vs.map((v) => capital(v.barrio_rural?.nombre)).filter(Boolean) : null,
      malla: vs.some((v) => v.malla_omu_2024),
      distrito: vs.length === 1 ? vs[0].distritos?.[0]?.nombre || null : null,
    };
  }),
  poligonos: anexoPol.map((p) => {
    const f = poligonos.find((x) => x.n_anexo === Number(p.n));
    return { n: Number(p.n), nombre: nombrePol(p.denominacion), confirmado: f && !polBaja.has(f.id) ? (f.distrito?.nombre === "Distrito Rural" && f.junta ? `Distrito Rural (${capital(f.junta)})` : f.distrito?.nombre || null) : null };
  }),
  // malla básica de la OMU 2024 (IT-MOV-03) que NO está en el anexo vigente: también entra en el examen
  mallaFueraDelAnexo: [...new Set(mallaCsv.filter((m) => /no está en el anexo/.test(m.equivalente_anexo3_vigente)).map((m) => m["via_malla_basica_IT-MOV-03_2024"]))],
  mallaTotal: new Set(mallaCsv.map((m) => m["via_malla_basica_IT-MOV-03_2024"])).size,
  lista1997: vias.filter((v) => v.en_anexo && v.tambien_lista_1997).map((v) => v.nombre_con_tipo).sort((a, b) => a.localeCompare(b, "es")),
  puntos: puntos.map((p) => ({ cat: CATEGORIA[p.categoria] || p.categoria, nombre: p.nombre, direccion: p.direccion, distrito: p.distrito?.nombre || null })),
};
writeFileSync(join(RAIZ, "src", "data", "callejero-anexo.json"), JSON.stringify(anexo, corrige) + "\n");

const kb = (b) => `${(b / 1024).toFixed(0)} KB`;
console.log(`Banco: ${preguntas.length} preguntas (${Object.entries(resumen.porTipo).map(([k, v]) => `${k} ${v}`).join(", ")}) → public/datos/${fBanco.nombre} (${kb(fBanco.bytes)})`);
console.log(`Estudio: ${fichasVias.length} vías, ${fichasPuntos.length} puntos, ${fichasPol.length} polígonos → public/datos/${fEstudio.nombre} (${kb(fEstudio.bytes)})`);
console.log(`Mapa: ${mapa.vias.length} vías, ${mapa.puntos.length} puntos, ${mapa.poligonos.length} polígonos → public/datos/${fMapa.nombre} (${kb(fMapa.bytes)})`);
console.log(`Anexo para /callejero: ${anexo.vias.length} vías, ${anexo.poligonos.length} polígonos, ${anexo.mallaFueraDelAnexo.length} vías de malla fuera del anexo`);
