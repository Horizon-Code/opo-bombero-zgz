"use client";
import React, { useEffect, useState } from "react";
import { C, FONT_DISPLAY, Card, H2, inputStyle, btnStyle } from "../ui";
import * as J from "../../lib/juego";
import { diaMes, fmtN } from "./formato";

/* ---------- alta y ajustes ---------- */
export function Alta({ j }) {
  return (
    <Card style={{ borderLeft: `6px solid ${C.yellow}` }}>
      <H2>Saber si vas al ritmo</H2>
      <p style={{ fontSize: 14, color: C.inkSoft, margin: "0 0 12px", maxWidth: 620 }}>
        Dinos para cuándo quieres tener el temario listo y cuántas horas tienes a la semana. Con eso la app te dice cada día si vas por delante o por detrás, y cuándo has hecho suficiente esta semana.
      </p>
      <FormPerfil j={j} />
    </Card>
  );
}

export function FormPerfil({ j, onHecho }) {
  const [fecha, setFecha] = useState(j.perfil?.fecha_objetivo || "");
  const [horas, setHoras] = useState(j.perfil?.horas_semana ?? 8);
  const [reiniciar, setReiniciar] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const minimo = J.sumarDias(j.HOY, 28);
  const guardar = async (ev) => {
    ev.preventDefault();
    setError("");
    if (!fecha || fecha < minimo) { setError(`Pon una fecha a partir del ${diaMes(minimo)}: hacen falta al menos cuatro semanas para medir el ritmo.`); return; }
    const h = Number(String(horas).replace(",", "."));
    if (!(h >= 1 && h <= 80)) { setError("Las horas por semana tienen que estar entre 1 y 80."); return; }
    setGuardando(true);
    try { await j.guardarPerfil({ fecha_objetivo: fecha, horas_semana: h, reiniciar }); onHecho?.(); }
    catch (e) { console.error(e); setError("No se pudo guardar. Inténtalo otra vez."); }
    setGuardando(false);
  };
  const lab = { display: "grid", gap: 4, fontSize: 13, fontWeight: 600 };
  return (
    <form onSubmit={guardar} style={{ display: "grid", gap: 10, maxWidth: 520 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
        <label style={lab} htmlFor="jg-fecha">Fecha objetivo
          <input id="jg-fecha" type="date" value={fecha} min={minimo} onChange={(e) => setFecha(e.target.value)} style={inputStyle} />
        </label>
        <label style={lab} htmlFor="jg-horas">Horas de estudio por semana
          <input id="jg-horas" type="number" min="1" max="80" step="0.5" value={horas} onChange={(e) => setHoras(e.target.value)} style={inputStyle} />
        </label>
      </div>
      <p style={{ fontSize: 12, color: C.inkSoft, margin: 0 }}>
        La fecha la eliges tú: mientras no haya fecha oficial de examen, pon la que te parezca realista. Podrás cambiarla cuando quieras.
      </p>
      {j.perfil && (
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }} htmlFor="jg-reiniciar">
          <input id="jg-reiniciar" type="checkbox" checked={reiniciar} onChange={(e) => setReiniciar(e.target.checked)} />
          Empezar de nuevo desde hoy (la liebre sale de donde estás ahora)
        </label>
      )}
      {error && <p style={{ color: C.red, fontSize: 13, margin: 0 }}>{error}</p>}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" disabled={guardando} style={{ ...btnStyle(), opacity: guardando ? 0.6 : 1 }}>{j.perfil ? "Guardar" : "Empezar"}</button>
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
          {j.tanque > j.base ? ` Vas más de 7 días por detrás: la cisterna de esta semana sube a ${fmtN(j.tanque)} litros.` : ""}
        </p>
      </div>
      <button type="button" onClick={cerrar} aria-label="Cerrar el resumen" style={{ minWidth: 44, minHeight: 44, flexShrink: 0, background: "transparent", border: `1px solid ${C.line}`, borderRadius: 6, color: C.inkSoft, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </Card>
  );
}
