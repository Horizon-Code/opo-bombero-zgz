"use client";
// El plan de hoy y la ventana «Tu semana / Hasta el examen». Diseño: claude/planificador-diseno.md.
import React, { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { C, FONT_DISPLAY, FONT_BODY, Card, H2, inputStyle, btnStyle } from "../ui";
import * as J from "../../lib/juego";
import * as P from "../../lib/planificador";
import { MESES, diaMesCorto, fechaLarga, fmtN, NOMBRE_RUTA } from "./formato";
import { Info, P as Par, B, Que, Check } from "./piezas";

const DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const DIAS_CORTOS = ["L", "M", "X", "J", "V", "S", "D"];
const NOMBRE_FIS = { cuerda: "Cuerda", nat: "Natación", r1500: "1.500 m" };
const COLOR_TAREA = { rebrote: C.red, repaso: C.steel, simulacro: C.ink, callejero: "#7A5200", lectura: C.green, avance: C.green, pulido: C.green, falladas: C.steel };
const fechaDia = (f) => { const [, mm, dd] = String(f).split("-"); return `${DIAS[P.diaDeSemana(f)]} ${+dd} ${MESES[+mm - 1].slice(0, 3)}`; };
const minTxt = (m) => (m >= 59.5 ? `${Math.floor(Math.round(m) / 60)} h${Math.round(m) % 60 ? ` ${Math.round(m) % 60} min` : ""}` : `${m > 0 && m < 1 ? 1 : Math.round(m)} min`);
const enlace = { background: "none", border: "none", padding: "4px 0", color: C.steel, textDecoration: "underline", fontSize: 13, fontFamily: FONT_BODY };
const boton2 = { ...btnStyle("transparent", C.ink), border: `1px solid ${C.line}`, fontSize: 13, padding: "7px 10px" };

export function tituloTarea(t, focos) {
  const tit = t.tema ? `Tema ${t.tema} · ${focos?.[t.tema - 1]?.titulo || ""}` : "";
  return {
    avance: tit, pulido: tit, repaso: tit, rebrote: tit, lectura: `Leer el tema ${t.tema}`,
    callejero: "Callejero", simulacro: "Simulacro de examen", falladas: "Repaso de lo fallado",
  }[t.tipo] || tit;
}
const cuanto = (t) => (t.tipo === "lectura" ? minTxt(t.minutos) : `${fmtN(t.preguntas)} preguntas · ${minTxt(t.minutos)}`);

const InfoPlan = () => (
  <Info titulo="Cómo se hace tu plan">
    <Par>Cada día la app reparte tus minutos de ese día en este orden:</Par>
    <Par><B>1. Rebrotes y repasos que tocan.</B> Para no olvidar lo que ya dominas.</Par>
    <Par><B>2. Simulacro,</B> si toca: uno cada 4 semanas cuando llevas 10 temas dominados, y uno por semana en el tramo final.</Par>
    <Par><B>3. Callejero:</B> un 15 % de tu tiempo (la mitad cuando ya lo tienes al 85 %).</Par>
    <Par><B>4. Avance:</B> el resto, en el siguiente tema de tu ruta, con preguntas que aún no tienes bien.</Par>
    <Par>El plan de hoy se fija la primera vez que abres la app y no cambia mientras trabajas. Lo de los días siguientes es una previsión y se recalcula cada día según lo que hagas.</Par>
    <Par>Los minutos de cada tarea salen de lo que tardas de verdad por pregunta, medido en tus tests.</Par>
  </Info>
);

/* ---------- el plan de hoy ---------- */
export function PlanDia({ j, onTarea, onLeer, onFisicas, onVerRuta, onVerSemana }) {
  const pl = j.pl;
  const [masTiempo, setMasTiempo] = useState(false);
  const [minExtra, setMinExtra] = useState(Math.max(30, Math.round((pl?.minutosHoy || 0) + 30)));
  const [ocupado, setOcupado] = useState(false);
  if (!pl) return null;
  const hacer = async (fn) => { setOcupado(true); try { await fn(); } catch (e) { console.error(e); } setOcupado(false); };
  const tareas = pl.tareasHoy;
  const pct = pl.minutosPlanHoy ? Math.min(100, (100 * pl.minutosHechosHoy) / pl.minutosPlanHoy) : 0;
  const empezar = (t) => {
    const quedan = Math.max(1, Math.ceil((t.preguntas || 0) - (t.hecho || 0)));
    if (t.tipo === "lectura") onLeer(t.tema);
    else if (t.tipo === "simulacro") onTarea({ tipo: "simulacro", simulacro: true });
    else onTarea({ tipo: t.tipo, tema: t.tema, n: quedan });
  };
  const hoyDia = pl.semana[0];
  const examen = j.perfil && j.HOY === j.perfil.fecha_objetivo;

  return (
    <Card>
      <H2>Tu plan de hoy <InfoPlan /></H2>
      <Que>Lo que toca hoy para llegar a tu fecha, en orden. Pulsa «Empezar» en cada tarea: la app lleva la cuenta sola.</Que>
      {j.sinMigracion13 && (
        <p style={{ fontSize: 12, margin: "0 0 10px", padding: "6px 10px", background: "#FFF6DB", border: `1px solid ${C.yellow}`, borderRadius: 5 }}>
          Falta aplicar la migración 13 en Supabase: el plan funciona, pero lo que cambies de tus días no se guarda entre visitas.
        </p>
      )}
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: C.inkSoft, marginBottom: 4, gap: 8, flexWrap: "wrap" }}>
        <span><strong style={{ color: C.ink }}>Hoy: {minTxt(pl.minutosHechosHoy)} de {minTxt(pl.minutosPlanHoy)}</strong></span>
        <span>Tienes {minTxt(hoyDia.minutos)} hoy{j.pl.hoyFila?.minutos != null ? " (cambiado para hoy)" : ""}</span>
      </div>
      <div style={{ height: 10, background: C.bg, borderRadius: 5, overflow: "hidden", border: `1px solid ${C.line}`, marginBottom: 10 }} aria-hidden="true">
        <div style={{ width: `${pct}%`, height: "100%", background: pl.hoyTerminado ? C.green : C.steel, transition: "width .6s" }} />
      </div>

      {pl.hoyTerminado && (
        <div style={{ padding: "10px 12px", background: "#E6F2EB", border: `1px solid ${C.green}`, borderRadius: 6, marginBottom: 10, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ color: C.green, width: 22, height: 22 }}><Check style={{ width: 22, height: 22 }} /></span>
          <span style={{ flex: 1, minWidth: 180 }}><strong>Hoy has terminado.</strong> Lo siguiente es mañana.</span>
          {pl.proy.sim.dias[1]?.tareas.length > 0 && (
            <button type="button" id="jg-adelantar" disabled={ocupado} onClick={() => hacer(j.adelantarManana)} style={boton2}>Adelantar lo de mañana</button>
          )}
        </div>
      )}

      {tareas.length === 0 ? (
        <p style={{ fontSize: 14, color: C.inkSoft, margin: "4px 0 10px" }}>
          {examen ? "Hoy es tu fecha. Mucha suerte." : hoyDia.minutos === 0 ? "Hoy no tienes tiempo puesto: descansa. Si al final puedes, dale a «Hoy tengo más tiempo»." : "Hoy no hay nada pendiente."}
        </p>
      ) : (
        <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 6 }}>
          {tareas.map((t, i) => (
            <li key={`${t.tipo}-${t.tema}-${i}`} style={{ display: "flex", gap: 10, alignItems: "center", borderTop: i ? `1px solid ${C.line}` : "none", paddingTop: i ? 8 : 0, opacity: t.completa ? 0.6 : 1 }}>
              <span aria-hidden="true" style={{ width: 6, alignSelf: "stretch", borderRadius: 3, background: COLOR_TAREA[t.tipo] || C.inkSoft, flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: COLOR_TAREA[t.tipo] || C.inkSoft, fontWeight: 600 }}>
                  {P.NOMBRE_TAREA[t.tipo]}{t.extra ? " · adelantado de mañana" : ""}
                </span>
                <span style={{ display: "block", fontWeight: 600, fontSize: 14, lineHeight: 1.25 }}>{tituloTarea(t, j.focos)}</span>
                <span style={{ display: "block", fontSize: 13, color: C.inkSoft }}>{t.motivo}</span>
                <span style={{ display: "block", fontSize: 12, color: C.ink, marginTop: 2 }}>
                  {t.tipo === "lectura" ? `${minTxt(t.hecho)} de ${minTxt(t.minutos)}` : t.tipo === "simulacro" ? (t.completa ? "Hecho" : "100 preguntas · 75 minutos") : `${fmtN(t.hecho)} de ${fmtN(t.preguntas)} preguntas · unos ${minTxt(t.minutos)}`}
                </span>
              </span>
              {t.completa
                ? <span style={{ color: C.green, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 600, flexShrink: 0 }}><Check style={{ width: 16, height: 16 }} />Hecha</span>
                : <button type="button" className="jg-empezar" onClick={() => empezar(t)} style={{ ...btnStyle(i === tareas.findIndex((x) => !x.completa) ? C.red : C.ink, "#fff"), fontSize: 14, padding: "8px 14px", flexShrink: 0 }}>{t.hecho > 0 ? "Seguir" : t.tipo === "lectura" ? "Leer" : "Empezar"}</button>}
            </li>
          ))}
        </ol>
      )}

      {j.cuerpo?.hoy?.length > 0 && (
        <div style={{ display: "flex", gap: 10, alignItems: "center", borderTop: `1px solid ${C.line}`, marginTop: 8, paddingTop: 8, flexWrap: "wrap" }}>
          <span aria-hidden="true" style={{ width: 6, alignSelf: "stretch", borderRadius: 3, background: C.yellow }} />
          <span style={{ flex: 1, fontSize: 14 }}><strong>Entreno de hoy:</strong> {j.cuerpo.hoy.map((s) => `${NOMBRE_FIS[s.prueba] || s.prueba} ${s.tipo === "T" ? "(test)" : s.tipo}`).join(" · ")}</span>
          <button type="button" onClick={onFisicas} style={boton2}>Ver</button>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
        <button type="button" id="jg-ver-semana" onClick={onVerSemana} style={{ ...btnStyle(C.ink, C.yellow), fontSize: 14 }}>Ver mi semana</button>
        <button type="button" onClick={() => setMasTiempo((x) => !x)} style={boton2}>Hoy tengo más tiempo</button>
        {hoyDia.minutos > 0
          ? <button type="button" id="jg-no-puedo" disabled={ocupado} onClick={() => hacer(() => j.minutosDeDia(j.HOY, 0))} style={boton2}>Hoy no puedo</button>
          : <button type="button" disabled={ocupado} onClick={() => hacer(() => j.minutosDeDia(j.HOY, null))} style={boton2}>Hoy sí puedo</button>}
        <button type="button" onClick={onVerRuta} style={boton2}>Mi ruta</button>
        <button type="button" disabled={ocupado} onClick={() => hacer(j.rehacerHoy)} style={enlace}>Rehacer el plan de hoy</button>
      </div>
      {masTiempo && (
        <form onSubmit={(e) => { e.preventDefault(); hacer(() => j.minutosDeDia(j.HOY, Number(minExtra))); setMasTiempo(false); }}
          style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, flexWrap: "wrap" }}>
          <label htmlFor="jg-min-hoy" style={{ fontSize: 13 }}>¿Cuántos minutos tienes hoy en total?</label>
          <input id="jg-min-hoy" type="number" min="0" max="960" step="5" value={minExtra} onChange={(e) => setMinExtra(e.target.value)} style={{ ...inputStyle, width: 90 }} />
          <button type="submit" style={{ ...btnStyle(), fontSize: 13, padding: "7px 12px" }}>Rehacer el plan</button>
        </form>
      )}
    </Card>
  );
}

