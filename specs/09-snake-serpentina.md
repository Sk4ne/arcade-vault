# SPEC 09 — Juego de serpiente jugable como "SERPENTINA"

> **Status:** Aprobado
> **Depends on:** SPEC 05, SPEC 06, SPEC 07
> **Date:** 2026-11-30
> **Objective:** Crear un juego de serpiente original como SERPENTINA jugable en `/juego/serpentina/jugar`, con el HUD, la pausa y el modal de la plataforma y sus puntuaciones en el Salón de la Fama.

## Por qué existe esta spec

Hoy la ficha `serpentina` es un juego simulado: `GamePlayer` suma puntos aleatorios y el modal muestra "MODO DEMO · NO PUNTÚA". No hay código de referencia en `references/started-games/`, así que el motor se escribe desde cero siguiendo el contrato de SPEC 07.

En `references/source-assets/snake-assets/` hay una hoja `fruits.png` con su atlas `sprites.js`. Según la cabecera de `sprites.js`, es un ripeo del Snake de Google descargado de spriters-resource. Es arte de otro juego, así que no se publica: las frutas se dibujan como geometría vectorial neón propia.

El contrato genérico (`lib/games/types.ts`, `lib/games/registry.ts`, `components/games/game-canvas.tsx`) ya existe desde SPEC 07. SERPENTINA usa `lives: null`, Nivel y una stat extra (Longitud), igual que CAÍDA usa Líneas. Esta spec solo añade el motor y la entrada del registro, sin cambiar el contrato ni `GamePlayer`.

## Scope

**In:**

- **Motor de SERPENTINA** en `lib/games/serpentina/` con `createSerpentinaGame(canvas, callbacks)` que devuelve `{ start, pause, resume, reset, destroy }`:
  - Tablero de 32×24 celdas de 25 px sobre un mundo de 800×600.
  - Serpiente inicial de 3 segmentos en el centro, mirando a la derecha, que empieza a moverse al hacer `start()`.
  - Avance discreto de una celda por paso, con acumulador de tiempo dentro del rAF.
  - Siempre hay una fruta normal en el tablero (10 puntos × nivel, +1 segmento).
  - Cada 5 frutas normales comidas sube el nivel y aparece una fruta bonus (50 puntos × nivel, +1 segmento) que desaparece a los 5 s de juego.
  - El paso baja de 150 ms en 10 ms por nivel, con un mínimo de 60 ms.
  - Chocar con un borde o con el propio cuerpo termina la partida.
  - Llenar el tablero (768 celdas) también termina la partida.
- Bucle `requestAnimationFrame` con `dt` limitado a 50 ms.
- **Controles:** ← ↑ ↓ → o W A S D para cambiar de dirección. Cola de hasta 2 giros por paso; los giros de 180° y los repetidos se ignoran.
- ESPACIO inicia la partida desde el overlay de la plataforma; dentro de la partida no hace nada.
- **Mundo y aspecto:**
  - Canvas lógico 800×600 (4:3 nativo) escalado por CSS a `.crt-screen`, backing store × `devicePixelRatio`.
  - Recolor vectorial neón sin assets.
  - Serpiente `--green`: cabeza con `shadowBlur` y ojos `--bg`; cuerpo sin glow con opacidad 0.85.
  - Cuatro frutas normales de aspecto aleatorio: manzana `--magenta`, naranja `--bronze`, limón `--yellow` y uva `--cyan`.
  - Fruta bonus: estrella de cinco puntas `--gold` que parpadea durante su último 1,5 s.
  - Solo la cabeza y las frutas tienen glow.
  - Rejilla del tablero con líneas `--line-2` y borde `--line`; fondo `--bg`.
  - Al morir, la cabeza se pinta en `--magenta` y la escena queda congelada bajo el modal.
- En estado `ready` el canvas pinta la rejilla, la serpiente inicial y la primera fruta, sin movimiento.
- Entrada `serpentina` en `PLAYABLE_GAMES`: `lives: null`, `hasLevel: true`, stat extra `length` ("Longitud", inicial 3), leyenda de controles y `ariaLabel`.
- HUD React de SERPENTINA: Jugador, Puntuación, Longitud y Nivel.
- Overlay "PULSA ESPACIO PARA EMPEZAR" con la leyenda ← ↑ ↓ → / W A S D mover; "REQUIERE TECLADO" en dispositivos táctiles sin teclado (comportamiento actual).
- `long` de `serpentina` en `lib/data.ts` reescrito para describir el juego real.
- Migración `supabase/migrations/<timestamp>_serpentina-playable.sql` con `update public.games set playable = true where id = 'serpentina';`.

