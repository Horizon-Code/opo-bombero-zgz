"use client";
import React, { useEffect, useState } from "react";
import { C, FONT_DISPLAY, FONT_BODY, btnStyle } from "../ui";
import * as J from "../../lib/juego";
import { fmtN, rutaDeTipo } from "./formato";
import { ESTILO_FOCO } from "./piezas";

/* ---------- la ruta: verla, elegir una o hacerla a mano ---------- */
export function RutaEditor({ j, onCerrar }) {
  const [tipo, setTipo] = useState(j.rutaTipo);
  const [propia, setPropia] = useState(j.ruta);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    const tecla = (e) => { if (e.key === "Escape") onCerrar(); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCerrar]);
  const lista = tipo === "propia" ? propia : rutaDeTipo(tipo);
  const elegir = (t) => { if (t === "propia") setPropia(lista); setTipo(t); }; // «a mi manera» parte de lo que se esté viendo
  const mover = (i, d) => {
    const k = i + d;
    if (k < 0 || k >= propia.length) return;
    const x = [...propia]; [x[i], x[k]] = [x[k], x[i]]; setPropia(x);
  };
  const avisos = J.avisosRuta(lista);
  const guardar = async () => {
    setError(""); setGuardando(true);
    try { await j.guardarRuta({ tipo, ruta: propia }); onCerrar(); }
    catch (e) { console.error(e); setError("No se pudo guardar. Inténtalo otra vez."); setGuardando(false); }
  };
  const OPCIONES = [
    ["recomendada", "Recomendada", "Primero los temas cortos, respetando lo que conviene saber antes. Con el mismo trabajo llevas dominados muchos más temas."],
    ["oficial", "Orden oficial", "Del 1 al 40, como viene en las bases."],
    ["propia", "A mi manera", "Ordénalos tú con las flechas."],
  ];
  const flecha = { width: 36, height: 32, border: `1px solid ${C.line}`, borderRadius: 4, background: C.panel, color: C.ink, fontSize: 14, padding: 0 };
  return (
    <div onClick={onCerrar} style={{ position: "fixed", inset: 0, background: "rgba(22,25,29,.55)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
      <div role="dialog" aria-modal="true" aria-label="Tu ruta" onClick={(e) => e.stopPropagation()}
        style={{ background: C.panel, color: C.ink, borderRadius: 8, borderTop: `6px solid ${C.yellow}`, width: "min(560px, 100%)", maxHeight: "92vh", display: "flex", flexDirection: "column", fontFamily: FONT_BODY, fontSize: 14, boxShadow: "0 12px 40px rgba(0,0,0,.35)" }}>
        <div style={{ padding: "16px 16px 10px" }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 22, lineHeight: 1.1 }}>Tu ruta</div>
          <p style={{ margin: "4px 0 10px", color: C.inkSoft, fontSize: 13 }}>Es el orden en que la app te va proponiendo los temas. Cambiarla no toca lo que llevas hecho ni tu posición frente a la liebre: solo lo que viene después.</p>
          <div style={{ display: "grid", gap: 6 }}>
            {OPCIONES.map(([v, nombre, que]) => (
              <label key={v} htmlFor={`jg-ruta-${v}`} style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "8px 10px", border: `1px solid ${tipo === v ? C.ink : C.line}`, borderRadius: 5, background: tipo === v ? C.bg : "transparent" }}>
                <input id={`jg-ruta-${v}`} type="radio" name="jg-ruta" checked={tipo === v} onChange={() => elegir(v)} style={{ marginTop: 3 }} />
                <span><strong>{nombre}.</strong> <span style={{ color: C.inkSoft }}>{que}</span></span>
              </label>
            ))}
          </div>
          {avisos.length > 0 && (
            <p style={{ margin: "8px 0 0", fontSize: 13, padding: "6px 10px", background: "#FFF6DB", border: `1px solid ${C.yellow}`, borderRadius: 5 }}>
              En este orden, {avisos.slice(0, 3).map((a) => `el ${a.tema} va antes que el ${a.antes}`).join(", ")}{avisos.length > 3 ? ` y ${avisos.length - 3} más` : ""}. Comparten preguntas y conviene hacerlos al revés, pero puedes dejarlo así.
            </p>
          )}
        </div>
        <ol style={{ margin: 0, padding: "0 16px", listStyle: "none", overflowY: "auto", flex: 1, borderTop: `1px solid ${C.line}`, borderBottom: `1px solid ${C.line}` }}>
          {lista.map((n, i) => {
            const f = j.focos[n - 1];
            const st = ESTILO_FOCO[f.estado];
            return (
              <li key={n} style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 0", borderBottom: i < lista.length - 1 ? `1px solid ${C.line}` : "none" }}>
                <span style={{ width: 24, textAlign: "right", fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 16, color: C.inkSoft, flexShrink: 0 }}>{i + 1}</span>
                <i title={J.NOMBRE_ESTADO[f.estado]} style={{ width: 12, height: 12, borderRadius: 3, background: st.bg, border: `1px solid ${st.bd}`, flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontWeight: 600, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Tema {n} · {f.titulo}</span>
                  <span style={{ display: "block", fontSize: 12, color: C.inkSoft }}>{J.esDominado(f.estado) ? J.NOMBRE_ESTADO[f.estado] : `${fmtN(Math.max(0, f.metas.dominado - f.datos.bien))} preguntas bien para dominarlo`}</span>
                </span>
                {tipo === "propia" && (
                  <span style={{ display: "inline-flex", gap: 4, flexShrink: 0 }}>
                    <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Subir el tema ${n}`} style={{ ...flecha, opacity: i === 0 ? 0.35 : 1 }}>▲</button>
                    <button type="button" onClick={() => mover(i, 1)} disabled={i === lista.length - 1} aria-label={`Bajar el tema ${n}`} style={{ ...flecha, opacity: i === lista.length - 1 ? 0.35 : 1 }}>▼</button>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        <div style={{ padding: "10px 16px 14px", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" id="jg-ruta-guardar" onClick={guardar} disabled={guardando} style={{ ...btnStyle(), opacity: guardando ? 0.6 : 1 }}>Guardar</button>
          <button type="button" onClick={onCerrar} style={{ ...btnStyle("transparent", C.inkSoft), border: `1px solid ${C.line}` }}>Cancelar</button>
          {error && <span style={{ color: C.red, fontSize: 13 }}>{error}</span>}
        </div>
      </div>
    </div>
  );
}
