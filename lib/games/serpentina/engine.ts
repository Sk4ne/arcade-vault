import type { GameCallbacks, GameEngine } from "../types";
import {
  BASE_STEP_MS,
  BONUS_DURATION_MS,
  BONUS_POINTS,
  COLORS,
  COLS,
  FRUIT_COLORS,
  FRUIT_KINDS,
  FRUIT_POINTS,
  FRUITS_PER_LEVEL,
  H,
  INITIAL_LENGTH,
  MAX_DT_MS,
  MAX_QUEUED_TURNS,
  MIN_STEP_MS,
  ROWS,
  START_DIR,
  START_HEAD,
  STEP_DECREMENT_MS,
  W,
  type FruitKind,
} from "./constants";
import {
  cellKey,
  drawBonus,
  drawFruit,
  drawGrid,
  drawSnake,
  randomFreeCell,
  type Bonus,
  type Cell,
  type Dir,
  type Fruit,
  type Palette,
} from "./entities";

type EngineState = "ready" | "playing" | "paused" | "gameover";

// Teclas de dirección leídas con e.code: funcionan en cualquier distribución.
const DIR_KEYS: Record<string, Dir> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyW: "up",
  KeyS: "down",
  KeyA: "left",
  KeyD: "right",
};

const OPPOSITE: Record<Dir, Dir> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

const DELTA: Record<Dir, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

// Por si alguna variable CSS no está definida (valores de la paleta del sitio).
const FALLBACK_PALETTE: Palette = {
  snake: "#00ff88", // --green
  dead: "#ff006e", // --magenta
  bonus: "#ffcf3a", // --gold
  grid: "rgba(255, 255, 255, 0.06)", // --line-2
  border: "rgba(0, 245, 255, 0.18)", // --line
  bg: "#0a0a0f", // --bg
  fruits: {
    apple: "#ff006e", // --magenta
    orange: "#d97a3a", // --bronze
    lemon: "#f5ff00", // --yellow
    grape: "#00f5ff", // --cyan
  },
};

/** Resuelve las variables CSS: `var(--green)` no es válido en fillStyle. */
function resolvePalette(): Palette {
  const styles = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) =>
    styles.getPropertyValue(name).trim() || fallback;
  const fruits = {} as Record<FruitKind, string>;
  for (const kind of FRUIT_KINDS) {
    fruits[kind] = read(FRUIT_COLORS[kind], FALLBACK_PALETTE.fruits[kind]);
  }
  return {
    snake: read(COLORS.snake, FALLBACK_PALETTE.snake),
    dead: read(COLORS.dead, FALLBACK_PALETTE.dead),
    bonus: read(COLORS.bonus, FALLBACK_PALETTE.bonus),
    grid: read(COLORS.grid, FALLBACK_PALETTE.grid),
    border: read(COLORS.border, FALLBACK_PALETTE.border),
    bg: read(COLORS.bg, FALLBACK_PALETTE.bg),
    fruits,
  };
}

function isEditable(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.isContentEditable
  );
}

function stepMsFor(level: number) {
  return Math.max(MIN_STEP_MS, BASE_STEP_MS - STEP_DECREMENT_MS * (level - 1));
}

function randomKind() {
  return FRUIT_KINDS[Math.floor(Math.random() * FRUIT_KINDS.length)];
}

/** Serpiente inicial: cabeza en START_HEAD y el cuerpo detrás, hacia la izquierda. */
function initialSnake(): Cell[] {
  const d = DELTA[START_DIR];
  return Array.from({ length: INITIAL_LENGTH }, (_, i) => ({
    x: START_HEAD.x - d.x * i,
    y: START_HEAD.y - d.y * i,
  }));
}