**Out of scope (para futuras specs):**

- Sonido.
- Controles táctiles en pantalla y gestos de deslizar.
- Atajos de pausa (P / Esc) y auto-pausa al ocultar la pestaña.
- Paredes atravesables, obstáculos, niveles con laberinto, power-ups o cualquier otra mecánica no listada en **In**.
- Usar `fruits.png` o `sprites.js` de `references/source-assets/snake-assets/` (ni copiarlos a `public/`).
- Animación interpolada entre celdas (el movimiento es por pasos).
- Cambiar la portada `cover-snake`, `short`, `best` o `plays` de `serpentina`.
- Cambios en el contrato genérico o en `GamePlayer`.
- Cambiar `DEFAULT_HALL_GAME` (sigue en `rocas`).
- Auth real, anti-trampas y rate limit.
- Ranking real en `/juego/[id]` y en la Home.
- Tests automatizados (el proyecto no tiene test runner).

## Modelo de datos

No hay tablas nuevas: se reutilizan `games`, `scores` y la vista `leaderboard` de SPEC 06. Solo cambia un dato (`games.playable` de `serpentina`). El contrato genérico de SPEC 07 (`GameCallbacks`, `GameEngine`, `GameFactory`, `PlayableGame`, `HudStat`) no cambia.

### Entrada del registro

```ts
// lib/games/registry.ts — se añade junto a rocas, caida y bloque-buster
serpentina: {
  create: createSerpentinaGame,
  lives: null,
  hasLevel: true,
  extraStats: [{ key: "length", label: "Longitud", initial: 3 }],
  controls: [
    { keys: ["←", "↑", "↓", "→"], label: "mover" },
    { keys: ["W", "A", "S", "D"], label: "también" },
  ],
  startKey: "Space",
  ariaLabel: "SERPENTINA: tablero de la serpiente",
},
```

`GamePlayer` usa `hint.label` como `key` de cada `<li>` de la leyenda, así que las dos pistas llevan etiquetas distintas (`"mover"` y `"también"`). La leyenda se lee "← ↑ ↓ → mover · W A S D también" y `GamePlayer` no cambia.

### Motor de SERPENTINA

```ts
// lib/games/serpentina/constants.ts
export const W = 800;
export const H = 600;
export const MAX_DT_MS = 50;

export const CELL = 25;
export const COLS = W / CELL; // 32
export const ROWS = H / CELL; // 24

export const INITIAL_LENGTH = 3;
export const START_HEAD = { x: 16, y: 12 }; // cuerpo en (15,12) y (14,12)
export const START_DIR = "right";

export const BASE_STEP_MS = 150;
export const STEP_DECREMENT_MS = 10; // por nivel
export const MIN_STEP_MS = 60; // se alcanza en el nivel 10
export const MAX_QUEUED_TURNS = 2;

export const FRUITS_PER_LEVEL = 5;
export const FRUIT_POINTS = 10; // × nivel
export const BONUS_POINTS = 50; // × nivel
export const BONUS_DURATION_MS = 5000;
export const BONUS_BLINK_MS = 1500; // últimos ms en los que parpadea

export type FruitKind = "apple" | "orange" | "lemon" | "grape";

// Nombres de variables CSS resueltos con getComputedStyle al crear el motor
export const FRUIT_COLORS: Record<FruitKind, string> = {
  apple: "--magenta",
  orange: "--bronze",
  lemon: "--yellow",
  grape: "--cyan",
};
export const COLORS = {
  snake: "--green",
  dead: "--magenta",
  bonus: "--gold",
  grid: "--line-2",
  border: "--line",
  bg: "--bg",
} as const;
```

Reglas exactas:

