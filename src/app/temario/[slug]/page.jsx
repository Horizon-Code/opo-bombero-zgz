// Las 40 páginas de tema (fase 3 del plan SEO). Se generan estáticas desde los JSON del repo:
// no consultan la base de datos en tiempo de ejecución.
import React from "react";
import { notFound } from "next/navigation";
import PaginaInfo, { tabla, th, td } from "../../../components/PaginaInfo";
import { TEMAS_PAGINA, temaPorSlug, rutaTema, ACTUALIZADO_TEMAS } from "../../../lib/temas";
import { miles } from "../../../lib/temario";
import { SITE } from "../../../lib/site";
import { K, btnRojo } from "../../../components/landing/estilos";

const LETRAS = ["a", "b", "c"];

export const dynamicParams = false;

export function generateStaticParams() {
  return TEMAS_PAGINA.map((t) => ({ slug: t.slug }));
}

// Título de menos de 60 caracteres con el título breve del tema
const tituloSeo = (t) => `Tema ${t.n}: ${t.breve} · Bombero Zaragoza`;

function descripcionSeo(t) {
  const d = `Tema ${t.n} de la oposición de Bombero de Zaragoza 2026: ${t.titulo}. Apartados, normas de las que sale y 5 preguntas de test resueltas y explicadas.`;
  if (d.length <= 160) return d;
  const corta = `Tema ${t.n} de la oposición de Bombero de Zaragoza 2026: apartados, normas de las que sale y 5 preguntas de test resueltas y explicadas.`;
  return corta;
}

export function generateMetadata({ params }) {
  const t = temaPorSlug(params.slug);
  if (!t) return {};
  return {
    title: { absolute: tituloSeo(t) },
    description: descripcionSeo(t),
    alternates: { canonical: `/temario/${t.slug}` },
  };
}

function Pregunta({ q, i }) {
  return (
    <li style={{ background: "#fff", border: `1px solid ${K.linea}`, borderRadius: 6, padding: "14px 18px", margin: "0 0 12px" }}>
      <p style={{ margin: "0 0 8px", fontWeight: 600 }}>{i + 1}. {q.pregunta}</p>
      <ol style={{ listStyle: "none", padding: 0, margin: "0 0 8px" }}>
        {q.opciones.map((o, j) => (
          <li key={j} style={{ padding: "3px 0" }}><strong>{LETRAS[j]})</strong> {o}</li>
        ))}
      </ol>
      <details>
        <summary style={{ cursor: "pointer", fontWeight: 600, color: K.azul }}>Ver respuesta y explicación</summary>
        <p style={{ margin: "8px 0 6px" }}><strong>Respuesta correcta: {LETRAS[q.correcta]})</strong> {q.opciones[q.correcta]}</p>
        <p style={{ margin: "0 0 6px" }}>{q.explicacion}</p>
        <p style={{ margin: 0, fontSize: 14, color: K.gris, whiteSpace: "pre-line", borderLeft: `3px solid ${K.linea}`, paddingLeft: 10 }}>
          <span style={{ fontWeight: 600 }}>De dónde sale: </span>{q.cita}
        </p>
      </details>
    </li>
  );
}

export default function PaginaTema({ params }) {
  const t = temaPorSlug(params.slug);
  if (!t) notFound();
  const ruta = `/temario/${t.slug}`;
  const anterior = TEMAS_PAGINA.find((x) => x.n === t.n - 1);
  const siguiente = TEMAS_PAGINA.find((x) => x.n === t.n + 1);
  const relacionados = t.relacionados.map((n) => TEMAS_PAGINA.find((x) => x.n === n));

  const quiz = {
    "@type": "Quiz",
    name: `Preguntas de test del tema ${t.n}: ${t.titulo}`,
    about: { "@type": "Thing", name: t.titulo },
    educationalLevel: "Oposición de Bombero-Conductor del Ayuntamiento de Zaragoza",
    hasPart: t.muestras.map((q) => ({
      "@type": "Question",
      eduQuestionType: "Multiple choice",
      text: q.pregunta,
      acceptedAnswer: { "@type": "Answer", text: q.opciones[q.correcta] },
      suggestedAnswer: q.opciones.filter((_, j) => j !== q.correcta).map((o) => ({ "@type": "Answer", text: o })),
    })),
    url: `${SITE}${ruta}`,
  };

  return (
    <PaginaInfo
      ruta={ruta}
      titulo={`Tema ${t.n}: ${t.titulo}`}
      corto={`Tema ${t.n}`}
      migas={[{ nombre: "Temario", ruta: "/temario" }]}
      actualizado={ACTUALIZADO_TEMAS}
      jsonLdExtra={[quiz]}
    >
      <p style={{ fontSize: 14, color: K.gris, marginTop: -8 }}>
        Parte {t.parte === 1 ? "I · Legislación" : "II · Técnico"} · {miles(t.preguntas)} preguntas en la aplicación
      </p>
      <p>{t.intro}</p>

      {t.apartados.length > 1 ? (
        <>
          <h2>Apartados del tema</h2>
          <table style={tabla}>
            <thead><tr><th style={th}>Apartado</th><th style={{ ...th, textAlign: "right" }}>Preguntas</th></tr></thead>
            <tbody>
              {t.apartados.map((a) => (
                <tr key={a.epigrafe}><td style={td}>{a.epigrafe}</td><td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>{miles(a.preguntas)}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      <h2>De dónde sale</h2>
      <ul>
        {t.fuentes.map((f) => (
          <li key={f.nombre}>{f.url ? <a href={f.url} rel={f.url.startsWith("http") ? "noopener" : undefined}>{f.nombre}</a> : f.nombre}</li>
        ))}
      </ul>

      <h2>5 preguntas de test de este tema</h2>
      <p>Son preguntas reales de la aplicación, con tres opciones como en el examen. Intenta responder antes de abrir la solución: en el examen cada acierto suma 0,10 y cada fallo resta 0,025.</p>
      <ol style={{ listStyle: "none", padding: 0 }}>
        {t.muestras.map((q, i) => <Pregunta key={q.id} q={q} i={i} />)}
      </ol>
      <p style={{ margin: "18px 0" }}>
        <a href="/app" style={btnRojo}>Practica este tema</a>
      </p>

      <nav aria-label="Otros temas" style={{ marginTop: 32 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between" }}>
          {anterior ? <a href={rutaTema(anterior.n)}>← Tema {anterior.n}: {anterior.titulo}</a> : <span />}
          {siguiente ? <a href={rutaTema(siguiente.n)} style={{ textAlign: "right" }}>Tema {siguiente.n}: {siguiente.titulo} →</a> : <a href="/temario">Volver al temario →</a>}
        </div>
        <h2>Temas relacionados</h2>
        <ul>
          {relacionados.map((r) => <li key={r.n}><a href={rutaTema(r.n)}>Tema {r.n}: {r.titulo}</a></li>)}
        </ul>
        <p><a href="/temario">Ver los 40 temas</a></p>
      </nav>
    </PaginaInfo>
  );
}
