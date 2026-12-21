// Mapa 3D del callejero: funciones puras (sin React ni MapLibre) para poder probarlas con `npm test`.
// Coordenadas siempre [longitud, latitud], como en GeoJSON.

// Plano de fondo con edificios en 3D: OpenFreeMap (datos de OpenStreetMap), gratis, sin clave ni registro
export const ESTILO_PLANO = "https://tiles.openfreemap.org/styles/liberty";
export const CENTRO = [-0.8807, 41.6532];

const RAD = Math.PI / 180;
export function metros(a, b) {
  const x = (b[0] - a[0]) * Math.cos(((a[1] + b[1]) / 2) * RAD), y = b[1] - a[1];
  return Math.hypot(x, y) * 111195;
}
export function rumbo(a, b) { // grados desde el norte, en el sentido del reloj
  const x = (b[0] - a[0]) * Math.cos(((a[1] + b[1]) / 2) * RAD), y = b[1] - a[1];
  return (Math.atan2(x, y) / RAD + 360) % 360;
}
export const giro = (de, a) => ((a - de + 540) % 360) - 180; // −180…180: lo que hay que girar para pasar de un rumbo a otro

/* ---------------- recorrer una calle ---------------- */
const longitud = (l) => l.reduce((s, p, i) => (i ? s + metros(l[i - 1], p) : 0), 0);
// Una vía viene en trozos sueltos (cruces, calzadas separadas). Se encadenan los que se tocan sin volver
// atrás y se devuelve la cadena más larga: es la línea que sigue la cámara.
export function lineaPrincipal(partes, hueco = 30) {
  let mejor = [], mejorM = -1;
  for (let i = 0; i < partes.length; i++) {
    const libres = new Set(partes.map((_, k) => k).filter((k) => k !== i));
    let linea = [...partes[i]];
    for (let vuelta = 0; vuelta < 2; vuelta++) { // primero se alarga por el final y luego por el principio
      for (;;) {
        const fin = linea[linea.length - 1], r = rumbo(linea[linea.length - 2] || fin, fin);
        let sig = null;
        for (const k of libres) for (const l of [partes[k], [...partes[k]].reverse()]) {
          const d = metros(fin, l[0]), g = Math.abs(giro(r, rumbo(l[0], l[1])));
          if (d <= hueco && g < 100 && (!sig || d + g / 10 < sig.coste)) sig = { k, l, coste: d + g / 10 };
        }
        if (!sig) break;
        libres.delete(sig.k);
        linea = linea.concat(metros(fin, sig.l[0]) < 0.5 ? sig.l.slice(1) : sig.l);
      }
      linea.reverse();
    }
    const m = longitud(linea);
    if (m > mejorM) { mejor = linea; mejorM = m; }
  }
  return mejor;
}
// Punto a «m» metros del principio de la línea
export function puntoEn(linea, m) {
  let quedan = Math.max(0, m);
  for (let i = 1; i < linea.length; i++) {
    const d = metros(linea[i - 1], linea[i]);
    if (quedan <= d && d > 0) { const t = quedan / d; return [0, 1].map((k) => linea[i - 1][k] + t * (linea[i][k] - linea[i - 1][k])); }
    quedan -= d;
  }
  return linea[linea.length - 1];
}
export const largo = longitud;
// Hacia dónde mira la cámara en ese punto: 60 m por delante (al final, lo que quede)
export function miraEn(linea, m, total = longitud(linea), delante = 60) {
  const hasta = Math.min(total, m + delante);
  return rumbo(puntoEn(linea, Math.max(0, hasta - delante)), puntoEn(linea, hasta));
}