- Paso: `stepMs = max(MIN_STEP_MS, BASE_STEP_MS − STEP_DECREMENT_MS × (nivel − 1))`. Nivel 1 = 150 ms, nivel 2 = 140 ms, …, nivel 10 en adelante = 60 ms.
- Acumulador: `acc += dt`; mientras `acc ≥ stepMs`, un paso. Con `dt ≤ 50 ms < 60 ms` hay como máximo un paso por frame.
- Giros: cada tecla de dirección se encola si la cola tiene menos de 2 giros y la dirección no es igual ni opuesta a la última dirección encolada (o a la actual, si la cola está vacía). En cada paso se consume como máximo un giro.
- Nueva cabeza fuera de `[0, COLS) × [0, ROWS)`: `gameover`.
- Nueva cabeza sobre un segmento del cuerpo: `gameover`. La cola actual no cuenta como choque si en ese paso no se crece (se libera en el mismo paso).
- Fruta normal: `score += 10 × nivel`, la serpiente crece 1, `fruitsEaten += 1` y aparece otra fruta normal en una celda libre aleatoria con un `FruitKind` aleatorio.
- Si `fruitsEaten % 5 === 0` tras comer: `nivel += 1`, `onLevel`, y aparece la fruta bonus en una celda libre (sustituye a la bonus anterior si quedaba alguna).
- Fruta bonus: `score += 50 × nivel`, la serpiente crece 1; no cuenta para `fruitsEaten`. Su temporizador solo avanza en `playing`; a los 5000 ms desaparece.
- Celda libre: no ocupada por la serpiente ni por la otra fruta. Si no queda ninguna celda libre para la fruta normal, `gameover` (tablero lleno).
- `gameover`: la cabeza se pinta en `--magenta`, se detiene el bucle de juego y se llama `onGameOver(score)` una sola vez.
- `onStat("length", n)` tras cada crecimiento.

Puntuación máxima teórica: caben como mucho 765 frutas (768 celdas − 3 segmentos iniciales), así que el nivel no pasa de 154 y la puntuación queda por debajo de 2.000.000, lejos de `MAX_SCORE` (9.999.999). No hace falta tope en el motor.

Estado interno (no exportado):

```ts
type EngineState = "ready" | "playing" | "paused" | "gameover";
type Dir = "up" | "down" | "left" | "right";
type Cell = { x: number; y: number };
type Fruit = Cell & { kind: FruitKind };
type Bonus = Cell & { remainingMs: number };
// snake: Cell[] (cabeza en [0]), dir, turnQueue: Dir[], fruit, bonus | null,
// score, level, fruitsEaten, acc, lastTime, rafId, dead
```

Callbacks que emite SERPENTINA, solo cuando el valor cambia: `onScore`, `onLevel`, `onStat("length", n)`, `onGameOver`. No emite `onLives`.

### Supabase

```sql
-- supabase/migrations/<timestamp>_serpentina-playable.sql (npm run db:new serpentina-playable)
-- Los ids con playable = true deben coincidir con PLAYABLE_GAMES (lib/games/registry.ts).
update public.games set playable = true where id = 'serpentina';
```

Regla de coherencia: los ids con `playable = true` en `games` (`rocas`, `caida`, `bloque-buster`, `serpentina`) son exactamente las claves de `PLAYABLE_GAMES`.

### Catálogo

Nuevo `long` de `serpentina` en `lib/data.ts`:

> Guía una serpiente de luz por una grilla de neón y cómete las frutas: cada bocado la alarga una casilla. Cada cinco frutas sube el nivel, la serpiente acelera y aparece una estrella dorada que vale cinco veces más, pero solo durante cinco segundos. Choca con un muro o con tu propia cola y se acabó.

### Organización de ficheros

```
lib/games/serpentina/constants.ts   (nuevo)
lib/games/serpentina/entities.ts    (nuevo: randomFreeCell, drawGrid, drawSnake, drawFruit, drawBonus)
lib/games/serpentina/engine.ts      (nuevo: createSerpentinaGame)
lib/games/registry.ts               (cambia: entrada serpentina)
lib/data.ts                         (cambia: long de serpentina)
supabase/migrations/<timestamp>_serpentina-playable.sql (nuevo)
```

## Plan de implementación

Cada paso deja la app compilando. Antes de empezar, revisar en `node_modules/next/dist/docs/` lo relativo a componentes de cliente y `cacheComponents` (la página `/juego/[id]/jugar` debe seguir prerenderizándose; no se toca).

