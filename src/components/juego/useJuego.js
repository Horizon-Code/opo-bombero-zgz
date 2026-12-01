import React, { useEffect, useMemo, useRef, useState } from "react";
import { hoy } from "../ui";
import { estructura, bloquesDeTema, idsDeBloques } from "../../lib/banco";
import { puntosBaremo } from "../../lib/baremo";
import { getJuego, guardarPerfilJuego, addEstudio, delEstudio, guardarTemasJuego, guardarSemanasJuego, getFisicas } from "../../lib/supabase";
import * as F from "../../lib/fisicas";
import * as J from "../../lib/juego";
import { E, NOMBRE_RUTA, TOTAL_CALLEJERO, f1, rutaDeTipo } from "./formato";


/* ============================================================
   Datos del juego (se usa una sola vez, en App, para que siga vivo en todas las pestañas)
   ============================================================ */
export function useJuego({ user, progreso, progresoCallejero, resultados, marcas, activo, listo }) {
  const HOY = hoy();
  const LUNES = J.lunesDe(HOY);
  const [d, setD] = useState(null);     // { error, perfil, estudio, temas, semanas }
  const [fis, setFis] = useState(null); // { perfil, estados, sesiones }
  const [aviso, setAviso] = useState(null);
  const uid = user?.id;

  useEffect(() => {
    if (!uid) { setD(null); return; }
    let vivo = true;
    getJuego().then((x) => { if (vivo) setD(x); }).catch((e) => { console.error(e); if (vivo) setD({ error: "error", perfil: null, estudio: [], temas: {}, semanas: [] }); });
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
      const ids = idsDeBloques(bloquesDeTema(t.n));
      const respuestas = [];
      let bien = 0;
      for (const id of ids) {
        const p = progreso[id];
        if (!p || !p.vistas) continue;
        respuestas.push([p.ultima_fecha ? String(p.ultima_fecha) : null, !!p.ultimo_resultado]);
        if (p.ultimo_resultado) bien++;
      }
      const datos = { total: ids.length, vistas: respuestas.length, bien, estudio: conEstudio.has(t.n), respuestas };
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
    const fin = J.sumarDias(LUNES, 6);
    const enSemana = (f) => !!f && String(f) >= LUNES && String(f) <= fin;
    const preguntas = Object.values(progreso).filter((p) => enSemana(p.ultima_fecha)).length
      + Object.values(progresoCallejero || {}).filter((p) => enSemana(p.ultima_fecha)).length;
    const simulacros = resultados.filter((r) => r.origen === "simulacro" && enSemana(r.fecha)).length;
    const extrasDesde = perfil?.fecha_inicio || HOY;
    const litros = J.litrosSemana({ lunes: LUNES, estudio: d.estudio, preguntas, simulacros, regs, extrasDesde });

    // cuerpo: sesiones del plan de físicas de esta semana
    let cuerpo = { plan: 0, hechas: 0 };
    if (fis?.perfil) {
      try {
        const p = { ...fis.perfil, diaSoga: fis.perfil.dia_soga };
        const plan = F.planSemana(p, fis.estados || {}, HOY).dias.flatMap((x) => x.sesiones).filter((s) => !s.bloqueada).length;
        const hechas = (fis.sesiones || []).filter((s) => s.semana === LUNES).length;
        cuerpo = { plan, hechas: Math.min(plan, hechas) };
      } catch (e) { console.error("plan físicas:", e); }
    }

    const base = perfil ? J.cisternaBase(perfil.horas_semana) : 0;
    const lb = perfil ? J.liebre(perfil, A, HOY) : null;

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
    const anterior = [...semanas].reverse().find((s) => s.semana < LUNES);
    const tanque = perfil ? (actual?.tanque || J.tamanoCisterna(base, anterior?.tanque, lb.ventaja)) : 0;

    const rc = perfil ? J.racha(semanas, J.lunesDe(perfil.fecha_inicio), LUNES) : { racha: 0, comodines: 0, cumplidas: 0, mejor: 0, detalle: [] };
    const fotos = semanas.filter((s) => s.semana < LUNES && s.avance != null).map((s) => ({ fecha: J.sumarDias(s.semana, 6), avance: Number(s.avance) }));
    const lleg = perfil ? J.llegada(perfil, A, HOY, fotos) : null;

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
      focos, estados, A, perfil, litros, tanque, base, cuerpo, liebre: lb, llegada: lleg, semanas, actual, racha: rc, hitos: hs,
      plan: J.planAcciones(focos.map((f) => ({ n: f.n, estado: f.estado, toca: f.toca, faltan: Math.max(0, f.metas.dominado - f.datos.bien) })), HOY, 4, ruta),
      ruta, rutaTipo, trabajo,
      vencida: !!perfil && HOY > perfil.fecha_objetivo,
    };
  }, [focos, d, fis, progreso, progresoCallejero, resultados, marcas, HOY, LUNES]);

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
        avance: Math.round(m.A * 10000) / 10000, resultado: null,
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
      avance_inicial: Math.round(m.A * 10000) / 10000, ruta_tipo: p.ruta_tipo || "recomendada", ruta: p.ruta || null, medida: 2,
    };
    setD((x) => ({ ...x, perfil: { ...x.perfil, ...fila } }));
    guardarPerfilJuego(fila, uid).catch((e) => console.error("poner al día el perfil:", e));
  }, [m, uid]);

  // ---- avisos: lo que acaba de pasar, en una línea ----
  const previo = useRef(null);
  useEffect(() => {
    if (!m || !m.perfil) { previo.current = null; return; }
    const ahora = { estados: m.estados, litros: m.litros.total, tanque: m.tanque, ventaja: m.liebre.ventaja, objetivo: m.perfil.fecha_objetivo };
    const p = previo.current;
    previo.current = ahora;
    if (!p || p.objetivo !== ahora.objetivo) return;
    const partes = [];
    m.estados.forEach((e, i) => {
      if (e === p.estados[i]) return;
      if (e === E.REBROTE) partes.push(`Rebrote en el tema ${i + 1}: un repaso de ${m.focos[i].tamRep} preguntas lo apaga`);
      else if (p.estados[i] === E.REBROTE) partes.push(`Rebrote apagado en el tema ${i + 1}`);
      else if (e > p.estados[i]) partes.push(e === E.COMANDANTE ? `Tema ${i + 1}: Comandante de bombero` : `Tema ${i + 1} pasa a ${J.NOMBRE_ESTADO[e]}`);
    });
    const cruza = (u) => p.litros < u * p.tanque && ahora.litros >= u * ahora.tanque;
    if (cruza(1)) partes.push("Cisterna llena: semana hecha");
    else if (cruza(J.CFG.SEMANA_CORTA)) partes.push("Pasas del 70 %: la racha ya no se rompe");
    if (!partes.length) return;
    const gana = ahora.ventaja - p.ventaja;
    if (gana >= 0.05) partes.push(`le ganas ${f1(gana)} días a la liebre`);
    const dl = ahora.litros - p.litros;
    setAviso({ id: Date.now(), litros: dl > 0 ? dl : 0, texto: partes.join(" · ") });
  }, [m]);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 6000);
    return () => clearTimeout(t);
  }, [aviso]);

  // ---- acciones ----
  const acciones = {
    async guardarPerfil({ fecha_objetivo, horas_semana, reiniciar }) {
      const nuevo = !d.perfil || reiniciar;
      const fila = {
        fecha_inicio: nuevo ? HOY : d.perfil.fecha_inicio,
        avance_inicial: nuevo ? Math.round((m?.A || 0) * 10000) / 10000 : d.perfil.avance_inicial,
        fecha_objetivo, horas_semana,
        ruta_tipo: d.perfil?.ruta_tipo || "recomendada", ruta: d.perfil?.ruta || null, medida: 2,
      };
      const perfil = await guardarPerfilJuego(fila, uid);
      const cambiaHoras = !d.perfil || Number(d.perfil.horas_semana) !== Number(horas_semana);
      setD((x) => ({
        ...x, perfil,
        // con otras horas, la cisterna de esta semana vuelve a su tamaño base
        semanas: cambiaHoras ? x.semanas.map((s) => (s.semana === LUNES ? { ...s, tanque: J.cisternaBase(horas_semana) } : s)) : x.semanas,
      }));
    },
    async guardarRuta({ tipo, ruta }) {
      const p = d.perfil;
      const perfil = await guardarPerfilJuego({
        fecha_inicio: p.fecha_inicio, fecha_objetivo: p.fecha_objetivo, horas_semana: p.horas_semana, avance_inicial: p.avance_inicial,
        ruta_tipo: tipo, ruta: tipo === "propia" ? ruta : null, medida: p.medida === 2 ? 2 : 1,
      }, uid);
      setD((x) => ({ ...x, perfil }));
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

  return { cargando: !d || (ok && !m), error: d?.error || null, HOY, LUNES, estudio: d?.estudio || [], aviso, ...(m || {}), ...acciones };
}
