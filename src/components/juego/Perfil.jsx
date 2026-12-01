"use client";
import React, { useEffect, useState } from "react";
import { C, FONT_DISPLAY, Card, H2, inputStyle, btnStyle } from "../ui";
import * as J from "../../lib/juego";
import { diaMes, fmtN } from "./formato";
import { minutosDelPerfil } from "./useJuego";

/* ---------- alta y ajustes ---------- */
const DIAS_CORTOS = ["L", "M", "X", "J", "V", "S", "D"];
const DIAS_LARGOS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export function Alta({ j }) {
  return (
    <Card style={{ borderLeft: `6px solid ${C.yellow}` }}>
      <H2>Saber si vas al ritmo</H2>
      <p style={{ fontSize: 14, color: C.inkSoft, margin: "0 0 12px", maxWidth: 620 }}>
        Dinos para cuándo quieres tener el temario listo y cuánto tiempo tienes cada día. Con eso la app te hace el plan de cada día, te dice si vas por delante o por detrás, y cuándo has hecho suficiente esta semana.
      </p>
      <FormPerfil j={j} />
    </Card>
  );
}

export function FormPerfil({ j, onHecho }) {
  const inicial = minutosDelPerfil(j.perfil || { horas_semana: 8 });
  const [fecha, setFecha] = useState(j.perfil?.fecha_objetivo || "");
  const [mins, setMins] = useState(inicial.map(String));
  const [leeAntes, setLeeAntes] = useState(!!j.perfil?.lee_antes);
  const [reiniciar, setReiniciar] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const minimo = J.sumarDias(j.HOY, 28);
  const nums = mins.map((m) => Math.max(0, Math.min(960, Math.round(Number(String(m).replace(",", ".")) || 0))));
  const total = nums.reduce((a, x) => a + x, 0);
  const poner = (f) => setMins(nums.map((m, i) => String(f(m, i))));
  const guardar = async (ev) => {
    ev.preventDefault();
    setError("");
    if (!fecha || fecha < minimo) { setError(`Pon una fecha a partir del ${diaMes(minimo)}: hacen falta al menos cuatro semanas para medir el ritmo.`); return; }
    if (total < 60) { setError("Pon al menos una hora a la semana en total."); return; }
    if (total > 80 * 60) { setError("Como mucho 80 horas a la semana."); return; }
    setGuardando(true);
    try { await j.guardarPerfil({ fecha_objetivo: fecha, minutos_dia: nums, lee_antes: leeAntes, reiniciar }); onHecho?.(); }
    catch (e) { console.error(e); setError("No se pudo guardar. Inténtalo otra vez."); }
    setGuardando(false);
  };
  const lab = { display: "grid", gap: 4, fontSize: 13, fontWeight: 600 };
  const atajo = { background: "transparent", border: `1px solid ${C.line}`, borderRadius: 4, padding: "4px 8px", fontSize: 12, color: C.ink, fontFamily: "inherit" };
  return (
    <form onSubmit={guardar} style={{ display: "grid", gap: 10, maxWidth: 560 }}>
      <label style={lab} htmlFor="jg-fecha">Fecha objetivo
        <input id="jg-fecha" type="date" value={fecha} min={minimo} onChange={(e) => setFecha(e.target.value)} style={{ ...inputStyle, maxWidth: 220 }} />
      </label>
      <p style={{ fontSize: 12, color: C.inkSoft, margin: "-4px 0 0" }}>
        La fecha la eliges tú: mientras no haya fecha oficial de examen, pon la que te parezca realista. Podrás cambiarla cuando quieras.
      </p>
      <fieldset style={{ border: "none", padding: 0, margin: 0, display: "grid", gap: 6 }}>
        <legend style={{ fontSize: 13, fontWeight: 600, padding: 0, marginBottom: 4 }}>Minutos de estudio cada día</legend>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 6 }}>
          {DIAS_CORTOS.map((d, i) => (
            <label key={d} htmlFor={`jg-dia-${i}`} title={DIAS_LARGOS[i]} style={{ display: "grid", gap: 2, fontSize: 12, textAlign: "center", fontWeight: 600 }}>
              {d}
              <input id={`jg-dia-${i}`} aria-label={`Minutos el ${DIAS_LARGOS[i].toLowerCase()}`} type="number" min="0" max="960" step="5" value={mins[i]}
                onChange={(e) => setMins(mins.map((m, k) => (k === i ? e.target.value : m)))} style={{ ...inputStyle, padding: "6px 4px", textAlign: "center", minWidth: 0 }} />
            </label>
          ))}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" onClick={() => poner((m, i) => (i < 5 ? 60 : m))} style={atajo}>1 h de lunes a viernes</button>
          <button type="button" onClick={() => poner((m, i) => (i < 5 ? 90 : m))} style={atajo}>1 h 30 de lunes a viernes</button>
          <button type="button" onClick={() => poner((m, i) => (i === 5 ? 120 : m))} style={atajo}>2 h el sábado</button>
          <button type="button" onClick={() => poner((m, i) => (i === 6 ? 0 : m))} style={atajo}>Domingo libre</button>
          <span style={{ fontSize: 13, color: C.inkSoft, marginLeft: "auto" }}>Total: <strong style={{ color: C.ink }}>{String(Math.round((total / 60) * 10) / 10).replace(".", ",")} h a la semana</strong></span>
        </div>
        <p style={{ fontSize: 12, color: C.inkSoft, margin: 0 }}>Si algún día concreto no puedes o tienes más tiempo, lo cambias desde «Ver mi semana».</p>
      </fieldset>
      <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13 }} htmlFor="jg-lee-antes">
        <input id="jg-lee-antes" type="checkbox" checked={leeAntes} onChange={(e) => setLeeAntes(e.target.checked)} style={{ marginTop: 2 }} />
        <span>Quiero leer cada tema antes de hacer tests (el plan pone {J.CFG.LECTURA_MIN} minutos de lectura con el cronómetro al empezar cada tema)</span>
      </label>
      {j.perfil && (
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }} htmlFor="jg-reiniciar">
          <input id="jg-reiniciar" type="checkbox" checked={reiniciar} onChange={(e) => setReiniciar(e.target.checked)} />
          Empezar de nuevo desde hoy (la liebre sale de donde estás ahora)
        </label>
      )}
      {error && <p style={{ color: C.red, fontSize: 13, margin: 0 }}>{error}</p>}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" id="jg-perfil-guardar" disabled={guardando} style={{ ...btnStyle(), opacity: guardando ? 0.6 : 1 }}>{j.perfil ? "Guardar" : "Empezar"}</button>
        {onHecho && <button type="button" onClick={onHecho} style={{ ...btnStyle("transparent", C.inkSoft), border: `1px solid ${C.line}` }}>Cancelar</button>}
      </div>
    </form>
  );
}