1. Constantes: crear `lib/games/serpentina/constants.ts`. Verificar: `npx tsc --noEmit`.
2. Entidades: crear `entities.ts` con `randomFreeCell(occupied)` y las funciones de dibujo (rejilla, serpiente con cabeza y ojos, cuatro frutas vectoriales y estrella bonus) que reciben `ctx` y colores resueltos. Verificar: tsc.
3. Motor: crear `engine.ts` con `createSerpentinaGame`. Input en `window` (`preventDefault` de flechas, WASD y ESPACIO solo en `playing` y sin foco en `input`/`textarea`/`contentEditable`), cola de giros, acumulador de pasos, colisiones, frutas, bonus, niveles y callbacks solo al cambiar. `pause()` y `reset()` vacían la cola de giros. Verificar: tsc y lint.
4. Dibujo: canvas 800×600 con backing store × `devicePixelRatio`, fondo, rejilla, frutas, bonus con parpadeo y serpiente. En `ready`, serpiente inicial y primera fruta. Verificar: lint.
5. Registro: añadir `serpentina` a `PLAYABLE_GAMES`. Verificar: `npm run dev`, jugar en `/juego/serpentina/jugar` y comprobar que ROCAS, CAÍDA y BLOQUE BUSTER siguen igual.
6. Catálogo: reescribir `long` de `serpentina` en `lib/data.ts`. Verificar: `/juego/serpentina` muestra el texto nuevo.
7. Supabase: `npm run db:new serpentina-playable`, escribir el `update`, `npm run db:push`. Verificar con MCP `execute_sql` (`select id, playable from public.games order by id;`) y `get_advisors` (security); `npm run db:types` no produce cambios.
8. Cierre: `npm run build`, `npx tsc --noEmit`, `npm run lint` y revisión manual de los criterios con capturas en `.playwright-screenshots/`.

## Criterios de aceptación

**Build y código:**

- [ ] `npm run build` termina sin errores y `/juego/[id]/jugar` sigue generándose para los 8 juegos.
- [ ] `npx tsc --noEmit` y `npm run lint` no reportan errores.
- [ ] `lib/games/serpentina/` no contiene `document.getElementById`, `localStorage`, `Audio`, `Image` ni variables de módulo mutables.
- [ ] `lib/games/types.ts` y `components/game-player.tsx` no cambian.
- [ ] `public/` no contiene `fruits.png` ni ningún fichero de `references/source-assets/snake-assets/`.
- [ ] La consola no muestra avisos de claves duplicadas de React en `/juego/serpentina/jugar`.

**Sin regresiones:**

- [ ] ROCAS, CAÍDA y BLOQUE BUSTER funcionan igual que antes (inicio, HUD, pausa, fin, guardado y "JUGAR DE NUEVO").

**SERPENTINA — inicio y HUD:**

- [ ] Al entrar en `/juego/serpentina/jugar` se ve "PULSA ESPACIO PARA EMPEZAR" con la leyenda "← ↑ ↓ → mover · W A S D también".
- [ ] El HUD muestra Jugador, Puntuación 0, Longitud 3 y Nivel 01, sin casilla Vidas.
- [ ] Bajo el overlay de inicio el canvas muestra la rejilla de 32×24, la serpiente de 3 segmentos en el centro mirando a la derecha y una fruta, todo quieto.
- [ ] Pulsar ESPACIO empieza la partida y la serpiente avanza hacia la derecha a una celda cada 150 ms.

**SERPENTINA — controles:**

- [ ] Las flechas y W A S D cambian la dirección de la serpiente.
- [ ] Pulsar la dirección opuesta a la actual no hace nada (la serpiente no se muerde al girar 180°).
- [ ] Pulsar ↑ y → muy rápido mientras va hacia la izquierda ejecuta los dos giros en dos pasos seguidos.
- [ ] Las flechas y ESPACIO no desplazan la página mientras se juega.
- [ ] ESPACIO, `P`, `Escape` y el ratón no hacen nada durante la partida.

**SERPENTINA — mecánicas y puntuación:**

- [ ] Comer una fruta normal en el nivel 1 suma exactamente 10 puntos y sube Longitud en 1.
- [ ] Comer una fruta normal en el nivel N suma exactamente 10 × N puntos.
- [ ] La fruta normal reaparece al instante en una celda que no ocupa la serpiente.
- [ ] Al comer la quinta fruta normal el Nivel del HUD pasa a 02, la serpiente avanza más rápido y aparece una estrella dorada.
- [ ] Comer la estrella en el nivel N suma exactamente 50 × N puntos y sube Longitud en 1, sin subir el nivel.
- [ ] La estrella parpadea durante su último 1,5 s y desaparece a los 5 s si no se come.
- [ ] La estrella no desaparece mientras la partida está en pausa.
- [ ] Desde el nivel 10 la velocidad deja de aumentar.

