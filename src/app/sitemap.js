import { SITE, ACTUALIZADO } from "../lib/site";
import { TEMAS_PAGINA, ACTUALIZADO_TEMAS } from "../lib/temas";

const PAGINAS = [
  { ruta: "/", changeFrequency: "weekly", priority: 1 },
  { ruta: "/convocatoria-2026", changeFrequency: "weekly", priority: 0.9 },
  { ruta: "/temario", changeFrequency: "monthly", priority: 0.8 },
  { ruta: "/examen", changeFrequency: "monthly", priority: 0.8 },
  { ruta: "/callejero", changeFrequency: "monthly", priority: 0.8 },
  { ruta: "/pruebas-fisicas", changeFrequency: "monthly", priority: 0.8 },
  { ruta: "/requisitos", changeFrequency: "monthly", priority: 0.7 },
  { ruta: "/fuentes", changeFrequency: "monthly", priority: 0.4 },
  { ruta: "/privacidad", changeFrequency: "yearly", priority: 0.2 },
  { ruta: "/aviso-legal", changeFrequency: "yearly", priority: 0.2 },
];

export default function sitemap() {
  const paginas = PAGINAS.map(({ ruta, ...resto }) => ({
    url: `${SITE}${ruta}`,
    lastModified: new Date(ACTUALIZADO[ruta]),
    ...resto,
  }));
  const temas = TEMAS_PAGINA.map((t) => ({
    url: `${SITE}/temario/${t.slug}`,
    lastModified: new Date(ACTUALIZADO_TEMAS),
    changeFrequency: "monthly",
    priority: 0.6,
  }));
  return [...paginas, ...temas];
}
