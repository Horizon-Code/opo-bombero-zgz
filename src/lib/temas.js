// Datos de las 40 páginas de tema (fase 3 del plan SEO): slug, fuentes y temas relacionados.
// La introducción de cada tema está en src/data/temas-intro.json y las 5 preguntas de
// muestra en src/data/muestras.json (salen del banco y las revisa Rubén).
import { TEMAS } from "./temario";
import intros from "../data/temas-intro.json";
import muestras from "../data/muestras.json";

// Fecha de la última modificación real de las páginas de tema (para el sitemap)
export const ACTUALIZADO_TEMAS = "2026-12-19";

const CORTO = {
  1: "la-constitucion",
  2: "organizacion-territorial-estatuto-aragon",
  3: "administracion-publica-leyes-39-40-2015",
  4: "el-municipio",
  5: "presupuesto-hacienda-local",
  6: "empleo-publico",
  7: "derechos-deberes-regimen-disciplinario-igualdad",
  8: "situaciones-administrativas-seguridad-social-prl",
  9: "servicio-contra-incendios-zaragoza",
  10: "seguridad-conduccion",
  11: "mecanica-basica",
  12: "vehiculos-bombas",
  13: "vehiculos-altura-salvamento",
  14: "principios-lucha-contra-incendios",
  15: "incendios-interiores-1",
  16: "incendios-interiores-2-flashover-backdraft",
  17: "agentes-extintores",
  18: "materiales-extincion",
  19: "equipos-proteccion-respiratoria",
  20: "protocolo-incendio-piso",
  21: "manejo-herramientas",
  22: "ascensores",
  23: "principios-construccion",
  24: "apeos-derrumbes",
  25: "electricidad",
  26: "accidentes-trafico",
  27: "materias-peligrosas",
  28: "himenopteros",
  29: "hidraulica-basica",
  30: "bombas-hidraulicas",
  31: "proteccion-contra-incendios",
  32: "soporte-vital-basico",
  33: "trauma-itls",
  34: "centro-comunicaciones",
  35: "codigo-tecnico-edificacion",
  36: "plan-proteccion-civil-zaragoza",
  37: "voluntarios-proteccion-civil",
  38: "prevencion-riesgos-laborales",
  39: "ley-1-2013-bomberos-aragon",
  40: "decretos-158-159-2014-aragon",
};

// Título breve para la etiqueta <title> (el completo va en el <h1>)
const TITULO_BREVE = {
  1: "La Constitución",
  2: "Estatuto de Aragón",
  3: "Leyes 39/2015 y 40/2015",
  4: "El municipio",
  5: "Presupuesto y hacienda local",
  6: "El empleo público",
  7: "Derechos, deberes e igualdad",
  8: "Situaciones y Seguridad Social",
  9: "Servicio contra Incendios",
  10: "Seguridad en la conducción",
  11: "Mecánica básica",
  12: "Vehículos (I): bombas",
  13: "Vehículos (II): altura",
  14: "Lucha contra incendios",
  15: "Incendios de interiores (I)",
  16: "Incendios de interiores (II)",
  17: "Agentes extintores",
  18: "Materiales de extinción",
  19: "Protección respiratoria",
  20: "Protocolo incendio de piso",
  21: "Manejo de herramientas",
  22: "Ascensores",
  23: "Principios de construcción",
  24: "Apeos y derrumbes",
  25: "Electricidad",
  26: "Accidentes de tráfico",
  27: "Materias peligrosas",
  28: "Himenópteros",
  29: "Hidráulica básica",
  30: "Bombas hidráulicas",
  31: "Protección contra incendios",
  32: "Soporte vital básico",
  33: "Trauma (ITLS)",
  34: "Centro de comunicaciones",
  35: "Código Técnico (CTE)",
  36: "Plan de Protección Civil",
  37: "Voluntarios Protección Civil",
  38: "Riesgos laborales",
  39: "Ley 1/2013 de Aragón",
  40: "Decretos 158 y 159/2014",
};