**SERPENTINA — aspecto:**

- [ ] El canvas no pinta puntuación, longitud, nivel, "GAME OVER" ni "PAUSA".
- [ ] La serpiente usa `--green`; las frutas normales usan `--magenta`, `--bronze`, `--yellow` y `--cyan`; la estrella usa `--gold`.
- [ ] Solo la cabeza de la serpiente y las frutas tienen glow.
- [ ] El canvas ocupa `.crt-screen` en 4:3 y se ve nítido con `devicePixelRatio` 2.

**SERPENTINA — flujo de partida:**

- [ ] PAUSA congela la serpiente y muestra "EN PAUSA"; con pausa las teclas no cambian la dirección; REANUDAR continúa sin saltos.
- [ ] Chocar con cualquiera de los cuatro bordes abre "FIN DEL JUEGO" con la puntuación final.
- [ ] Chocar con el propio cuerpo abre "FIN DEL JUEGO" con la puntuación final.
- [ ] Al morir, la cabeza queda pintada en `--magenta` bajo el modal y ninguna tecla reinicia.
- [ ] FIN durante la partida detiene el juego y abre el modal con la puntuación actual.
- [ ] "GUARDAR PUNTUACIÓN" inserta una fila en `scores` con `game_id = 'serpentina'` y aparece en `/salon?juego=serpentina` sin reiniciar el servidor.
- [ ] "JUGAR DE NUEVO" vuelve al overlay de inicio con Puntuación 0, Longitud 3, Nivel 01 y la serpiente inicial.
- [ ] Al pulsar SALIR o VOLVER AL VAULT no quedan bucles ni listeners activos (las flechas vuelven a hacer scroll, sin errores en consola).
- [ ] En un dispositivo táctil sin teclado el overlay muestra "REQUIERE TECLADO".

**Catálogo y Supabase:**

- [ ] La descripción larga de SERPENTINA en `/juego/serpentina` menciona las frutas, la subida de nivel cada cinco frutas, la estrella dorada y los muros, sin "núcleos magenta".
- [ ] `games` tiene `playable = true` exactamente para `bloque-buster`, `caida`, `rocas` y `serpentina`, que son las claves de `PLAYABLE_GAMES`.
- [ ] Existe una única migración nueva y `npm run db:types` no produce cambios.
- [ ] `get_advisors` (security) no reporta avisos nuevos.
- [ ] Los juegos que siguen simulados (p. ej. `/juego/gloton/jugar`) muestran "MODO DEMO · NO PUNTÚA".
- [ ] `/salon` sigue abriendo ROCAS por defecto.

## Decisiones

