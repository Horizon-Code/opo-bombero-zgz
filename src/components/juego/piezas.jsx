"use client";
import React, { useEffect, useState } from "react";
import { C, FONT_DISPLAY, FONT_BODY, btnStyle } from "../ui";
import * as J from "../../lib/juego";
import { AMBAR, E, TONO, diaMesCorto, fechaPista, fmtN, pc } from "./formato";

/* ============================================================
   Aviso flotante: lo que acaba de pasar
   ============================================================ */
export function AvisoJuego({ aviso }) {
  if (!aviso) return null;
  return (
    <div key={aviso.id} role="status" aria-live="polite" className="jg-aviso"
      style={{ position: "fixed", left: "50%", bottom: 16, width: "min(520px, calc(100% - 32px))", background: C.ink, color: "#fff", borderRadius: 6, borderLeft: `6px solid ${C.yellow}`, padding: "12px 14px", fontFamily: FONT_BODY, fontSize: 14, fontWeight: 500, zIndex: 50, boxShadow: "0 6px 24px rgba(0,0,0,.25)" }}>
      {aviso.litros > 0 && <><b style={{ color: C.yellow, fontFamily: FONT_DISPLAY, fontSize: 18, letterSpacing: 0.5 }}>+{fmtN(aviso.litros)} litros</b> · </>}
      {aviso.texto}
    </div>
  );
}

/* ============================================================
   Estilos y dibujos
   ============================================================ */
export const CSS = `
.jg-mov { transition: transform .9s cubic-bezier(.3,1.3,.5,1); }
.jg-agua { transition: transform 1s cubic-bezier(.3,1.2,.5,1); }
.jg-ola { animation: jg-ola 2.6s linear infinite; }
.jg-ola.b { animation-duration: 4.1s; opacity: .45; }
.jg-anillo { transition: stroke-dashoffset .8s cubic-bezier(.3,1.2,.5,1); }
.jg-foco { transition: background .3s, border-color .3s; }
.jg-rebrote { animation: jg-rebrote 1.1s ease-in-out infinite; }
.jg-aviso { animation: jg-sube .35s cubic-bezier(.3,1.3,.5,1); transform: translateX(-50%); }
@keyframes jg-ola { to { transform: translateX(-50px); } }
@keyframes jg-rebrote { 0%,100% { box-shadow: 0 0 0 0 ${C.red}99; } 50% { box-shadow: 0 0 0 5px transparent; } }
@keyframes jg-sube { from { transform: translate(-50%, 140%); } to { transform: translate(-50%, 0); } }
@media (prefers-reduced-motion: reduce) { .jg-mov, .jg-agua, .jg-anillo, .jg-foco { transition: none !important; } .jg-ola, .jg-rebrote, .jg-aviso { animation: none !important; } }
`;

