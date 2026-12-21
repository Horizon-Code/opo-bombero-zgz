// Datos del callejero para la app: el resumen (pequeño) va en el paquete; el banco y las fichas de
// estudio se descargan de public/datos solo al abrir la pestaña Callejero (ver scripts/generar-callejero.mjs).
import resumen from "../data/callejero-resumen.json";
import { cargarBanco, cargarJson } from "./callejero";

export { resumen };
export const TOTAL_CALLEJERO = resumen.total;
export const bancoCallejero = () => cargarBanco(resumen.banco);
export const estudioCallejero = () => cargarJson(resumen.estudio);
export const mapaCallejero = () => cargarJson(resumen.mapa);
