# SPEC 08 — Juego de muro de bloques jugable como "BLOQUE BUSTER"

> **Status:** Implementado
> **Depends on:** SPEC 05, SPEC 06, SPEC 07
> **Date:** 2026-11-30
> **Objective:** Portar a TypeScript el juego de `references/started-games/04-arkanoid` como BLOQUE BUSTER jugable en `/juego/bloque-buster/jugar`, con el HUD, la pausa y el modal de la plataforma y sus puntuaciones en el Salón de la Fama.

## Por qué existe esta spec

Hoy la ficha `bloque-buster` es un juego simulado: `GamePlayer` suma puntos aleatorios y el modal muestra "MODO DEMO · NO PUNTÚA". El original (`game.js`, ~270 líneas, más `levels.js` y `assets/spritesheet.js`) es un script con estado global (`blocks`, `explosions`, `lives`, `score`, `gameState`, `currentLevel`, `isPaused`, `paddle`, `ball`), `document.getElementById('game')`, listeners `keydown`/`keyup` en `document` y `click`/`mousemove` en el canvas, `new Audio(...)` para dos mp3, un spritesheet cargado con `new Image()` y HUD, GAME OVER, victoria y pausa con selector de nivel pintados en el canvas. No se puede cargar tal cual en una app React con navegación cliente.

El contrato genérico (`lib/games/types.ts`, `lib/games/registry.ts`, `components/games/game-canvas.tsx`) ya existe desde SPEC 07. BLOQUE BUSTER usa Vidas y Nivel sin stats extra, así que esta spec solo añade el motor y la entrada del registro, sin cambiar el contrato ni `GamePlayer`.

## Scope

**In:**

- **Motor de BLOQUE BUSTER** en `lib/games/bloque-buster/` con `createBloqueBusterGame(canvas, callbacks)` que devuelve `{ start, pause, resume, reset, destroy }`, portando del original:
  - Mundo 800×600, paleta 81×14 en `y = 560` que se mueve a 400 px/s, pelota 16×16.
  - Muro de bloques 64×24 en una rejilla de 10 columnas × 6 filas con origen `(80, 80)`.
  - Los 5 niveles de `levels.js` con sus patrones, colores y multiplicadores de velocidad (1.00, 1.10, 1.21, 1.33, 1.46).
  - Rebote en paredes izquierda, derecha y techo.
  - Colisión AABB con bloques: un bloque por paso, invierte `vy`, suma 10 puntos.
  - Al vaciar el muro se carga el nivel siguiente; al vaciar el del nivel 5 la partida termina.
  - Pelota perdida cuando `ball.y > 600`: resta una vida; con 0 vidas la partida termina.
  - Animación de explosión de 150 ms en 4 pasos al romper un bloque.
- **Cambios de mecánica decididos** (no están en el original):
  - Rebote en la paleta con ángulo según el punto de impacto (centro = vertical, bordes = ±60°), manteniendo la rapidez del nivel.
  - Saque: al empezar la partida, al perder una vida y al pasar de nivel, la pelota queda pegada sobre la paleta (se mueve con ella) hasta pulsar ESPACIO.
  - Integración de la pelota en subpasos de como máximo 8 px para que no atraviese bloques a velocidad alta.
- Bucle `requestAnimationFrame` con `dt` limitado a 50 ms.
- **Controles:** ← → mover la paleta (mantener pulsada) · ESPACIO lanzar la pelota.
- ESPACIO inicia la partida desde el overlay de la plataforma; el motor ignora esa pulsación y solo lanza tras un `keyup` de ESPACIO posterior a `start()` y nunca con `e.repeat`.
- **Mundo y aspecto:**
  - Canvas lógico 800×600 (4:3 nativo) escalado por CSS a `.crt-screen`, backing store × `devicePixelRatio`.
  - Recolor vectorial neón sin assets: bloques como rectángulos rellenos con borde más claro y separación de 1 px.
  - Colores de bloque: `red` `--bronze`, `yellow` `--yellow`, `cyan` `--cyan`, `magenta` `--magenta`, `hotpink` `--gold`, `green` `--green`, `gray` `--silver`.
  - Paleta `--cyan` y pelota `--ink`, ambas con `shadowBlur`; bloques y explosiones sin glow.
  - Fondo `--bg`.
