"use client";
// El juego del Panel: la liebre (¿voy a llegar?), la cisterna (¿he hecho suficiente esta semana?),
// el mapa de focos (los 40 temas) y la racha de semanas. Diseño: claude/gamificacion-diseno.md.
// Toda la lógica está en src/lib/juego.js (funciones puras); aquí solo se juntan los datos y se pinta.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { C, FONT_DISPLAY, FONT_BODY, Card, H2, inputStyle, btnStyle, hoy } from "./ui";
import { estructura, bloquesDeTema, idsDeBloques } from "../lib/banco";
import { todasLasPreguntas } from "../lib/callejero";
import { puntosBaremo } from "../lib/baremo";
import * as F from "../lib/fisicas";
import * as J from "../lib/juego";
import {
  getJuego, guardarPerfilJuego, addEstudio, delEstudio, guardarTemasJuego, guardarSemanasJuego, getFisicas,
} from "../lib/supabase";

const E = J.ESTADO;
const AMBAR = "#B97A00";
const TONO = { ok: C.green, ambar: AMBAR, rojo: C.red };
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const diaMes = (f) => { const [, m, d] = String(f).split("-"); return `${+d} de ${MESES[+m - 1]}`; };
const diaMesCorto = (f) => { const [, m, d] = String(f).split("-"); return `${+d} ${MESES[+m - 1].slice(0, 3)}`; };
// Con año, para fechas que pueden caer lejos (la fecha objetivo puede estar a varios años)
const fechaLarga = (f) => `${diaMes(f)} de ${String(f).slice(0, 4)}`;
const fechaPista = (f, ref) => (String(f).slice(0, 4) === String(ref).slice(0, 4) ? diaMesCorto(f) : `${diaMesCorto(f)} ${String(f).slice(2, 4)}`);
const nDias = (n) => `${n} día${n === 1 ? "" : "s"}`;
const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(".", ",");
const fmtN = (n) => Math.round(n).toLocaleString("es-ES");
const TOTAL_CALLEJERO = todasLasPreguntas().length;
const pc = (x) => Math.round(x * 100);
// La ruta: en qué orden se estudian los temas
const RUTA_RECOMENDADA = J.rutaCortosPrimero(estructura.temas.map((t) => ({ n: t.n, ids: idsDeBloques(bloquesDeTema(t.n)) })));
const rutaDeTipo = (tipo, propia) => (tipo === "oficial" ? J.rutaOficial() : tipo === "propia" && J.rutaValida(propia) ? propia : RUTA_RECOMENDADA);
const NOMBRE_RUTA = { recomendada: "Recomendada: primero los temas cortos", oficial: "Orden oficial, del 1 al 40", propia: "A mi manera" };
const TIPOS_ESTUDIO = [["lectura", "Lectura"], ["esquema", "Esquema"], ["tarjetas", "Tarjetas"], ["otro", "Otro"]];

/* ============================================================
   Datos del juego (se usa una sola vez, en App, para que siga vivo en todas las pestañas)
   ============================================================ */
