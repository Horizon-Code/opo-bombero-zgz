"use client";
// Mapa 3D del callejero: plano con edificios (MapLibre + OpenFreeMap), las vías del Anexo III encima, un
// recorrido a pie de calle y el salto a Google Street View. Se carga solo al abrirlo (ver Callejero.jsx).
import React, { useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { C, FONT_BODY, FONT_DISPLAY, Card, H2, Vacio, Beta, inputStyle, btnStyle } from "./ui";
import { SugerirMapa } from "./Avisos";
import { coincide } from "../lib/callejero";
import { resumen, mapaCallejero } from "../lib/callejeroDatos";
import {
  ESTILO_PLANO, CENTRO, prepararMapa, capaVias, capaPuntos, caja, papeles, lineaPrincipal, puntoEn, miraEn, largo, giro,
  urlStreetView, urlStreetViewIncrustado,
} from "../lib/callejeroMapa";

const CLAVE_GOOGLE = process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY || "";
const VELOCIDADES = [[15, "Despacio"], [30, "Normal"], [60, "Rápido"]]; // metros por segundo
const COLOR = { correcta: C.green, opcion: C.red, enunciado: "#7B3FA0" };
const TEXTO = { correcta: "Respuesta correcta", opcion: "Otras opciones", enunciado: "Lo que nombra la pregunta" };
const VACIA = { type: "FeatureCollection", features: [] };
// Si el plano de fondo no responde, se ven igualmente las calles sobre un fondo liso
const PLANO_VACIO = { version: 8, sources: {}, layers: [{ id: "fondo", type: "background", paint: { "background-color": "#E9ECEE" } }] };

async function pedirPlano() {
  try {
    const r = await fetch(ESTILO_PLANO, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return { estilo: await r.json(), completo: true };
  } catch (e) { console.error("plano de fondo:", e); return { estilo: PLANO_VACIO, completo: false }; }
}

function useDatosMapa() {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(false);
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    let vivo = true;
    setError(false);
    mapaCallejero().then((d) => vivo && setDatos(prepararMapa(d))).catch((e) => { console.error("mapa callejero:", e); if (vivo) setError(true); });
    return () => { vivo = false; };
  }, [intento]);
  return { datos, error, reintentar: () => setIntento((n) => n + 1) };
}