- En estado `ready` el canvas pinta el muro del nivel 1, la paleta centrada y la pelota sobre ella.
- Se elimina del original: HUD en canvas (`Score`, `Nivel`, vidas como pelotas), overlays "GAME OVER" y "¡Completaste el juego!", pausa con `P`/`Escape`, overlay de pausa con selector de nivel 1–5 y su listener `click`, control con ratón (`mousemove`), sonidos, spritesheet.
- Entrada `bloque-buster` en `PLAYABLE_GAMES`: `lives: 3`, `hasLevel: true`, sin stats extra, leyenda de controles y `ariaLabel`.
- HUD React de BLOQUE BUSTER: Jugador, Puntuación, Vidas y Nivel.
- Overlay "PULSA ESPACIO PARA EMPEZAR" con la leyenda ← → mover · ESPACIO lanzar; "REQUIERE TECLADO" en dispositivos táctiles sin teclado (comportamiento actual).
- `long` de `bloque-buster` en `lib/data.ts` reescrito para describir lo que hace el juego (5 muros, aceleración por nivel, 3 vidas).
- Migración `supabase/migrations/<timestamp>_bloque-buster-playable.sql` con `update public.games set playable = true where id = 'bloque-buster';`.

**Out of scope (para futuras specs):**

- Sonido (efectos de rebote y rotura del original).
- Control con ratón y controles táctiles en pantalla.
- Selector de nivel en pausa.
- Atajos de pausa (P / Esc) y auto-pausa al ocultar la pestaña.
- Ciclo infinito de niveles tras el nivel 5, power-ups, bloques resistentes, multibola o cualquier otra mecánica que no exista en el original.
- Spritesheet y assets en `public/games/bloque-buster/`.
- Cambiar la portada `cover-bricks`, `short`, `best` o `plays` de `bloque-buster`.
- Cambios en el contrato genérico o en `GamePlayer`.
- Cambiar `DEFAULT_HALL_GAME` (sigue en `rocas`).
- Auth real, anti-trampas y rate limit.
- Ranking real en `/juego/[id]` y en la Home.
- Modificar `references/started-games/04-arkanoid/`.
- Tests automatizados (el proyecto no tiene test runner).

## Modelo de datos

No hay tablas nuevas: se reutilizan `games`, `scores` y la vista `leaderboard` de SPEC 06. Solo cambia un dato (`games.playable` de `bloque-buster`). El contrato genérico de SPEC 07 (`GameCallbacks`, `GameEngine`, `GameFactory`, `PlayableGame`) no cambia.

### Entrada del registro

```ts
// lib/games/registry.ts — se añade junto a rocas y caida
"bloque-buster": {
  create: createBloqueBusterGame,
  lives: 3,
  hasLevel: true,
  extraStats: [],
  controls: [
    { keys: ["←", "→"], label: "mover" },
    { keys: ["ESPACIO"], label: "lanzar" },
  ],
  startKey: "Space",
  ariaLabel: "BLOQUE BUSTER: muro de bloques",
},
```

### Motor de BLOQUE BUSTER

