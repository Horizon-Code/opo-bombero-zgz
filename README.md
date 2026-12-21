# Opo Bombero ZGZ — versión multiusuario

Aplicación web (Next.js 14 + Supabase) para opositores a bombero del Ayuntamiento de Zaragoza: banco fijo de 27.425 preguntas del temario oficial con progreso por tema, subtema y apartado, simulacros con el formato del examen, marcas físicas con objetivos y diario de hábitos. Login con Google, datos privados por usuario.

## Arquitectura

```
Navegador (React + Recharts)
   │
   ├── src/data/estructura.json   árbol tema → subtema → apartado con los ids de sus preguntas
   │                              (pinta las bolitas y elige preguntas sin descargar el banco)
   │
   └── Supabase JS ──► Postgres
          · banco_preguntas: banco común, 27.425 preguntas del temario oficial (solo lectura, usuarios con sesión)
          · progreso: cada usuario, cada pregunta (vistas, aciertos, última respuesta)
          · resultados, marcas, objetivos, diario
          con Row Level Security + Auth con Google OAuth
```

Sin IA ni API de pago: el temario es fijo y las preguntas salen del corpus (`corpus-bombero/banco`).

### Cómo se mide el avance (las bolitas)
- **Porcentaje** = preguntas del tema, subtema o apartado cuya **última** respuesta fue correcta / total. Llega al 100 % cuando dominas todas.
- **Color** = tu acierto en lo que ya has visto: verde ≥ 80 %, ámbar 60-79 %, rojo < 60 %, gris sin empezar.
- El contenido compartido (p. ej. la Ley 31/1995 o la llave de ascensores) cuenta en su tema titular y también aparece en los temas que lo piden.

### Tests
- **De uno o varios temas** (casillas), de un **subtema** o de un **apartado** (botón «Test» en cada fila), **aleatorio** o **repaso de falladas**.
- Criterio: *inteligente* (primero falladas y no vistas), solo no vistas, solo falladas o al azar.
- Modo **práctica** (corrige cada pregunta con explicación y la frase del temario) o **examen** (corrige al final, 45 s por pregunta, se puede dejar en blanco).
- **Simulacro oficial**: 20 preguntas de la Parte I y 80 de la Parte II repartidas entre los 40 temas, 75 minutos, +0,10 / −0,025 / 0.

### Callejero (segunda prueba del primer ejercicio)
Banco fijo de preguntas sobre el Anexo III vigente (rectificación del BOPZ nº 277, de 1/12/2026), la malla básica de la OMU 2024 y los puntos de referencia de la base 9.4.C, en tres tipos como el examen del 29/03/2025: ubicación, disposición y trayecto. Lógica en `src/lib/callejero.js` (funciones puras, con tests) y pantalla en `src/components/Callejero.jsx`.
- **Simulacro**: 50 + 5 de reserva en 30 minutos con el reparto de 2025 (25 ubicación —24 + el hueco de «otro»—, 17 disposición, 8 trayecto; reserva 2 + 2 + 1), nota sobre 5 (+0,10 / −0,025), apto con 2,5. La reserva no puntúa. No repite preguntas entre simulacros hasta agotar las de su tipo (`progreso_callejero.en_simulacros`).
- **Práctica** por tipo y subtipo, **repaso de falladas** y **fichas de estudio** por vía, punto y polígono (solo relaciones sin duda).
- **Mapa 3D** (`src/components/MapaCallejero.jsx`, funciones puras en `src/lib/callejeroMapa.js`): el Anexo III, la malla y los puntos sobre un plano con edificios (MapLibre + OpenFreeMap, sin clave). Permite recorrer una calle con la cámara y saltar a Google Street View. También se abre desde cada ficha y desde cada pregunta ya corregida, nunca antes de contestar. Con `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY`, Street View se ve dentro de la página; sin ella, en otra pestaña.
- **Retirada automática**: una pregunta con avisos abiertos de 2 o más usuarios deja de salir hasta resolverlos (`callejero_retiradas()`, migración 14).
- Los datos no van en el paquete: `public/datos/callejero-banco.<huella>.json`, `callejero-estudio.<huella>.json` y `callejero-mapa.<huella>.json` se descargan al abrir cada vista y se guardan en caché para siempre (la huella cambia si cambia el contenido). Se regeneran con:
```bash
node scripts/generar-callejero.mjs <banco.json> <carpeta fase 1> <carpeta investigación>
```
  Añadir preguntas (p. ej. más trayectos) es solo volver a ejecutarlo con el banco nuevo: los ids son estables y el progreso se conserva.

### El Panel: saber si vas al ritmo
Motor en `src/lib/juego.js` (funciones puras, con tests) y pantalla en `src/components/Juego.jsx`. Tablas: migración 11.
- **Liebre**: el alumno pone una fecha objetivo y la app le dice cuántos días va por delante o por detrás, y cuándo acabaría a su ritmo.
- **Cisterna**: el trabajo de la semana en litros (1 por minuto de estudio cronometrado en la app, 1,5 por pregunta contestada). Llena es semana hecha.
- **Mapa de focos**: los 40 temas con su nivel. Estudiado (leído y esquematizado, o medio tema contestado) cuenta un 40 %; de ahí sube poco a poco hasta Dominado (el 85 % de las preguntas del tema bien), que es tema terminado. Imbatible (más del 95 %) y Comandante de bombero (99 %) son galones. Un tema dominado se repasa a los 7 y a los 30 días; si no, rebrota y cuenta la mitad.
- **Racha**: semanas seguidas cumplidas, con comodines. Si el alumno usa el plan de físicas, sus entrenos también cuentan.
- **Ruta**: el orden en que se proponen los temas. Por defecto, la recomendada (primero los temas cortos, respetando qué conviene saber antes); el alumno puede elegir el orden oficial o hacer la suya. La liebre mide trabajo (preguntas), no número de temas, así que vale para cualquier ruta. Necesita la migración 12; sin ella funciona, pero la ruta elegida no se guarda.
- **Plan del día** (`src/lib/planificador.js`): una simulación día a día desde hoy hasta la fecha objetivo reparte los minutos de cada día en rebrotes, repasos, simulacro, callejero y avance por la ruta. De ella salen el plan de hoy (se congela al abrir la app), «Tu semana» (los 7 días siguientes), «Hasta el examen» y la liebre, que compara la fecha en que acabarías el temario con la que necesitas. Los repasos son el 2 % del tema (entre 10 y 40 preguntas) y se espacian según lo que falte para la fecha (entre 14 y 45 días). Necesita la migración 13; sin ella funciona, pero los cambios de días no se guardan.
- Sin la migración 11 el Panel lo avisa y el resto de la app funciona igual.

