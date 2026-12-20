"use client";
import { createBrowserClient } from "@supabase/ssr";

export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

/* ---------- auth ---------- */
export async function loginGoogle() {
  await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: typeof window !== "undefined" ? `${window.location.origin}/app` : undefined },
  });
}
// Entrada con el botón de Google (Google Identity Services). Google entrega un
// token de identidad en esta misma página y se lo pasamos a Supabase: la ventana
// de Google muestra nuestro dominio y no el de Supabase.
export async function loginGoogleConToken(token, nonce) {
  const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token, nonce });
  if (error) throw error;
}
export async function logout() {
  await supabase.auth.signOut();
}

/* ---------- resultados ---------- */
export const getResultados = async () =>
  (await supabase.from("resultados").select("*").order("created_at")).data || [];
export const addResultado = async (r, userId) => {
  let { data, error } = await supabase.from("resultados").insert({ ...r, user_id: userId }).select().single();
  if (error && "segundos" in r) { // sin la migración 13 todavía: se guarda sin la duración
    const { segundos, ...resto } = r;
    ({ data } = await supabase.from("resultados").insert({ ...resto, user_id: userId }).select().single());
    if (data) data = { ...data, segundos };
  }
  return data;
};

/* ---------- marcas y objetivos ---------- */
export const getMarcas = async () =>
  (await supabase.from("marcas").select("*").order("fecha")).data || [];
export const addMarca = async (m, userId) =>
  (await supabase.from("marcas").insert({ ...m, user_id: userId }).select().single()).data;
export const updMarca = async (id, cambios) =>
  (await supabase.from("marcas").update(cambios).eq("id", id).select().single()).data;
export const delMarca = async (id) => supabase.from("marcas").delete().eq("id", id);
export const getObjetivos = async () => {
  const rows = (await supabase.from("objetivos").select("*")).data || [];
  return Object.fromEntries(rows.map((r) => [r.prueba, Number(r.valor)]));
};
export const setObjetivo = async (prueba, valor, userId) =>
  supabase.from("objetivos").upsert({ user_id: userId, prueba, valor });

/* ---------- diario: la tabla sigue en la base de datos, la app ya no la usa ---------- */

/* ---------- banco común de preguntas ---------- */
// Trae las preguntas pedidas por id (en tandas para no pasarse de longitud de URL)
export const getPreguntasPorIds = async (ids) => {
  const out = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await supabase.from("banco_preguntas")
      .select("id,tema,nodo,bloque,tipo,dificultad,pregunta,opciones,correcta,explicacion,cita")
      .in("id", ids.slice(i, i + 150));
    if (error) throw error;
    out.push(...(data || []));
  }
  const orden = new Map(ids.map((id, i) => [id, i]));
  return out.sort((a, b) => orden.get(a.id) - orden.get(b.id));
};