// Botón «i» que abre una explicación en una ventana. Se cierra con el botón, con Escape o tocando fuera.
export function Info({ titulo, children }) {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    if (!abierto) return;
    const tecla = (e) => { if (e.key === "Escape") setAbierto(false); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [abierto]);
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} aria-label={`Explicación: ${titulo}`} title="Ver explicación"
        style={{ width: 24, height: 24, borderRadius: 99, border: `1.5px solid ${C.steel}`, background: "transparent", color: C.steel, fontFamily: "Georgia, serif", fontStyle: "italic", fontWeight: 700, fontSize: 14, lineHeight: 1, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", textTransform: "none", flexShrink: 0 }}>
        i
      </button>
      {abierto && (
        <div onClick={() => setAbierto(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(22,25,29,.55)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}
            style={{ background: C.panel, color: C.ink, borderRadius: 8, borderTop: `6px solid ${C.yellow}`, padding: "18px 18px 16px", width: "min(460px, 100%)", maxHeight: "85vh", overflowY: "auto", fontFamily: FONT_BODY, fontSize: 14, fontWeight: 400, letterSpacing: 0, textTransform: "none", lineHeight: 1.45, boxShadow: "0 12px 40px rgba(0,0,0,.35)" }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 22, lineHeight: 1.1, marginBottom: 10 }}>{titulo}</div>
            <div style={{ display: "grid", gap: 8, color: C.inkSoft }}>{children}</div>
            <button type="button" autoFocus onClick={() => setAbierto(false)} style={{ ...btnStyle(), marginTop: 14 }}>Entendido</button>
          </div>
        </div>
      )}
    </>
  );
}
export const P = ({ children }) => <p style={{ margin: 0 }}>{children}</p>;
export const B = ({ children }) => <strong style={{ color: C.ink }}>{children}</strong>;
export const InfoRacha = () => (
  <Info titulo="Por qué con el 70 % no pierdes la racha">
    <P>La racha cuenta las semanas seguidas en las que llenas la cisterna entera. Cada semana acaba de una de estas tres formas:</P>
    <P><B>Llenas el 100 %.</B> La racha sube una semana.</P>
    <P><B>Te quedas entre el 70 % y el 99 %.</B> La racha se queda como estaba: ni sube ni se pierde.</P>
    <P><B>No llegas al 70 %.</B> La racha vuelve a cero, salvo que tengas un comodín.</P>
    <P><B>Para qué sirve el tramo del medio.</B> Si llevas ocho semanas cumpliendo y una te sale al 85 % porque has tenido un imprevisto, no sería justo borrarlo todo. Y así, aunque la semana venga torcida, sigue mereciendo la pena estudiar para salvar lo que llevas.</P>
    <P><B>Por qué no suma.</B> Porque una semana al 70 % no es una semana cumplida. Si sumara, bastaría con hacer siempre el 70 %.</P>
  </Info>
);

export const InfoNiveles = () => (
  <Info titulo="Niveles de un tema">
    <P>Cada tema sube de nivel según cuántas de <B>todas sus preguntas</B> tienes bien. Cuenta la última vez que contestaste cada una.</P>
    <P><B>En estudio.</B> Lo has empezado: has contestado alguna pregunta o has cronometrado estudio. Cuenta un 20 %.</P>
    <P><B>Estudiado.</B> Has marcado lectura y esquema, o has contestado la mitad de sus preguntas. Cuenta un 40 %, y desde ahí sube con cada pregunta que tienes bien.</P>
    <P><B>Dominado: el 85 % bien.</B> El tema está terminado y cuenta entero.</P>
    <P><B>Imbatible: más del 95 % bien.</B> Es un galón: no hace falta para llegar a tu fecha.</P>
    <P><B>Comandante de bombero: el 99 % bien.</B> El galón más alto.</P>
    <P><B>Rebrote.</B> Un tema dominado que no has repasado a tiempo, o cuyo repaso has fallado. Cuenta la mitad hasta que lo repases con el 80 %.</P>
    <P><B>Repasos.</B> El primero, 7 días después de dominar el tema. Los siguientes se separan más cuanto más lejos está tu fecha (entre 14 y 45 días), y se alejan un poco más si el repaso sale al 90 % o más. Cada repaso es el 2 % de las preguntas del tema, entre 10 y 40, y solo de las que tienes bien.</P>
    <P>El porcentaje de cada casilla es cuánto llevas hecho de ese tema.</P>
  </Info>
);

export const Que = ({ children }) => <p style={{ color: C.inkSoft, fontSize: 13, lineHeight: 1.35, margin: "-4px 0 10px" }}>{children}</p>;
export const Cifra = ({ n, children }) => (
  <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 28, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
    {n} <small style={{ fontFamily: FONT_BODY, fontWeight: 500, fontSize: 13, color: C.inkSoft }}>{children}</small>
  </div>
);

