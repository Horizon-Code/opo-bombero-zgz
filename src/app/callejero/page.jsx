import React from "react";
import PaginaInfo, { tabla, th, td, aviso } from "../../components/PaginaInfo";
import { FUENTES } from "../../lib/paginas";
import resumen from "../../data/callejero-resumen.json";
import anexo from "../../data/callejero-anexo.json";

const RUTA = "/callejero";
const N_VIAS = anexo.vias.length;
const N_POL = anexo.poligonos.length;
const N_MALLA_ANEXO = anexo.vias.filter((v) => v.malla).length;
const miles = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const pct = (n) => `${Math.round((100 * n) / resumen.total)} %`;

export const metadata = {
  title: { absolute: `Callejero Bomberos Zaragoza: las ${N_VIAS} vías del Anexo III` },
  description: `Prueba de callejero de bombero de Zaragoza 2026: cómo es (50 preguntas en 30 minutos), las ${N_VIAS} vías y ${N_POL} polígonos del Anexo III rectificado, la malla básica y los puntos de referencia.`,
  alternates: { canonical: RUTA },
};

const NOMBRE_TIPO = { ubicacion: "Ubicación", disposicion: "Disposición", trayecto: "Trayecto" };
const REPARTO_2025 = [
  ["Ubicación", 24, "48 %", "Qué vía está más cerca de un parque, una junta o un hospital; en qué distrito está una calle; qué parque saldría; la dirección de una sede."],
  ["Disposición", 17, "34 %", "Qué calle es paralela, cruza o no cruza a otra; desde dónde se accede; el orden de las calles en un sentido de marcha; malla básica; sentido único."],
  ["Trayecto", 8, "16 %", "Por qué calle pasarías en un recorrido lógico desde un parque, o qué recorrido es posible sin contravenir las normas."],
  ["Otro", 1, "2 %", "Una pregunta sobre el código de una carretera."],
];
const orden = (a, b) => a.nombre.localeCompare(b.nombre, "es");
const porCategoria = anexo.puntos.reduce((m, p) => { (m[p.cat] ||= []).push(p); return m; }, {});
const sum = { fontWeight: 700, fontSize: 17, cursor: "pointer" };

function Ejemplo({ e }) {
  return (
    <div style={{ background: "#fff", border: "1px solid #D5D9DD", borderRadius: 8, padding: "14px 18px", margin: "12px 0" }}>
      <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: "#2E5E73" }}>{NOMBRE_TIPO[e.tipo]}</div>
      <p style={{ fontWeight: 600, margin: "6px 0 8px" }}>{e.pregunta}</p>
      <ol type="a" style={{ margin: "0 0 8px", paddingLeft: 22 }}>
        {e.opciones.map((o) => <li key={o}>{o}</li>)}
      </ol>
      <details>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>Ver la respuesta</summary>
        <p style={{ margin: "8px 0 0" }}><strong>{"abc"[e.correcta]}) {e.opciones[e.correcta]}.</strong> {e.explicacion}</p>
      </details>
    </div>
  );
}