```ts
// lib/games/bloque-buster/constants.ts — valores copiados de game.js / levels.js salvo los marcados
export const W = 800;
export const H = 600;
export const MAX_DT_MS = 50;

export const PADDLE_W = 81;
export const PADDLE_H = 14;
export const PADDLE_Y = 560;
export const PADDLE_SPEED = 400; // px/s

export const BALL_SIZE = 16;
export const BASE_BALL_VX = 200; // saque: dirección del original (derecha y arriba)
export const BASE_BALL_VY = -300;
export const BASE_BALL_SPEED = Math.hypot(BASE_BALL_VX, BASE_BALL_VY); // ≈ 360.6 px/s
export const MAX_BOUNCE_ANGLE = Math.PI / 3; // 60° — nuevo
export const BALL_SUBSTEP_PX = 8; // nuevo: avance máximo por subpaso
export const PADDLE_CATCH_TOLERANCE = 8; // del original: paddle.h + 8

export const BLOCK_COLS = 10;
export const BLOCK_ROWS = 6;
export const BLOCK_W = 64;
export const BLOCK_H = 24;
export const BLOCKS_ORIGIN_X = (W - BLOCK_COLS * BLOCK_W) / 2; // 80
export const BLOCKS_ORIGIN_Y = 80;

export const POINTS_PER_BLOCK = 10;
export const EXPLOSION_DURATION_MS = 150;
export const EXPLOSION_FRAMES = 4;

export type BlockColor =
  "red" | "yellow" | "cyan" | "magenta" | "hotpink" | "green" | "gray";

// Nombres de variables CSS resueltos con getComputedStyle al crear el motor
export const BLOCK_COLORS: Record<BlockColor, string> = {
  red: "--bronze",
  yellow: "--yellow",
  cyan: "--cyan",
  magenta: "--magenta",
  hotpink: "--gold",
  green: "--green",
  gray: "--silver",
};
export const COLORS = { paddle: "--cyan", ball: "--ink", bg: "--bg" } as const;
```

```ts
// lib/games/bloque-buster/levels.ts — port literal de levels.js (patrones generados igual)
export type LevelBlock = { col: number; row: number; color: BlockColor };
export type Level = { speed: number; blocks: LevelBlock[] };
export const LEVELS: readonly Level[]; // 5 niveles
```

| Nivel | Patrón (de `levels.js`)                                                         | Bloques | Velocidad |
| ----- | ------------------------------------------------------------------------------- | ------- | --------- |
| 1     | Parrilla completa 10×6, colores por fila `rowColors1`                           | 60      | ×1.00     |
| 2     | Pirámide (`pyStart`/`pyEnd`), colores `rowColors2`                              | 40      | ×1.10     |
| 3     | Ajedrez `(col + row) % 2 === 0`, filas 0–2 `yellow`, 3–5 `magenta`              | 30      | ×1.21     |
| 4     | Filas con huecos `gaps4`, colores `rowColors4`                                  | 39      | ×1.33     |
| 5     | Marco + cruz (`col === 4` o `row === 2`): cruz interior `hotpink`, resto `cyan` | 39      | ×1.46     |

Puntuación máxima posible: 208 bloques × 10 = 2.080 puntos, muy por debajo de `MAX_SCORE` (9.999.999). No hace falta tope en el motor.

Reglas exactas:

- ← y → mueven la paleta a `PADDLE_SPEED × dt`, limitada a `[0, W − PADDLE_W]`.
- Pelota pegada: `ball.x = paddle.x + (PADDLE_W − BALL_SIZE) / 2`, `ball.y = PADDLE_Y − BALL_SIZE`; sigue a la paleta.
- ESPACIO con la pelota pegada la lanza con `vx = BASE_BALL_VX × speed`, `vy = BASE_BALL_VY × speed` (`speed` del nivel actual).
- Paredes: `x ≤ 0` → `vx = |vx|`; `x + 16 ≥ 800` → `vx = −|vx|`; `y ≤ 0` → `vy = |vy|`.
- Paleta (condición del original): `vy > 0`, solapa en x, y `PADDLE_Y ≤ ball.y + 16 ≤ PADDLE_Y + PADDLE_H + 8`.
  - `offset = clamp((centroPelota − centroPaleta) / (PADDLE_W / 2), −1, 1)`.
  - `ángulo = offset × MAX_BOUNCE_ANGLE`; `s = BASE_BALL_SPEED × speed`; `vx = s × sin(ángulo)`, `vy = −s × cos(ángulo)`; `ball.y = PADDLE_Y − 16`.