export const Llama = ({ size = "58%" }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: size, height: size, marginTop: "14%" }}>
    <path fill="currentColor" d="M12.3 1.5c.6 3.6 5.7 6.2 5.7 12a6 6 0 0 1-12 0c0-2.3 1-4 2.3-5.3.2 1.7.9 2.8 2 3.2-.5-3.700.3-7.100 2-9.900z" />
    <path fill="#fff" opacity=".55" d="M12 12.500c1.400 1.600 2.500 2.800 2.500 4.600a2.500 2.500 0 0 1-5 0c0-1.800 1.100-3 2.500-4.600z" />
  </svg>
);
export const Gota = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: "58%", height: "58%", marginTop: "14%" }}>
    <path fill="currentColor" d="M12 2.500s6.500 7.300 6.500 12a6.500 6.500 0 0 1-13 0c0-4.700 6.500-12 6.500-12z" />
    <path fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="1.600" strokeLinecap="round" d="M8.800 14.800a3.300 3.300 0 0 0 2.600 3.200" />
  </svg>
);
export const Check = ({ style }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={style || { width: "58%", height: "58%", marginTop: "14%" }}>
    <path fill="none" stroke="currentColor" strokeWidth="3.200" strokeLinecap="round" strokeLinejoin="round" d="M5 12.800l4.600 4.600L19 7.400" />
  </svg>
);
export const Escudo = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: 38, height: 38, flexShrink: 0 }}>
    <path fill={C.yellow} d="M12 2l8 3v6.500c0 5-3.400 8.800-8 10.500-4.600-1.700-8-5.500-8-10.500V5z" />
    <path fill="none" stroke={C.ink} strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" d="M8.300 12.200l2.700 2.700 4.800-5.300" />
  </svg>
);

// La pista: la liebre va por arriba al ritmo necesario; tú, por abajo, donde te pone tu avance.
export function Pista({ lb, perfil }) {
  const X = (dias) => 20 + (300 * Math.max(0, Math.min(lb.total, dias))) / lb.total;
  const xl = X(lb.posLiebre), xt = X(lb.posTu), xTemario = X(lb.diasTemario);
  const col = TONO[lb.tono];
  return (
    <svg viewBox="0 -12 340 104" role="img" aria-label="Pista con tu posición y la de la liebre" style={{ width: "100%", height: "auto", display: "block", maxWidth: 560 }}>
      <line x1="20" y1="30" x2="320" y2="30" stroke={C.line} strokeWidth="1.500" strokeDasharray="3 5" />
      <line x1="20" y1="58" x2="320" y2="58" stroke={C.line} strokeWidth="6" strokeLinecap="round" />
      <line x1={Math.min(xl, xt)} y1="58" x2={Math.max(xl, xt)} y2="58" stroke={col} strokeWidth="6" strokeLinecap="round" />
      <g fill={C.inkSoft} fontSize="9" fontWeight="600" fontFamily={FONT_BODY}>
        <rect x="19" y="50" width="2" height="16" />
        <text x="20" y="80">{diaMesCorto(perfil.fecha_inicio)}</text>
        <path d={`M${xTemario} 51l5 7-5 7-5-7z`} fill={C.steel} />
        <text x={Math.min(xTemario + 18, 270)} y="80" textAnchor="end">{fechaPista(lb.fechaTemario, perfil.fecha_inicio)}</text>
        <rect x="319" y="38" width="2" height="24" fill={C.ink} />
        <path d="M321 38h13v9h-13z" fill={C.yellow} /><path d="M321 38h6.500v4.500H321zM327.500 42.500H334V47h-6.500z" fill={C.ink} />
        <text x="320" y="80" textAnchor="end">{fechaPista(perfil.fecha_objetivo, perfil.fecha_inicio)}</text>
      </g>
      <g className="jg-mov" style={{ transform: `translate(${xl}px, 0px)` }}>
        <text y="-1" textAnchor="middle" fontSize="8" fontWeight="600" fill={C.inkSoft} letterSpacing=".8" fontFamily={FONT_BODY}>LIEBRE</text>
        <g fill={C.yellow} stroke={C.ink} strokeWidth="1" strokeLinejoin="round">
          <ellipse cx="5.500" cy="9.500" rx="1.700" ry="5.200" transform="rotate(-24 5.500 9.500)" />
          <ellipse cx="9" cy="9.300" rx="1.700" ry="5.200" transform="rotate(-6 9 9.300)" />
          <circle cx="-11.500" cy="19.500" r="2.300" />
          <ellipse cx="-6" cy="26.300" rx="5.500" ry="2.200" transform="rotate(-14 -6 26.300)" />
          <ellipse cx="-2" cy="21.500" rx="9.500" ry="5.800" />
          <path d="M4 24.500l5.500 4.300" fill="none" strokeWidth="2.600" strokeLinecap="round" />
          <path d="M4 24.500l5.500 4.300" fill="none" stroke={C.yellow} strokeWidth="1.300" strokeLinecap="round" />
          <circle cx="8.500" cy="16.500" r="4.300" />
        </g>
        <circle cx="10" cy="15.700" r=".9" fill={C.ink} />
      </g>
      <g className="jg-mov" style={{ transform: `translate(${xt}px, 0px)` }}>
        <rect x="-16" y="35.500" width="20" height="2" rx="1" fill={C.ink} />
        <rect x="-13" y="37" width="1.500" height="3.500" fill={C.ink} /><rect x="0" y="37" width="1.500" height="3.500" fill={C.ink} />
        <rect x="-17" y="40" width="23" height="14" rx="2" fill={C.red} />
        <path d="M6 43.500h7l4.500 5.500v5H6z" fill={C.red} />
        <path d="M8 45.200h4.200l2.800 3.600H8z" fill="#fff" />
        <rect x="-17" y="47.500" width="23" height="2.200" fill={C.yellow} />
        <circle cx="-10" cy="54.500" r="3.700" fill={C.ink} /><circle cx="-10" cy="54.500" r="1.400" fill="#fff" />
        <circle cx="10.500" cy="54.500" r="3.700" fill={C.ink} /><circle cx="10.500" cy="54.500" r="1.400" fill="#fff" />
        <text y="70" textAnchor="middle" fontSize="8" fontWeight="600" fill={C.red} letterSpacing=".8" fontFamily={FONT_BODY}>TÚ</text>
      </g>
    </svg>
  );
}