/* ---------------- datos ---------------- */
export function prepararMapa(json) {
  const porId = {};
  for (const v of json.vias) porId[v.id] = { ...v, tipo: "via" };
  for (const p of json.puntos) porId[p.id] = { ...p, tipo: "punto" };
  for (const p of json.poligonos) porId[p.id] = { ...p, tipo: "poligono" };
  return { ...json, porId };
}
const lugar = (x) => ({ type: "Feature", properties: { id: x.id, nom: x.nom }, geometry: { type: "Point", coordinates: x.p } });
export const capaVias = (vias) => ({ type: "FeatureCollection", features: vias.map((v) => ({ type: "Feature", properties: { id: v.id, nom: v.nom, malla: v.malla, anexo: v.anexo }, geometry: { type: "MultiLineString", coordinates: v.g } })) });
export const capaPuntos = (mapa) => ({ type: "FeatureCollection", features: [
  ...mapa.puntos.map((p) => { const f = lugar(p); f.properties.parque = p.cat === "Parque de bomberos"; return f; }),
  ...mapa.poligonos.map(lugar),
] });
export function caja(elementos) { // [[oeste, sur], [este, norte]]
  const ps = elementos.flatMap((x) => (x.g ? x.g.flat() : [x.p]));
  if (!ps.length) return null;
  const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
  return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
}

/* ---------------- una pregunta en el mapa ---------------- */
// Qué se pinta y de qué color: la respuesta correcta, las otras opciones y lo que nombra el enunciado.
// Si un nombre está dentro de otro («Calle San Juan» y «Calle San Juan de la Peña»), vale el largo.
export function papeles(q, mapa) {
  const hay = q.entidades.map((id) => mapa.porId[id]).filter(Boolean);
  const nombrados = (texto) => {
    const si = hay.filter((x) => texto.includes(x.nom.replace(/^Polígono /, "")));
    return si.filter((x) => !si.some((y) => y !== x && y.nom !== x.nom && y.nom.includes(x.nom))).map((x) => x.id);
  };
  const out = Object.fromEntries(hay.map((x) => [x.id, "enunciado"]));
  q.opciones.forEach((op, i) => { if (i !== q.correcta) for (const id of nombrados(op)) out[id] = "opcion"; });
  for (const id of nombrados(q.opciones[q.correcta])) out[id] = "correcta";
  // lo que da la pregunta no es respuesta, salvo que sea justo una opción (Junta de La Cartuja Baja y Polígono Cartuja Baja)
  for (const id of nombrados(q.pregunta)) if (!q.opciones.includes(mapa.porId[id].nom)) out[id] = "enunciado";
  return out;
}

/* ---------------- sugerencias sobre el mapa ---------------- */
// Van a la misma tabla que los avisos de preguntas (reportes_preguntas) con el id «callejero:mapa:…». Cada una
// lleva un id distinto: una persona puede enviar varias y no cuentan para la retirada automática de preguntas.
export const PREFIJO_MAPA = "callejero:mapa:";
export const esSugerenciaMapa = (id) => typeof id === "string" && id.startsWith(PREFIJO_MAPA);
export const MOTIVOS_MAPA = [["otro", "Tengo una sugerencia"], ["errata", "Hay algo mal en el mapa"]];
export function sugerenciaMapa({ motivo, comentario, lugar = null, preguntaId = null }, ahora = Date.now(), rnd = Math.random) {
  const donde = lugar ? lugar.nom : preguntaId ? `pregunta ${preguntaId}` : null;
  return {
    preguntaId: `${PREFIJO_MAPA}${ahora.toString(36)}-${Math.floor(rnd() * 36 ** 4).toString(36).padStart(4, "0")}`,
    motivo, comentario,
    contexto: { pregunta: `Mapa 3D${donde ? ` · ${donde}` : ""}`, etiqueta: "Mapa 3D", lugar: lugar?.id || null, pregunta_id: preguntaId },
  };
}

/* ---------------- Google Street View ---------------- */
const n6 = (n) => n.toFixed(6);
// Enlace normal de Google Maps: gratis y sin clave. Se abre en otra pestaña (o en la app de Google Maps).
export const urlStreetView = ([lon, lat], mira = 0) =>
  `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${n6(lat)},${n6(lon)}&heading=${Math.round(giro(0, mira))}&pitch=0&fov=80`;
// Dentro de la página hace falta una clave de la Maps Embed API (gratuita y sin límite de uso, pero obligatoria)
export const urlStreetViewIncrustado = ([lon, lat], mira, clave) =>
  `https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(clave)}&location=${n6(lat)},${n6(lon)}&heading=${Math.round(giro(0, mira))}&pitch=0&fov=80&language=es`;