/* ---------- progreso del usuario por pregunta ---------- */
// Supabase devuelve como mucho 1.000 filas por petición: se pagina.
export const getProgreso = async () => {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase.from("progreso")
      .select("pregunta_id,bloque,vistas,aciertos,ultimo_resultado,ultima_fecha")
      .order("pregunta_id").range(desde, desde + 999);
    if (error) throw error;
    filas.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return Object.fromEntries(filas.map((r) => [r.pregunta_id, r]));
};
/* ---------- avisos: preguntas señaladas por el usuario ---------- */
// Un aviso por persona y pregunta: si la vuelve a señalar, se actualiza y queda pendiente otra vez
// (un trigger de la migración 6 limpia la respuesta del revisor anterior).
export const reportarPregunta = async ({ preguntaId, motivo, comentario, opcionPropuesta, fuenteTipo, fuenteRef, fuenteUrl, contexto = null }, userId) => {
  const limpio = (t, max) => (t?.trim() ? t.trim().slice(0, max) : null);
  const base = {
    user_id: userId, pregunta_id: preguntaId, motivo,
    comentario: limpio(comentario, 1000),
    estado: "pendiente", updated_at: new Date().toISOString(),
  };
  const conFuente = {
    ...base,
    opcion_propuesta: motivo === "respuesta_incorrecta" && opcionPropuesta != null ? opcionPropuesta : null,
    fuente_tipo: limpio(fuenteRef, 200) || limpio(fuenteUrl, 500) ? fuenteTipo || "otra" : null,
    fuente_ref: limpio(fuenteRef, 200),
    fuente_url: limpio(fuenteUrl, 500),
    contexto,                         // solo callejero: la pregunta tal como se vio (migración 8)
  };
  const tabla = supabase.from("reportes_preguntas");
  let { data, error } = await tabla.upsert(conFuente, { onConflict: "user_id,pregunta_id" }).select(CAMPOS_AVISO).single();
  // Sin la migración 6 (columnas nuevas) se guarda lo básico, como antes
  if (error && /column|schema cache|violates check/i.test(error.message || "")) {
    const extra = [
      conFuente.opcion_propuesta != null && `Propone la ${"abc"[conFuente.opcion_propuesta]})`,
      conFuente.fuente_ref && `Fuente: ${conFuente.fuente_ref}`,
      conFuente.fuente_url,
    ].filter(Boolean).join(" · ");
    const comentarioPlano = [base.comentario, extra].filter(Boolean).join("\n").slice(0, 1000) || null;
    ({ data, error } = await supabase.from("reportes_preguntas")
      .upsert({ ...base, motivo: motivo === "explicacion" ? "otro" : motivo, comentario: comentarioPlano }, { onConflict: "user_id,pregunta_id" })
      .select("id,pregunta_id,motivo,comentario,estado,created_at,updated_at").single());
  }
  if (error) throw error;
  return data;
};
const CAMPOS_AVISO =
  "id,pregunta_id,contexto,motivo,comentario,opcion_propuesta,fuente_tipo,fuente_ref,fuente_url,estado,respuesta_revisor,resuelto_at,visto_at,created_at,updated_at";
// Todos los avisos del usuario (RLS: solo los suyos). Si la migración 6 no está aplicada, cae a lo básico.
export const getMisAvisos = async () => {
  let { data, error } = await supabase.from("reportes_preguntas").select(CAMPOS_AVISO).order("created_at", { ascending: false });
  if (error) {
    ({ data, error } = await supabase.from("reportes_preguntas").select("id,pregunta_id,motivo,comentario,estado,created_at,updated_at").order("created_at", { ascending: false }));
  }
  if (error) { console.error("getMisAvisos:", error); return []; }
  return data || [];
};
export const marcarAvisosVistos = async (ids) => {
  if (!ids.length) return;
  const { error } = await supabase.rpc("marcar_avisos_vistos", { ids });
  if (error) console.error("marcarAvisosVistos:", error);
};
// Registro de correcciones del banco (lectura para cualquier usuario con sesión)
export const getCorrecciones = async ({ preguntaIds, limite = 30 } = {}) => {
  let q = supabase.from("correcciones").select("id,pregunta_id,campo,antes,despues,fuente_ref,created_at").order("created_at", { ascending: false });
  if (preguntaIds) q = q.in("pregunta_id", preguntaIds.slice(0, 150));
  else q = q.limit(limite);
  const { data, error } = await q;
  if (error) { console.error("getCorrecciones:", error); return []; }
  return data || [];
};

export const guardarProgreso = async (filas, userId) => {
  if (!filas.length) return;
  const { error } = await supabase.from("progreso").upsert(filas.map((f) => ({ ...f, user_id: userId })));
  if (error) console.error("guardarProgreso:", error);
};

