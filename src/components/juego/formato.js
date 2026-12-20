import { C } from "../ui";
import { estructura, bloquesDeTema, idsDeBloques } from "../../lib/banco";
import { TOTAL_CALLEJERO as TOTAL_CJ } from "../../lib/callejeroDatos";
import * as J from "../../lib/juego";

export const E = J.ESTADO;
export const AMBAR = "#B97A00";
export const TONO = { ok: C.green, ambar: AMBAR, rojo: C.red };
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const diaMes = (f) => { const [, m, d] = String(f).split("-"); return `${+d} de ${MESES[+m - 1]}`; };
export const diaMesCorto = (f) => { const [, m, d] = String(f).split("-"); return `${+d} ${MESES[+m - 1].slice(0, 3)}`; };
// Con año, para fechas que pueden caer lejos (la fecha objetivo puede estar a varios años)
export const fechaLarga = (f) => `${diaMes(f)} de ${String(f).slice(0, 4)}`;
export const fechaPista = (f, ref) => (String(f).slice(0, 4) === String(ref).slice(0, 4) ? diaMesCorto(f) : `${diaMesCorto(f)} ${String(f).slice(2, 4)}`);
export const nDias = (n) => `${n} día${n === 1 ? "" : "s"}`;
export const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(".", ",");
export const fmtN = (n) => Math.round(n).toLocaleString("es-ES");
export const TOTAL_CALLEJERO = TOTAL_CJ; // banco del callejero nuevo (ids «CJ-…»)
export const pc = (x) => Math.round(x * 100);
// La ruta: en qué orden se estudian los temas
export const RUTA_RECOMENDADA = J.rutaCortosPrimero(estructura.temas.map((t) => ({ n: t.n, ids: idsDeBloques(bloquesDeTema(t.n)) })));
export const rutaDeTipo = (tipo, propia) => (tipo === "oficial" ? J.rutaOficial() : tipo === "propia" && J.rutaValida(propia) ? propia : RUTA_RECOMENDADA);
export const NOMBRE_RUTA = { recomendada: "Recomendada: primero los temas cortos", oficial: "Orden oficial, del 1 al 40", propia: "A mi manera" };
export const TIPOS_ESTUDIO = [["lectura", "Lectura"], ["esquema", "Esquema"], ["tarjetas", "Tarjetas"], ["otro", "Otro"]];