/* ============ el mapa ============ */
// marcas: { [id]: "correcta" | "opcion" | "enunciado" } · foco: id del elemento elegido · fondo: pintar todo el Anexo III
function Mapa({ datos, marcas = null, foco = null, fondo = true, soloMalla = false, onElegir = null, alto = 460 }) {
  const caja0 = useRef(null), mapa = useRef(null), viaje = useRef(null), turno = useRef(0), elegirRef = useRef(onElegir);
  elegirRef.current = onElegir;
  const [listo, setListo] = useState(false);
  const [sinPlano, setSinPlano] = useState(false);
  const [sinWebgl, setSinWebgl] = useState(false);
  const [en3d, setEn3d] = useState(true);
  const [recorriendo, setRecorriendo] = useState(false);
  const [vel, setVel] = useState(30);
  const velRef = useRef(vel); velRef.current = vel;
  const [calle, setCalle] = useState(null); // Street View incrustado: { p, mira }

  const elegido = foco ? datos.porId[foco] : null;
  const visibles = useMemo(() => (marcas ? Object.keys(marcas).map((id) => datos.porId[id]) : elegido ? [elegido] : []), [marcas, elegido, datos]);

  // crear el mapa una sola vez
  useEffect(() => {
    let vivo = true, m = null;
    pedirPlano().then(({ estilo, completo }) => {
      if (!vivo || !caja0.current) return;
      setSinPlano(!completo);
      try {
        m = new maplibregl.Map({
          container: caja0.current, style: estilo, center: CENTRO, zoom: 13.5, pitch: 50, maxPitch: 75, minZoom: 9,
          maxBounds: [[-1.35, 41.4], [-0.55, 41.95]], attributionControl: false, cooperativeGestures: true,
          locale: {
            "NavigationControl.ZoomIn": "Acercar", "NavigationControl.ZoomOut": "Alejar", "NavigationControl.ResetBearing": "Arrastra para girar; pulsa para volver al norte",
            "FullscreenControl.Enter": "Pantalla completa", "FullscreenControl.Exit": "Salir de pantalla completa", "AttributionControl.ToggleAttribution": "Ver el origen del mapa",
            "CooperativeGesturesHandler.WindowsHelpText": "Usa Ctrl + rueda para acercar el mapa", "CooperativeGesturesHandler.MacHelpText": "Usa ⌘ + rueda para acercar el mapa", "CooperativeGesturesHandler.MobileHelpText": "Mueve el mapa con dos dedos",
          },
        });
      } catch (e) { console.error("mapa:", e); setSinWebgl(true); return; }
      mapa.current = m;
      m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
      m.addControl(new maplibregl.FullscreenControl({ container: caja0.current.parentElement }), "top-right");
      m.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: "Callejero: Ayuntamiento de Zaragoza (2024)" }));
      m.on("load", () => { if (vivo) { ponerCapas(m, datos, completo); setListo(true); } });
      m.on("click", (e) => {
        if (!elegirRef.current) return;
        const r = 6, zona = [[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]];
        const f = m.queryRenderedFeatures(zona, { layers: ["cj-puntos", "cj-marcas", "cj-vias"].filter((c) => m.getLayer(c)) })[0];
        if (f) elegirRef.current(f.properties.id);
      });
      m.on("dragstart", () => { if (viaje.current != null) parar(); }); // si mueves tú el mapa, el recorrido se para
      for (const c of ["cj-puntos", "cj-vias"]) {
        m.on("mouseenter", c, () => { if (elegirRef.current) m.getCanvas().style.cursor = "pointer"; });
        m.on("mouseleave", c, () => { m.getCanvas().style.cursor = ""; });
      }
    });
    return () => { vivo = false; cancelAnimationFrame(viaje.current); m?.remove(); mapa.current = null; };
  }, [datos]);

  // qué vías del Anexo III se ven de fondo
  useEffect(() => {
    if (!listo) return;
    const m = mapa.current;
    m.setLayoutProperty("cj-vias", "visibility", fondo ? "visible" : "none");
    m.setFilter("cj-vias", soloMalla ? ["get", "malla"] : ["any", ["get", "anexo"], ["get", "malla"]]);
  }, [listo, fondo, soloMalla]);

  // lo destacado, y la cámara hacia ello
  useEffect(() => {
    if (!listo) return;
    parar();
    setCalle(null);
    const m = mapa.current;
    const color = (x) => (marcas ? COLOR[marcas[x.id]] : C.red);
    const lineas = capaVias(visibles.filter((x) => x.g)), puntos = visibles.filter((x) => x.p);
    lineas.features.forEach((f) => { f.properties.color = color(f.properties); });
    m.getSource("cj-marcas").setData(lineas);
    m.getSource("cj-lugares").setData({ type: "FeatureCollection", features: puntos.map((x) => ({ type: "Feature", properties: { id: x.id, nom: x.nom, color: color(x) }, geometry: { type: "Point", coordinates: x.p } })) });
    const b = caja(visibles);
    if (b) m.fitBounds(b, { padding: 60, maxZoom: 16.8, pitch: en3d ? 50 : 0, bearing: 0, duration: 1200 });
  }, [listo, visibles]); // eslint-disable-line react-hooks/exhaustive-deps

  function parar() {
    turno.current++; // anula el recorrido que aún no ha arrancado (la cámara está bajando)
    cancelAnimationFrame(viaje.current);
    if (viaje.current == null) mapa.current?.stop();
    viaje.current = null;
    setRecorriendo(false);
  }

  // La cámara baja a la calle y la sigue de punta a punta
  function recorrer(v) {
    parar();
    setCalle(null);
    const m = mapa.current, linea = lineaPrincipal(v.g), total = largo(linea);
    const mio = turno.current;
    let hecho = 0, antes = null, mira = miraEn(linea, 0, total);
    setRecorriendo(true); setEn3d(true);
    m.flyTo({ center: linea[0], zoom: 18, pitch: 70, bearing: mira, duration: 2000 });
    const paso = (t) => {
      if (mapa.current !== m || turno.current !== mio) return;
      if (antes != null) {
        const dt = Math.min(0.1, (t - antes) / 1000);
        hecho += velRef.current * dt;
        mira += giro(mira, miraEn(linea, hecho, total)) * Math.min(1, dt * 2.5); // gira poco a poco en las curvas
        m.jumpTo({ center: puntoEn(linea, hecho), zoom: 18, pitch: 70, bearing: mira });
      }
      antes = t;
      if (hecho >= total) { parar(); return; }
      viaje.current = requestAnimationFrame(paso);
    };
    m.once("moveend", () => { if (turno.current === mio) viaje.current = requestAnimationFrame(paso); });
  }

  function alternar3d() {
    const n = !en3d;
    parar(); setEn3d(n);
    mapa.current?.easeTo({ pitch: n ? 55 : 0, bearing: n ? mapa.current.getBearing() : 0, duration: 600 });
  }

  // Street View se abre donde estás mirando; si hay una calle elegida y no se ve en el centro, en su mitad
  function sitio() {
    const m = mapa.current, c = m.getCenter(), aqui = [c.lng, c.lat];
    if (elegido?.g && !recorriendo && m.getZoom() < 17.5) {
      const l = lineaPrincipal(elegido.g), t = largo(l);
      return { p: puntoEn(l, t / 2), mira: miraEn(l, t / 2, t) };
    }
    if (elegido?.p) return { p: elegido.p, mira: 0 };
    return { p: aqui, mira: m.getBearing() };
  }
  function pieDeCalle() {
    const s = sitio();
    parar();
    if (CLAVE_GOOGLE) setCalle(s);
    else window.open(urlStreetView(s.p, s.mira), "_blank", "noopener,noreferrer");
  }

  const boton = { ...btnStyle(C.ink, "#fff"), fontSize: 13, padding: "7px 12px" };
  if (sinWebgl) return <p role="alert" style={{ fontSize: 14, color: C.red, margin: 0 }}>Tu navegador no puede dibujar mapas en 3D. Prueba con otro navegador o activa la aceleración por hardware.</p>;
  return (
    <div>
      <div style={{ position: "relative", height: alto, background: "#E9ECEE", border: `1px solid ${C.line}`, borderRadius: 6, overflow: "hidden" }}>
        <div ref={caja0} style={{ position: "absolute", inset: 0 }} role="region" aria-label="Mapa 3D del callejero de Zaragoza" />
        {!listo && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: C.inkSoft, fontSize: 14 }}>Cargando el mapa…</div>}
        {elegido && !calle && (
          <div style={{ position: "absolute", left: 10, top: 10, maxWidth: "calc(100% - 70px)", background: C.ink, color: "#fff", padding: "5px 10px", borderRadius: 4, fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17 }}>{elegido.nom}</div>
        )}
        {calle && (
          <div style={{ position: "absolute", inset: 0, background: "#000", zIndex: 3 }}>
            <iframe title="Google Street View" src={urlStreetViewIncrustado(calle.p, calle.mira, CLAVE_GOOGLE)} style={{ border: 0, width: "100%", height: "100%" }} allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
            <button onClick={() => setCalle(null)} style={{ ...boton, position: "absolute", left: 10, bottom: 28 }}>← Volver al mapa</button>
          </div>
        )}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 8 }}>
        {elegido?.g && (recorriendo
          ? <button onClick={parar} style={{ ...boton, background: C.red }}>■ Parar</button>
          : <button onClick={() => recorrer(elegido)} disabled={!listo} style={{ ...boton, background: C.red }}>▶ Recorrer la calle</button>)}
        {recorriendo && (
          <select value={vel} onChange={(e) => setVel(+e.target.value)} style={{ ...inputStyle, padding: "5px 8px" }} aria-label="Velocidad del recorrido">
            {VELOCIDADES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        )}
        <button onClick={pieDeCalle} disabled={!listo} style={boton}>Ver fotos a pie de calle{CLAVE_GOOGLE ? "" : " ↗"}</button>
        <button onClick={alternar3d} disabled={!listo} aria-pressed={en3d} style={{ ...boton, background: "transparent", color: C.ink, border: `1px solid ${C.ink}` }}>{en3d ? "Ver en plano" : "Ver en 3D"}</button>
      </div>
      {marcas && (
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 13, marginTop: 8 }}>
          {["correcta", "opcion", "enunciado"].filter((k) => Object.values(marcas).includes(k)).map((k) => (
            <span key={k}><span style={{ display: "inline-block", width: 16, height: 5, borderRadius: 2, background: COLOR[k], verticalAlign: "middle", marginRight: 5 }} />
              {TEXTO[k]}: {Object.keys(marcas).filter((id) => marcas[id] === k).map((id, i) => (
                <React.Fragment key={id}>{i > 0 && ", "}<button onClick={() => onElegir?.(id)} aria-pressed={foco === id} style={{ background: "none", border: "none", padding: 0, font: "inherit", fontWeight: 700, color: C.ink, textDecoration: "underline", textUnderlineOffset: 2, textAlign: "left" }}>{datos.porId[id].nom}</button></React.Fragment>
              ))}</span>
          ))}
          {!elegido && <span style={{ color: C.inkSoft }}>Pulsa el nombre de una calle para recorrerla.</span>}
        </div>
      )}
      {sinPlano && <p role="status" style={{ fontSize: 13, color: "#7A5200", margin: "8px 0 0" }}>El plano de fondo no responde ahora mismo. Ves las calles sin edificios; vuelve a abrir el mapa en unos minutos.</p>}
    </div>
  );
}