/* ---------- progreso del callejero (migración 7; en_simulacros, migración 14) ---------- */
// Solo las preguntas del banco actual (ids «CJ-…»). El progreso del callejero anterior se queda en la tabla sin usarse.
let sinEnSimulacros = false; // la migración 14 aún no está aplicada
export const getProgresoCallejero = async () => {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const campos = `pregunta_id,vistas,aciertos,ultimo_resultado,ultima_fecha${sinEnSimulacros ? "" : ",en_simulacros"}`;
    const { data, error } = await supabase.from("progreso_callejero")
      .select(campos).like("pregunta_id", "CJ-%")
      .order("pregunta_id").range(desde, desde + 999);
    if (error && !sinEnSimulacros && /en_simulacros|column/i.test(error.message || "")) { sinEnSimulacros = true; desde -= 1000; continue; }
    if (error) { console.error("getProgresoCallejero:", error); break; }
    filas.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return Object.fromEntries(filas.map((r) => [r.pregunta_id, r]));
};
export const guardarProgresoCallejero = async (filas, userId) => {
  if (!filas.length) return;
  const quitar = (f) => { const { en_simulacros, ...resto } = f; return resto; };
  const enviar = (fs) => supabase.from("progreso_callejero").upsert(fs.map((f) => ({ ...(sinEnSimulacros ? quitar(f) : f), user_id: userId })));
  let { error } = await enviar(filas);
  if (error && !sinEnSimulacros && /en_simulacros|column|schema cache/i.test(error.message || "")) {
    sinEnSimulacros = true;
    ({ error } = await enviar(filas));
  }
  if (error) console.error("guardarProgresoCallejero:", error);
};
// Preguntas del callejero con avisos pendientes de 2 o más usuarios (migración 14): no salen hasta revisarlas.
// Sin la migración, no se retira ninguna.
export const getCallejeroRetiradas = async () => {
  const { data, error } = await supabase.rpc("callejero_retiradas");
  if (error) { console.warn("callejero_retiradas:", error.message); return []; }
  return data || [];
};

/* ---------- plan de pruebas físicas (migración 10) ---------- */
// Devuelve null en cada parte si la migración 10 no está aplicada, para que la pestaña lo diga.
export const getFisicas = async () => {
  const [p, e, s] = await Promise.all([
    supabase.from("fis_perfil").select("*").maybeSingle(),
    supabase.from("fis_estado").select("prueba,datos"),
    supabase.from("fis_sesiones").select("id,fecha,semana,prueba,tipo,nivel,modo,series,resultado,created_at").order("created_at"),
  ]);
  const falta = [p, e, s].find((r) => r.error);
  if (falta) {
    console.error("getFisicas:", falta.error);
    return { error: falta.error.message || "error", perfil: null, estados: {}, sesiones: [] };
  }
  return {
    perfil: p.data,
    estados: Object.fromEntries((e.data || []).map((r) => [r.prueba, r.datos])),
    sesiones: s.data || [],
  };
};
export const guardarPerfilFis = async (perfil, userId) => {
  const { data, error } = await supabase.from("fis_perfil")
    .upsert({ ...perfil, user_id: userId, updated_at: new Date().toISOString() }).select().single();
  if (error) throw error;
  return data;
};
export const guardarEstadosFis = async (estados, userId) => {
  const filas = Object.entries(estados).map(([prueba, datos]) => ({ user_id: userId, prueba, datos, updated_at: new Date().toISOString() }));
  if (!filas.length) return;
  const { error } = await supabase.from("fis_estado").upsert(filas);
  if (error) throw error;
};
export const addSesionFis = async (fila, userId) => {
  const { data, error } = await supabase.from("fis_sesiones").insert({ ...fila, user_id: userId })
    .select("id,fecha,semana,prueba,tipo,nivel,modo,series,resultado,created_at").single();
  if (error) throw error;
  return data;
};
// Deshacer: borra la sesión y devuelve el estado que había antes de registrarla
export const deshacerSesionFis = async (id) => {
  const { data, error } = await supabase.from("fis_sesiones").select("prueba,estado_antes").eq("id", id).single();
  if (error) throw error;
  const { error: e2 } = await supabase.from("fis_sesiones").delete().eq("id", id);
  if (e2) throw e2;
  return data;
};