- Bloque: el primer bloque vivo que solapa (AABB) muere, inicia su explosión, suma 10 puntos e invierte `vy`; como máximo uno por subpaso.
- Muro vacío en niveles 1–4: se carga el siguiente nivel, la pelota queda pegada y se emite `onLevel`.
- Muro vacío en el nivel 5: `gameover` y `onGameOver(score)`.
- `ball.y > 600`: `lives − 1` y `onLives`; con vidas restantes, la pelota queda pegada; con 0, `gameover` y `onGameOver(score)`.
- Explosión: dura 150 ms; en el paso `k = min(floor(elapsed / 150 × 4), 3)` el rectángulo crece y su opacidad baja (`1 − k/4`).

Estado interno (no exportado):

```ts
type EngineState = "ready" | "playing" | "paused" | "gameover";
type Block = {
  x: number;
  y: number;
  w: number;
  h: number;
  color: BlockColor;
  alive: boolean;
};
type Explosion = {
  x: number;
  y: number;
  w: number;
  h: number;
  color: BlockColor;
  elapsed: number;
};
// paddleX, ball { x, y, vx, vy, stuck }, blocks, explosions, score, lives, level,
// keys { left, right }, spaceArmed, lastTime, rafId
```

Callbacks que emite BLOQUE BUSTER, solo cuando el valor cambia: `onScore`, `onLives`, `onLevel`, `onGameOver`. No emite `onStat`.

### Supabase

```sql
-- supabase/migrations/<timestamp>_bloque-buster-playable.sql (npm run db:new bloque-buster-playable)
update public.games set playable = true where id = 'bloque-buster';
```

Regla de coherencia: los ids con `playable = true` en `games` (`rocas`, `caida`, `bloque-buster`) son exactamente las claves de `PLAYABLE_GAMES`.

### Organización de ficheros

```
lib/games/bloque-buster/constants.ts   (nuevo)
lib/games/bloque-buster/levels.ts      (nuevo: LEVELS)
lib/games/bloque-buster/entities.ts    (nuevo: buildBlocks, collideAABB, paddleBounce, drawBlock, drawPaddle, drawBall, drawExplosion)
lib/games/bloque-buster/engine.ts      (nuevo: createBloqueBusterGame)
lib/games/registry.ts                  (cambia: entrada bloque-buster)
lib/data.ts                            (cambia: long de bloque-buster)
supabase/migrations/<timestamp>_bloque-buster-playable.sql (nuevo)
```

## Plan de implementación

Cada paso deja la app compilando. Antes de empezar, revisar en `node_modules/next/dist/docs/` lo relativo a componentes de cliente y `cacheComponents` (la página `/juego/[id]/jugar` debe seguir prerenderizándose; no se toca).

1. Constantes y niveles: crear `lib/games/bloque-buster/constants.ts` y `levels.ts` con los 5 niveles portados de `levels.js`. Verificar: `npx tsc --noEmit` y que los niveles tienen 60, 40, 30, 39 y 39 bloques.
2. Entidades: crear `entities.ts` con `buildBlocks(level)`, `collideAABB`, `paddleBounce` (ángulo por impacto) y funciones de dibujo que reciben `ctx` y colores resueltos. Verificar: tsc.
3. Motor: crear `engine.ts` con `createBloqueBusterGame`. Input en `window` (`preventDefault` de ← → y ESPACIO solo en `playing` y sin foco en `input`/`textarea`/`contentEditable`), `spaceArmed`, pelota pegada, bucle rAF con `dt` ≤ 50 ms y subpasos de la pelota, vidas, niveles, fin de partida y callbacks solo al cambiar. `pause()` y `reset()` limpian las teclas pulsadas. Verificar: tsc y lint.
4. Dibujo: canvas 800×600 con backing store × `devicePixelRatio`, fondo, muro, explosiones, paleta y pelota con glow. En `ready`, muro del nivel 1 con la paleta centrada y la pelota encima. Verificar: lint.
5. Registro: añadir `bloque-buster` a `PLAYABLE_GAMES`. Verificar: `npm run dev`, jugar en `/juego/bloque-buster/jugar` y comprobar que ROCAS y CAÍDA siguen igual.
6. Catálogo: reescribir `long` de `bloque-buster` en `lib/data.ts`. Verificar: `/juego/bloque-buster` muestra el texto nuevo.
7. Supabase: `npm run db:new bloque-buster-playable`, escribir el `update`, `npm run db:push`. Verificar con MCP `execute_sql` (`select id, playable from public.games order by id;`) y `get_advisors` (security); `npm run db:types` no produce cambios.
8. Cierre: `npm run build`, `npx tsc --noEmit`, `npm run lint` y revisión manual de los criterios con capturas en `.playwright-screenshots/`.