function ponerCapas(m, datos, conTexto) {
  // los rótulos necesitan las letras del plano de fondo: sin él, solo líneas y puntos
  const capas = m.getStyle().layers;
  for (const l of capas) if (/^poi_r\d/.test(l.id)) m.setLayoutProperty(l.id, "visibility", "none"); // tiendas y bares: solo estorban
  const fuentes = capas.map((l) => l.type === "symbol" && l.layout?.["text-font"]).filter(Boolean);
  const fuente = fuentes.find((f) => /Regular/.test(f[0])) || fuentes[0];
  const antes = capas.find((l) => l.type === "fill-extrusion")?.id || capas.find((l) => l.type === "symbol")?.id; // las calles, por debajo de los edificios
  const ancho = (k) => ["interpolate", ["exponential", 1.5], ["zoom"], 11, 1.2 * k, 15, 4 * k, 19, 22 * k];
  const redondo = { "line-cap": "round", "line-join": "round" };
  m.addSource("cj-vias", { type: "geojson", data: capaVias(datos.vias.filter((v) => v.anexo || v.malla)) });
  m.addSource("cj-marcas", { type: "geojson", data: VACIA });
  m.addSource("cj-puntos", { type: "geojson", data: capaPuntos(datos) });
  m.addSource("cj-lugares", { type: "geojson", data: VACIA });
  m.addLayer({ id: "cj-vias", type: "line", source: "cj-vias", layout: redondo, paint: { "line-color": ["case", ["get", "malla"], C.yellow, C.steel], "line-width": ancho(0.7), "line-opacity": 0.75 } }, antes);
  m.addLayer({ id: "cj-marcas-borde", type: "line", source: "cj-marcas", layout: redondo, paint: { "line-color": "#fff", "line-width": ancho(1.7) } }, antes);
  m.addLayer({ id: "cj-marcas", type: "line", source: "cj-marcas", layout: redondo, paint: { "line-color": ["get", "color"], "line-width": ancho(1.1) } }, antes);
  m.addLayer({ id: "cj-puntos", type: "circle", source: "cj-puntos", paint: { "circle-radius": ["case", ["boolean", ["get", "parque"], false], 8, 5], "circle-color": ["case", ["boolean", ["get", "parque"], false], C.red, C.ink], "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
  m.addLayer({ id: "cj-lugares", type: "circle", source: "cj-lugares", paint: { "circle-radius": 11, "circle-color": ["get", "color"], "circle-stroke-color": "#fff", "circle-stroke-width": 3 } });
  if (!conTexto || !fuente) return;
  const halo = { "text-halo-color": "#fff", "text-halo-width": 2 };
  m.addLayer({ id: "cj-puntos-nombre", type: "symbol", source: "cj-puntos", minzoom: 13.5, layout: { "text-field": ["get", "nom"], "text-font": fuente, "text-size": 12, "text-offset": [0, 1.1], "text-anchor": "top", "text-max-width": 9 }, paint: { "text-color": C.ink, ...halo } });
  m.addLayer({ id: "cj-marcas-nombre", type: "symbol", source: "cj-marcas", layout: { "symbol-placement": "line", "symbol-spacing": 350, "text-field": ["get", "nom"], "text-font": fuente, "text-size": 15 }, paint: { "text-color": ["get", "color"], ...halo } });
}

/* ============ explorar ============ */
export function ExplorarMapa({ inicial = null, onFicha, senalar }) {
  const { datos, error, reintentar } = useDatosMapa();
  const [foco, setFoco] = useState(inicial);
  const [buscar, setBuscar] = useState("");
  const [soloMalla, setSoloMalla] = useState(false);
  const lista = useMemo(() => {
    if (!datos || !buscar.trim()) return [];
    return [...datos.puntos, ...datos.poligonos, ...datos.vias.filter((v) => v.anexo || v.malla)]
      .filter((x) => coincide(`${x.nom} ${x.dir || ""}`, buscar)).slice(0, 30);
  }, [datos, buscar]);
  const x = datos && foco ? datos.porId[foco] : null;

  return (
    <Card>
      <H2>Callejero en 3D <Beta /></H2>
      <p style={{ fontSize: 14, margin: "0 0 10px", color: C.inkSoft }}>
        Busca una vía, un parque o un polígono, o pulsa sobre el mapa. «Recorrer la calle» te lleva por ella de punta a punta entre los edificios, y «Ver fotos a pie de calle» abre Google Street View en ese sitio.
      </p>
      {error ? <><p style={{ color: C.red, margin: "0 0 8px" }}>No se pudo cargar el mapa.</p><button onClick={reintentar} style={btnStyle()}>Reintentar</button></>
        : !datos ? <p style={{ margin: 0, color: C.inkSoft }}>Cargando las calles…</p> : (
          <>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10, position: "relative" }}>
              <div style={{ flex: "1 1 220px", position: "relative" }}>
                <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar una calle, un parque, un hospital…" aria-label="Buscar en el mapa" style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} />
                {buscar.trim() && (
                  <div style={{ position: "absolute", zIndex: 5, left: 0, right: 0, top: "100%", maxHeight: 260, overflow: "auto", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 4, boxShadow: "0 6px 18px rgba(0,0,0,.15)" }}>
                    {lista.length === 0 ? <div style={{ padding: 10 }}><Vacio texto="Nada coincide con la búsqueda." /></div> : lista.map((v) => (
                      <button key={v.id} onClick={() => { setFoco(v.id); setBuscar(""); }}
                        style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 10px", border: "none", borderBottom: `1px solid ${C.line}`, background: "#fff", fontFamily: FONT_BODY, fontSize: 14, color: C.ink, cursor: "pointer" }}>{v.nom}</button>
                    ))}
                  </div>
                )}
              </div>
              <label style={{ fontSize: 14, display: "flex", gap: 6, alignItems: "center" }}>
                <input type="checkbox" checked={soloMalla} onChange={(e) => setSoloMalla(e.target.checked)} /> Solo malla básica
              </label>
            </div>
            <Mapa datos={datos} foco={foco} soloMalla={soloMalla} onElegir={setFoco} alto="min(68vh, 560px)" />
            {x && (x.tipo !== "via" || x.anexo) && <button onClick={() => onFicha(x.tipo, x.id)} style={{ ...btnStyle("transparent", C.steel), border: `1px solid ${C.steel}`, fontSize: 13, padding: "6px 12px", marginTop: 10 }}>Ver la ficha de {x.nom}</button>}
            <SugerirMapa user={senalar.user} onAviso={senalar.onAviso} lugar={x} />
            <p style={{ fontSize: 12, color: C.inkSoft, margin: "10px 0 0" }}>
              En amarillo, la malla básica; en azul, el resto del Anexo III; en rojo, los parques de bomberos. Las calles destacadas son las del callejero oficial. El plano y los edificios de fondo son de OpenStreetMap y las fotos, de Google: sirven para orientarte, pero pueden no estar al día. {resumen.anexo.poligonos - datos.poligonos.length} polígonos no salen porque no tienen una ubicación oficial publicada.
            </p>
          </>
        )}
    </Card>
  );
}

/* ============ junto a una pregunta ya corregida ============ */
export function MapaPregunta({ q, senalar }) {
  const { datos, error, reintentar } = useDatosMapa();
  const marcas = useMemo(() => (datos ? papeles(q, datos) : null), [datos, q]);
  const [foco, setFoco] = useState(null);
  if (error) return <p style={{ fontSize: 14, color: C.red }}>No se pudo cargar el mapa. <button onClick={reintentar} style={{ ...btnStyle(), fontSize: 13, padding: "4px 10px" }}>Reintentar</button></p>;
  if (!marcas) return <p style={{ fontSize: 14, color: C.inkSoft }}>Cargando el mapa…</p>;
  if (!Object.keys(marcas).length) return <p style={{ fontSize: 14, color: C.inkSoft }}>Esta pregunta no tiene ninguna calle ni punto que situar en el mapa.</p>;
  const elegido = foco && marcas[foco] ? foco : null;
  return (
    <>
      <Mapa datos={datos} marcas={marcas} foco={elegido} fondo={false} onElegir={(id) => marcas[id] && setFoco(id)} alto={380} />
      <SugerirMapa user={senalar.user} onAviso={senalar.onAviso} lugar={elegido ? datos.porId[elegido] : null} preguntaId={q.id} />
    </>
  );
}