export function createSerpentinaGame(
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
): GameEngine {
  const ctxOrNull = canvas.getContext("2d");
  if (!ctxOrNull) throw new Error("Canvas 2D no disponible");
  const ctx: CanvasRenderingContext2D = ctxOrNull;

  // Resolución lógica W×H; backing store multiplicado por devicePixelRatio
  // para nitidez. El tamaño visible lo fija el CSS (width: 100%).
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const palette = resolvePalette();

  // ── Estado ──────────────────────────────────────────────────────────────────
  let state: EngineState = "ready";
  let pausedFrom: EngineState = "ready";
  let snake: Cell[] = initialSnake();
  let dir: Dir = START_DIR;
  let turnQueue: Dir[] = [];
  let fruit: Fruit | null = null;
  let bonus: Bonus | null = null;
  let score = 0;
  let level = 1;
  let fruitsEaten = 0;
  let acc = 0;
  let dead = false;

  /** Celdas ocupadas por la serpiente y, opcionalmente, por otra fruta. */
  function occupiedBy(other: Cell | null) {
    const occupied = new Set<number>();
    for (const s of snake) occupied.add(cellKey(s.x, s.y));
    if (other) occupied.add(cellKey(other.x, other.y));
    return occupied;
  }

  /** Nueva fruta normal en una celda libre; `false` si el tablero está lleno. */
  function spawnFruit(): boolean {
    const cell = randomFreeCell(occupiedBy(bonus));
    if (!cell) {
      fruit = null;
      return false;
    }
    fruit = { ...cell, kind: randomKind() };
    return true;
  }

  /** Estrella bonus en una celda libre; sustituye a la anterior si quedaba. */
  function spawnBonus() {
    const cell = randomFreeCell(occupiedBy(fruit));
    bonus = cell ? { ...cell, remainingMs: BONUS_DURATION_MS } : null;
  }

  function initWorld() {
    state = "ready";
    snake = initialSnake();
    dir = START_DIR;
    turnQueue = [];
    bonus = null;
    score = 0;
    level = 1;
    fruitsEaten = 0;
    acc = 0;
    dead = false;
    spawnFruit();
  }

  // Últimos valores emitidos: los callbacks solo se llaman si el valor cambia.
  let emittedScore: number | null = null;
  let emittedLevel: number | null = null;
  let emittedLength: number | null = null;

  function emit() {
    if (score !== emittedScore) {
      emittedScore = score;
      callbacks.onScore(score);
    }
    if (level !== emittedLevel) {
      emittedLevel = level;
      callbacks.onLevel?.(level);
    }
    if (snake.length !== emittedLength) {
      emittedLength = snake.length;
      callbacks.onStat?.("length", snake.length);
    }
  }

  // ── Reglas ──────────────────────────────────────────────────────────────────
  function gameOver() {
    if (state === "gameover") return;
    state = "gameover";
    dead = true;
    turnQueue = [];
    emit();
    callbacks.onGameOver(score);
  }

  /** Un paso: consume como máximo un giro y avanza la cabeza una celda. */
  function step() {
    const turn = turnQueue.shift();
    if (turn) dir = turn;

    const head = snake[0];
    const d = DELTA[dir];
    const next = { x: head.x + d.x, y: head.y + d.y };

    if (next.x < 0 || next.x >= COLS || next.y < 0 || next.y >= ROWS) {
      gameOver();
      return;
    }

    const eatsFruit =
      fruit !== null && fruit.x === next.x && fruit.y === next.y;
    const eatsBonus =
      bonus !== null && bonus.x === next.x && bonus.y === next.y;
    const grows = eatsFruit || eatsBonus;

    // Si no se crece, la cola se libera en este mismo paso y no cuenta.
    const bodyEnd = grows ? snake.length : snake.length - 1;
    for (let i = 0; i < bodyEnd; i++) {
      if (snake[i].x === next.x && snake[i].y === next.y) {
        gameOver();
        return;
      }
    }

    snake.unshift(next);
    if (!grows) snake.pop();

    if (eatsBonus) {
      score += BONUS_POINTS * level;
      bonus = null;
    }

    if (eatsFruit) {
      score += FRUIT_POINTS * level;
      fruitsEaten += 1;
      if (!spawnFruit()) {
        gameOver(); // tablero lleno
        return;
      }
      if (fruitsEaten % FRUITS_PER_LEVEL === 0) {
        level += 1;
        spawnBonus();
      }
    }
  }

  // ── Input ───────────────────────────────────────────────────────────────────
  function onKeyDown(e: KeyboardEvent) {
    const isDir = Object.hasOwn(DIR_KEYS, e.code);
    if ((!isDir && e.code !== "Space") || isEditable(e.target)) return;
    // Solo se juega en 'playing': en listo, pausa o fin las teclas se ignoran.
    if (state !== "playing") return;
    e.preventDefault(); // sin scroll; ESPACIO no tiene acción dentro de la partida
    if (!isDir) return;

    const wanted = DIR_KEYS[e.code];
    const last = turnQueue[turnQueue.length - 1] ?? dir;
    if (wanted === last || wanted === OPPOSITE[last]) return;
    if (turnQueue.length < MAX_QUEUED_TURNS) turnQueue.push(wanted);
  }

  window.addEventListener("keydown", onKeyDown);

  // ── Update ──────────────────────────────────────────────────────────────────
  function update(dt: number) {
    if (state !== "playing") return;

    // El temporizador de la estrella solo corre en 'playing'.
    if (bonus) {
      bonus.remainingMs -= dt;
      if (bonus.remainingMs <= 0) bonus = null;
    }

    // dt ≤ MAX_DT_MS < MIN_STEP_MS: como mucho un paso por frame.
    acc += dt;
    const stepMs = stepMsFor(level);
    while (acc >= stepMs && state === "playing") {
      acc -= stepMs;
      step();
    }
  }

  // ── Draw ────────────────────────────────────────────────────────────────────
  function draw() {
    // Sin HUD ni textos: puntuación, pausa y fin los pinta la plataforma.
    drawGrid(ctx, palette);
    if (fruit) drawFruit(ctx, fruit, palette);
    if (bonus) drawBonus(ctx, bonus, palette);
    drawSnake(ctx, snake, dir, palette, dead);
  }

  // ── Bucle ───────────────────────────────────────────────────────────────────
  let rafId: number | null = null;
  let lastTime: number | null = null;
  let destroyed = false;

  function loop(ts: number) {
    const dt = lastTime === null ? 0 : Math.min(ts - lastTime, MAX_DT_MS);
    lastTime = ts;
    update(dt);
    emit();
    draw();
    // Al morir la escena queda congelada: se pinta una última vez y se para.
    if (state === "gameover") {
      rafId = null;
      return;
    }
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (destroyed || rafId !== null) return;
    lastTime = null;
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId !== null) cancelAnimationFrame(rafId);
    rafId = null;
  }

  initWorld();
  emit();
  startLoop(); // en 'ready' pinta la escena inicial, sin movimiento

  // ── API ─────────────────────────────────────────────────────────────────────
  return {
    start() {
      if (destroyed || state !== "ready") return;
      state = "playing";
      acc = 0;
      turnQueue = [];
      emit();
      startLoop();
    },
    pause() {
      if (destroyed || state === "paused") return;
      pausedFrom = state;
      state = "paused";
      turnQueue = [];
      stopLoop();
    },
    resume() {
      if (destroyed || state !== "paused") return;
      state = pausedFrom;
      startLoop(); // reinicia lastTime: sin salto de dt tras la pausa
    },
    reset() {
      if (destroyed) return;
      stopLoop();
      initWorld();
      emit();
      startLoop();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      window.removeEventListener("keydown", onKeyDown);
    },
  };
}
