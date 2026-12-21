"use client";
// Pestaña «Callejero»: la segunda prueba del primer ejercicio (base 9.4.C): 50 preguntas + 5 de reserva,
// 3 opciones, 30 minutos, +0,10 / −0,025, nota sobre 5 y mínimo 2,5.
// Banco fijo de preguntas sobre el Anexo III vigente (rectificación del 1/12/2026), la malla básica y los
// puntos de referencia. El banco y las fichas se descargan al abrir la pestaña (no van en el paquete inicial).
import React, { useState, useMemo, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import { C, FONT_DISPLAY, FONT_BODY, Card, H2, StripeBar, Vacio, Beta, inputStyle, btnStyle, hoy } from "./ui";
import { Quiz, Resultado } from "./Temario";
import { esCallejero, idAviso, SenalarPregunta } from "./Avisos";
import { addResultado, guardarProgresoCallejero, getCallejeroRetiradas } from "../lib/supabase";
import { corregir } from "../lib/banco";
import {
  PRUEBA, REPARTO, REPARTO_RESERVA, TIPOS, NOMBRE_TIPO, nombreSubtipo, CRITERIOS, ORIGEN, AVISO_SENTIDOS,
  elegirSimulacro, corregirSimulacro, elegirPractica, falladas as listaFalladas, avance, filasProgreso, usosDeProgreso,
  idsRetirados, visibles, fmtNota, fmtMiles, coincide,
} from "../lib/callejero";
import { resumen, bancoCallejero, estudioCallejero } from "../lib/callejeroDatos";

// El mapa 3D pesa: se descarga solo al abrirlo
const cargandoMapa = () => <p style={{ fontSize: 14, color: C.inkSoft }}>Cargando el mapa…</p>;
const ExplorarMapa = dynamic(() => import("./MapaCallejero").then((m) => m.ExplorarMapa), { ssr: false, loading: cargandoMapa });
const MapaPregunta = dynamic(() => import("./MapaCallejero").then((m) => m.MapaPregunta), { ssr: false, loading: cargandoMapa });

const fmtN = fmtMiles;
const LETRAS = "abc";
const COLOR_TIPO = { ubicacion: C.red, disposicion: C.steel, trayecto: "#7A5200" };

// Respaldo local de «en cuántos simulacros ha salido» por si la migración 14 aún no está aplicada
const claveUsos = (u) => `cj-usos-${u}`;
const leerUsos = (u) => { try { return JSON.parse(localStorage.getItem(claveUsos(u)) || "{}"); } catch { return {}; } };
const guardarUsos = (u, usos) => { try { localStorage.setItem(claveUsos(u), JSON.stringify(usos)); } catch { /* sin espacio */ } };

export function Callejero({ user, progreso, setProgreso, resultados, setResultados, avisos = [], onAviso, arranque = null, onArranque, onPlan }) {
  const [banco, setBanco] = useState(null);
  const [error, setError] = useState(null);
  const [intento, setIntento] = useState(0);
  const [retiradas, setRetiradas] = useState(() => new Set());
  const [vista, setVista] = useState("practicar"); // practicar | estudiar | mapa
  const [foco, setFoco] = useState(null); // lo que se abre al pasar de la ficha al mapa o al revés: { tipo, id }
  const [conMapa, setConMapa] = useState(false); // en la práctica, el mapa sigue abierto de una pregunta a otra
  const [quiz, setQuiz] = useState(null);
  const [aviso, setAviso] = useState("");
  const progresoRef = useRef(progreso);
  progresoRef.current = progreso;

  useEffect(() => {
    let vivo = true;
    setError(null);
    bancoCallejero().then((b) => vivo && setBanco(b)).catch((e) => { console.error("callejero:", e); if (vivo) setError(e); });
    getCallejeroRetiradas().then((r) => vivo && setRetiradas(idsRetirados(r)));
    return () => { vivo = false; };
  }, [intento]);

  // «⚑ Señalar esta pregunta» (los avisos van con id «callejero:CJ-…» y la pregunta tal como se vio)
  const avisoPor = useMemo(() => Object.fromEntries(avisos.filter((a) => esCallejero(a.pregunta_id)).map((a) => [a.pregunta_id, a])), [avisos]);
  const senalar = { user, avisoPor, onAviso };

  function empezar(preguntas, { titulo, modo = "practica", limite = null, desdePlan = false, simulacro = false }) {
    setAviso("");
    if (!preguntas.length) { setAviso("No hay preguntas que cumplan ese criterio. Prueba con «Inteligente» o «Al azar»."); return; }
    setQuiz({ titulo, modo, limite, origen: "callejero", preguntas, inicio: Date.now(), desdePlan, simulacro });
    window.scrollTo({ top: 0 });
  }

  // Tarea del plan de hoy: lo que aún no tienes bien; si no hay tantas, el criterio inteligente
  useEffect(() => {
    if (!arranque || !banco) return;
    onArranque?.();
    const n = Math.max(1, arranque.n || 20);
    let qs = elegirPractica({ preguntas: banco.preguntas, n, criterio: "pendientes", progreso, retiradas });
    if (qs.length < n) {
      const ya = new Set(qs.map((q) => q.id));
      qs = qs.concat(elegirPractica({ preguntas: banco.preguntas, n, criterio: "inteligente", progreso, retiradas }).filter((q) => !ya.has(q.id)).slice(0, n - qs.length));
    }
    empezar(qs, { titulo: `Plan de hoy · callejero · ${qs.length} preguntas`, desdePlan: true });
  }, [arranque, banco]); // eslint-disable-line react-hooks/exhaustive-deps

  function registrar(pares, opciones) {
    const prev = progresoRef.current;
    const filas = filasProgreso(pares, prev, hoy(), opciones);
    const nuevo = { ...prev };
    for (const f of filas) nuevo[f.pregunta_id] = f;
    progresoRef.current = nuevo;
    setProgreso(nuevo);
    guardarProgresoCallejero(filas, user.id);
    return nuevo;
  }

  function simulacro() {
    const usos = { ...leerUsos(user.id) };
    for (const [id, n] of Object.entries(usosDeProgreso(progreso))) usos[id] = Math.max(usos[id] || 0, n);
    try {
      const qs = elegirSimulacro({ preguntas: banco.preguntas, usos, retiradas });
      empezar(qs, { titulo: `Simulacro de callejero · ${PRUEBA.preguntas} + ${PRUEBA.reserva} de reserva · ${PRUEBA.minutos} minutos`, modo: "examen", limite: PRUEBA.minutos * 60, simulacro: true });
    } catch (e) { setAviso(e.message); }
  }

  async function terminar(respuestas) {
    const segundos = Math.max(1, Math.round((Date.now() - quiz.inicio) / 1000));
    if (quiz.simulacro) {
      const res = corregirSimulacro(quiz.preguntas, respuestas);
      const nuevo = registrar(quiz.preguntas.map((q, i) => ({ q, r: respuestas[i] })), { simulacro: true });
      const usos = leerUsos(user.id);
      for (const q of quiz.preguntas) usos[q.id] = Math.max((usos[q.id] || 0) + 1, nuevo[q.id]?.en_simulacros || 0);
      guardarUsos(user.id, usos);
      const fila = {
        fecha: hoy(), preguntas: PRUEBA.preguntas, aciertos: res.aciertos, fallos: res.fallos, blancos: res.blancos,
        nota: Math.round(res.nota * 2 * 100) / 100, // en la tabla, sobre 10 como los demás tests; en pantalla, sobre 5
        por_tema: { callejero: { simulacro: true, nota5: res.nota, apto: res.apto, porTipo: res.porTipo } }, origen: "callejero", segundos,
      };
      const r = await addResultado(fila, user.id);
      if (r) setResultados([...resultados, r]);
      setQuiz({ ...quiz, respuestas, resultado: res, guardado: !!r });
      window.scrollTo({ top: 0 });
      return;
    }
    const res = corregir(quiz.preguntas, respuestas);
    if (quiz.modo === "examen") registrar(quiz.preguntas.map((q, i) => ({ q, r: respuestas[i] })));
    const fila = { fecha: hoy(), preguntas: quiz.preguntas.length, aciertos: res.aciertos, fallos: res.fallos, blancos: res.blancos, nota: res.nota, por_tema: {}, origen: "callejero", segundos };
    const r = await addResultado(fila, user.id);
    if (r) setResultados([...resultados, r]);
    setQuiz({ ...quiz, respuestas, resultado: res, guardado: !!r });
  }

  if (quiz && !quiz.resultado)
    return <Quiz quiz={quiz} senalar={senalar} onRespuesta={(q, r) => registrar([{ q, r }])} onTerminar={terminar} onSalir={() => setQuiz(null)}
      extra={(q) => <VerEnMapa q={q} senalar={senalar} abierto={conMapa} onAbrir={setConMapa} />} />;
  if (quiz && quiz.resultado && quiz.simulacro)
    return <ResultadoSimulacro quiz={quiz} senalar={senalar} onVolver={() => setQuiz(null)}
      onRepetir={(ids) => empezar(quiz.preguntas.filter((q) => ids.includes(q.id)).map((q) => ({ ...q, reserva: false, etiqueta: q.etiqueta.replace(/^Reserva R\d · /, "Callejero · ") })), { titulo: "Callejero · repaso del simulacro" })} />;
  if (quiz && quiz.resultado)
    return (
      <Resultado quiz={quiz} senalar={senalar} onVolver={() => setQuiz(null)} textoVolver="Volver al callejero" onPlan={quiz.desdePlan && onPlan ? () => { setQuiz(null); onPlan(); } : null}
        onRepetir={(ids) => empezar(quiz.preguntas.filter((q) => ids.includes(q.id)), { titulo: "Callejero · repaso de lo fallado" })} />
    );

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14 }}>
      <Card>
        <H2>Prueba de callejero</H2>
        <p style={{ fontSize: 14, margin: "0 0 10px", color: C.inkSoft }}>
          <strong style={{ color: C.ink }}>Segunda prueba del primer ejercicio</strong> (base 9.4.C): {PRUEBA.preguntas} preguntas de 3 opciones y {PRUEBA.reserva} de reserva
          en {PRUEBA.minutos} minutos. Acierto +0,10, fallo −0,025, en blanco 0. Nota sobre 5: <strong style={{ color: C.ink }}>hay que sacar al menos 2,5</strong> o quedas eliminado.
          Entran las {fmtN(resumen.anexo.vias)} vías y los {resumen.anexo.poligonos} polígonos del Anexo III (rectificación del 1/12/2026), la malla básica, los parques, las juntas y los demás puntos de referencia.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} role="tablist" aria-label="Qué hacer">
          {[["practicar", "Practicar y simulacro"], ["estudiar", "Estudiar fichas"], ["mapa", <>Mapa 3D <Beta /></>]].map(([id, t]) => (
            <button key={id} role="tab" aria-selected={vista === id} onClick={() => { setFoco(null); setVista(id); }}
              style={{ padding: "6px 14px", borderRadius: 4, fontFamily: FONT_DISPLAY, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", fontSize: 14, border: `2px solid ${C.ink}`, background: vista === id ? C.ink : "transparent", color: vista === id ? C.yellow : C.ink }}>
              {t}
            </button>
          ))}
        </div>
      </Card>

      {error ? (
        <Card>
          <p style={{ color: C.red, fontWeight: 700, margin: "0 0 8px" }}>No se pudieron cargar las preguntas del callejero.</p>
          <p style={{ fontSize: 14, color: C.inkSoft, margin: "0 0 10px" }}>Comprueba la conexión y vuelve a intentarlo.</p>
          <button onClick={() => setIntento((n) => n + 1)} style={btnStyle()}>Reintentar</button>
        </Card>
      ) : vista === "estudiar" ? (
        <Estudio inicial={foco} onMapa={(tipo, id) => { setFoco({ tipo, id }); setVista("mapa"); }} />
      ) : vista === "mapa" ? (
        <ExplorarMapa senalar={senalar} inicial={foco?.id} onFicha={(tipo, id) => { setFoco({ tipo, id }); setVista("estudiar"); }} />
      ) : !banco ? (
        <Card><p style={{ margin: 0, color: C.inkSoft }}>Cargando las {fmtN(resumen.total)} preguntas del callejero…</p></Card>
      ) : (
        <Practicar banco={banco} progreso={progreso} retiradas={retiradas} resultados={resultados} aviso={aviso}
          onSimulacro={simulacro} onEmpezar={empezar} />
      )}

      <OrigenDatos />
    </div>
  );
}