// Normas con su ficha consolidada en el BOE (referencias comprobadas el 29/11/2026).
// Cotejadas con el Anexo I de las bases (bases2107.pdf, zaragoza.es) el 29/11/2026.
const boe = (id) => `https://www.boe.es/buscar/act.php?id=${id}`;
const N = {
  ce: { nombre: "Constitución Española de 1978", url: boe("BOE-A-1978-31229") },
  eaa: { nombre: "Estatuto de Autonomía de Aragón (Ley Orgánica 5/2007)", url: boe("BOE-A-2007-8444") },
  l39: { nombre: "Ley 39/2015, del Procedimiento Administrativo Común", url: boe("BOE-A-2015-10565") },
  l40: { nombre: "Ley 40/2015, de Régimen Jurídico del Sector Público", url: boe("BOE-A-2015-10566") },
  lbrl: { nombre: "Ley 7/1985, Reguladora de las Bases del Régimen Local", url: boe("BOE-A-1985-5392") },
  lala: { nombre: "Ley 7/1999, de Administración Local de Aragón", url: boe("BOE-A-1999-10151") },
  trlhl: { nombre: "Texto Refundido de la Ley Reguladora de las Haciendas Locales (RDL 2/2004)", url: boe("BOE-A-2004-4214") },
  trebep: { nombre: "Texto Refundido del Estatuto Básico del Empleado Público (RDL 5/2015)", url: boe("BOE-A-2015-11719") },
  l53: { nombre: "Ley 53/1984, de Incompatibilidades del personal al servicio de las Administraciones Públicas", url: boe("BOE-A-1985-151") },
  cp: { nombre: "Código Penal (Ley Orgánica 10/1995)", url: boe("BOE-A-1995-25444") },
  l7_2018: { nombre: "Ley 7/2018, de igualdad de oportunidades entre mujeres y hombres en Aragón", url: boe("BOE-A-2018-11932") },
  lgss: { nombre: "Texto Refundido de la Ley General de la Seguridad Social (RDL 8/2015)", url: boe("BOE-A-2015-11724") },
  lprl: { nombre: "Ley 31/1995, de Prevención de Riesgos Laborales", url: boe("BOE-A-1995-24292") },
  trlt: { nombre: "Texto Refundido de la Ley sobre Tráfico y Seguridad Vial (RDL 6/2015)", url: boe("BOE-A-2015-11722") },
  rdl339: { nombre: "Real Decreto Legislativo 339/1990, texto articulado anterior de la Ley de Tráfico (derogado; el temario lo cita por las equivalencias de artículos)" },
  rgc: { nombre: "Reglamento General de Circulación (RD 1428/2003)", url: boe("BOE-A-2003-23514") },
  rgv: { nombre: "Reglamento General de Vehículos (RD 2822/1998)", url: boe("BOE-A-1999-1826") },
  rd836: { nombre: "Real Decreto 836/2012, de vehículos de transporte sanitario por carretera", url: boe("BOE-A-2012-7655") },
  cte: { nombre: "Código Técnico de la Edificación (RD 314/2006), Documento Básico SI", url: boe("BOE-A-2006-5515") },
  l1_2013: { nombre: "Ley 1/2013, de los Servicios de Prevención, Extinción de Incendios y Salvamento de Aragón", url: boe("BOE-A-2013-3810") },
  d158: { nombre: "Decreto 158/2014, del Gobierno de Aragón, de organización y funcionamiento de los SPEIS (BOA)" },
  d159: { nombre: "Decreto 159/2014, del Gobierno de Aragón, de la Academia Aragonesa de Bomberos (BOA)" },
  transparencia: { nombre: "Ordenanza sobre Transparencia y Libre Acceso a la Información del Ayuntamiento de Zaragoza (BOPZ)" },
  igualdad: { nombre: "Plan de Igualdad para las empleadas y empleados del Ayuntamiento de Zaragoza" },
  pemuz: { nombre: "Plan Municipal de Protección Civil de Zaragoza (PEMUZ)" },
  voluntarios: { nombre: "Reglamento de la Agrupación de Voluntarios de Protección Civil del Ayuntamiento de Zaragoza (BOPZ)" },
};

// Material técnico de la Escuela de Bomberos del Ayuntamiento de Zaragoza
const ESCUELA = { nombre: "Temas publicados por la Escuela de Bomberos del Ayuntamiento de Zaragoza", url: "https://www.zaragoza.es/sede/portal/bomberos/temarios" };
const MANUALES = { nombre: "Manuales técnicos de bomberos (detalle en la página de fuentes)", url: "/fuentes" };
const doc = (nombre) => ({ nombre });