/* ---------- el juego: liebre, cisterna y focos (migración 11) ---------- */
// Si la migración 11 no está aplicada devuelve { error }, para que el Panel lo diga y siga funcionando.
// juego_dias es de la migración 13: si falta, el plan funciona igual pero no se guarda entre visitas.
export const getJuego = async () => {
  const desde = new Date(Date.now() - 70 * 86400000).toISOString().slice(0, 10);
  const [p, e, t, s, dd] = await Promise.all([
    supabase.from("juego_perfil").select("*").maybeSingle(),
    supabase.from("estudio_sesiones").select("id,fecha,tema,tipo,minutos,created_at").order("created_at", { ascending: false }).limit(1000),
    supabase.from("juego_temas").select("*"),
    supabase.from("juego_semanas").select("semana,litros,tanque,cuerpo_hechas,cuerpo_plan,avance,resultado").order("semana"),
    supabase.from("juego_dias").select("fecha,minutos,tareas,litros,litros_plan").gte("fecha", desde),
  ]);
  const falta = [p, e, t, s].find((r) => r.error);
  if (falta) {
    console.error("getJuego:", falta.error);
    return { error: falta.error.message || "error", perfil: null, estudio: [], temas: {}, semanas: [] };
  }
  return {
    perfil: p.data,
    estudio: e.data || [],
    temas: Object.fromEntries((t.data || []).map((r) => [r.tema, r])),
    semanas: s.data || [],
    dias: dd.error ? [] : dd.data || [],
    sinMigracion13: !!dd.error,
  };
};
export const guardarDiasJuego = async (filas, userId) => {
  if (!filas.length) return true;
  const { error } = await supabase.from("juego_dias")
    .upsert(filas.map((f) => ({ ...f, user_id: userId, updated_at: new Date().toISOString() })));
  if (error) console.error("guardarDiasJuego (¿falta la migración 13?):", error);
  return !error;
};
// Las columnas de la ruta son de la migración 12. Si aún no está aplicada, guarda lo demás y
// devuelve la ruta tal como se pidió, para que funcione durante la sesión aunque no quede guardada.
// Columnas que llegaron después de la migración 11: si una migración no está aplicada, se guarda
// lo demás y se devuelve lo pedido, para que funcione durante la sesión aunque no quede guardado.
const PERFIL_POR_MIGRACION = [["minutos_dia", "lee_antes", "plan_desde"], ["ruta_tipo", "ruta", "medida"]];
export const guardarPerfilJuego = async (perfil, userId) => {
  const guardar = (fila) => supabase.from("juego_perfil")
    .upsert({ ...fila, user_id: userId, updated_at: new Date().toISOString() }).select("*").single();
  let fila = { ...perfil };
  let { data, error } = await guardar(fila);
  const quitadas = {};
  for (const grupo of PERFIL_POR_MIGRACION) {
    if (!error || !grupo.some((c) => c in fila)) continue;
    console.error("guardarPerfilJuego (¿falta una migración?):", error);
    for (const c of grupo) if (c in fila) { quitadas[c] = fila[c]; delete fila[c]; }
    ({ data, error } = await guardar(fila));
  }
  if (error) throw error;
  return Object.keys(quitadas).length ? { ...data, ...quitadas, sinMigracion: true } : data;
};
export const addEstudio = async (fila, userId) => {
  const { data, error } = await supabase.from("estudio_sesiones").insert({ ...fila, user_id: userId })
    .select("id,fecha,tema,tipo,minutos,created_at").single();
  if (error) throw error;
  return data;
};
export const delEstudio = async (id) => {
  const { error } = await supabase.from("estudio_sesiones").delete().eq("id", id);
  if (error) throw error;
};
export const guardarTemasJuego = async (filas, userId) => {
  if (!filas.length) return;
  const subir = (fs) => supabase.from("juego_temas")
    .upsert(fs.map((f) => ({ ...f, user_id: userId, updated_at: new Date().toISOString() })));
  let { error } = await subir(filas);
  if (error) { // sin la migración 13: intervalo y rebrote todavía no existen
    console.error("guardarTemasJuego (¿falta la migración 13?):", error);
    ({ error } = await subir(filas.map(({ intervalo, rebrote, ...resto }) => resto)));
    if (error) console.error("guardarTemasJuego:", error);
  }
};
export const guardarSemanasJuego = async (filas, userId) => {
  if (!filas.length) return;
  const { error } = await supabase.from("juego_semanas")
    .upsert(filas.map((f) => ({ ...f, user_id: userId, updated_at: new Date().toISOString() })));
  if (error) console.error("guardarSemanasJuego:", error);
};