## Criterios de aceptación

**Build y código:**

- [ ] `npm run build` termina sin errores y `/juego/[id]/jugar` sigue generándose para los 8 juegos.
- [ ] `npx tsc --noEmit` y `npm run lint` no reportan errores.
- [ ] `lib/games/bloque-buster/` no contiene `document.getElementById`, `localStorage`, `Audio`, `Image` ni variables de módulo mutables.
- [ ] `lib/games/types.ts` y `components/game-player.tsx` no cambian.
- [ ] Ningún texto visible de `/juego/bloque-buster` ni de `/juego/bloque-buster/jugar` contiene la palabra "Arkanoid".

**Sin regresiones:**

- [ ] ROCAS y CAÍDA funcionan igual que antes (inicio, HUD, pausa, fin, guardado y "JUGAR DE NUEVO").

**BLOQUE BUSTER — inicio y HUD:**

- [ ] Al entrar en `/juego/bloque-buster/jugar` se ve "PULSA ESPACIO PARA EMPEZAR" con la leyenda ← → mover · ESPACIO lanzar.
- [ ] El HUD muestra Jugador, Puntuación 0, Vidas con 3 `♥` y Nivel 01.
- [ ] Bajo el overlay de inicio el canvas muestra el muro completo del nivel 1 (10×6), la paleta centrada y la pelota encima.
- [ ] Pulsar ESPACIO empieza la partida y la pelota sigue pegada a la paleta; una segunda pulsación de ESPACIO la lanza hacia arriba y a la derecha.

**BLOQUE BUSTER — controles:**

- [ ] Mantener ← o → mueve la paleta de forma continua y no sale de los bordes del canvas.
- [ ] Con la pelota pegada, la pelota se mueve con la paleta.
- [ ] Mantener ESPACIO pulsado no relanza la pelota tras perder una vida.
- [ ] Las flechas y ESPACIO no desplazan la página mientras se juega.
- [ ] `P`, `Escape` y el ratón no hacen nada en el canvas.

**BLOQUE BUSTER — mecánicas y puntuación:**

- [ ] Romper un bloque suma exactamente 10 puntos en el HUD y el bloque muestra una explosión breve de su color.
- [ ] Golpear la pelota con el centro de la paleta la devuelve casi vertical; con un extremo, sale inclinada hacia ese lado.
- [ ] La pelota rebota en las paredes laterales y el techo y nunca atraviesa un bloque sin romperlo.
- [ ] Al romper el último bloque del nivel 1 el Nivel del HUD pasa a 02, aparece la pirámide y la pelota queda pegada a la paleta.
- [ ] Los niveles 2 a 5 muestran pirámide, ajedrez, filas con huecos y marco con cruz, y la pelota es más rápida en cada uno.
- [ ] Perder la pelota por abajo quita un `♥` del HUD y deja la pelota pegada a la paleta.

**BLOQUE BUSTER — aspecto:**