/* ---------- la ventana: tu semana y hasta el examen ---------- */
export function SemanaModal({ j, onCerrar }) {
  const [pestana, setPestana] = useState("semana");
  useEffect(() => {
    const tecla = (e) => { if (e.key === "Escape") onCerrar(); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCerrar]);
  const tab = (id, t) => (
    <button type="button" role="tab" aria-selected={pestana === id} id={`jg-tab-${id}`} onClick={() => setPestana(id)}
      style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 16, letterSpacing: 1, textTransform: "uppercase", padding: "8px 14px", border: `2px solid ${C.ink}`, background: pestana === id ? C.ink : "transparent", color: pestana === id ? C.yellow : C.ink, borderRadius: 4 }}>{t}</button>
  );
  return (
    <div onClick={onCerrar} style={{ position: "fixed", inset: 0, background: "rgba(22,25,29,.55)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 10 }}>
      <div role="dialog" aria-modal="true" aria-label="Tu semana" onClick={(e) => e.stopPropagation()}
        style={{ background: C.panel, color: C.ink, borderRadius: 8, borderTop: `6px solid ${C.yellow}`, width: "min(720px, 100%)", maxHeight: "94vh", display: "flex", flexDirection: "column", fontFamily: FONT_BODY, fontSize: 14, boxShadow: "0 12px 40px rgba(0,0,0,.35)" }}>
        <div style={{ padding: "14px 16px 10px", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", borderBottom: `1px solid ${C.line}` }}>
          <div role="tablist" style={{ display: "flex", gap: 6, flex: 1, flexWrap: "wrap" }}>{tab("semana", "Tu semana")}{tab("examen", "Hasta el examen")}</div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" style={{ minWidth: 40, minHeight: 40, background: "transparent", border: `1px solid ${C.line}`, borderRadius: 6, color: C.inkSoft }}>✕</button>
        </div>
        <div style={{ overflowY: "auto", padding: "12px 16px 16px" }}>
          {pestana === "semana" ? <TuSemana j={j} /> : <HastaExamen j={j} />}
        </div>
      </div>
    </div>
  );
}

function TuSemana({ j }) {
  const pl = j.pl;
  const [desde, setDesde] = useState(j.HOY);
  const [hasta, setHasta] = useState(J.sumarDias(j.HOY, 6));
  const [msg, setMsg] = useState("");
  const reparto = { repaso: 0, avance: 0, callejero: 0, simulacro: 0, otros: 0 };
  for (const d of pl.semana) for (const t of d.tareas) {
    const k = t.tipo === "rebrote" || t.tipo === "repaso" ? "repaso" : t.tipo === "avance" || t.tipo === "lectura" ? "avance" : t.tipo === "callejero" || t.tipo === "simulacro" ? t.tipo : "otros";
    reparto[k] += t.minutos;
  }
  const filas = Object.fromEntries((pl.hoyFila ? [pl.hoyFila] : []).map((x) => [x.fecha, x]));
  const cambiado = (f) => pl.ctx.dias?.[f] != null || (f === j.HOY && filas[f]?.minutos != null);
  return (
    <div style={{ display: "grid", gap: 10, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <Que>Lo que te espera los próximos 7 días, empezando por hoy. Puedes cambiar los minutos de cualquier día: el plan se reparte solo.</Que>
      {pl.semana.map((dia) => (
        <DiaSemana key={dia.fecha} j={j} dia={dia} cambiado={cambiado(dia.fecha)} />
      ))}
      <div style={{ fontSize: 13, color: C.inkSoft, borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>
        <strong style={{ color: C.ink }}>Esta semana:</strong> repaso {minTxt(reparto.repaso)} · avance {minTxt(reparto.avance)} · callejero {minTxt(reparto.callejero)}
        {reparto.simulacro ? ` · simulacro ${minTxt(reparto.simulacro)}` : ""}{reparto.otros ? ` · otros ${minTxt(reparto.otros)}` : ""}.
        <br />Lo previsto se recalcula cada día según lo que hagas.
      </div>
      <form onSubmit={async (e) => {
        e.preventDefault(); setMsg("");
        if (!desde || !hasta || hasta < desde) { setMsg("Pon un «hasta» igual o posterior al «desde»."); return; }
        if (J.diasEntre(desde, hasta) > 119) { setMsg("Como mucho 120 días seguidos."); return; }
        try { await j.noPuedoEntre(desde, hasta); setMsg("Hecho: esos días quedan sin estudio y el plan se reparte en los demás."); } catch { setMsg("No se pudo guardar."); }
      }} style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap", borderTop: `1px solid ${C.line}`, paddingTop: 10 }}>
        <span style={{ flexBasis: "100%", fontWeight: 600, fontSize: 13 }}>¿Vacaciones o días sin estudiar?</span>
        <label htmlFor="jg-np-desde" style={{ display: "grid", gap: 2, fontSize: 12 }}>Desde<input id="jg-np-desde" type="date" value={desde} min={j.HOY} onChange={(e) => setDesde(e.target.value)} style={inputStyle} /></label>
        <label htmlFor="jg-np-hasta" style={{ display: "grid", gap: 2, fontSize: 12 }}>Hasta<input id="jg-np-hasta" type="date" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} style={inputStyle} /></label>
        <button type="submit" style={{ ...boton2 }}>No puedo esos días</button>
        {msg && <span style={{ flexBasis: "100%", fontSize: 12, color: C.inkSoft }}>{msg}</span>}
      </form>
    </div>
  );
}

function DiaSemana({ j, dia, cambiado }) {
  const [min, setMin] = useState(dia.minutos);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => setMin(dia.minutos), [dia.minutos]);
  const guardar = async (v) => { setGuardando(true); try { await j.minutosDeDia(dia.fecha, v); } catch (e) { console.error(e); } setGuardando(false); };
  const total = dia.tareas.reduce((a, t) => a + t.minutos, 0);
  return (
    <section style={{ border: `1px solid ${dia.hoy ? C.ink : C.line}`, borderRadius: 6, padding: "8px 10px", background: dia.hoy ? C.bg : "transparent" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <strong style={{ flex: 1, minWidth: 140 }}>{dia.hoy ? "Hoy · " : ""}{fechaDia(dia.fecha)}{dia.hoy ? "" : <span style={{ fontWeight: 400, color: C.inkSoft }}> · previsto</span>}</strong>
        <label htmlFor={`jg-min-${dia.fecha}`} style={{ fontSize: 12, color: C.inkSoft }}>minutos</label>
        <input id={`jg-min-${dia.fecha}`} type="number" min="0" max="960" step="5" value={min} disabled={guardando}
          onChange={(e) => setMin(e.target.value)} onBlur={() => Number(min) !== dia.minutos && guardar(Number(min))}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
          style={{ ...inputStyle, width: 74, padding: "4px 6px" }} />
        {dia.minutos > 0
          ? <button type="button" onClick={() => guardar(0)} disabled={guardando} style={{ ...boton2, padding: "4px 8px", fontSize: 12 }}>No puedo</button>
          : null}
        {cambiado && <button type="button" onClick={() => guardar(null)} disabled={guardando} style={{ ...enlace, fontSize: 12 }}>Volver a lo normal</button>}
      </div>
      {dia.examen ? <p style={{ margin: "4px 0 0", fontSize: 13 }}>Día del examen.</p>
        : dia.tareas.length === 0 ? <p style={{ margin: "4px 0 0", fontSize: 13, color: C.inkSoft }}>{dia.minutos ? "Nada pendiente." : "Descanso."}</p>
        : (
          <ul style={{ margin: "6px 0 0", padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 3 }}>
            {dia.tareas.map((t, i) => (
              <li key={i} style={{ display: "flex", gap: 6, fontSize: 13, alignItems: "baseline" }}>
                <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: COLOR_TAREA[t.tipo] || C.inkSoft, flexShrink: 0, transform: "translateY(-1px)" }} />
                <span style={{ flex: 1, minWidth: 0 }}><strong>{P.NOMBRE_TAREA[t.tipo]}</strong>{t.tema ? ` · tema ${t.tema}` : ""} · {cuanto(t)}</span>
                {dia.hoy && <span style={{ color: t.completa ? C.green : C.inkSoft, fontSize: 12, flexShrink: 0 }}>{t.completa ? "hecha" : t.tipo === "lectura" ? `${Math.round(t.hecho)}/${t.minutos} min` : `${t.hecho}/${t.preguntas}`}</span>}
              </li>
            ))}
            <li style={{ fontSize: 12, color: C.inkSoft }}>Unos {minTxt(total)} en total.</li>
          </ul>
        )}
    </section>
  );
}

function HastaExamen({ j }) {
  const pr = j.pl.proy;
  const dom = Object.values(pr.sim.dominadoEl).sort();
  const sims = pr.sim.dias.filter((d) => d.tareas.some((t) => t.tipo === "simulacro")).map((d) => d.fecha);
  const vuelta = J.sumarDias(j.perfil.fecha_objetivo, -J.CFG.VUELTA_FINAL_DIAS);
  const hitos = [
    dom.length >= 20 && { f: dom[19], t: "Medio temario dominado (20 temas)" },
    pr.sim.finTemario && !pr.sim.yaHecho && { f: pr.sim.finTemario, t: "Temario dominado: los 40 temas" },
    { f: pr.fechaTemario, t: "Empieza el tramo final: repasos y un simulacro por semana" },
    sims.length > 0 && { f: sims[0], t: `Primer simulacro previsto (${sims.length} hasta tu fecha)` },
    vuelta > j.HOY && { f: vuelta, t: "Vuelta final: un último repaso de cada tema" },
    { f: j.perfil.fecha_objetivo, t: "Tu fecha" },
  ].filter(Boolean).filter((h) => h.f >= j.HOY).sort((a, b) => (a.f < b.f ? -1 : 1));
  const carga = pr.carga.map((s) => ({
    semana: diaMesCorto(s.semana), Repaso: +(s.repaso / 60).toFixed(1), Avance: +(s.avance / 60).toFixed(1),
    Callejero: +(s.callejero / 60).toFixed(1), Simulacro: +(s.simulacro / 60).toFixed(1), Otros: +(s.otros / 60).toFixed(1),
  }));
  return (
    <div style={{ display: "grid", gap: 12, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <Que>La previsión hasta tu fecha con el tiempo que has puesto y lo que tardas de verdad. Cambia cada día según lo que hagas.</Que>
      <p style={{ margin: 0 }}>
        {pr.sim.yaHecho ? "Ya tienes los 40 temas dominados." : pr.prevista ? <>Con tu tiempo, acabas el temario el <strong>{fechaLarga(pr.prevista)}</strong>.</> : "Con tu tiempo no se acaba el temario en los próximos años."}
        {" "}Lo necesitas el <strong>{fechaLarga(pr.fechaTemario)}</strong>.{" "}
        {!pr.llega && !pr.sim.yaHecho && `Llegarías a tu fecha con ${pr.dominadosEnFecha} de 40 temas dominados.`}
      </p>
      <div>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, letterSpacing: 1, textTransform: "uppercase", marginBottom: 4 }}>Hitos previstos</div>
        <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 4 }}>
          {hitos.map((h) => (
            <li key={h.t} style={{ display: "flex", gap: 10, fontSize: 13 }}>
              <span style={{ width: 110, flexShrink: 0, color: C.inkSoft, fontVariantNumeric: "tabular-nums" }}>{fechaLarga(h.f).replace(/ de (\d{4})$/, " $1")}</span>
              <span>{h.t}</span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, letterSpacing: 1, textTransform: "uppercase", marginBottom: 2 }}>Horas por semana</div>
        <p style={{ margin: "0 0 6px", fontSize: 12, color: C.inkSoft }}>Cómo se reparte tu tiempo. El repaso crece a medida que dominas temas: por eso el final no lleva temas nuevos.</p>
        <div style={{ width: "100%", minWidth: 0, height: 220, overflow: "hidden" }}>
          <ResponsiveContainer>
            <BarChart data={carga} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.line} vertical={false} />
              <XAxis dataKey="semana" tick={{ fontSize: 10, fill: C.inkSoft }} interval="preserveStartEnd" minTickGap={24} />
              <YAxis tick={{ fontSize: 10, fill: C.inkSoft }} allowDecimals={false} />
              <Tooltip formatter={(v) => `${String(v).replace(".", ",")} h`} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Repaso" stackId="a" fill={C.steel} />
              <Bar dataKey="Avance" stackId="a" fill={C.green} />
              <Bar dataKey="Callejero" stackId="a" fill="#C99A2E" />
              <Bar dataKey="Simulacro" stackId="a" fill={C.ink} />
              <Bar dataKey="Otros" stackId="a" fill="#B9C2C8" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, letterSpacing: 1, textTransform: "uppercase", marginBottom: 4 }}>Tus temas, en el orden de tu ruta</div>
        <p style={{ margin: "0 0 6px", fontSize: 12, color: C.inkSoft }}>Ruta: {NOMBRE_RUTA[j.pl.rutaTipo]}.</p>
        <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 2 }}>
          {j.pl.ruta.map((n, i) => {
            const f = j.focos[n - 1];
            const fecha = pr.sim.dominadoEl[n];
            const ya = J.esDominado(f.estado) || f.estado === J.ESTADO.REBROTE;
            return (
              <li key={n} style={{ display: "flex", gap: 8, fontSize: 13, padding: "3px 0", borderBottom: `1px solid ${C.line}` }}>
                <span style={{ width: 22, textAlign: "right", color: C.inkSoft, flexShrink: 0 }}>{i + 1}</span>
                <span style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Tema {n} · {f.titulo}</span>
                <span style={{ flexShrink: 0, color: ya ? C.green : fecha && fecha <= pr.fechaTemario ? C.ink : C.red, fontVariantNumeric: "tabular-nums" }}>
                  {ya ? "dominado" : fecha ? fechaLarga(fecha).replace(/ de (\d{4})$/, " $1") : "no llega"}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export { DIAS_CORTOS };