export function Cisterna({ p }) {
  const y = 98 - 92 * Math.max(0, Math.min(1, p));
  return (
    <svg viewBox="0 0 200 104" role="img" aria-label={`Cisterna al ${Math.round(p * 100)} %`} style={{ width: "100%", height: "auto", display: "block", maxWidth: 300 }}>
      <defs><clipPath id="jg-capsula"><rect x="4" y="6" width="192" height="92" rx="46" /></clipPath></defs>
      <rect x="4" y="6" width="192" height="92" rx="46" fill={C.bg} />
      <g clipPath="url(#jg-capsula)">
        <g className="jg-agua" style={{ transform: `translateY(${y}px)` }}>
          <path className="jg-ola b" fill={C.steel} d="M-50 3q12.500-7 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0V130H-50z" />
          <path className="jg-ola" fill={C.steel} d="M-50 0q12.500 6 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0V130H-50z" />
        </g>
        <line x1="4" y1="33.600" x2="196" y2="33.600" stroke={C.ink} strokeOpacity=".45" strokeWidth="1" strokeDasharray="4 4" />
        <path d="M40 22q-18 12-18 30" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="5" strokeLinecap="round" />
      </g>
      <rect x="4" y="6" width="192" height="92" rx="46" fill="none" stroke={C.ink} strokeWidth="3" />
      <text x="150" y="29" fontSize="9" fontWeight="600" fill={C.ink} stroke="#fff" strokeWidth="2.500" strokeLinejoin="round" paintOrder="stroke" fontFamily={FONT_BODY}>70 %</text>
    </svg>
  );
}

export function Anillo({ hechas, plan }) {
  const L = 263.9;
  return (
    <svg viewBox="0 0 110 110" role="img" aria-label={`${hechas} de ${plan} entrenos`} style={{ width: "100%", height: "auto", display: "block", maxWidth: 150 }}>
      <circle cx="55" cy="55" r="42" fill="none" stroke={C.bg} strokeWidth="13" />
      <circle className="jg-anillo" cx="55" cy="55" r="42" fill="none" stroke={C.red} strokeWidth="13" strokeLinecap="round"
        strokeDasharray={L} strokeDashoffset={L * (1 - (plan ? hechas / plan : 0))} transform="rotate(-90 55 55)" />
      <text x="55" y="64" textAnchor="middle" fontSize="27" fontWeight="700" fill={C.ink} fontFamily={FONT_DISPLAY}>{hechas}/{plan}</text>
    </svg>
  );
}