- [ ] El canvas no pinta puntuación, vidas, nivel, "GAME OVER", "PAUSA", selector de nivel ni mensaje de victoria.
- [ ] Los bloques usan las variables `--bronze`, `--yellow`, `--cyan`, `--magenta`, `--gold`, `--green` y `--silver` según su color de `levels.js`.
- [ ] Solo la paleta y la pelota tienen glow.
- [ ] El canvas ocupa `.crt-screen` en 4:3 y se ve nítido con `devicePixelRatio` 2.

**BLOQUE BUSTER — flujo de partida:**

- [ ] PAUSA congela la pelota y la paleta y muestra "EN PAUSA"; con pausa las flechas no mueven la paleta; REANUDAR continúa sin saltos.
- [ ] Perder la tercera vida abre "FIN DEL JUEGO" con la puntuación final y ninguna tecla reinicia.
- [ ] Romper el último bloque del nivel 5 abre "FIN DEL JUEGO" con la puntuación final.
- [ ] FIN durante la partida detiene el juego y abre el modal con la puntuación actual.
- [ ] "GUARDAR PUNTUACIÓN" inserta una fila en `scores` con `game_id = 'bloque-buster'` y aparece en `/salon?juego=bloque-buster` sin reiniciar el servidor.
- [ ] "JUGAR DE NUEVO" vuelve al overlay de inicio con Puntuación 0, 3 `♥`, Nivel 01 y el muro del nivel 1 completo.
- [ ] Al pulsar SALIR o VOLVER AL VAULT no quedan bucles ni listeners activos (las flechas vuelven a hacer scroll, sin errores en consola).
- [ ] En un dispositivo táctil sin teclado el overlay muestra "REQUIERE TECLADO".

**Catálogo y Supabase:**

- [ ] La descripción larga de BLOQUE BUSTER en `/juego/bloque-buster` menciona los cinco muros, la aceleración por nivel y las tres vidas, sin "nave-paleta" ni "núcleo de plasma".
- [ ] `games` tiene `playable = true` exactamente para `bloque-buster`, `caida` y `rocas`, que son las claves de `PLAYABLE_GAMES`.
- [ ] Existe una única migración nueva y `npm run db:types` no produce cambios.
- [ ] `get_advisors` (security) no reporta avisos nuevos.
- [ ] Los juegos que siguen simulados (p. ej. `/juego/serpentina/jugar`) muestran "MODO DEMO · NO PUNTÚA".
- [ ] `/salon` sigue abriendo ROCAS por defecto.

## Decisiones