// Botón «Ver en el mapa 3D» de una pregunta ya corregida (nunca antes: el mapa da la respuesta)
function VerEnMapa({ q, senalar, abierto: abiertoFuera = null, onAbrir = null }) {
  const [propio, setPropio] = useState(false);
  const abierto = onAbrir ? abiertoFuera : propio;
  const poner = onAbrir || setPropio;
  return (
    <div style={{ marginTop: 10 }}>
      <button onClick={() => poner(!abierto)} aria-expanded={abierto} style={{ ...btnStyle("transparent", C.steel), border: `1px solid ${C.steel}`, fontSize: 13, padding: "6px 12px", marginBottom: abierto ? 10 : 0 }}>
        {abierto ? "Cerrar el mapa" : <>Ver en el mapa 3D <Beta /></>}
      </button>
      {abierto && <MapaPregunta q={q} senalar={senalar} />}
    </div>
  );
}

/* ============ practicar, simulacro y falladas ============ */
function Practicar({ banco, progreso, retiradas, resultados, aviso, onSimulacro, onEmpezar }) {
  const [tipo, setTipo] = useState("");
  const [subtipo, setSubtipo] = useState("");
  const [n, setN] = useState(20);
  const [criterio, setCriterio] = useState("inteligente");
  const subtipos = useMemo(() => {
    const m = new Map();
    for (const q of visibles(banco.preguntas, retiradas)) if (!tipo || q.tipo === tipo) m.set(q.subtipo, (m.get(q.subtipo) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [banco, tipo, retiradas]);
  const av = useMemo(() => avance(banco.preguntas, progreso, retiradas), [banco, progreso, retiradas]);
  const fall = useMemo(() => listaFalladas(banco.preguntas, progreso, retiradas), [banco, progreso, retiradas]);
  const historial = resultados.filter((r) => r.origen === "callejero").slice(-6).reverse();
  const nombreTest = [tipo ? NOMBRE_TIPO[tipo] : "Todos los tipos", subtipo ? nombreSubtipo(subtipo) : null].filter(Boolean).join(" · ");

  const practicar = () => onEmpezar(elegirPractica({ preguntas: banco.preguntas, tipo: tipo || null, subtipo: subtipo || null, n, criterio, progreso, retiradas }), { titulo: `Callejero · ${nombreTest} · ${n} preguntas` });
  const repasar = () => onEmpezar(elegirPractica({ preguntas: banco.preguntas, n: Math.min(n, fall.length), criterio: "falladas", progreso, retiradas }), { titulo: "Callejero · repaso de falladas" });

  return (
    <>
      <Card style={{ borderTop: `6px solid ${C.ink}` }}>
        <H2>Simulacro del examen</H2>
        <p style={{ fontSize: 14, margin: "0 0 10px", color: C.inkSoft }}>
          Con el reparto del examen del 29/03/2025: <strong style={{ color: C.ink }}>{REPARTO.ubicacion - 1} de ubicación</strong> (+1 en el hueco de «otro»),{" "}
          <strong style={{ color: C.ink }}>{REPARTO.disposicion} de disposición</strong> y <strong style={{ color: C.ink }}>{REPARTO.trayecto} de trayecto</strong>, más {PRUEBA.reserva} de reserva
          ({REPARTO_RESERVA.ubicacion} + {REPARTO_RESERVA.disposicion} + {REPARTO_RESERVA.trayecto}) que no puntúan. Reloj de {PRUEBA.minutos} minutos y corrección al final con la explicación de cada pregunta.
          No se repite ninguna pregunta entre simulacros hasta que se agotan las de su tipo.
        </p>
        <button onClick={onSimulacro} style={{ ...btnStyle(C.ink, C.yellow), fontSize: 17, padding: "11px 22px" }}>Empezar simulacro · {PRUEBA.preguntas} + {PRUEBA.reserva} en {PRUEBA.minutos}′</button>
        {aviso && <p role="alert" style={{ color: C.red, fontSize: 14, margin: "10px 0 0" }}>{aviso}</p>}
      </Card>

      <Card>
        <H2>Practicar</H2>
        <p style={{ fontSize: 14, margin: "0 0 10px", color: C.inkSoft }}>Por tipo y subtipo, con la explicación después de cada respuesta.</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <select value={tipo} onChange={(e) => { setTipo(e.target.value); setSubtipo(""); }} style={inputStyle} aria-label="Tipo de pregunta">
            <option value="">Todos los tipos ({fmtN(Object.values(av).reduce((a, s) => a + s.total, 0))})</option>
            {TIPOS.map((t) => <option key={t} value={t}>{NOMBRE_TIPO[t]} ({fmtN(av[t].total)})</option>)}
          </select>
          <select value={subtipo} onChange={(e) => setSubtipo(e.target.value)} style={{ ...inputStyle, maxWidth: "100%" }} aria-label="Subtipo">
            <option value="">Todos los subtipos</option>
            {subtipos.map(([s, k]) => <option key={s} value={s}>{nombreSubtipo(s)} ({fmtN(k)})</option>)}
          </select>
          <select value={n} onChange={(e) => setN(+e.target.value)} style={inputStyle} aria-label="Número de preguntas">
            {[10, 20, 30, 50].map((x) => <option key={x} value={x}>{x} preguntas</option>)}
          </select>
          <select value={criterio} onChange={(e) => setCriterio(e.target.value)} style={inputStyle} aria-label="Qué preguntas">
            {CRITERIOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
          <button onClick={practicar} style={btnStyle()}>Empezar práctica</button>
          <button onClick={repasar} disabled={!fall.length} style={{ ...btnStyle("transparent", C.red), border: `2px solid ${C.red}`, opacity: fall.length ? 1 : 0.45 }}>
            Repasar falladas ({fmtN(fall.length)})
          </button>
        </div>
        {retiradas.size > 0 && (
          <p style={{ fontSize: 12, color: C.inkSoft, margin: "10px 0 0" }}>
            {retiradas.size === 1 ? "1 pregunta está retirada" : `${retiradas.size} preguntas están retiradas`} hasta revisarla{retiradas.size === 1 ? "" : "s"}: tiene{retiradas.size === 1 ? "" : "n"} avisos de dos o más personas.
          </p>
        )}
      </Card>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
        {TIPOS.map((t) => (
          <Card key={t} style={{ padding: 14, borderTop: `4px solid ${COLOR_TIPO[t]}` }}>
            <div style={{ fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: C.inkSoft }}>{NOMBRE_TIPO[t]} · bien</div>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 28, lineHeight: 1.1, margin: "2px 0 8px" }}>{fmtN(av[t].bien)} / {fmtN(av[t].total)}</div>
            <StripeBar pct={av[t].total ? (100 * av[t].bien) / av[t].total : 0} color={COLOR_TIPO[t]} />
            <div style={{ fontSize: 12, color: C.inkSoft, marginTop: 6 }}>{fmtN(av[t].vistas)} vistas · {fmtN(av[t].falladas)} falladas</div>
          </Card>
        ))}
      </div>

      {historial.length > 0 && (
        <Card>
          <H2>Últimos tests de callejero</H2>
          {historial.map((r) => {
            const sim = r.por_tema?.callejero?.simulacro;
            const nota5 = sim ? r.por_tema.callejero.nota5 : null;
            return (
              <div key={r.id} style={{ display: "flex", gap: 10, fontSize: 14, padding: "5px 0", borderBottom: `1px solid ${C.line}`, alignItems: "baseline", flexWrap: "wrap" }}>
                <span style={{ color: C.inkSoft, minWidth: 70 }}>{String(r.fecha).split("-").reverse().join("/")}</span>
                <span style={{ flex: 1 }}>{sim ? "Simulacro · " : ""}{r.aciertos} de {r.preguntas} · {r.fallos} fallos</span>
                {sim
                  ? <strong style={{ color: nota5 >= PRUEBA.minimo ? C.green : C.red }}>{fmtNota(nota5)} / 5 · {nota5 >= PRUEBA.minimo ? "apto" : "no apto"}</strong>
                  : <strong>{String(r.nota).replace(".", ",")}</strong>}
              </div>
            );
          })}
        </Card>
      )}
    </>
  );
}

/* ============ resultado del simulacro ============ */
function ResultadoSimulacro({ quiz, senalar, onVolver, onRepetir }) {
  const res = quiz.resultado;
  const [filtro, setFiltro] = useState("mal"); // mal | todas
  const filas = quiz.preguntas.map((q, i) => ({ q, r: quiz.respuestas[i], i }));
  const mal = filas.filter(({ q, r }) => r !== q.correcta);
  const ver = filtro === "mal" ? mal : filas;
  const color = res.apto ? C.green : C.red;
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <Card style={{ textAlign: "center", borderTop: `6px solid ${color}` }}>
        <div style={{ fontSize: 13, color: C.inkSoft }}>{quiz.titulo}</div>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 64, lineHeight: 1.1 }}>{fmtNota(res.nota)} <span style={{ fontSize: 30, color: C.inkSoft }}>/ 5</span></div>
        <div style={{ display: "inline-block", background: color, color: "#fff", fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 20, letterSpacing: 1.5, textTransform: "uppercase", padding: "4px 14px", borderRadius: 4, margin: "4px 0 10px" }}>
          {res.apto ? "Apto" : "No apto"}
        </div>
        <p style={{ fontSize: 16, margin: "4px 0 6px" }}>
          <strong style={{ color: C.green }}>{res.aciertos} aciertos</strong> · <strong style={{ color: C.red }}>{res.fallos} fallos</strong> · {res.blancos} en blanco
        </p>
        <p style={{ fontSize: 13, color: C.inkSoft, margin: "0 0 4px" }}>
          {res.aciertos} × 0,10 − {res.fallos} × 0,025 = {fmtNota(res.nota)}. Mínimo para aprobar: 2,5. {res.apto ? `Te sobran ${fmtNota(res.nota - PRUEBA.minimo)} puntos.` : `Te faltan ${fmtNota(PRUEBA.minimo - res.nota)} puntos (unas ${Math.ceil((PRUEBA.minimo - res.nota) / PRUEBA.acierto)} preguntas más bien).`}
        </p>
        <p style={{ fontSize: 12, color: C.inkSoft, margin: "0 0 14px" }}>
          Reserva (no puntúa): {res.reserva.aciertos} de {res.reserva.total} bien. {quiz.guardado ? "Guardado en tu historial." : "Progreso guardado; el resumen no se pudo guardar."}
        </p>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          {mal.length > 0 && <button onClick={() => onRepetir(mal.map(({ q }) => q.id))} style={btnStyle(C.steel)}>Practicar las {mal.length} que no acertaste</button>}
          <button onClick={onVolver} style={btnStyle()}>Volver al callejero</button>
        </div>
      </Card>

      <Card>
        <H2>Por tipo</H2>
        {TIPOS.map((t) => {
          const v = res.porTipo[t];
          return (
            <div key={t} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 120px 70px", gap: 10, alignItems: "center", fontSize: 14, padding: "4px 0" }}>
              <span>{NOMBRE_TIPO[t]} <span style={{ color: C.inkSoft }}>· {v.fallos} {v.fallos === 1 ? "fallo" : "fallos"}, {v.blancos} en blanco</span></span>
              <StripeBar pct={v.total ? (100 * v.aciertos) / v.total : 0} color={COLOR_TIPO[t]} />
              <span style={{ textAlign: "right", color: C.inkSoft }}>{v.aciertos}/{v.total}</span>
            </div>
          );
        })}
      </Card>

      <Card>
        <H2>Corrección</H2>
        <div style={{ display: "flex", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
          {[["mal", `Fallos y en blanco (${mal.length})`], ["todas", `Todas (${filas.length})`]].map(([id, t]) => (
            <button key={id} onClick={() => setFiltro(id)} aria-pressed={filtro === id}
              style={{ padding: "5px 12px", borderRadius: 4, fontSize: 13, fontWeight: 600, border: `1px solid ${C.ink}`, background: filtro === id ? C.ink : "#fff", color: filtro === id ? "#fff" : C.ink }}>{t}</button>
          ))}
        </div>
        {ver.length === 0 && <Vacio texto="¡Ninguna fallada ni en blanco!" />}
        {ver.map(({ q, r, i }) => (
          <div key={q.id} style={{ borderTop: `1px solid ${C.line}`, padding: "10px 0", fontSize: 14 }}>
            <div style={{ fontSize: 11, color: q.reserva ? "#7A5200" : C.steel, fontWeight: 600, textTransform: "uppercase" }}>
              {q.reserva ? q.etiqueta : `${i + 1}. ${q.etiqueta.replace(/^Callejero · /, "")}`}
            </div>
            <div style={{ fontWeight: 600, margin: "4px 0" }}>{q.pregunta}</div>
            {q.opciones.map((op, k) => (
              <div key={k} style={{ color: k === q.correcta ? C.green : k === r ? C.red : C.ink, fontWeight: k === q.correcta || k === r ? 600 : 400 }}>
                {LETRAS[k]}) {op}{k === q.correcta ? " ✓" : k === r ? " ✗ (tu respuesta)" : ""}
              </div>
            ))}
            {r == null && <div style={{ color: C.inkSoft, fontStyle: "italic" }}>En blanco</div>}
            <div style={{ color: C.ink, marginTop: 6, background: "#F4F6F7", padding: "8px 10px", borderLeft: `4px solid ${r === q.correcta ? C.green : C.red}` }}>{q.explicacion}</div>
            <div style={{ fontSize: 12, color: C.inkSoft, marginTop: 4 }}>{q.origen}</div>
            <VerEnMapa q={q} senalar={senalar} />
            <SenalarPregunta q={q} user={senalar.user} aviso={senalar.avisoPor[idAviso(q)]} onAviso={senalar.onAviso} />
          </div>
        ))}
      </Card>
    </div>
  );
}