- **Sí:** reutilizar la ficha `serpentina`. URL, portada `cover-snake` y fila en `games` ya existen y el concepto encaja.
- **No:** ficha nueva. Duplicaría un juego de serpiente y `serpentina` seguiría simulada.
- **Sí:** reescribir `long` para describir el juego real. `short` ("Crece sin morder tu propia cola.") ya encaja y se mantiene, igual que la portada.
- **Sí:** juego original escrito directamente como motor `create…/destroy`. No hay referencia que portar.
- **No:** usar `fruits.png`/`sprites.js`. Según su propia cabecera es arte ripeado del Snake de Google; publicarlo copiaría arte de un juego existente.
- **Sí:** frutas vectoriales neón propias (manzana, naranja, limón, uva) y estrella bonus. Original, coherente con ROCAS, CAÍDA y BLOQUE BUSTER y sin carga de imágenes.
- **No:** pixel art propio ni un único núcleo neón. El primero añade matrices de datos sin ganancia; el segundo pierde la variedad pedida.
- **Sí:** el tipo de fruta normal es solo estético; todas valen 10 × nivel.
- **Sí:** tablero 32×24 de celdas de 25 px en un mundo 800×600. Es 4:3 nativo, sin letterbox, y las celdas se leen bien en el CRT.
- **No:** 40×30 de 20 px ni 24×18. Celdas demasiado pequeñas o partidas demasiado cortas.
- **Sí:** flechas y W A S D, leídas con `e.code` para que funcionen en cualquier distribución de teclado.
- **No:** solo flechas. W A S D es el control alternativo habitual y no choca con nada.
- **Sí:** cola de hasta 2 giros por paso. Permite giros rápidos en U sin que se pierda una pulsación ni que dos giros en el mismo paso provoquen un 180°.
- **Sí:** paredes letales. Más tensión y mejor diferencia de puntuaciones en el Salón.
- **No:** paredes atravesables.
- **Sí:** fruta normal 10 × nivel y estrella bonus 50 × nivel durante 5 s cada 5 frutas. Premia arriesgar y hace que el nivel importe en la puntuación.
- **No:** tipos con puntos distintos ni puntos fijos.
- **Sí:** nivel cada 5 frutas normales; paso de 150 ms, −10 ms por nivel, mínimo 60 ms. Progresión visible en el HUD y techo jugable.
- **No:** aceleración continua sin niveles ni velocidad fija.
- **Sí:** el temporizador de la estrella solo corre en `playing`. Pausar no debe hacer perder el bonus.
- **Sí:** una sola vida (`lives: null`) y stat extra "Longitud" vía `onStat`. Es el patrón de CAÍDA y no cambia el contrato.
- **No:** 3 vidas con reaparición. Rompe la regla clásica del género y complica el estado.
- **Sí:** llenar el tablero termina la partida con `onGameOver`. Evita un estado sin celda libre para la fruta.
- **Sí:** al morir, cabeza en `--magenta` y escena congelada. Es feedback efímero del canvas, no un "GAME OVER".
- **Sí:** ESPACIO solo inicia desde el overlay; dentro de la partida se ignora (con `preventDefault` para no hacer scroll). No hace falta `spaceArmed` porque ESPACIO no tiene acción en el juego.
- **Sí:** movimiento por pasos sin interpolación. Más simple y fiel al género; la interpolación queda fuera.
- **No:** sonido. Ningún juego del sitio tiene sonido ni control de volumen; va en una spec transversal.
- **No:** pausa con `P`/`Escape` ni HUD/overlays en canvas. Los pinta la plataforma.
- **No:** tope `MAX_SCORE` en el motor. La puntuación máxima teórica (<2.000.000) no puede superarlo.
- **No:** cambiar `DEFAULT_HALL_GAME`. ROCAS sigue siendo la pestaña por defecto del Salón.

## Riesgos

| Riesgo                                                        | Mitigación                                                                            |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Dos giros en el mismo paso provocan un 180° y una muerte      | Cola de giros validada contra la última dirección encolada; un giro por paso.         |
| La cola choca falsamente con la cabeza al avanzar             | La celda de la cola se libera en el mismo paso si no se crece.                        |
| Claves duplicadas en la leyenda (`hint.label` repetido)       | Etiquetas distintas en las dos pistas de controles; criterio de consola limpia.       |
| La estrella caduca durante la pausa                           | Su temporizador solo avanza en `playing`.                                             |
| Bucle infinito buscando celda libre con el tablero casi lleno | `randomFreeCell` elige entre la lista de celdas libres; sin celdas, `gameover`.       |
| Una tecla de dirección llega al input "TUS INICIALES"         | Ignorar teclas con foco en `input`/`textarea`/`contentEditable` o fuera de `playing`. |
| Strict Mode monta el efecto dos veces y crea dos bucles       | `destroy()` idempotente en el cleanup.                                                |
| Callbacks a 60 fps provocan re-renders del HUD                | El motor emite solo cuando el valor cambia.                                           |
| `dt` grande al reanudar provoca saltos                        | `resume()` reinicia `lastTime`; `dt` ≤ 50 ms.                                         |
| Variables CSS no resueltas en el canvas                       | `getComputedStyle(document.documentElement)` al crear el motor, con fallback hex.     |
| El canvas vuelve dinámica la página con `cacheComponents`     | Motor en componente cliente existente; la página no se toca.                          |
| Registro y `games.playable` desincronizados                   | Criterio de coherencia y una migración por juego.                                     |

## Qué **no** está en esta spec

- Sonido.
- Controles táctiles y gestos.
- Atajos de pausa y auto-pausa.
- Paredes atravesables, obstáculos, laberintos, power-ups u otras mecánicas no listadas.
- Los sprites de `references/source-assets/snake-assets/`.
- Movimiento interpolado entre celdas.
- Cambios de portada, `short`, `best` o `plays` de SERPENTINA.
- Cambios en el contrato genérico o en `GamePlayer`.
- Cambiar la pestaña por defecto del Salón.
- Auth real, anti-trampas y rate limit.
- Ranking real en el detalle de juego y en la Home.
- Tests automatizados.

Cada uno de ellos, si se aborda, va en su propia spec.