- **Sí:** reutilizar la ficha `bloque-buster`. URL, portada `cover-bricks` y fila en `games` ya existen.
- **No:** ficha nueva. Duplicaría un juego de bloques y BLOQUE BUSTER seguiría simulado.
- **Sí:** publicar el port como BLOQUE BUSTER, con recolor y textos propios, y carpeta de motor `lib/games/bloque-buster/`. Ningún texto visible usa el nombre del juego original.
- **Sí:** port a TypeScript como motor `create…/destroy`. **No:** iframe o `next/script` con el original; deja globals y listeners vivos.
- **Sí:** usar el contrato de SPEC 07 sin cambios (3 vidas, nivel, sin stats extra).
- **Sí:** rebote con ángulo según el punto de impacto (hasta ±60°). En el original el jugador no puede apuntar y la pelota puede entrar en trayectorias repetitivas.
- **No:** rebote fiel (solo invertir `vy`).
- **Sí:** completar el nivel 5 termina la partida con `onGameOver`. Fiel al "¡Completaste el juego!" del original y deja un techo de 2.080 puntos.
- **No:** ciclo infinito de niveles. Mecánica nueva sin equivalente en el original.
- **Sí:** saque con la pelota pegada a la paleta y ESPACIO. Evita perder una vida por sorpresa al empezar, al cambiar de nivel o tras perder la pelota.
- **No:** saque inmediato como el original.
- **Sí:** ESPACIO inicia y el motor ignora esa pulsación con `spaceArmed`, como CAÍDA. El primer saque necesita una segunda pulsación.
- **Sí:** subpasos de 8 px en el movimiento de la pelota. Con `dt` = 50 ms y velocidad ×1.46 la pelota avanzaría ~26 px por paso, más que el alto de un bloque (24 px).
- **Sí:** solo teclado (← →). Coherente con ROCAS, CAÍDA y el aviso "REQUIERE TECLADO". **No:** ratón; queda para otra spec junto con táctil.
- **Sí:** recolor vectorial neón sin assets. Coherente con la estética del sitio y sin carga de imágenes. **No:** spritesheet original en `public/games/bloque-buster/`.
- **Sí:** `hotpink` → `--gold` y `red` → `--bronze`. La paleta del sitio no tiene rosa ni rojo y así cada color de `levels.js` tiene variable propia.
- **Sí:** glow solo en paleta y pelota. Destaca lo que se controla y limita el coste de `shadowBlur`.
- **Sí:** explosión vectorial de 150 ms en 4 pasos. Es feedback del original y estado efímero del canvas. **No:** quitarla.
- **No:** sonido. Ningún juego del sitio tiene sonido ni control de volumen; va en una spec transversal.
- **No:** selector de nivel en pausa. Permitiría saltar niveles y falsear el leaderboard; la pausa la gestiona la plataforma.
- **No:** pausa con `P`/`Escape` ni HUD/overlays en canvas. Los pinta la plataforma.
- **Sí:** reescribir `long` de `bloque-buster` para que describa el juego real. `short` y portada se mantienen.
- **No:** tope `MAX_SCORE` en el motor. La puntuación máxima (2.080) no puede superarlo.
- **No:** cambiar `DEFAULT_HALL_GAME`. ROCAS sigue siendo la pestaña por defecto del Salón.

## Riesgos

| Riesgo                                                      | Mitigación                                                                            |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| La pelota atraviesa bloques o la paleta a velocidad alta    | Subpasos de como máximo 8 px; un bloque por subpaso.                                  |
| El ESPACIO de inicio llega al motor y lanza la pelota       | `spaceArmed` en `false` al hacer `start()`; solo se arma con un `keyup` de ESPACIO.   |
| Una flecha queda "pulsada" tras pausar o perder el foco     | `pause()` y `reset()` limpian `keys`; se escucha `blur` de `window` para limpiarlas.  |
| Strict Mode monta el efecto dos veces y crea dos bucles     | `destroy()` idempotente en el cleanup.                                                |
| Callbacks a 60 fps provocan re-renders del HUD              | El motor emite solo cuando el valor cambia.                                           |
| `preventDefault` bloquea el input "TUS INICIALES" del modal | Ignorar teclas con foco en `input`/`textarea`/`contentEditable` o fuera de `playing`. |
| `dt` grande al reanudar provoca saltos                      | `resume()` reinicia `lastTime`; `dt` ≤ 50 ms.                                         |
| Variables CSS no resueltas en el canvas                     | `getComputedStyle(document.documentElement)` al crear el motor, con fallback hex.     |
| El canvas vuelve dinámica la página con `cacheComponents`   | Motor en componente cliente existente; la página no se toca.                          |
| Registro y `games.playable` desincronizados                 | Criterio de coherencia y una migración por juego.                                     |

## Qué **no** está en esta spec

- Sonido.
- Ratón y controles táctiles.
- Selector de nivel en pausa y atajos de pausa.
- Mecánicas que no existan en el original (ciclo infinito, power-ups, bloques resistentes, multibola).
- Spritesheet y assets del original.
- Cambios de portada, `short`, `best` o `plays` de BLOQUE BUSTER.
- Cambios en el contrato genérico o en `GamePlayer`.
- Cambiar la pestaña por defecto del Salón.
- Auth real, anti-trampas y rate limit.
- Ranking real en el detalle de juego y en la Home.
- Tests automatizados.

Cada uno de ellos, si se aborda, va en su propia spec.
