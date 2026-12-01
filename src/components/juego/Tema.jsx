"use client";
import React, { useEffect, useState } from "react";
import { C, FONT_DISPLAY, FONT_BODY, Card, H2, inputStyle, btnStyle } from "../ui";
import * as J from "../../lib/juego";
import { E, TIPOS_ESTUDIO, diaMes, diaMesCorto, fmtN, pc } from "./formato";
import { ESTILO_FOCO, Que } from "./piezas";

/* ---------- detalle del tema elegido ---------- */
export function DetalleTema({ f, j, recomendado, onTest }) {
  const d = f.datos;
  const reg = f.reg;
  const mt = f.metas;
  const s = ESTILO_FOCO[f.estado];
  const bien = `tienes bien ${fmtN(d.bien)} de ${fmtN(d.total)}`;
  const repaso = f.toca ? (f.toca <= j.HOY ? `Te toca repaso: ${f.tamRep} preguntas o más del tema con el 80 %.` : `Repaso el ${diaMes(f.toca)}.`) : "";
  let falta;
  if (f.estado === E.SIN_VER) falta = "Empieza con un test o pon el cronómetro y estudia un rato.";
  else if (f.estado === E.EN_ESTUDIO || f.estado === E.ESTUDIADO)
    falta = `Para dominarlo necesitas tener bien ${fmtN(mt.dominado)} de sus ${fmtN(d.total)} preguntas, el 85 %. Llevas ${fmtN(d.bien)}: te faltan ${fmtN(mt.dominado - d.bien)}.${f.estado === E.EN_ESTUDIO ? " Leerlo y hacer el esquema ya cuenta un 40 %." : ""}`;
  else if (f.estado === E.DOMINADO) falta = `Tema terminado: ${bien}. ${repaso} Imbatible con ${fmtN(mt.imbatible)} bien (te faltan ${fmtN(mt.imbatible - d.bien)}).`;
  else if (f.estado === E.IMBATIBLE) falta = `Más del 95 %: ${bien}. ${repaso} Comandante de bombero con ${fmtN(mt.comandante)} bien (te faltan ${fmtN(mt.comandante - d.bien)}).`;
  else if (f.estado === E.COMANDANTE) falta = `El 99 %: ${bien}. ${repaso}`;
  else falta = f.fallado ? `En el repaso llevas un ${f.repasoPct} % en ${f.repasoN} preguntas. Súbelo al 80 % y se apaga.` : `El repaso tocaba el ${diaMes(f.toca)}. Un repaso de ${f.tamRep} preguntas con el 80 % lo apaga.`;
  return (
    <Card>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 600, padding: "2px 9px", borderRadius: 99, background: s.bg, color: s.fg, border: `1px solid ${s.bd}` }}>{J.NOMBRE_ESTADO[f.estado]}</span>
        <span style={{ fontSize: 12, color: C.inkSoft }}>llevas hecho el {pc(f.credito)} % de este tema{recomendado ? " · es el recomendado" : ""}</span>
      </div>
      <div style={{ fontWeight: 600, fontSize: 16, lineHeight: 1.3 }}>Tema {f.n} · {f.titulo}</div>
      <p style={{ fontSize: 14, color: C.inkSoft, margin: "6px 0 8px" }}>{falta}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }} aria-label="Preguntas bien que pide cada nivel en este tema">
        {[["Dominado", "85 %", mt.dominado, 3], ["Imbatible", "más del 95 %", mt.imbatible, 4], ["Comandante", "99 %", mt.comandante, 5]].map(([nombre, pct, meta, e]) => {
          const ok = d.bien >= meta;
          return (
            <span key={nombre} style={{ fontSize: 12, borderRadius: 5, padding: "4px 8px", border: `1px solid ${ok ? ESTILO_FOCO[e].bd : C.line}`, background: ok ? ESTILO_FOCO[e].bg : "transparent", color: ok ? ESTILO_FOCO[e].fg : C.inkSoft }}>
              <strong style={{ color: ok ? ESTILO_FOCO[e].fg : C.ink }}>{nombre}</strong> · {pct} · {fmtN(meta)} bien
            </span>
          );
        })}
        <span style={{ fontSize: 12, padding: "4px 0", color: C.inkSoft }}>Llevas {fmtN(d.bien)} de {fmtN(d.total)}.</span>
      </div>
      {/* Las casillas solo salen cuando sirven: antes de que el tema esté estudiado, o si ya se marcaron */}
      {(f.estado < E.ESTUDIADO || (f.estado === E.ESTUDIADO && (reg.lectura || reg.esquema))) && (
        <div style={{ display: "flex", gap: "6px 16px", flexWrap: "wrap", marginBottom: 10, padding: "8px 10px", background: C.bg, borderRadius: 5 }}>
          <span style={{ flexBasis: "100%", fontSize: 13, color: C.inkSoft }}>¿Ya lo has leído y le has hecho el esquema? Márcalo y el tema pasa a Estudiado, que cuenta un 40 %.</span>
          {[["lectura", "Lectura completa"], ["esquema", "Esquema o tarjetas hechas"]].map(([k, t]) => (
            <label key={k} htmlFor={`jg-${k}-${f.n}`} style={{ display: "inline-flex", gap: 8, alignItems: "center", fontSize: 14, minHeight: 32 }}>
              <input id={`jg-${k}-${f.n}`} type="checkbox" checked={!!reg[k]} onChange={(e) => j.marcarCasilla(f.n, k, e.target.checked)} style={{ width: 18, height: 18 }} />{t}
            </label>
          ))}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" onClick={onTest} style={btnStyle()}>Test de este tema</button>
      </div>
    </Card>
  );
}