/* ---------- resumen de la semana anterior ---------- */
export const TXT_RESULTADO = { cumplida: "Semana cumplida", corta: "Semana corta", perdida: "Semana perdida" };
export function ResumenSemana({ j }) {
  const ultima = j.racha.detalle[j.racha.detalle.length - 1];
  const fila = ultima && j.semanas.find((s) => s.semana === ultima.semana);
  const [visto, setVisto] = useState(true);
  useEffect(() => {
    if (!ultima) return;
    try { setVisto(localStorage.getItem("juegoResumenVisto") === ultima.semana); } catch { setVisto(false); }
  }, [ultima?.semana]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ultima || visto || ultima.semana !== J.sumarDias(j.LUNES, -7)) return null;
  const cerrar = () => { setVisto(true); try { localStorage.setItem("juegoResumenVisto", ultima.semana); } catch {} };
  const color = ultima.resultado === "cumplida" ? C.green : ultima.resultado === "corta" ? C.yellow : C.red;
  return (
    <Card style={{ borderLeft: `6px solid ${color}`, display: "flex", gap: 12, alignItems: "flex-start" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <H2>Así ha ido tu semana</H2>
        <p style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 24, margin: "0 0 4px", lineHeight: 1 }}>{TXT_RESULTADO[ultima.resultado]}</p>
        <p style={{ fontSize: 14, color: C.inkSoft, margin: 0 }}>
          {fila ? `Cisterna al ${Math.round((100 * fila.litros) / fila.tanque)} % (${fmtN(fila.litros)} de ${fmtN(fila.tanque)} litros)` : "No abriste la app esa semana"}
          {fila?.cuerpo_plan ? ` · entrenos ${fila.cuerpo_hechas} de ${fila.cuerpo_plan}` : ""}.{" "}
          {ultima.resultado === "cumplida" ? `Llevas ${ultima.racha} seguida${ultima.racha === 1 ? "" : "s"}.`
            : ultima.resultado === "corta" ? "Pasaste del 70 % sin llenar: ni suma ni rompe la racha."
            : ultima.comodin ? "Has gastado un comodín: la racha se salva." : "La racha vuelve a cero."}
        </p>
      </div>
      <button type="button" onClick={cerrar} aria-label="Cerrar el resumen" style={{ minWidth: 44, minHeight: 44, flexShrink: 0, background: "transparent", border: `1px solid ${C.line}`, borderRadius: 6, color: C.inkSoft, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </Card>
  );
}
