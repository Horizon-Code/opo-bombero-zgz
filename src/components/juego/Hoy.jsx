"use client";
import React, { useState } from "react";
import { C, FONT_DISPLAY, FONT_BODY, Card, H2, btnStyle } from "../ui";
import * as J from "../../lib/juego";
import { Alta, FormPerfil, ResumenSemana } from "./Perfil";
import { RutaEditor } from "./Ruta";
import { DetalleTema, Estudio } from "./Tema";
import { NOMBRE_RUTA, TONO, fechaLarga, fmtN, nDias } from "./formato";
import { Anillo, CSS, Check, Cifra, Cisterna, ESTILO_FOCO, Escudo, Foco, InfoNiveles, InfoRacha, LEYENDA, Pista, Que } from "./piezas";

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
            <p style={{ margin: 0 }}><strong style={{ color: C.ink }}>Repasos.</strong> Un tema dominado se repasa a los 7 días; los siguientes se separan según lo que falte para tu fecha (entre 14 y 45 días) y se alejan si salen al 90 %. Cada repaso es el 2 % del tema (entre 10 y 40 preguntas), solo de las que tienes bien, y se supera con el 80 %. Si lo fallas o lo dejas pasar más de una semana, rebrota y cuenta la mitad hasta que lo repases.</p>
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