## Puesta en marcha

### 1. Supabase
1. Crea un proyecto en https://supabase.com (el plan gratuito sirve).
2. SQL Editor → ejecuta, en orden, `supabase/schema.sql` y de `migracion_2.sql` a `migracion_14.sql` (si ya tenías la app, solo las que te falten).
3. Project Settings → API: copia la **URL**, la **anon key** y la **service role key** (esta última solo para cargar el banco, nunca en Vercel ni en git).

### 2. Login con Google
1. En https://console.cloud.google.com crea un proyecto → APIs & Services → Credentials → **Create OAuth client ID** (tipo "Web application").
2. En "Authorized redirect URIs" añade la que te indica Supabase en Authentication → Providers → Google (`https://TU-PROYECTO.supabase.co/auth/v1/callback`).
3. Pega el **Client ID** y el **Client Secret** en ese panel de Supabase y activa el provider.
4. Authentication → URL Configuration: añade tu dominio de producción y `http://localhost:3000` en "Redirect URLs".

### 3. Cargar el banco de preguntas
```bash
npm install
SUPABASE_SERVICE_ROLE_KEY=eyJ... node scripts/importar-banco.mjs /mnt/c/Users/ruben/Downloads/corpus-bombero/banco
```
Se puede repetir (actualiza por id). Si el banco cambia, regenera también la estructura y súbela al repo:
```bash
node scripts/generar-estructura.mjs /mnt/c/Users/ruben/Downloads/corpus-bombero
node scripts/marcar-combinadas.mjs /mnt/c/Users/ruben/Downloads/corpus-bombero/banco   # preguntas con «a) y b) son correctas» y similares
```

Calidad de las explicaciones (lo que ve el alumno al fallar, junto a la cita del temario). Una explicación que repite la opción correcta o la cita no enseña nada; la buena sitúa el dato y dice por qué fallan las otras dos opciones:
```bash
node scripts/auditar-explicaciones.mjs <carpeta banco> [detalle.csv]      # marca las flojas (eco, cortas, sin contraste)
node scripts/aplicar-explicaciones.mjs <banco> <carpeta reescrituras> <banco nuevo>   # valida y aplica reescrituras {id: explicación}
```
`aplicar` solo cambia el campo `explicacion` (mismos ids), rechaza las propuestas que no pasan la validación y deja `cambios.csv` y `rechazadas.csv` en la carpeta nueva.

### 4. Local
```bash
cp .env.example .env.local   # rellena las 2 variables
npm install
npm run dev                  # http://localhost:3000
```

### 5. Producción (Vercel)
1. Sube el repo a GitHub.
2. En https://vercel.com → New Project → importa el repo.
3. Añade las 2 variables de entorno (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
4. Deploy. Añade el dominio de Vercel a las Redirect URLs de Supabase (paso 2.4).

## Callejero (segunda prueba del primer ejercicio)
Pestaña «Callejero» con el Anexo III de las bases de 2026 (BOPZ núm. 170): 368 calles con su entrada y su salida y 52 polígonos industriales (`src/data/callejero.json`).
Las preguntas se generan en la app (`src/lib/callejero.js`): entrada y salida de cada calle, qué calle va entre dos, situación de cada polígono y qué polígono hay en una situación, con distractores de la misma zona y sin preguntas ambiguas (unas 1.100). El avance se guarda en `progreso_callejero` (migración 7). Simulacro con el formato previsto: 50 preguntas, 3 opciones, 30 minutos.

## Avisos de los usuarios y copias de seguridad
- **Avisos**: cada usuario puede señalar una pregunta, proponer la respuesta y decir de dónde lo saca; ve el estado en «Mis avisos» y recibe «Tu aviso ha servido» cuando se resuelve. Cómo revisarlos y corregir preguntas: [`docs/REVISION.md`](docs/REVISION.md).
- **Backups**: copia diaria cifrada con GitHub Actions. Puesta en marcha y restauración: [`docs/BACKUPS.md`](docs/BACKUPS.md).

## Seguridad ya incluida
- **RLS en todas las tablas**: cada usuario solo lee y escribe su progreso, resultados, marcas y diario.
- **El banco no está en el repositorio** (es público y el temario cita literalmente manuales con licencia): vive en Supabase y solo lo leen usuarios con sesión; nadie puede modificarlo desde la app.

## Ideas de evolución
- Repetición espaciada: volver a preguntar las falladas a los 3 y 7 días.
- Restringir el acceso a una lista de correos (ahora entra cualquiera con cuenta de Google).
- Rankings opcionales entre opositores.

## Aviso
Las marcas objetivo por defecto son orientativas. Las oficiales se publican en las bases de cada convocatoria (BOPZ): ajústalas en la pestaña «Marcas físicas» cuando salgan.