/* ---------- estudiar con cronómetro (solo cuenta lo cronometrado en la app) ---------- */
export const CLAVE_CRONO = "juegoCrono";
export const leerCrono = () => { try { return JSON.parse(localStorage.getItem(CLAVE_CRONO) || "null"); } catch { return null; } };
export function Estudio({ j, temaInicial }) {
  const [tema, setTema] = useState(temaInicial || 1);
  const [tipo, setTipo] = useState("lectura");
  const [crono, setCrono] = useState(null);
  const [seg, setSeg] = useState(0);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => { const c = leerCrono(); if (c?.inicio) { setCrono(c); setTema(c.tema); setTipo(c.tipo); } }, []);
  useEffect(() => {
    if (!crono) return;
    const tic = () => setSeg(Math.max(0, Math.floor((Date.now() - crono.inicio) / 1000)));
    tic();
    const t = setInterval(tic, 1000);
    return () => clearInterval(t);
  }, [crono]);

  const empezar = () => {
    const c = { inicio: Date.now(), tema: Number(tema), tipo };
    try { localStorage.setItem(CLAVE_CRONO, JSON.stringify(c)); } catch {}
    setError(""); setCrono(c);
  };
  const soltar = () => { try { localStorage.removeItem(CLAVE_CRONO); } catch {} setCrono(null); setSeg(0); };
  const parar = async () => {
    const min = Math.min(J.CFG.CRONO_MAX_MIN, Math.round(seg / 60));
    if (min < 1) { soltar(); setError("Menos de un minuto no se guarda."); return; }
    setError(""); setOcupado(true);
    try { await j.apuntarEstudio({ tema: Number(tema), tipo, minutos: min }); soltar(); }
    catch (e) { console.error(e); setError("No se pudo guardar. Inténtalo otra vez."); }
    setOcupado(false);
  };

  const h = Math.floor(seg / 3600);
  const reloj = `${h ? `${h}:` : ""}${String(Math.floor((seg % 3600) / 60)).padStart(h ? 2 : 1, "0")}:${String(seg % 60).padStart(2, "0")}`;
  const recientes = j.estudio.slice(0, 4);
  return (
    <Card>
      <H2>Estudiar con cronómetro</H2>
      <Que>Mide el tiempo que estudias y lo suma a la cisterna de la semana: 1 litro por minuto. Solo cuenta lo que cronometres aquí.</Que>
      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 8 }}>
        <select id="jg-est-tema" aria-label="Tema" value={tema} disabled={!!crono} onChange={(e) => setTema(e.target.value)} style={{ ...inputStyle, minWidth: 0 }}>
          {j.focos.map((f) => <option key={f.n} value={f.n}>Tema {f.n} · {f.titulo}</option>)}
        </select>
        <select id="jg-est-tipo" aria-label="Qué vas a hacer" value={tipo} disabled={!!crono} onChange={(e) => setTipo(e.target.value)} style={{ ...inputStyle, minWidth: 0 }}>
          {TIPOS_ESTUDIO.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 10, flexWrap: "wrap" }}>
        {crono ? (
          <>
            <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 34, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>{reloj}</span>
            <button type="button" id="jg-crono-parar" onClick={parar} disabled={ocupado} style={btnStyle()}>Parar y guardar</button>
            <button type="button" onClick={soltar} style={{ ...btnStyle("transparent", C.inkSoft), border: `1px solid ${C.line}` }}>Descartar</button>
            {seg > J.CFG.CRONO_MAX_MIN * 60 && <span style={{ fontSize: 12, color: C.inkSoft }}>Se guardan como mucho 4 horas seguidas.</span>}
          </>
        ) : (
          <button type="button" id="jg-crono-empezar" onClick={empezar} style={btnStyle(C.ink, C.yellow)}>Empezar cronómetro</button>
        )}
      </div>
      {error && <p style={{ color: C.red, fontSize: 13, margin: "8px 0 0" }}>{error}</p>}
      {recientes.length > 0 && (
        <div style={{ marginTop: 10, fontSize: 13, color: C.inkSoft }}>
          {recientes.map((x) => (
            <div key={x.id} style={{ display: "flex", gap: 8, alignItems: "center", borderTop: `1px solid ${C.line}`, padding: "5px 0" }}>
              <span style={{ flex: 1 }}>{diaMesCorto(x.fecha)} · {x.tema ? `tema ${x.tema}` : "sin tema"} · {x.minutos} min</span>
              <button type="button" onClick={() => j.borrarEstudio(x.id).catch(() => setError("No se pudo borrar."))} style={{ background: "none", border: "none", padding: "4px 0", color: C.steel, textDecoration: "underline", fontSize: 13, fontFamily: FONT_BODY }}>Borrar</button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