export default function Callejero() {
  return (
    <PaginaInfo
      ruta={RUTA}
      titulo="Callejero de bomberos de Zaragoza"
      entradilla={`El callejero es la segunda prueba del primer ejercicio: 50 preguntas en 30 minutos, justo después del test del temario, con nota mínima propia. Aquí tienes cómo es, qué cambió con la rectificación del 1 de diciembre de 2026 y las ${N_VIAS} vías y ${N_POL} polígonos del Anexo III vigente.`}
    >
      <h2>Cómo es la prueba</h2>
      <ul>
        <li><strong>50 preguntas</strong> tipo test con tres opciones y una sola correcta, más <strong>5 de reserva</strong> que sustituyen por orden a las que anule el tribunal.</li>
        <li><strong>30 minutos</strong>, el mismo día que el test de 100 preguntas del temario.</li>
        <li><strong>+0,10</strong> por acierto, <strong>−0,025</strong> por fallo y 0 en blanco. Se puntúa de 0 a 5 y hay que sacar <strong>al menos 2,5</strong>: si no, quedas eliminado.</li>
        <li>Las preguntas son sobre la <strong>ubicación, la disposición o el trayecto</strong> más adecuado para moverse entre los cuatro parques de bomberos, cualquier punto de la malla básica y de las vías del Anexo III, los polígonos del Anexo III, las sedes de las juntas de distrito y de las juntas vecinales, los hospitales Miguel Servet, Clínico, Royo Villanova, Provincial y Militar, el aeropuerto, la estación Delicias, la Romareda, el Príncipe Felipe y la Casa Consistorial.</li>
        <li>Los <strong>sentidos de circulación</strong> son los del Servicio de Movilidad del Ayuntamiento en la fecha del examen, sin contar cortes ni cambios puntuales.</li>
      </ul>
      <p>Así lo fija la base 9.4.C de las <a href={FUENTES.basesGenerales} rel="noopener">bases generales</a>. La lista de vías y polígonos es el Anexo III de las <a href={FUENTES.bases} rel="noopener">bases específicas de 2026</a>, en la redacción de la <a href={FUENTES.rectificacion2} rel="noopener">rectificación del 1 de diciembre</a>.</p>
      <p style={aviso}>Tiene nota mínima propia. Puedes bordar el test del temario y quedarte fuera por el callejero, así que entrénalo desde el principio, no la última semana.</p>

      <h2>Qué cambió el 1 de diciembre de 2026</h2>
      <p>La rectificación publicada en el BOPZ núm. 277 sustituye el Anexo III entero:</p>
      <ul>
        <li><strong>Ahora son {N_VIAS} vías con su tipo</strong> (calle, avenida, paseo, puente, ronda…), <strong>sin entrada ni salida</strong>. Antes eran 368 calles, cada una con la calle por la que empezaba y la calle por la que acababa.</li>
        <li><strong>Entran 40 vías</strong>, entre ellas la avenida Academia General Militar, la carretera de Castellón, la autovía de Logroño, la avenida Puerto Venecia y los puentes de Santiago y de los Sitios. <strong>Salen 4</strong>: la calle Las Banderas, Mariano Biel, el paseo Echegaray y Caballero (que sigue siendo malla básica, así que sigue entrando) y el segundo tramo de Valencia.</li>
        <li><strong>Polígonos: {N_POL}</strong>, solo con su nombre. Desaparecen la situación (carretera y kilómetro) y tres polígonos: Cogullada, Europa II y Navas.</li>
        <li>Hay nombres que se repiten con distinto tipo y son vías diferentes: camino y carretera de Cogullada, ronda y vía Hispanidad, avenida y autovía de Madrid, avenida y calle Santa Isabel. En el examen, el tipo de vía importa.</li>
      </ul>

      <h2>Qué preguntan: el examen de 2025</h2>
      <p>El modelo es el examen del 29 de marzo de 2025, el primero con este formato. Así se repartieron las 50 preguntas que puntuaron:</p>
      <table style={tabla}>
        <thead><tr><th style={th}>Tipo</th><th style={th}>Preguntas</th><th style={th}>Qué se pregunta</th></tr></thead>
        <tbody>
          {REPARTO_2025.map(([t, n, p, q]) => <tr key={t}><td style={td}><strong>{t}</strong></td><td style={td}>{n} ({p})</td><td style={td}>{q}</td></tr>)}
        </tbody>
      </table>
      <p>Los parques de bomberos salieron en 12 de las 55 preguntas. Las opciones falsas son casi siempre calles reales del mismo entorno o con nombres casi iguales, y alguna respuesta correcta era una calle que no está en el anexo. Las preguntas que el tribunal anuló fueron las de recorridos completos, sentido único, malla básica y distrito: son las más difíciles de redactar sin ambigüedad.</p>
      <p>Un ejemplo de cada tipo, sacado de nuestro banco de {miles(resumen.total)} preguntas ({miles(resumen.porTipo.ubicacion)} de ubicación, {miles(resumen.porTipo.disposicion)} de disposición y {miles(resumen.porTipo.trayecto)} de trayecto: {pct(resumen.porTipo.ubicacion)}, {pct(resumen.porTipo.disposicion)} y {pct(resumen.porTipo.trayecto)}):</p>
      {resumen.ejemplos.map((e) => <Ejemplo key={e.id} e={e} />)}

      <h2>Las {N_VIAS} vías del Anexo III</h2>
      <p>En el orden del anexo, con el nombre del callejero oficial, el distrito por el que pasa la mayor parte de la vía y si es malla básica ({N_MALLA_ANEXO} lo son).</p>
      <details>
        <summary style={sum}>Ver las {N_VIAS} vías</summary>
        <table style={tabla}>
          <thead><tr><th style={th}>Nº</th><th style={th}>Vía</th><th style={th}>Distrito</th><th style={th}>Malla básica</th></tr></thead>
          <tbody>
            {anexo.vias.map((v) => (
              <tr key={v.n + v.anexo}>
                <td style={td}>{v.n}</td>
                <td style={td}>{v.nombre}{v.barrios && <span style={{ display: "block", fontSize: 13, color: "#4A525C" }}>El anexo no dice el barrio: la hay en {v.barrios.join(", ")}</span>}</td>
                <td style={td}>{v.distrito || "—"}</td>
                <td style={td}>{v.malla ? "Sí" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      <h2>Los {N_POL} polígonos industriales</h2>
      <p>El anexo vigente solo da el nombre. Indicamos el distrito cuando el callejero oficial tiene la geometría del polígono; en los demás, conviene buscarlo en un mapa.</p>
      <details>
        <summary style={sum}>Ver los {N_POL} polígonos</summary>
        <table style={tabla}>
          <thead><tr><th style={th}>Nº</th><th style={th}>Polígono</th><th style={th}>Distrito (si es seguro)</th></tr></thead>
          <tbody>
            {anexo.poligonos.map((p) => <tr key={p.n}><td style={td}>{p.n}</td><td style={td}>{p.nombre}</td><td style={td}>{p.confirmado || "—"}</td></tr>)}
          </tbody>
        </table>
      </details>

      <h2>La malla básica</h2>
      <p>
        La base 9.4.C dice que la malla básica es la del «anexo IV de la Ordenanza General de Tráfico» y la del Plan General vigentes en la fecha de la prueba. Pero esa ordenanza, con su lista de 1997, <strong>ya no está en vigor</strong>: la derogó la
        Ordenanza de Movilidad Urbana (OMU), aprobada el 25 de julio de 2024 y publicada en el BOPZ núm. 192 de 21 de agosto de 2024. Hoy la malla básica es la de la OMU (su instrucción IT-MOV-03, con {anexo.mallaTotal} vías, y su plano),
        y el Plan General remite a ese mismo plano. Es la que usamos.
      </p>
      <ul>
        <li><strong>{N_MALLA_ANEXO} de las {N_VIAS} vías del anexo son malla básica</strong> (columna «Malla básica» de la tabla).</li>
        <li>Son malla y <strong>no están en el anexo</strong>: el paseo Echegaray y Caballero, la AP-68, la calle Comandante Che Guevara (ya no figura con ese nombre en el callejero) y la glorieta de los Zagríes. Entran igual, porque la base habla de «cualquier punto de la malla básica».</li>
        <li>Estaban en la lista de 1997 pero no en la de 2024, aunque siguen en el anexo: {anexo.lista1997.join(", ")}.</li>
      </ul>

      <h2>Los puntos de referencia</h2>
      <p>Direcciones de las fichas oficiales de equipamientos del Ayuntamiento.</p>
      <details>
        <summary style={sum}>Ver los {anexo.puntos.length} puntos</summary>
        {Object.entries(porCategoria).map(([cat, ps]) => (
          <React.Fragment key={cat}>
            <h3>{cat}</h3>
            <table style={tabla}>
              <thead><tr><th style={th}>Nombre</th><th style={th}>Dirección</th><th style={th}>Distrito</th></tr></thead>
              <tbody>{[...ps].sort(orden).map((p) => <tr key={p.nombre}><td style={td}>{p.nombre}</td><td style={td}>{p.direccion}</td><td style={td}>{p.distrito || "—"}</td></tr>)}</tbody>
            </table>
          </React.Fragment>
        ))}
      </details>

      <h2>Cómo estudiarlo</h2>
      <ul>
        <li><strong>Por zonas, no por orden alfabético.</strong> Aprende cada vía junto a las que la cruzan y las paralelas: así las respuestas falsas, que suelen ser calles cercanas, dejan de confundirte.</li>
        <li><strong>Empieza por los parques.</strong> Son lo que más sale: las calles que los rodean y por dónde saldrías hacia cada zona.</li>
        <li><strong>Con el reloj.</strong> Son 36 segundos por pregunta. Practica con tiempo para no quedarte sin acabar.</li>
      </ul>
      <p>En la aplicación tienes las {miles(resumen.total)} preguntas para practicar por tipo, el simulacro de 50 + 5 preguntas en 30 minutos con el reparto del examen de 2025 y una ficha de estudio por cada vía y punto de referencia.</p>

      <p style={{ fontSize: 14, color: "#4A525C" }}>
        Origen de los datos: Ayuntamiento de Zaragoza (2024). Callejero oficial, distritos y equipamientos de zaragoza.es, consultados el 19/12/2026; malla básica de la OMU (IT-MOV-03).
        Los sentidos de circulación de nuestras preguntas son los de la capa municipal de jerarquía viaria actualizada el 22/04/2025: pueden haber cambiado. El Ayuntamiento no respalda esta web.
      </p>
    </PaginaInfo>
  );
}
