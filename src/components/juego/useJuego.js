import { useEffect, useMemo, useRef, useState } from "react";
import { hoy } from "../ui";
import { estructura, bloquesDeTema, idsDeBloques } from "../../lib/banco";
import { puntosBaremo } from "../../lib/baremo";
import {
  getJuego, guardarPerfilJuego, addEstudio, delEstudio, guardarTemasJuego, guardarSemanasJuego, guardarDiasJuego, getFisicas,
} from "../../lib/supabase";
import * as F from "../../lib/fisicas";
import * as J from "../../lib/juego";
import * as P from "../../lib/planificador";
import { E, NOMBRE_RUTA, TOTAL_CALLEJERO, f1, rutaDeTipo } from "./formato";

const IDS_TEMA = Object.fromEntries(estructura.temas.map((t) => [t.n, idsDeBloques(bloquesDeTema(t.n))]));
const r4 = (x) => Math.round(x * 10000) / 10000;

// Minutos de cada día de la semana del perfil (o el reparto por defecto de sus horas)
export const minutosDelPerfil = (perfil) =>
  Array.isArray(perfil?.minutos_dia) && perfil.minutos_dia.length === 7 ? perfil.minutos_dia.map((m) => Number(m) || 0) : P.minutosPorDefecto(perfil?.horas_semana || 0);

/* ============================================================
   Datos del juego (se usa una sola vez, en App, para que siga vivo en todas las pestañas)
   ============================================================ */