/* ============ estudio: fichas por vía, punto y polígono ============ */
const SENTIDO = { unico: "Sentido único en todo su recorrido", doble: "Doble sentido en todo su recorrido", mixto: "Tramos de sentido único y tramos de doble sentido" };
const fmtM = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace(".", ",")} km` : `${Math.round(m)} m`);

function Estudio({ inicial = null, onMapa }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(false);
  const [intento, setIntento] = useState(0);
  const [buscar, setBuscar] = useState("");
  const [que, setQue] = useState("vias");
  const [sel, setSel] = useState(inicial); // { tipo: "via" | "punto" | "poligono", id }
  const arriba = useRef(null);
  useEffect(() => {
    let vivo = true;
    setError(false);
    estudioCallejero().then((d) => vivo && setDatos(d)).catch((e) => { console.error("estudio callejero:", e); if (vivo) setError(true); });
    return () => { vivo = false; };
  }, [intento]);
  const idx = useMemo(() => datos && {
    via: Object.fromEntries(datos.vias.map((v) => [v.id, v])),
    punto: Object.fromEntries(datos.puntos.map((p) => [p.id, p])),
    poligono: Object.fromEntries(datos.poligonos.map((p) => [p.id, p])),
  }, [datos]);

  if (error) return <Card><p style={{ color: C.red, margin: "0 0 8px" }}>No se pudieron cargar las fichas.</p><button onClick={() => setIntento((n) => n + 1)} style={btnStyle()}>Reintentar</button></Card>;
  if (!datos) return <Card><p style={{ margin: 0, color: C.inkSoft }}>Cargando las fichas del Anexo III…</p></Card>;

  const abrir = (tipo, id) => { setSel({ tipo, id }); setTimeout(() => arriba.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0); };
  const nombreVia = (id) => datos.nombres[id] || id;
  // Una vía del anexo se puede abrir; las de entorno solo se nombran
  const Via = ({ id }) => idx.via[id]
    ? <button onClick={() => abrir("via", id)} style={{ background: "none", border: "none", padding: 0, display: "inline", textAlign: "left", color: C.steel, textDecoration: "underline", textUnderlineOffset: 2, fontSize: "inherit", fontFamily: FONT_BODY, cursor: "pointer" }}>{nombreVia(id)}</button>
    : <span>{nombreVia(id)}</span>;
  const Lista = ({ ids }) => ids.map((id, i) => <React.Fragment key={id}>{i > 0 && ", "}<Via id={id} /></React.Fragment>);

  const listas = {
    vias: datos.vias.filter((v) => coincide(`${nombreVia(v.id)} ${v.anexo}`, buscar)).sort((a, b) => nombreVia(a.id).localeCompare(nombreVia(b.id), "es")),
    puntos: datos.puntos.filter((p) => coincide(`${p.nom} ${p.dir} ${p.cat}`, buscar)),
    poligonos: datos.poligonos.filter((p) => coincide(p.nom, buscar)),
  };
  const ficha = sel && idx[sel.tipo][sel.id];

  return (
    <>
      <div ref={arriba} />
      {ficha && sel.tipo === "via" && <FichaVia v={ficha} nombre={nombreVia(ficha.id)} Via={Via} Lista={Lista} puntos={idx.punto} abrir={abrir} onCerrar={() => setSel(null)} />}
      {ficha && sel.tipo === "punto" && <FichaPunto p={ficha} Via={Via} onCerrar={() => setSel(null)} />}
      {ficha && sel.tipo === "poligono" && <FichaPoligono p={ficha} Lista={Lista} onCerrar={() => setSel(null)} />}
      {ficha && !(sel.tipo === "poligono" && ficha.confianza === "baja") && (
        <button onClick={() => onMapa(sel.tipo, sel.id)} style={{ ...btnStyle(C.ink, C.yellow), justifySelf: "start" }}>Ver en el mapa 3D <Beta /></button>
      )}
      <Card>
        <H2>Estudiar el Anexo III</H2>
        <p style={{ fontSize: 14, margin: "0 0 10px", color: C.inkSoft }}>
          Una ficha por vía y por punto de referencia: distrito, si es malla básica, con qué cruza, dónde empieza y acaba, sus paralelas y lo que tiene cerca.
          Solo salen las relaciones que los datos oficiales dejan claras: los cruces a distinto nivel, las paralelas dudosas y los sentidos que no cuadran se han quitado.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
          {[["vias", `Vías (${datos.vias.length})`], ["puntos", `Puntos de referencia (${datos.puntos.length})`], ["poligonos", `Polígonos (${datos.poligonos.length})`]].map(([id, t]) => (
            <button key={id} onClick={() => setQue(id)} aria-pressed={que === id}
              style={{ padding: "6px 12px", borderRadius: 4, fontFamily: FONT_DISPLAY, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", fontSize: 14, border: `2px solid ${C.ink}`, background: que === id ? C.ink : "transparent", color: que === id ? C.yellow : C.ink }}>
              {t}
            </button>
          ))}
          <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar…" aria-label="Buscar en las fichas" style={{ ...inputStyle, flex: "1 1 180px" }} />
        </div>
        <div style={{ maxHeight: 420, overflow: "auto", border: `1px solid ${C.line}`, borderRadius: 4 }}>
          {listas[que].length === 0 ? <div style={{ padding: 10 }}><Vacio texto="Nada coincide con la búsqueda." /></div> : listas[que].map((x) => {
            const tipo = que === "vias" ? "via" : que === "puntos" ? "punto" : "poligono";
            const titulo = que === "vias" ? nombreVia(x.id) : x.nom;
            const sub = que === "vias" ? [x.dist[0], x.malla ? "malla básica" : null].filter(Boolean).join(" · ") : que === "puntos" ? `${x.cat} · ${x.dir}` : x.confianza === "baja" ? "ubicación sin confirmar" : x.dist;
            const activo = sel?.tipo === tipo && sel?.id === x.id;
            return (
              <button key={x.id} onClick={() => abrir(tipo, x.id)} aria-current={activo ? "true" : undefined}
                style={{ display: "flex", width: "100%", textAlign: "left", gap: 10, justifyContent: "space-between", alignItems: "baseline", padding: "7px 10px", border: "none", borderBottom: `1px solid ${C.line}`, background: activo ? "#E8EFF2" : "#fff", fontFamily: FONT_BODY, fontSize: 14, color: C.ink, cursor: "pointer" }}>
                <span style={{ fontWeight: 600 }}>{titulo}</span>
                <span style={{ fontSize: 12, color: C.inkSoft, textAlign: "right" }}>{sub}</span>
              </button>
            );
          })}
        </div>
      </Card>
    </>
  );
}

const Dato = ({ t, children }) => (
  <div style={{ display: "grid", gridTemplateColumns: "minmax(110px, 160px) minmax(0, 1fr)", gap: 10, padding: "6px 0", borderTop: `1px solid ${C.line}`, fontSize: 14 }}>
    <span style={{ color: C.inkSoft }}>{t}</span><span>{children}</span>
  </div>
);
function Cabecera({ kicker, titulo, onCerrar }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start", marginBottom: 8 }}>
      <div>
        <div style={{ fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: C.steel, fontWeight: 600 }}>{kicker}</div>
        <h3 style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 26, lineHeight: 1.1, margin: "2px 0 0", textTransform: "uppercase" }}>{titulo}</h3>
      </div>
      <button onClick={onCerrar} aria-label="Cerrar la ficha" style={{ ...btnStyle("transparent", C.inkSoft), border: `1px solid ${C.line}`, padding: "4px 10px", fontSize: 13 }}>Cerrar</button>
    </div>
  );
}

function FichaVia({ v, nombre, Via, Lista, puntos, abrir, onCerrar }) {
  return (
    <Card style={{ borderTop: `6px solid ${v.malla ? C.red : C.steel}` }}>
      <Cabecera kicker={`Anexo III · nº ${v.n} · ${v.tipo}`} titulo={nombre} onCerrar={onCerrar} />
      <Dato t="En el Anexo III">«{v.anexo}»</Dato>
      <Dato t="Distrito">{v.dist.join(", ") || "—"}{v.barrio ? ` · barrio rural de ${v.barrio}` : ""}</Dato>
      <Dato t="Malla básica">
        {v.malla ? <strong style={{ color: C.red }}>Sí (OMU 2024)</strong> : v.m97 ? "No en la OMU 2024; sí en la lista de 1997 (derogada)" : "No"}
      </Dato>
      {v.sentido && <Dato t="Sentido">{SENTIDO[v.sentido]}</Dato>}
      <Dato t="Longitud">{fmtM(v.m)}</Dato>
      {(v.empieza || v.acaba) && <Dato t="Empieza y acaba">{v.empieza ? <>Empieza en <Via id={v.empieza} /></> : "—"}{v.acaba ? <>; acaba en <Via id={v.acaba} /></> : ""}</Dato>}
      {v.cruza.length > 0 && <Dato t="Cruza con"><Lista ids={v.cruza} /></Dato>}
      {v.desemboca.length > 0 && <Dato t="Desemboca en"><Lista ids={v.desemboca} /></Dato>}
      {v.reciben.length > 0 && <Dato t="Desembocan en ella"><Lista ids={v.reciben} /></Dato>}
      {v.paralelas.length > 0 && <Dato t="Paralelas claras"><Lista ids={v.paralelas} /></Dato>}
      {v.puntos.length > 0 && (
        <Dato t="Puntos cerca">
          {v.puntos.map((p, i) => <React.Fragment key={p.id}>{i > 0 && "; "}<button onClick={() => abrir("punto", p.id)} style={{ background: "none", border: "none", padding: 0, display: "inline", textAlign: "left", color: C.steel, textDecoration: "underline", fontSize: "inherit", fontFamily: FONT_BODY, cursor: "pointer" }}>{puntos[p.id]?.nom || p.id}</button> ({fmtM(p.m)})</React.Fragment>)}
        </Dato>
      )}
      {v.avisos.map((a) => <p key={a} style={{ fontSize: 13, margin: "8px 0 0", padding: "6px 10px", background: "#FFF6DB", borderLeft: `4px solid ${C.yellow}` }}>{a}</p>)}
      {v.sentido && <p style={{ fontSize: 12, color: C.inkSoft, margin: "8px 0 0" }}>{AVISO_SENTIDOS}</p>}
    </Card>
  );
}
function FichaPunto({ p, Via, onCerrar }) {
  return (
    <Card style={{ borderTop: `6px solid ${C.red}` }}>
      <Cabecera kicker={p.cat} titulo={p.nom} onCerrar={onCerrar} />
      <Dato t="Dirección">{p.dir}</Dato>
      <Dato t="Distrito">{p.dist || "—"}{p.junta ? ` · junta ${p.junta}` : ""}</Dato>
      {p.via && <Dato t="Vía de la dirección"><Via id={p.via} /></Dato>}
      {p.cerca.length > 0 && (
        <Dato t="Vías de acceso y alrededor">
          {p.cerca.map((x, i) => <React.Fragment key={x.id}>{i > 0 && "; "}<Via id={x.id} /> ({fmtM(x.m)})</React.Fragment>)}
          {!p.orden && <div style={{ fontSize: 12, color: C.inkSoft, marginTop: 4 }}>Las dos primeras están a menos de 20 m de diferencia: no se puede decir con seguridad cuál es «la más cercana».</div>}
        </Dato>
      )}
      <p style={{ fontSize: 12, color: C.inkSoft, margin: "8px 0 0" }}>Distancias en línea recta desde el punto de la ficha oficial del equipamiento (no desde la entrada de vehículos).</p>
    </Card>
  );
}
function FichaPoligono({ p, Lista, onCerrar }) {
  return (
    <Card style={{ borderTop: `6px solid ${C.steel}` }}>
      <Cabecera kicker={`Anexo III · polígono nº ${p.n}`} titulo={`Polígono ${p.nom}`} onCerrar={onCerrar} />
      {p.confianza === "baja" ? (
        <p style={{ fontSize: 14, margin: 0 }}>El Anexo III vigente solo da el nombre y no hemos encontrado una geometría oficial de este polígono: no damos su ubicación para no enseñarte algo dudoso. Búscalo en un mapa y apréndelo con las vías que lo rodean.</p>
      ) : (
        <>
          <Dato t="Distrito">{p.dist || "—"}{p.junta ? ` · ${p.junta}` : ""}</Dato>
          {p.accesos?.length > 0 && <Dato t="Vías de acceso"><Lista ids={p.accesos} /></Dato>}
        </>
      )}
    </Card>
  );
}

/* ============ origen de los datos ============ */
function OrigenDatos() {
  return (
    <p style={{ fontSize: 12, color: C.inkSoft, margin: 0, padding: "10px 12px", background: C.panel, border: `1px solid ${C.line}`, borderRadius: 6 }}>
      <strong style={{ color: C.ink }}>{ORIGEN}.</strong> Callejero oficial, distritos, jerarquía viaria y fichas de equipamientos de zaragoza.es, consultados el 19/12/2026;
      malla básica de la Ordenanza de Movilidad Urbana (IT-MOV-03, BOPZ nº 192 de 21/08/2024); Anexo III de la rectificación del BOPZ nº 277 (1/12/2026).
      {" "}<strong style={{ color: C.ink }}>Sentidos de circulación:</strong> los de la capa municipal actualizada el 22/04/2025 (datos hasta el 31/08/2024). En el examen valen los del Servicio de Movilidad en la fecha de la prueba.
      {" "}El Ayuntamiento no respalda esta aplicación. Banco de preguntas del {resumen.version.split("-").reverse().join("/")}.
    </p>
  );
}