export function useJuego({ user, progreso, progresoCallejero, resultados, marcas, activo, listo }) {
  const HOY = hoy();
  const LUNES = J.lunesDe(HOY);
  const [d, setD] = useState(null);     // { error, perfil, estudio, temas, semanas }
  const [fis, setFis] = useState(null); // { perfil, estados, sesiones }
  const [aviso, setAviso] = useState(null);
  const uid = user?.id;

  useEffect(() => {
    if (!uid) { setD(null); return; }
    let vivo = true;
    getJuego().then((x) => { if (vivo) setD(x); }).catch((e) => { console.error(e); if (vivo) setD({ error: "error", perfil: null, estudio: [], temas: {}, semanas: [] }); });
    return () => { vivo = false; };
  }, [uid]);
  // Las sesiones físicas se registran en otra pestaña: se releen al volver al Panel
  useEffect(() => {
    if (!uid || !activo) return;
    let vivo = true;
    getFisicas().then((x) => { if (vivo) setFis(x); }).catch(() => { if (vivo) setFis({ perfil: null, estados: {}, sesiones: [] }); });
    return () => { vivo = false; };
  }, [uid, activo]);

  const ok = !!d && !d.error;
  const estudioD = d?.estudio, temasD = d?.temas;

  // ---- los 40 focos ----
  const focos = useMemo(() => {
    if (!ok || !listo) return null;
    const conEstudio = new Set(estudioD.map((s) => s.tema).filter(Boolean));
    return estructura.temas.map((t) => {
      const ids = idsDeBloques(bloquesDeTema(t.n));
      const respuestas = [];
      let bien = 0;
      for (const id of ids) {
        const p = progreso[id];
        if (!p || !p.vistas) continue;
        respuestas.push([p.ultima_fecha ? String(p.ultima_fecha) : null, !!p.ultimo_resultado]);
        if (p.ultimo_resultado) bien++;
      }
      const datos = { total: ids.length, vistas: respuestas.length, bien, estudio: conEstudio.has(t.n), respuestas };
      const ev = J.evaluarTema(datos, temasD[t.n], HOY);
      return { n: t.n, titulo: t.titulo, parte: t.parte, datos, ...ev };
    });
  }, [ok, listo, progreso, estudioD, temasD, HOY]);

  // Guarda lo que cambie de cada tema (fechas de estado y repasos)
  useEffect(() => {
    if (!focos || !uid) return;
    const cambios = focos.filter((f) => f.cambiado);
    if (!cambios.length) return;
    const filas = cambios.map((f) => ({ tema: f.n, ...f.reg }));
    setD((x) => ({ ...x, temas: { ...x.temas, ...Object.fromEntries(filas.map((r) => [r.tema, r])) } }));
    guardarTemasJuego(filas, uid);
  }, [focos, uid]);

  const m = useMemo(() => {
    if (!focos) return null;
    const estados = focos.map((f) => f.estado);
    // El avance mide trabajo (preguntas), no número de temas: así da igual por qué temas se empiece
    const pesos = focos.map((f) => f.metas.dominado);
    const trabajo = pesos.reduce((a, p) => a + p, 0);
    const A = J.avance(focos.map((f) => f.credito), pesos);
    const rutaTipo = NOMBRE_RUTA[d.perfil?.ruta_tipo] ? d.perfil.ruta_tipo : "recomendada";
    const ruta = rutaDeTipo(rutaTipo, d.perfil?.ruta);
    const perfil = d.perfil;
    const regs = focos.map((f) => f.reg);
    const fin = J.sumarDias(LUNES, 6);
    const enSemana = (f) => !!f && String(f) >= LUNES && String(f) <= fin;
    const preguntas = Object.values(progreso).filter((p) => enSemana(p.ultima_fecha)).length
      + Object.values(progresoCallejero || {}).filter((p) => enSemana(p.ultima_fecha)).length;
    const simulacros = resultados.filter((r) => r.origen === "simulacro" && enSemana(r.fecha)).length;
    const extrasDesde = perfil?.fecha_inicio || HOY;
    const litros = J.litrosSemana({ lunes: LUNES, estudio: d.estudio, preguntas, simulacros, regs, extrasDesde });

    // cuerpo: sesiones del plan de físicas de esta semana
    let cuerpo = { plan: 0, hechas: 0 };
    if (fis?.perfil) {
      try {
        const p = { ...fis.perfil, diaSoga: fis.perfil.dia_soga };
        const plan = F.planSemana(p, fis.estados || {}, HOY).dias.flatMap((x) => x.sesiones).filter((s) => !s.bloqueada).length;
        const hechas = (fis.sesiones || []).filter((s) => s.semana === LUNES).length;
        cuerpo = { plan, hechas: Math.min(plan, hechas) };
      } catch (e) { console.error("plan físicas:", e); }
    }

    const base = perfil ? J.cisternaBase(perfil.horas_semana) : 0;
    const lb = perfil ? J.liebre(perfil, A, HOY) : null;

    // semanas: cierra las pasadas que sigan abiertas
    const sesionesDe = (lunes) => (fis?.sesiones || []).filter((s) => s.semana === lunes).length;
    const semanas = d.semanas.map((s) => {
      if (s.semana >= LUNES || s.resultado) return s;
      const recalc = J.litrosSemana({ lunes: s.semana, estudio: d.estudio, regs, extrasDesde }).total;
      const litrosFin = Math.max(s.litros || 0, recalc);
      const hechas = fis ? Math.min(s.cuerpo_plan || 0, Math.max(s.cuerpo_hechas || 0, sesionesDe(s.semana))) : s.cuerpo_hechas || 0;
      return { ...s, litros: litrosFin, cuerpo_hechas: hechas, resultado: J.resultadoSemana({ litros: litrosFin, tanque: s.tanque, hechas, plan: s.cuerpo_plan }) };
    });
    const actual = semanas.find((s) => s.semana === LUNES);
    const anterior = [...semanas].reverse().find((s) => s.semana < LUNES);
    const tanque = perfil ? (actual?.tanque || J.tamanoCisterna(base, anterior?.tanque, lb.ventaja)) : 0;

    const rc = perfil ? J.racha(semanas, J.lunesDe(perfil.fecha_inicio), LUNES) : { racha: 0, comodines: 0, cumplidas: 0, mejor: 0, detalle: [] };
    const fotos = semanas.filter((s) => s.semana < LUNES && s.avance != null).map((s) => ({ fecha: J.sumarDias(s.semana, 6), avance: Number(s.avance) }));
    const lleg = perfil ? J.llegada(perfil, A, HOY, fotos) : null;

    // hitos
    const cj = Object.values(progresoCallejero || {}).filter((p) => p.vistas > 0);
    const cjInt = cj.reduce((a, p) => a + p.vistas, 0);
    const sexo = fis?.perfil?.sexo || "H";
    const aptas = ["cuerda", "nat", "r1500"].filter((p) => {
      const ms = marcas.filter((x) => x.prueba === p);
      const ult = ms[ms.length - 1];
      return ult && puntosBaremo(p, Number(ult.valor), sexo) > 0;
    }).length;
    const hs = J.hitos({
      estados,
      notasSimulacro: resultados.filter((r) => r.origen === "simulacro" && r.preguntas === 100 && r.nota != null).map((r) => Number(r.nota)),
      callejero: { vistas: cj.length, total: TOTAL_CALLEJERO, acierto: cjInt ? Math.round((100 * cj.reduce((a, p) => a + p.aciertos, 0)) / cjInt) : 0 },
      aptasFisicas: aptas,
      hayTest: resultados.length > 0 || Object.keys(progreso).length > 0,
      cumplidas: rc.cumplidas,
    });

    return {
      focos, estados, A, perfil, litros, tanque, base, cuerpo, liebre: lb, llegada: lleg, semanas, actual, racha: rc, hitos: hs,
      plan: J.planAcciones(focos.map((f) => ({ n: f.n, estado: f.estado, toca: f.toca, faltan: Math.max(0, f.metas.dominado - f.datos.bien) })), HOY, 4, ruta),
      ruta, rutaTipo, trabajo,
      vencida: !!perfil && HOY > perfil.fecha_objetivo,
    };
  }, [focos, d, fis, progreso, progresoCallejero, resultados, marcas, HOY, LUNES]);

  // Guarda la foto de la semana (con un pequeño retraso para no escribir en cada pregunta)
  useEffect(() => {
    if (!m || !m.perfil || !uid || fis === null) return;
    const t = setTimeout(() => {
      const filas = [];
      m.semanas.forEach((s, i) => {
        const o = d.semanas[i];
        if (o && s.resultado !== o.resultado) filas.push(s);
      });
      const nueva = {
        semana: LUNES, litros: m.litros.total, tanque: m.tanque, cuerpo_hechas: m.cuerpo.hechas, cuerpo_plan: m.cuerpo.plan,
        avance: Math.round(m.A * 10000) / 10000, resultado: null,
      };
      const a = m.actual;
      if (!a || a.litros !== nueva.litros || a.tanque !== nueva.tanque || a.cuerpo_hechas !== nueva.cuerpo_hechas
        || a.cuerpo_plan !== nueva.cuerpo_plan || Math.abs(Number(a.avance) - nueva.avance) > 0.00005) filas.push(nueva);
      if (!filas.length) return;
      setD((x) => {
        const por = Object.fromEntries(x.semanas.map((s) => [s.semana, s]));
        for (const f of filas) por[f.semana] = f;
        return { ...x, semanas: Object.values(por).sort((p, q) => (p.semana < q.semana ? -1 : 1)) };
      });
      guardarSemanasJuego(filas, uid);
    }, 1200);
    return () => clearTimeout(t);
  }, [m, d, fis, uid, LUNES]);

  // Perfiles de la primera versión (avance medido por número de temas): la liebre vuelve a salir
  // de donde está hoy el alumno, ya medido por trabajo. Se hace una sola vez.
  const alDia = useRef(false);
  useEffect(() => {
    if (!m || !m.perfil || !uid || m.perfil.medida === 2 || alDia.current) return;
    alDia.current = true;
    const p = m.perfil;
    const fila = {
      fecha_inicio: p.fecha_inicio, fecha_objetivo: p.fecha_objetivo, horas_semana: p.horas_semana,
      avance_inicial: Math.round(m.A * 10000) / 10000, ruta_tipo: p.ruta_tipo || "recomendada", ruta: p.ruta || null, medida: 2,
    };
    setD((x) => ({ ...x, perfil: { ...x.perfil, ...fila } }));
    guardarPerfilJuego(fila, uid).catch((e) => console.error("poner al día el perfil:", e));
  }, [m, uid]);

  // ---- avisos: lo que acaba de pasar, en una línea ----
  const previo = useRef(null);
  useEffect(() => {
    if (!m || !m.perfil) { previo.current = null; return; }
    const ahora = { estados: m.estados, litros: m.litros.total, tanque: m.tanque, ventaja: m.liebre.ventaja, objetivo: m.perfil.fecha_objetivo };
    const p = previo.current;
    previo.current = ahora;
    if (!p || p.objetivo !== ahora.objetivo) return;
    const partes = [];
    m.estados.forEach((e, i) => {
      if (e === p.estados[i]) return;
      if (e === E.REBROTE) partes.push(`Rebrote en el tema ${i + 1}: un repaso de 10 preguntas lo apaga`);
      else if (p.estados[i] === E.REBROTE) partes.push(`Rebrote apagado en el tema ${i + 1}`);
      else if (e > p.estados[i]) partes.push(e === E.COMANDANTE ? `Tema ${i + 1}: Comandante de bombero` : `Tema ${i + 1} pasa a ${J.NOMBRE_ESTADO[e]}`);
    });
    const cruza = (u) => p.litros < u * p.tanque && ahora.litros >= u * ahora.tanque;
    if (cruza(1)) partes.push("Cisterna llena: semana hecha");
    else if (cruza(J.CFG.SEMANA_CORTA)) partes.push("Pasas del 70 %: la racha ya no se rompe");
    if (!partes.length) return;
    const gana = ahora.ventaja - p.ventaja;
    if (gana >= 0.05) partes.push(`le ganas ${f1(gana)} días a la liebre`);
    const dl = ahora.litros - p.litros;
    setAviso({ id: Date.now(), litros: dl > 0 ? dl : 0, texto: partes.join(" · ") });
  }, [m]);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 6000);
    return () => clearTimeout(t);
  }, [aviso]);

  // ---- acciones ----
  const acciones = {
    async guardarPerfil({ fecha_objetivo, horas_semana, reiniciar }) {
      const nuevo = !d.perfil || reiniciar;
      const fila = {
        fecha_inicio: nuevo ? HOY : d.perfil.fecha_inicio,
        avance_inicial: nuevo ? Math.round((m?.A || 0) * 10000) / 10000 : d.perfil.avance_inicial,
        fecha_objetivo, horas_semana,
        ruta_tipo: d.perfil?.ruta_tipo || "recomendada", ruta: d.perfil?.ruta || null, medida: 2,
      };
      const perfil = await guardarPerfilJuego(fila, uid);
      const cambiaHoras = !d.perfil || Number(d.perfil.horas_semana) !== Number(horas_semana);
      setD((x) => ({
        ...x, perfil,
        // con otras horas, la cisterna de esta semana vuelve a su tamaño base
        semanas: cambiaHoras ? x.semanas.map((s) => (s.semana === LUNES ? { ...s, tanque: J.cisternaBase(horas_semana) } : s)) : x.semanas,
      }));
    },
    async guardarRuta({ tipo, ruta }) {
      const p = d.perfil;
      const perfil = await guardarPerfilJuego({
        fecha_inicio: p.fecha_inicio, fecha_objetivo: p.fecha_objetivo, horas_semana: p.horas_semana, avance_inicial: p.avance_inicial,
        ruta_tipo: tipo, ruta: tipo === "propia" ? ruta : null, medida: p.medida === 2 ? 2 : 1,
      }, uid);
      setD((x) => ({ ...x, perfil }));
    },
    async apuntarEstudio({ tema, tipo, minutos }) {
      const fila = await addEstudio({ fecha: HOY, tema: tema || null, tipo, minutos }, uid);
      setD((x) => ({ ...x, estudio: [fila, ...x.estudio] }));
      const l = Math.round(minutos * J.CFG.L_MINUTO);
      const total = (m?.litros.total || 0) + l;
      setAviso({ id: Date.now(), litros: l, texto: m?.tanque ? `Cisterna al ${Math.min(999, Math.round((100 * total) / m.tanque))} %` : "Estudio apuntado" });
    },
    async borrarEstudio(id) {
      await delEstudio(id);
      setD((x) => ({ ...x, estudio: x.estudio.filter((s) => s.id !== id) }));
    },
    marcarCasilla(tema, campo, valor) {
      const reg = { ...J.regVacio(), ...(d.temas[tema] || {}), [campo]: valor };
      delete reg.tema;
      setD((x) => ({ ...x, temas: { ...x.temas, [tema]: { tema, ...reg } } }));
      guardarTemasJuego([{ tema, ...reg }], uid);
    },
  };

  return { cargando: !d || (ok && !m), error: d?.error || null, HOY, LUNES, estudio: d?.estudio || [], aviso, ...(m || {}), ...acciones };
}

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
const CSS = `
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
function Info({ titulo, children }) {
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
const P = ({ children }) => <p style={{ margin: 0 }}>{children}</p>;
const B = ({ children }) => <strong style={{ color: C.ink }}>{children}</strong>;
const InfoRacha = () => (
  <Info titulo="Por qué con el 70 % no pierdes la racha">
    <P>La racha cuenta las semanas seguidas en las que llenas la cisterna entera. Cada semana acaba de una de estas tres formas:</P>
    <P><B>Llenas el 100 %.</B> La racha sube una semana.</P>
    <P><B>Te quedas entre el 70 % y el 99 %.</B> La racha se queda como estaba: ni sube ni se pierde.</P>
    <P><B>No llegas al 70 %.</B> La racha vuelve a cero, salvo que tengas un comodín.</P>
    <P><B>Para qué sirve el tramo del medio.</B> Si llevas ocho semanas cumpliendo y una te sale al 85 % porque has tenido un imprevisto, no sería justo borrarlo todo. Y así, aunque la semana venga torcida, sigue mereciendo la pena estudiar para salvar lo que llevas.</P>
    <P><B>Por qué no suma.</B> Porque una semana al 70 % no es una semana cumplida. Si sumara, bastaría con hacer siempre el 70 %.</P>
  </Info>
);

const InfoNiveles = () => (
  <Info titulo="Niveles de un tema">
    <P>Cada tema sube de nivel según cuántas de <B>todas sus preguntas</B> tienes bien. Cuenta la última vez que contestaste cada una.</P>
    <P><B>En estudio.</B> Lo has empezado: has contestado alguna pregunta o has cronometrado estudio. Cuenta un 20 %.</P>
    <P><B>Estudiado.</B> Has marcado lectura y esquema, o has contestado la mitad de sus preguntas. Cuenta un 40 %, y desde ahí sube con cada pregunta que tienes bien.</P>
    <P><B>Dominado: el 85 % bien.</B> El tema está terminado y cuenta entero.</P>
    <P><B>Imbatible: más del 95 % bien.</B> Es un galón: no hace falta para llegar a tu fecha.</P>
    <P><B>Comandante de bombero: el 99 % bien.</B> El galón más alto.</P>
    <P><B>Rebrote.</B> Un tema dominado que no has repasado a tiempo, o cuyo repaso has fallado. Cuenta la mitad hasta que lo repases: 10 preguntas o más del tema con el 80 %. Los repasos tocan a los 7 días, a los 30 y luego cada 30.</P>
    <P>El porcentaje de cada casilla es cuánto llevas hecho de ese tema.</P>
  </Info>
);

const Que = ({ children }) => <p style={{ color: C.inkSoft, fontSize: 13, lineHeight: 1.35, margin: "-4px 0 10px" }}>{children}</p>;
const Cifra = ({ n, children }) => (
  <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 28, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
    {n} <small style={{ fontFamily: FONT_BODY, fontWeight: 500, fontSize: 13, color: C.inkSoft }}>{children}</small>
  </div>
);

const Llama = ({ size = "58%" }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: size, height: size, marginTop: "14%" }}>
    <path fill="currentColor" d="M12.3 1.5c.6 3.6 5.7 6.2 5.7 12a6 6 0 0 1-12 0c0-2.3 1-4 2.3-5.3.2 1.7.9 2.8 2 3.2-.5-3.700.3-7.100 2-9.900z" />
    <path fill="#fff" opacity=".55" d="M12 12.500c1.400 1.600 2.500 2.800 2.500 4.600a2.500 2.500 0 0 1-5 0c0-1.800 1.100-3 2.500-4.600z" />
  </svg>
);
const Gota = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: "58%", height: "58%", marginTop: "14%" }}>
    <path fill="currentColor" d="M12 2.500s6.500 7.300 6.500 12a6.500 6.500 0 0 1-13 0c0-4.700 6.500-12 6.500-12z" />
    <path fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="1.600" strokeLinecap="round" d="M8.800 14.800a3.300 3.300 0 0 0 2.600 3.200" />
  </svg>
);
const Check = ({ style }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={style || { width: "58%", height: "58%", marginTop: "14%" }}>
    <path fill="none" stroke="currentColor" strokeWidth="3.200" strokeLinecap="round" strokeLinejoin="round" d="M5 12.800l4.600 4.600L19 7.400" />
  </svg>
);
const Escudo = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: 38, height: 38, flexShrink: 0 }}>
    <path fill={C.yellow} d="M12 2l8 3v6.500c0 5-3.400 8.800-8 10.500-4.600-1.700-8-5.500-8-10.500V5z" />
    <path fill="none" stroke={C.ink} strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" d="M8.300 12.200l2.700 2.700 4.800-5.300" />
  </svg>
);

// La pista: la liebre va por arriba al ritmo necesario; tú, por abajo, donde te pone tu avance.
function Pista({ lb, perfil }) {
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

function Cisterna({ p }) {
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

function Anillo({ hechas, plan }) {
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

const ESTILO_FOCO = [
  { bg: C.bg, bd: C.line, fg: C.inkSoft },          // sin ver
  { bg: "#FFF8E1", bd: "#F1DFA6", fg: AMBAR },      // en estudio (el rojo queda solo para el rebrote)
  { bg: "#FCE6A0", bd: "#EDBE2B", fg: "#7A5200" },  // estudiado
  { bg: C.green, bd: C.green, fg: "#fff" },         // dominado
  { bg: C.steel, bd: C.steel, fg: "#fff" },         // imbatible
  { bg: C.ink, bd: C.ink, fg: C.yellow },           // comandante de bombero
  { bg: C.red, bd: C.red, fg: "#fff" },             // rebrote
];
const LEYENDA = [
  [0, "Sin ver", ""], [1, "En estudio", "empezado"], [2, "Estudiado", "leído o medio tema contestado"],
  [3, "Dominado", "85 % bien"], [4, "Imbatible", "más del 95 %"], [5, "Comandante", "99 %"], [6, "Rebrote", "sin repasar"],
];
const Galon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: "58%", height: "58%", marginTop: "14%" }}>
    <path fill="none" stroke="currentColor" strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round" d="M5 9.500l7-4.500 7 4.500M5 15l7-4.500 7 4.500M5 20.500l7-4.500 7 4.500" />
  </svg>
);
const Estrella = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: "62%", height: "62%", marginTop: "14%" }}>
    <path fill="currentColor" d="M12 2.500l2.900 6 6.600.900-4.800 4.600 1.200 6.500L12 17.400l-5.900 3.100 1.200-6.500L2.500 9.400l6.600-.900z" />
  </svg>
);

function Foco({ f, elegido, onClick }) {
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

/* ============================================================
   La pantalla
   ============================================================ */
export function Hoy({ juego, onTest, onSimulacro, onFisicas }) {
  const j = juego;
  const [sel, setSel] = useState(null);
  const [ajustes, setAjustes] = useState(false);
  const [verRuta, setVerRuta] = useState(false);

  if (j.cargando) return null;
  if (j.error)
    return (
      <Card style={{ borderLeft: `6px solid ${C.yellow}` }}>
        <H2>Tu ritmo, pendiente de activar</H2>
        <p style={{ fontSize: 14, color: C.inkSoft, margin: 0 }}>
          Falta aplicar la migración 11 en Supabase (<code>supabase/migracion_11.sql</code>). En cuanto esté, aquí verás la liebre, la cisterna y el mapa de focos.
        </p>
      </Card>
    );

  const siguiente = j.plan[0];
  const elegido = sel ?? siguiente.tema ?? 1;
  const foco = j.focos[elegido - 1];
  const hacer = (a) => (a.tipo === "simulacro" ? onSimulacro() : onTest(a.tema));

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <style>{CSS}</style>

      {!j.perfil && <Alta j={j} />}
      {j.perfil && <ResumenSemana j={j} />}

      {j.perfil && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14 }}>
          <Card>
            <H2>La liebre</H2>
            <Que>Corre al ritmo justo para llegar a tu fecha. Si vas por delante de ella, llegas.</Que>
            <p style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 36, lineHeight: 1, margin: 0, color: TONO[j.liebre.tono] }}>
              {j.liebre.dias === 0 ? "Vas al paso de la liebre" : `Vas ${nDias(Math.abs(j.liebre.dias))} por ${j.liebre.dias > 0 ? "delante" : "detrás"}`}
            </p>
            <p style={{ fontSize: 14, margin: "8px 0 2px" }}>
              Tu fecha es el <strong>{fechaLarga(j.perfil.fecha_objetivo)}</strong>. Para llegar bien, el temario tiene que estar dominado el <strong>{fechaLarga(j.liebre.fechaTemario)}</strong>; lo que queda después es para simulacros.
            </p>
            <p style={{ fontSize: 14, margin: "0 0 6px", color: C.inkSoft }}>
              {j.llegada.hecho ? "Ya tienes el temario dominado."
                : j.llegada.fecha ? <>Al ritmo que llevas, lo acabarías el <strong style={{ color: C.ink }}>{fechaLarga(j.llegada.fecha)}</strong>.</>
                : j.llegada.motivo === "parado" ? "En las últimas semanas no has avanzado, así que todavía no hay fecha estimada."
                : "Dentro de dos semanas, cuando haya datos, te diremos en qué fecha lo acabarías al ritmo que llevas."}
            </p>
            <Pista lb={j.liebre} perfil={j.perfil} />
            <p style={{ color: C.inkSoft, fontSize: 12, margin: "2px 0 0", display: "flex", gap: "2px 14px", flexWrap: "wrap" }}>
              <span><span style={{ color: C.steel }}>◆</span> temario dominado</span>
              <span><span style={{ color: C.ink }}>⚑</span> tu fecha</span>
              <span>arriba, la liebre; abajo, tú</span>
            </p>
            <p style={{ color: C.inkSoft, fontSize: 13, margin: "4px 0 0" }}>
              Día {fmtN(Math.min(j.liebre.dia + 1, j.liebre.total))} de {fmtN(j.liebre.total)} hasta tu fecha · llevas hecho el {Math.round(j.A * 100)} % del trabajo. Cuenta las preguntas que tienes bien, no el número de temas: un tema largo pesa más que uno corto.
            </p>
            {(j.vencida || j.liebre.recalcular) && (
              <p style={{ fontSize: 13, margin: "8px 0 0", padding: "8px 10px", background: "#FFF6DB", border: `1px solid ${C.yellow}`, borderRadius: 5 }}>
                {j.vencida ? "Tu fecha objetivo ya ha pasado. " : "Vas más de tres semanas por detrás. "}
                Puedes mover la fecha o subir las horas: <button type="button" onClick={() => setAjustes(true)} style={{ background: "none", border: "none", padding: 0, color: C.steel, textDecoration: "underline", fontSize: 13, fontFamily: FONT_BODY }}>recalcular</button>.
              </p>
            )}
          </Card>

          <div style={{ display: "grid", gridTemplateColumns: j.cuerpo.plan ? "1.55fr 1fr" : "1fr", gap: 14 }}>
            <Card style={{ display: "grid", gap: 6, alignContent: "start" }}>
              <H2>Cisterna <InfoRacha /></H2>
              <Que>Tu trabajo de la semana. Cada minuto de estudio y cada pregunta echan litros. Llena es semana hecha.</Que>
              <Cisterna p={j.litros.total / j.tanque} />
              <Cifra n={fmtN(j.litros.total)}>de {fmtN(j.tanque)} litros</Cifra>
              <div style={{ color: C.inkSoft, fontSize: 13 }}>
                {j.litros.total >= j.tanque ? "Llena. Puedes parar."
                  : j.litros.total >= J.CFG.SEMANA_CORTA * j.tanque ? `Pasas del 70 %: la racha no se rompe. Faltan ${fmtN(j.tanque - j.litros.total)} litros para llenarla.`
                  : `Faltan ${fmtN(j.tanque - j.litros.total)} litros. Con el 70 % ya no rompes la racha.`}
                {j.tanque > j.base && ` Esta semana es más grande porque vas por detrás.`}
              </div>
              <div style={{ color: C.inkSoft, fontSize: 12 }}>
                Estudio {fmtN(j.litros.estudio)} · preguntas {fmtN(j.litros.preguntas)} · extras {fmtN(j.litros.extra)}
              </div>
            </Card>
            {j.cuerpo.plan > 0 && (
              <Card style={{ display: "grid", gap: 6, alignContent: "start" }}>
                <H2>Cuerpo</H2>
                <Que>Tus entrenos de la semana.</Que>
                <Anillo hechas={j.cuerpo.hechas} plan={j.cuerpo.plan} />
                <div style={{ color: C.inkSoft, fontSize: 13 }}>hechos de los que tocan</div>
                <button type="button" onClick={onFisicas} style={{ ...btnStyle("transparent", C.ink), border: `1px solid ${C.line}`, fontSize: 12, padding: "5px 8px" }}>Ver plan</button>
              </Card>
            )}
          </div>
        </div>
      )}

      <button type="button" onClick={() => hacer(siguiente)}
        style={{ width: "100%", border: "none", borderRadius: 6, background: C.red, color: "#fff", padding: "14px 16px", textAlign: "left", display: "flex", alignItems: "center", gap: 12, fontFamily: FONT_BODY }}>
        <span style={{ flex: 1 }}>
          <small style={{ display: "block", fontSize: 11, letterSpacing: 1, textTransform: "uppercase", opacity: 0.85 }}>Siguiente mejor acción</small>
          <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 22, lineHeight: 1.1, letterSpacing: 0.5, display: "block" }}>{siguiente.texto}</span>
          <span style={{ display: "block", fontSize: 13, marginTop: 4, opacity: 0.95 }}>{siguiente.motivo}</span>
        </span>
        <svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: 30, height: 30, flexShrink: 0 }}>
          <circle cx="12" cy="12" r="11" fill="#fff" fillOpacity=".18" /><path fill="none" stroke="#fff" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" d="M10 7l5 5-5 5" />
        </svg>
      </button>

      {verRuta && <RutaEditor j={j} onCerrar={() => setVerRuta(false)} />}
      {(j.plan.length > 1 || j.perfil) && (
        <Card style={{ padding: "12px 18px" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 2 }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 16, letterSpacing: 1, textTransform: "uppercase", flex: 1 }}>Y después</div>
            {j.perfil && <button type="button" id="jg-ver-ruta" onClick={() => setVerRuta(true)} style={{ ...btnStyle("transparent", C.ink), border: `1px solid ${C.line}`, fontSize: 13, padding: "6px 10px" }}>Ver o cambiar mi ruta</button>}
          </div>
          <Que>Primero se apagan los rebrotes y se hacen los repasos que tocan. Después se sigue tu ruta, tema a tema, hasta dominar cada uno. Tu ruta: <strong style={{ color: C.ink }}>{NOMBRE_RUTA[j.rutaTipo]}</strong>.</Que>
          <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
            {j.plan.slice(1).map((a, i) => (
              <li key={`${a.tipo}-${a.tema}`} style={{ display: "flex", gap: 10, alignItems: "center", borderTop: `1px solid ${C.line}`, paddingTop: 6 }}>
                <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 20, color: C.inkSoft, width: 22, flexShrink: 0 }}>{i + 2}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontWeight: 600, fontSize: 14 }}>{a.texto}</span>
                  <span style={{ display: "block", fontSize: 13, color: C.inkSoft }}>{a.motivo}</span>
                </span>
                <button type="button" onClick={() => hacer(a)} style={{ ...btnStyle("transparent", C.ink), border: `1px solid ${C.line}`, fontSize: 13, padding: "6px 10px", flexShrink: 0 }}>Hacer</button>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14, alignItems: "start" }}>
        <Card>
          <div id="jg-mapa" />
          <H2>Mapa de focos <InfoNiveles /></H2>
          <Que>Cada casilla es un tema. El número grande es cuánto llevas hecho de ese tema. En verde, los terminados; en rojo, solo los que hay que repasar ya. Toca uno para ver qué le falta.</Que>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: C.inkSoft, marginBottom: 6 }}>
            <span>Parte I · primera fila</span><span>Parte II · temas 9 a 40</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 5 }}>
            {j.focos.map((f) => <Foco key={f.n} f={f} elegido={f.n === elegido} onClick={() => setSel(f.n)} />)}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", marginTop: 10, fontSize: 12, color: C.inkSoft }}>
            {LEYENDA.map(([e, t, cuanto]) => (
              <span key={e} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <i style={{ width: 11, height: 11, borderRadius: 3, border: `1px solid ${ESTILO_FOCO[e].bd}`, background: ESTILO_FOCO[e].bg, flexShrink: 0 }} />
                <span><span style={{ color: C.ink, fontWeight: 600 }}>{t}</span>{cuanto ? ` · ${cuanto}` : ""}</span>
              </span>
            ))}
          </div>
        </Card>

        <div style={{ display: "grid", gap: 14 }}>
          <DetalleTema f={foco} j={j} recomendado={sel == null} onTest={() => onTest(foco.n)} />
          {/* el cronómetro se pone solo en el tema elegido arriba */}
          <Estudio j={j} temaInicial={elegido} key={elegido} />
        </div>
      </div>

      {j.perfil && (
        <Card>
          <H2>Racha e hitos <InfoRacha /></H2>
          <Que>Semanas seguidas con la cisterna llena{j.cuerpo.plan ? " y los entrenos hechos" : ""}. Un comodín salva una semana mala.</Que>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <Escudo />
            <div>
              <Cifra n={j.racha.racha}>semana{j.racha.racha === 1 ? "" : "s"} seguida{j.racha.racha === 1 ? "" : "s"}</Cifra>
              <div style={{ color: C.inkSoft, fontSize: 13 }}>
                {j.racha.comodines ? `Comodines guardados: ${j.racha.comodines}.` : "Sin comodines. Ganas uno cada 6 semanas cumplidas."}
                {j.racha.mejor > j.racha.racha ? ` Tu mejor racha: ${j.racha.mejor}.` : ""}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
            {j.hitos.map((h) => (
              <span key={h.id} title={h.detalle || ""}
                style={{ fontSize: 12, border: `1px solid ${h.hecho ? C.green : C.line}`, borderRadius: 99, padding: "4px 10px", color: h.hecho ? C.green : C.inkSoft, fontWeight: h.hecho ? 600 : 400, display: "inline-flex", gap: 6, alignItems: "center" }}>
                {h.hecho && <Check style={{ width: 12, height: 12 }} />}{h.titulo}
              </span>
            ))}
          </div>
        </Card>
      )}

      <Card style={{ padding: "12px 18px" }}>
        <details>
          <summary style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 16, letterSpacing: 1, textTransform: "uppercase", cursor: "pointer" }}>Cómo funciona</summary>
          <div style={{ fontSize: 14, color: C.inkSoft, display: "grid", gap: 8, marginTop: 10, maxWidth: 680 }}>
            <p style={{ margin: 0 }}><strong style={{ color: C.ink }}>Niveles de un tema.</strong> En estudio: lo has empezado. Estudiado: has marcado lectura y esquema, o has contestado la mitad de sus preguntas. Dominado: tienes bien el 85 % de todas sus preguntas. Imbatible: más del 95 %. Comandante de bombero: el 99 %. Cuenta la última vez que contestaste cada pregunta.</p>
            <p style={{ margin: 0 }}><strong style={{ color: C.ink }}>Un tema está terminado al dominarlo.</strong> Leer y esquematizar cuenta hasta el 40 %. El resto sube poco a poco con cada pregunta que tienes bien. Imbatible y Comandante son galones: no te retrasan si no llegas.</p>
            <p style={{ margin: 0 }}><strong style={{ color: C.ink }}>Repasos.</strong> Un tema dominado se repasa a los 7 días y a los 30, y luego cada 30: 10 preguntas o más del tema con el 80 %. Si fallas el repaso o lo dejas pasar más de una semana, rebrota y cuenta la mitad hasta que lo repases.</p>
            <p style={{ margin: 0 }}><strong style={{ color: C.ink }}>Litros.</strong> 1 por minuto de estudio cronometrado aquí, 1,5 por pregunta contestada, 50 más por simulacro completo, 20 por repaso superado, 30 cuando un tema pasa a Estudiado, 60 cuando lo dominas y 30 por cada galón.</p>
            <p style={{ margin: 0 }}><strong style={{ color: C.ink }}>La semana.</strong> Va de lunes a domingo. Cisterna llena{j.cuerpo?.plan ? " y entrenos hechos" : ""}: suma a la racha. Con el 70 %, ni suma ni rompe. Por debajo, la racha vuelve a cero salvo que tengas un comodín.</p>
            <p style={{ margin: 0 }}><strong style={{ color: C.ink }}>La liebre.</strong> Sale de donde estabas el día que empezaste y llega al 100 % del trabajo unas semanas antes de tu fecha, para dejar el final a los simulacros. Mide trabajo (preguntas que tienes bien), no número de temas, así que da igual por qué temas empieces. Si vas más de 7 días por detrás, la cisterna de la semana siguiente crece un 10 %.</p>
          </div>
        </details>
        {j.perfil && (
          <div style={{ marginTop: 10 }}>
            {!ajustes
              ? <button type="button" onClick={() => setAjustes(true)} style={{ background: "none", border: "none", padding: 0, color: C.steel, textDecoration: "underline", fontSize: 13, fontFamily: FONT_BODY }}>Cambiar mi fecha o mis horas</button>
              : <FormPerfil j={j} onHecho={() => setAjustes(false)} />}
          </div>
        )}
      </Card>
    </div>
  );
}

/* ---------- la ruta: verla, elegir una o hacerla a mano ---------- */
function RutaEditor({ j, onCerrar }) {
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

/* ---------- alta y ajustes ---------- */
function Alta({ j }) {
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

function FormPerfil({ j, onHecho }) {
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
const TXT_RESULTADO = { cumplida: "Semana cumplida", corta: "Semana corta", perdida: "Semana perdida" };
function ResumenSemana({ j }) {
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

/* ---------- detalle del tema elegido ---------- */
function DetalleTema({ f, j, recomendado, onTest }) {
  const d = f.datos;
  const reg = f.reg;
  const mt = f.metas;
  const s = ESTILO_FOCO[f.estado];
  const bien = `tienes bien ${fmtN(d.bien)} de ${fmtN(d.total)}`;
  const repaso = f.toca ? (f.toca <= j.HOY ? "Te toca repaso: 10 preguntas o más del tema con el 80 %." : `Repaso el ${diaMes(f.toca)}.`) : "";
  let falta;
  if (f.estado === E.SIN_VER) falta = "Empieza con un test o pon el cronómetro y estudia un rato.";
  else if (f.estado === E.EN_ESTUDIO || f.estado === E.ESTUDIADO)
    falta = `Para dominarlo necesitas tener bien ${fmtN(mt.dominado)} de sus ${fmtN(d.total)} preguntas, el 85 %. Llevas ${fmtN(d.bien)}: te faltan ${fmtN(mt.dominado - d.bien)}.${f.estado === E.EN_ESTUDIO ? " Leerlo y hacer el esquema ya cuenta un 40 %." : ""}`;
  else if (f.estado === E.DOMINADO) falta = `Tema terminado: ${bien}. ${repaso} Imbatible con ${fmtN(mt.imbatible)} bien (te faltan ${fmtN(mt.imbatible - d.bien)}).`;
  else if (f.estado === E.IMBATIBLE) falta = `Más del 95 %: ${bien}. ${repaso} Comandante de bombero con ${fmtN(mt.comandante)} bien (te faltan ${fmtN(mt.comandante - d.bien)}).`;
  else if (f.estado === E.COMANDANTE) falta = `El 99 %: ${bien}. ${repaso}`;
  else falta = f.fallado ? `En el repaso llevas un ${f.repasoPct} % en ${f.repasoN} preguntas. Súbelo al 80 % y se apaga.` : `El repaso tocaba el ${diaMes(f.toca)}. Un test de 10 preguntas con el 80 % lo apaga.`;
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
const CLAVE_CRONO = "juegoCrono";
const leerCrono = () => { try { return JSON.parse(localStorage.getItem(CLAVE_CRONO) || "null"); } catch { return null; } };
function Estudio({ j, temaInicial }) {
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