export function useJuego({ user, progreso, progresoCallejero, resultados, marcas, activo, listo }) {
  const HOY = hoy();
  const LUNES = J.lunesDe(HOY);
  const DOMINGO = J.sumarDias(LUNES, 6);
  const [d, setD] = useState(null);     // { error, perfil, estudio, temas, semanas, dias, sinMigracion13 }
  const [fis, setFis] = useState(null); // { perfil, estados, sesiones }
  const [aviso, setAviso] = useState(null);
  const [recalcularSemana, setRecalcularSemana] = useState(false);
  const uid = user?.id;

  useEffect(() => {
    if (!uid) { setD(null); return; }
    let vivo = true;
    getJuego().then((x) => { if (vivo) setD(x); }).catch((e) => { console.error(e); if (vivo) setD({ error: "error", perfil: null, estudio: [], temas: {}, semanas: [], dias: [] }); });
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
  const fechaObjetivo = d?.perfil?.fecha_objetivo || null;

  // ---- los 40 focos ----
  const focos = useMemo(() => {
    if (!ok || !listo) return null;
    const conEstudio = new Set(estudioD.map((s) => s.tema).filter(Boolean));
    return estructura.temas.map((t) => {
      const ids = IDS_TEMA[t.n];
      const respuestas = [];
      let bien = 0, hoyN = 0;
      for (const id of ids) {
        const p = progreso[id];
        if (!p || !p.vistas) continue;
        const f = p.ultima_fecha ? String(p.ultima_fecha) : null;
        respuestas.push([f, !!p.ultimo_resultado]);
        if (p.ultimo_resultado) bien++;
        if (f === HOY) hoyN++;
      }
      const datos = { total: ids.length, vistas: respuestas.length, bien, hoy: hoyN, estudio: conEstudio.has(t.n), respuestas };
      const ev = J.evaluarTema(datos, temasD[t.n], HOY, { fechaObjetivo });
      return { n: t.n, titulo: t.titulo, parte: t.parte, datos, ...ev };
    });
  }, [ok, listo, progreso, estudioD, temasD, HOY, fechaObjetivo]);

  // Guarda lo que cambie de cada tema (fechas de estado y repasos)
  useEffect(() => {
    if (!focos || !uid) return;
    const cambios = focos.filter((f) => f.cambiado);
    if (!cambios.length) return;
    const filas = cambios.map((f) => ({ tema: f.n, ...f.reg }));
    setD((x) => ({ ...x, temas: { ...x.temas, ...Object.fromEntries(filas.map((r) => [r.tema, r])) } }));
    guardarTemasJuego(filas, uid);
  }, [focos, uid]);

  // ---- el planificador (solo con el Panel a la vista: no se recalcula mientras haces un test) ----
  const ultimoPlan = useRef(null);
  const pl = useMemo(() => {
    if (!focos || !d?.perfil) return null;
    if (!activo && ultimoPlan.current) return ultimoPlan.current;
    const perfil = d.perfil;
    const rutaTipo = NOMBRE_RUTA[perfil.ruta_tipo] ? perfil.ruta_tipo : "recomendada";
    const ruta = rutaDeTipo(rutaTipo, perfil.ruta);
    const minutosDia = minutosDelPerfil(perfil);
    const diasMin = Object.fromEntries((d.dias || []).filter((x) => x.minutos != null).map((x) => [String(x.fecha), Number(x.minutos)]));
    const ritmo = P.ritmoPersonal({ progreso: Object.values(progreso), resultados });
    const ctx = P.contexto({ perfil, ruta, minutosDia, dias: diasMin, p: ritmo.p, seg: ritmo.seg, leeAntes: !!perfil.lee_antes });
    const leidoMin = {};
    for (const s of d.estudio) if (s.tema && s.tipo === "lectura") leidoMin[s.tema] = (leidoMin[s.tema] || 0) + (Number(s.minutos) || 0);
    const cjBien = Object.values(progresoCallejero || {}).filter((p) => p.ultimo_resultado).length;
    const sims = resultados.filter((r) => r.origen === "simulacro" && Number(r.preguntas) >= J.CFG.SIMULACRO_PREGUNTAS).map((r) => String(r.fecha)).sort();
    const st = P.estadoInicial({
      temas: focos.map((f) => ({
        n: f.n, total: f.datos.total, bien: f.datos.bien, vistas: f.datos.vistas, metaDom: f.metas.dominado, metaImb: f.metas.imbatible,
        dominadoEl: J.esDominado(f.estado) || f.estado === E.REBROTE ? f.reg.dominado_el || HOY : null,
        toca: f.toca, rebrote: f.estado === E.REBROTE, tamRep: f.tamRep, ultimoRepaso: f.reg.ultimo_repaso,
        leido: !!f.reg.lectura || (leidoMin[f.n] || 0) >= J.CFG.LECTURA_MIN, minLeidos: leidoMin[f.n] || 0,
      })),
      callejero: { total: TOTAL_CALLEJERO, bien: cjBien },
      ultimoSimulacro: sims.length ? sims[sims.length - 1] : null,
    });

    // El plan de hoy: el que quedó congelado al abrir la app hoy, o uno nuevo
    const filaHoy = (d.dias || []).find((x) => String(x.fecha) === HOY);
    const hecho = {
      porTema: Object.fromEntries(focos.map((f) => [f.n, f.datos.hoy])),
      callejero: Object.values(progresoCallejero || {}).filter((p) => String(p.ultima_fecha) === HOY).length,
      simulacro: resultados.some((r) => r.origen === "simulacro" && String(r.fecha) === HOY),
      lectura: d.estudio.filter((s) => String(s.fecha) === HOY && s.tema).reduce((a, s) => ({ ...a, [s.tema]: (a[s.tema] || 0) + Number(s.minutos) }), {}),
      total: Object.values(progreso).filter((p) => String(p.ultima_fecha) === HOY).length,
    };
    // Un plan nuevo (o rehecho a media tarde) cuenta con los minutos que te quedan hoy, y lo ya hecho
    // no cuenta para sus tareas (base)
    const yaHechoMin = ((hecho.total + hecho.callejero) * ritmo.seg) / 60 + Object.values(hecho.lectura).reduce((a, x) => a + x, 0);
    const ctxHoy = { ...ctx, dias: { ...ctx.dias, [HOY]: Math.max(0, P.minutosDe(HOY, ctx) - yaHechoMin) } };
    const conBase = (ts) => ts.map((t) => ({ ...t, base: P.valorHecho(hecho, P.claveTarea(t)) }));
    const nuevoHoy = { ...P.planHoy(st, ctxHoy, HOY) };
    nuevoHoy.tareas = conBase(nuevoHoy.tareas);
    const tareasPlan = Array.isArray(filaHoy?.tareas) ? filaHoy.tareas : nuevoHoy.tareas;
    const tareasHoy = P.progresoTareas(tareasPlan, hecho);
    const minutosPlanHoy = tareasHoy.reduce((a, t) => a + t.minutos, 0);
    const minutosHechosHoy = P.minutosHechos(tareasHoy);
    const quedanHoy = Math.max(0, minutosPlanHoy - minutosHechosHoy);

    const cumpl = P.cumplimiento(d.semanas, { desdeLunes: perfil.plan_desde ? J.lunesDe(String(perfil.plan_desde)) : null, hastaLunes: LUNES });
    const proy = P.proyeccion(st, ctx, { hoy: HOY, perfil, minutosHoy: quedanHoy, cumpl });
    const litrosRestoSemana = P.litrosPlan(proy.sim.dias.slice(1), HOY, DOMINGO)
      + tareasHoy.reduce((a, t) => a + (t.completa ? 0 : t.litros * (1 - (t.tipo === "lectura" ? t.hecho / (t.minutos || 1) : t.preguntas ? t.hecho / t.preguntas : 0))), 0);

    const res = {
      ruta, rutaTipo, ritmo, ctx, minutosDia, proy, cumpl, hecho, conBase,
      hoyFila: filaHoy || null, nuevoHoy, tareasHoy, minutosPlanHoy, minutosHechosHoy,
      minutosHoy: P.minutosDe(HOY, ctx), litrosRestoSemana,
      hoyTerminado: tareasHoy.length > 0 && tareasHoy.every((t) => t.completa),
      // los 7 días que vienen, empezando por hoy (hoy con su avance real)
      semana: [{ fecha: HOY, minutos: P.minutosDe(HOY, ctx), tareas: tareasHoy, hoy: true }, ...proy.sim.dias.slice(1, 7)],
    };
    ultimoPlan.current = res;
    return res;
  }, [focos, d, activo, progreso, progresoCallejero, resultados, HOY, LUNES, DOMINGO]);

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
    const enSemana = (f) => !!f && String(f) >= LUNES && String(f) <= DOMINGO;
    const preguntas = Object.values(progreso).filter((p) => enSemana(p.ultima_fecha)).length
      + Object.values(progresoCallejero || {}).filter((p) => enSemana(p.ultima_fecha)).length;
    const simulacros = resultados.filter((r) => r.origen === "simulacro" && enSemana(r.fecha)).length;
    const extrasDesde = perfil?.fecha_inicio || HOY;
    const litros = J.litrosSemana({ lunes: LUNES, estudio: d.estudio, preguntas, simulacros, regs, extrasDesde });

    // cuerpo: sesiones del plan de físicas de esta semana
    let cuerpo = { plan: 0, hechas: 0, hoy: [] };
    if (fis?.perfil) {
      try {
        const p = { ...fis.perfil, diaSoga: fis.perfil.dia_soga };
        const ps = F.planSemana(p, fis.estados || {}, HOY);
        const plan = ps.dias.flatMap((x) => x.sesiones).filter((s) => !s.bloqueada).length;
        const hechas = (fis.sesiones || []).filter((s) => s.semana === LUNES).length;
        const deHoy = ps.dias.find((x) => x.fecha === HOY || x.dia === F.diaSemana?.(HOY));
        cuerpo = { plan, hechas: Math.min(plan, hechas), hoy: (deHoy?.sesiones || []).filter((s) => !s.bloqueada) };
      } catch (e) { console.error("plan físicas:", e); }
    }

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
    // La cisterna es el plan de la semana en litros: lo hecho hasta ahora más lo que queda planificado.
    // Se fija la primera vez que se abre la semana (y se rehace si cambias tu tiempo).
    const planSemana = pl ? Math.max(1, Math.round(litros.total + pl.litrosRestoSemana)) : null;
    const tanquePlan = !!perfil?.plan_desde && !!actual && String(perfil.plan_desde) <= DOMINGO;
    const tanque = perfil ? (actual?.tanque && tanquePlan ? actual.tanque : planSemana || actual?.tanque || J.cisternaBase(perfil.horas_semana) || 1) : 0;

    const rc = perfil ? J.racha(semanas, J.lunesDe(perfil.fecha_inicio), LUNES) : { racha: 0, comodines: 0, cumplidas: 0, mejor: 0, detalle: [] };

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
      focos, estados, A, perfil, litros, tanque, planSemana, cuerpo, semanas, actual, racha: rc, hitos: hs,
      // sin perfil no hay plan: se enseña la siguiente acción de siempre
      plan: J.planAcciones(focos.map((f) => ({ n: f.n, estado: f.estado, toca: f.toca, faltan: Math.max(0, f.metas.dominado - f.datos.bien) })), HOY, 4, ruta),
      ruta, rutaTipo, trabajo,
      vencida: !!perfil && HOY > perfil.fecha_objetivo,
    };
  }, [focos, d, fis, pl, progreso, progresoCallejero, resultados, marcas, HOY, LUNES, DOMINGO]);

  // ---- guardar el plan de hoy (congelado: no se reordena mientras trabajas) ----
  useEffect(() => {
    if (!pl || !uid || !d?.perfil || pl.hoyFila?.tareas) return;
    const fila = { fecha: HOY, tareas: pl.nuevoHoy.tareas, litros_plan: pl.nuevoHoy.tareas.reduce((a, t) => a + t.litros, 0), minutos: pl.hoyFila?.minutos ?? null };
    setD((x) => ({ ...x, dias: [...(x.dias || []).filter((y) => String(y.fecha) !== HOY), fila] }));
    guardarDiasJuego([fila], uid);
  }, [pl, uid, d?.perfil, HOY]);

  // Primera vez con el planificador: la cisterna de esta semana pasa a ser el plan
  useEffect(() => {
    if (!m || !m.perfil || !uid || !pl || m.perfil.plan_desde) return;
    const p = m.perfil;
    const fila = { ...p, plan_desde: HOY, minutos_dia: minutosDelPerfil(p) };
    delete fila.user_id; delete fila.created_at; delete fila.updated_at; delete fila.sinMigracion;
    setD((x) => ({ ...x, perfil: { ...x.perfil, plan_desde: HOY, minutos_dia: fila.minutos_dia } }));
    setRecalcularSemana(true);
    guardarPerfilJuego(fila, uid).catch((e) => console.error("plan_desde:", e));
  }, [m, pl, uid, HOY]);

  // Rehacer la cisterna de esta semana cuando cambia tu tiempo
  useEffect(() => {
    if (!recalcularSemana || !m || !m.planSemana) return;
    setRecalcularSemana(false);
    setD((x) => ({ ...x, semanas: x.semanas.map((s) => (s.semana === LUNES ? { ...s, tanque: m.planSemana } : s)) }));
  }, [recalcularSemana, m, LUNES]);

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
        avance: r4(m.A), resultado: null,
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
      avance_inicial: r4(m.A), ruta_tipo: p.ruta_tipo || "recomendada", ruta: p.ruta || null, medida: 2,
    };
    setD((x) => ({ ...x, perfil: { ...x.perfil, ...fila } }));
    guardarPerfilJuego(fila, uid).catch((e) => console.error("poner al día el perfil:", e));
  }, [m, uid]);

  // ---- avisos: lo que acaba de pasar, en una línea ----
  const previo = useRef(null);
  useEffect(() => {
    if (!m || !m.perfil || !pl) { previo.current = null; return; }
    const ahora = { estados: m.estados, litros: m.litros.total, tanque: m.tanque, ventaja: pl.proy.ventaja, objetivo: m.perfil.fecha_objetivo, terminado: pl.hoyTerminado };
    const p = previo.current;
    previo.current = ahora;
    if (!p || p.objetivo !== ahora.objetivo) return;
    const partes = [];
    if (!p.terminado && ahora.terminado) partes.push("Plan de hoy hecho. Lo siguiente es mañana");
    m.estados.forEach((e, i) => {
      if (e === p.estados[i]) return;
      if (e === E.REBROTE) partes.push(`Rebrote en el tema ${i + 1}: un repaso de ${m.focos[i].tamRep} preguntas lo apaga`);
      else if (p.estados[i] === E.REBROTE) partes.push(`Rebrote apagado en el tema ${i + 1}`);
      else if (e > p.estados[i]) partes.push(e === E.COMANDANTE ? `Tema ${i + 1}: Comandante de bombero` : `Tema ${i + 1} pasa a ${J.NOMBRE_ESTADO[e]}`);
    });
    const cruza = (u) => ahora.litros > p.litros && p.litros < u * p.tanque && ahora.litros >= u * ahora.tanque; // solo al echar litros, no al cambiar la cisterna
    if (cruza(1)) partes.push("Cisterna llena: semana hecha");
    else if (cruza(J.CFG.SEMANA_CORTA)) partes.push("Pasas del 70 %: la racha ya no se rompe");
    if (!partes.length) return;
    const gana = ahora.ventaja - p.ventaja;
    if (gana >= 0.5) partes.push(`le ganas ${f1(gana)} días a la liebre`);
    const dl = ahora.litros - p.litros;
    setAviso({ id: Date.now(), litros: dl > 0 ? dl : 0, texto: partes.join(" · ") });
  }, [m, pl]);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 6000);
    return () => clearTimeout(t);
  }, [aviso]);

  // ---- acciones ----
  const guardarDias = (filas) => {
    setD((x) => {
      const por = Object.fromEntries((x.dias || []).map((y) => [String(y.fecha), y]));
      for (const f of filas) por[f.fecha] = { ...(por[f.fecha] || {}), ...f };
      return { ...x, dias: Object.values(por) };
    });
    return guardarDiasJuego(filas, uid);
  };
  const filaDe = (fecha) => (d.dias || []).find((y) => String(y.fecha) === fecha) || {};
  const acciones = {
    async guardarPerfil({ fecha_objetivo, minutos_dia, lee_antes, reiniciar }) {
      const nuevo = !d.perfil || reiniciar;
      const horas = Math.max(1, Math.round((minutos_dia.reduce((a, x) => a + x, 0) / 60) * 10) / 10);
      const fila = {
        fecha_inicio: nuevo ? HOY : d.perfil.fecha_inicio,
        avance_inicial: nuevo ? r4(m?.A || 0) : d.perfil.avance_inicial,
        fecha_objetivo, horas_semana: horas, minutos_dia, lee_antes: !!lee_antes,
        plan_desde: d.perfil?.plan_desde || HOY,
        ruta_tipo: d.perfil?.ruta_tipo || "recomendada", ruta: d.perfil?.ruta || null, medida: 2,
      };
      const perfil = await guardarPerfilJuego(fila, uid);
      setD((x) => ({ ...x, perfil, dias: (x.dias || []).map((y) => (String(y.fecha) === HOY ? { ...y, tareas: null } : y)) }));
      setRecalcularSemana(true);
      // el plan de hoy se rehace con el tiempo nuevo
      guardarDiasJuego([{ fecha: HOY, tareas: null, minutos: filaDe(HOY).minutos ?? null }], uid);
    },
    async guardarRuta({ tipo, ruta }) {
      const p = d.perfil;
      const perfil = await guardarPerfilJuego({
        fecha_inicio: p.fecha_inicio, fecha_objetivo: p.fecha_objetivo, horas_semana: p.horas_semana, avance_inicial: p.avance_inicial,
        ruta_tipo: tipo, ruta: tipo === "propia" ? ruta : null, medida: p.medida === 2 ? 2 : 1,
      }, uid);
      setD((x) => ({ ...x, perfil: { ...x.perfil, ...perfil } }));
    },
    // Minutos de un día concreto: null vuelve a los de su día de la semana; 0 = «no puedo»
    async minutosDeDia(fecha, minutos) {
      const fila = { fecha, minutos: minutos == null ? null : Math.max(0, Math.min(960, Math.round(minutos))) };
      if (fecha === HOY) fila.tareas = null; // el plan de hoy se rehace
      await guardarDias([fila]);
      if (fecha <= DOMINGO) setRecalcularSemana(true);
    },
    async noPuedoEntre(desde, hasta) {
      const filas = [];
      for (let f = desde; f <= hasta && filas.length < 120; f = J.sumarDias(f, 1)) filas.push({ fecha: f, minutos: 0, ...(f === HOY ? { tareas: null } : {}) });
      await guardarDias(filas);
      if (desde <= DOMINGO) setRecalcularSemana(true);
    },
    async rehacerHoy() {
      await guardarDias([{ fecha: HOY, tareas: null }]);
    },
    // Añade al plan de hoy lo previsto para mañana
    async adelantarManana() {
      const manana = pl?.proy.sim.dias[1];
      if (!manana || !manana.tareas.length) return;
      const actuales = (pl.tareasHoy || []).map(({ hecho, completa, ...t }) => t);
      const tareas = [...actuales, ...pl.conBase(manana.tareas).map((t) => ({ ...t, extra: true }))];
      await guardarDias([{ fecha: HOY, tareas, litros_plan: tareas.reduce((a, t) => a + t.litros, 0) }]);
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

  return {
    cargando: !d || (ok && !m), error: d?.error || null, HOY, LUNES, estudio: d?.estudio || [], aviso,
    sinMigracion13: !!d?.sinMigracion13, pl, ...(m || {}), ...acciones,
  };
}