const FUENTES_TEMA = {
  1: [N.ce],
  2: [N.ce, N.eaa],
  3: [N.ce, N.l39, N.l40],
  4: [N.lbrl, N.lala],
  5: [N.trlhl, N.transparencia],
  6: [N.trebep, N.lbrl],
  7: [N.trebep, N.l53, N.cp, N.igualdad, N.l7_2018],
  8: [N.trebep, N.lgss, N.lprl],
  9: [N.l1_2013, N.d158, ESCUELA],
  10: [N.trlt, N.rdl339, N.rgc, N.rgv, N.cp, N.rd836],
  11: [ESCUELA, MANUALES],
  12: [doc("Fichas e inventarios de los vehículos del Servicio (Escuela de Bomberos de Zaragoza)"), ESCUELA],
  13: [doc("Fichas e inventarios de los vehículos del Servicio (Escuela de Bomberos de Zaragoza)"), ESCUELA],
  14: [MANUALES, ESCUELA],
  15: [MANUALES, ESCUELA],
  16: [MANUALES, ESCUELA],
  17: [MANUALES, ESCUELA],
  18: [ESCUELA, MANUALES],
  19: [MANUALES, ESCUELA],
  20: [doc("Protocolo de incendio de piso del Servicio de Zaragoza, versión V.3 (septiembre de 2024)"), ESCUELA],
  21: [ESCUELA, MANUALES],
  22: [ESCUELA, MANUALES],
  23: [MANUALES, ESCUELA],
  24: [MANUALES, ESCUELA],
  25: [ESCUELA, MANUALES],
  26: [doc("Procedimiento unificado de rescate en accidentes de tráfico"), ESCUELA],
  27: [MANUALES, ESCUELA],
  28: [doc("Protocolo de actuación ante himenópteros del Servicio de Zaragoza"), ESCUELA],
  29: [MANUALES, ESCUELA],
  30: [MANUALES, ESCUELA],
  31: [N.cte, MANUALES, ESCUELA],
  32: [doc("Guías del European Resuscitation Council (ERC), última versión en español: soporte vital básico y primeros auxilios"), ESCUELA],
  33: [doc("International Trauma Life Support (ITLS), última versión en español"), ESCUELA],
  34: [ESCUELA],
  35: [N.cte],
  36: [N.pemuz],
  37: [N.voluntarios],
  38: [N.lprl],
  39: [N.l1_2013],
  40: [N.d158, N.d159],
};

// Temas relacionados (2 o 3) para enlazar entre páginas
const RELACIONADOS = {
  1: [2, 3], 2: [1, 4], 3: [1, 4, 5], 4: [2, 5, 6], 5: [4, 3], 6: [7, 8], 7: [6, 8], 8: [6, 7, 38],
  9: [39, 40, 20], 10: [11, 12, 26], 11: [10, 12], 12: [13, 18, 30], 13: [12, 24, 22],
  14: [15, 17], 15: [14, 16], 16: [15, 20, 18], 17: [14, 18], 18: [17, 12, 29], 19: [16, 20],
  20: [16, 18, 31], 21: [24, 22, 26], 22: [21, 31], 23: [24, 35], 24: [23, 21],
  25: [22, 31], 26: [10, 21, 33], 27: [19, 25], 28: [21, 9], 29: [30, 18], 30: [29, 12],
  31: [35, 20, 22], 32: [33, 26], 33: [32, 26], 34: [9, 20], 35: [31, 23], 36: [37, 9],
  37: [36, 9], 38: [8, 7], 39: [40, 9], 40: [39, 9],
};

const dos = (n) => String(n).padStart(2, "0");

export const TEMAS_PAGINA = TEMAS.map((t) => ({
  ...t,
  slug: `tema-${dos(t.n)}-${CORTO[t.n]}`,
  breve: TITULO_BREVE[t.n],
  intro: intros[String(t.n)],
  fuentes: FUENTES_TEMA[t.n],
  relacionados: RELACIONADOS[t.n],
  muestras: muestras[String(t.n)],
}));

export const rutaTema = (n) => `/temario/${TEMAS_PAGINA.find((t) => t.n === n).slug}`;
export const temaPorSlug = (slug) => TEMAS_PAGINA.find((t) => t.slug === slug);
