"use client";
// Portada: una pregunta de cada tipo del banco del callejero (ubicación, disposición y trayecto), sin registrarse
import React, { useState } from "react";
import { K, DISPLAY, BODY, btnRojo } from "./estilos";

const NOMBRE = { ubicacion: "Ubicación", disposicion: "Disposición", trayecto: "Trayecto" };
const PESO = { ubicacion: "48 %", disposicion: "34 %", trayecto: "16 %" };

export default function EjemplosCallejero({ ejemplos, total }) {
  const [i, setI] = useState(0);
  const [el, setEl] = useState(null);
  const e = ejemplos[i];
  return (
    <div style={{ background: "#fff", color: K.tinta, borderRadius: 10, padding: 24, display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <h3 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Prueba una pregunta</h3>
        <div role="tablist" aria-label="Tipo de pregunta" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {ejemplos.map((x, j) => (
            <button key={x.id} type="button" role="tab" aria-selected={j === i} onClick={() => { setI(j); setEl(null); }}
              style={{ minHeight: 44, padding: "0 14px", borderRadius: 4, border: `2px solid ${K.tinta}`, background: j === i ? K.tinta : "#fff", color: j === i ? K.amarillo : K.tinta, fontFamily: DISPLAY, fontWeight: 800, fontSize: 16, textTransform: "uppercase", cursor: "pointer" }}>
              {NOMBRE[x.tipo]} <span style={{ fontFamily: BODY, fontWeight: 600, fontSize: 13, textTransform: "none" }}>· {PESO[x.tipo]} del examen</span>
            </button>
          ))}
        </div>
      </div>
      <p style={{ margin: 0, fontSize: 19, fontWeight: 700, lineHeight: 1.35 }}>{e.pregunta}</p>
      {e.opciones.map((texto, j) => {
        let borde = K.linea, fondo = "#fff";
        if (el != null) {
          if (j === e.correcta) { borde = K.verde; fondo = "#EAF4EE"; }
          else if (j === el) { borde = K.rojo; fondo = "#FBEAE8"; }
        }
        return (
          <button key={j} type="button" onClick={() => el == null && setEl(j)} aria-pressed={el === j}
            style={{ textAlign: "left", minHeight: 50, fontFamily: BODY, fontSize: 16, lineHeight: 1.35, padding: "11px 16px", borderRadius: 6, cursor: el == null ? "pointer" : "default", border: `2px solid ${borde}`, background: fondo, color: K.tinta }}>
            <strong>{"abc"[j]})</strong> {texto}{el != null && j === e.correcta ? " ✓" : ""}
          </button>
        );
      })}
      {el != null && (
        <div role="status" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ background: "#F4F5F6", borderRadius: 6, padding: "12px 14px", fontSize: 15, lineHeight: 1.45, color: K.tinta2 }}>
            <strong>{el === e.correcta ? "¡Correcta!" : "No es esa."}</strong> {e.explicacion}
            <div style={{ marginTop: 8, fontSize: 13, color: K.gris }}>Origen de los datos: Ayuntamiento de Zaragoza (2024).</div>
          </div>
          <a href="/app" style={{ ...btnRojo, alignSelf: "flex-start" }}>Sigue con {total} preguntas de callejero</a>
        </div>
      )}
    </div>
  );
}