export const ESTILO_FOCO = [
  { bg: C.bg, bd: C.line, fg: C.inkSoft },          // sin ver
  { bg: "#FFF8E1", bd: "#F1DFA6", fg: AMBAR },      // en estudio (el rojo queda solo para el rebrote)
  { bg: "#FCE6A0", bd: "#EDBE2B", fg: "#7A5200" },  // estudiado
  { bg: C.green, bd: C.green, fg: "#fff" },         // dominado
  { bg: C.steel, bd: C.steel, fg: "#fff" },         // imbatible
  { bg: C.ink, bd: C.ink, fg: C.yellow },           // comandante de bombero
  { bg: C.red, bd: C.red, fg: "#fff" },             // rebrote
];
export const LEYENDA = [
  [0, "Sin ver", ""], [1, "En estudio", "empezado"], [2, "Estudiado", "leído o medio tema contestado"],
  [3, "Dominado", "85 % bien"], [4, "Imbatible", "más del 95 %"], [5, "Comandante", "99 %"], [6, "Rebrote", "sin repasar"],
];
export const Galon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: "58%", height: "58%", marginTop: "14%" }}>
    <path fill="none" stroke="currentColor" strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round" d="M5 9.500l7-4.500 7 4.500M5 15l7-4.500 7 4.500M5 20.500l7-4.500 7 4.500" />
  </svg>
);
export const Estrella = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: "62%", height: "62%", marginTop: "14%" }}>
    <path fill="currentColor" d="M12 2.500l2.900 6 6.600.900-4.800 4.600 1.200 6.500L12 17.400l-5.900 3.100 1.200-6.500L2.500 9.400l6.600-.900z" />
  </svg>
);

export function Foco({ f, elegido, onClick }) {
  const s = ESTILO_FOCO[f.estado];
  return (
    <button type="button" onClick={onClick} aria-pressed={elegido} aria-label={`Tema ${f.n}: ${J.NOMBRE_ESTADO[f.estado]}${f.estado === E.EN_ESTUDIO || f.estado === E.ESTUDIADO ? `, ${pc(f.credito)} % hecho` : ""}`} title={`Tema ${f.n} · ${f.titulo}`}
      className={`jg-foco${f.estado === E.REBROTE ? " jg-rebrote" : ""}`}
      style={{ position: "relative", aspectRatio: "1", borderRadius: 5, border: `1px solid ${s.bd}`, background: s.bg, color: s.fg, padding: 0, display: "grid", placeItems: "center", outline: elegido ? `2px solid ${C.ink}` : "none", outlineOffset: 1, minWidth: 0 }}>
      <span style={f.estado === E.SIN_VER ? { fontSize: 13, fontWeight: 600 } : { position: "absolute", top: 2, left: 4, fontSize: 10, fontWeight: 600 }}>{f.n}</span>
      {f.estado === E.REBROTE && <Llama />}
      {(f.estado === E.EN_ESTUDIO || f.estado === E.ESTUDIADO) && (
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 17, lineHeight: 1, marginTop: 6 }}>{pc(f.credito)}<span style={{ fontSize: 11 }}> %</span></span>
      )}
      {f.estado === E.DOMINADO && <Check />}
      {f.estado === E.IMBATIBLE && <Galon />}
      {f.estado === E.COMANDANTE && <Estrella />}
      {(f.estado === E.EN_ESTUDIO || f.estado === E.ESTUDIADO) && (
        <span aria-hidden="true" style={{ position: "absolute", left: 3, right: 3, bottom: 3, height: 3, borderRadius: 2, background: "rgba(0,0,0,.12)", overflow: "hidden" }}>
          <span style={{ display: "block", height: "100%", width: `${pc(f.credito)}%`, background: s.fg }} />
        </span>
      )}
    </button>
  );
}
