import type { GameCallbacks, GameEngine } from "../types";
import {
  BALL_SIZE,
  BALL_SUBSTEP_PX,
  BASE_BALL_VX,
  BASE_BALL_VY,
  BLOCK_COLORS,
  COLORS,
  EXPLOSION_DURATION_MS,
  H,
  MAX_DT_MS,
  PADDLE_CATCH_TOLERANCE,
  PADDLE_H,
  PADDLE_SPEED,
  PADDLE_W,
  PADDLE_Y,
  POINTS_PER_BLOCK,
  W,
  type BlockColor,
} from "./constants";
import {
  buildBlocks,
  collideAABB,
  drawBall,
  drawBlock,
  drawExplosion,
  drawPaddle,
  paddleBounce,
  type Block,
  type Explosion,
  type Palette,
} from "./entities";
import { LEVELS } from "./levels";

type EngineState = "ready" | "playing" | "paused" | "gameover";

type Ball = { x: number; y: number; vx: number; vy: number; stuck: boolean };

const INITIAL_LIVES = 3;

// Flechas y ESPACIO: se les hace preventDefault para que la página no haga scroll.
const GAME_KEYS = new Set(["ArrowLeft", "ArrowRight", "Space"]);

// Por si alguna variable CSS no está definida (valores de la paleta del sitio).
const FALLBACK_PALETTE: Palette = {
  blocks: {
    red: "#d97a3a", // --bronze
    yellow: "#f5ff00", // --yellow
    cyan: "#00f5ff", // --cyan
    magenta: "#ff006e", // --magenta
    hotpink: "#ffcf3a", // --gold
    green: "#00ff88", // --green
    gray: "#c7d0e0", // --silver
  },
  paddle: "#00f5ff", // --cyan
  ball: "#e6e9ff", // --ink
  bg: "#0a0a0f", // --bg
};

/** Resuelve las variables CSS: `var(--cyan)` no es válido en fillStyle. */
function resolvePalette(): Palette {
  const styles = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) =>
    styles.getPropertyValue(name).trim() || fallback;
  const blocks = {} as Record<BlockColor, string>;
  for (const color of Object.keys(BLOCK_COLORS) as BlockColor[]) {
    blocks[color] = read(BLOCK_COLORS[color], FALLBACK_PALETTE.blocks[color]);
  }
  return {
    blocks,
    paddle: read(COLORS.paddle, FALLBACK_PALETTE.paddle),
    ball: read(COLORS.ball, FALLBACK_PALETTE.ball),
    bg: read(COLORS.bg, FALLBACK_PALETTE.bg),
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

export function createBloqueBusterGame(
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
  let paddleX = (W - PADDLE_W) / 2;
  const ball: Ball = { x: 0, y: 0, vx: 0, vy: 0, stuck: true };
  let blocks: Block[] = [];
  let explosions: Explosion[] = [];
  let score = 0;
  let lives = INITIAL_LIVES;
  let level = 1;
  const keys = { left: false, right: false };
  // El ESPACIO que arranca la partida no debe lanzar la pelota: el saque solo
  // se acepta tras un keyup de ESPACIO posterior a start().
  let spaceArmed = false;

  function speed() {
    return LEVELS[level - 1].speed;
  }

  /** La pelota queda pegada sobre el centro de la paleta. */
  function stickBall() {
    ball.stuck = true;
    ball.vx = 0;
    ball.vy = 0;
    followPaddle();
  }

  function followPaddle() {
    ball.x = paddleX + (PADDLE_W - BALL_SIZE) / 2;
    ball.y = PADDLE_Y - BALL_SIZE;
  }

  function loadLevel(n: number) {
    level = n;
    blocks = buildBlocks(LEVELS[n - 1]);
    explosions = [];
    stickBall();
  }

  function clearKeys() {
    keys.left = false;
    keys.right = false;
  }

  function initWorld() {
    state = "ready";
    paddleX = (W - PADDLE_W) / 2;
    score = 0;
    lives = INITIAL_LIVES;
    spaceArmed = false;
    clearKeys();
    loadLevel(1);
  }

  // Últimos valores emitidos: los callbacks solo se llaman si el valor cambia.
  let emittedScore: number | null = null;
  let emittedLives: number | null = null;
  let emittedLevel: number | null = null;

  function emit() {
    if (score !== emittedScore) {
      emittedScore = score;
      callbacks.onScore(score);
    }
    if (lives !== emittedLives) {
      emittedLives = lives;
      callbacks.onLives?.(lives);
    }
    if (level !== emittedLevel) {
      emittedLevel = level;
      callbacks.onLevel?.(level);
    }
  }

  // ── Reglas ──────────────────────────────────────────────────────────────────
  function gameOver() {
    state = "gameover";
    clearKeys();
    emit();
    callbacks.onGameOver(score);
  }

  function launch() {
    if (!ball.stuck) return;
    ball.stuck = false;
    ball.vx = BASE_BALL_VX * speed();
    ball.vy = BASE_BALL_VY * speed();
  }

  /** Rompe el primer bloque vivo que solapa la pelota (como máximo uno). */
  function hitBlock(): boolean {
    const box = { x: ball.x, y: ball.y, w: BALL_SIZE, h: BALL_SIZE };
    for (const block of blocks) {
      if (!block.alive || !collideAABB(box, block)) continue;
      block.alive = false;
      explosions.push({
        x: block.x,
        y: block.y,
        w: block.w,
        h: block.h,
        color: block.color,
        elapsed: 0,
      });
      score += POINTS_PER_BLOCK;
      ball.vy = -ball.vy;
      return true;
    }
    return false;
  }

  /**
   * Avanza la pelota una fracción del paso. Devuelve false si el subpaso
   * termina la secuencia (cambio de nivel, vida perdida o fin de partida).
   */
  function stepBall(dt: number): boolean {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Paredes.
    if (ball.x <= 0) ball.vx = Math.abs(ball.vx);
    if (ball.x + BALL_SIZE >= W) ball.vx = -Math.abs(ball.vx);
    if (ball.y <= 0) ball.vy = Math.abs(ball.vy);

    // Paleta (condición del original + ángulo por punto de impacto).
    const bottom = ball.y + BALL_SIZE;
    if (
      ball.vy > 0 &&
      ball.x < paddleX + PADDLE_W &&
      ball.x + BALL_SIZE > paddleX &&
      bottom >= PADDLE_Y &&
      bottom <= PADDLE_Y + PADDLE_H + PADDLE_CATCH_TOLERANCE
    ) {
      const v = paddleBounce(ball.x, paddleX, speed());
      ball.vx = v.vx;
      ball.vy = v.vy;
      ball.y = PADDLE_Y - BALL_SIZE;
    }

    // Bloques.
    if (hitBlock() && blocks.every((b) => !b.alive)) {
      if (level < LEVELS.length) {
        loadLevel(level + 1);
      } else {
        gameOver();
      }
      return false;
    }

    // Pelota perdida.
    if (ball.y > H) {
      lives--;
      if (lives <= 0) {
        lives = 0;
        gameOver();
      } else {
        stickBall();
      }
      return false;
    }
    return true;
  }

  // ── Input ───────────────────────────────────────────────────────────────────
  function onKeyDown(e: KeyboardEvent) {
    if (!GAME_KEYS.has(e.code) || isEditable(e.target)) return;
    // Solo se juega en 'playing': en listo, pausa o fin las teclas se ignoran.
    if (state !== "playing") return;
    e.preventDefault();
    switch (e.code) {
      case "ArrowLeft":
        keys.left = true;
        break;
      case "ArrowRight":
        keys.right = true;
        break;
      case "Space":
        if (spaceArmed && !e.repeat) launch();
        break;
    }
  }

  function onKeyUp(e: KeyboardEvent) {
    switch (e.code) {
      case "ArrowLeft":
        keys.left = false;
        break;
      case "ArrowRight":
        keys.right = false;
        break;
      case "Space":
        if (state === "playing") spaceArmed = true;
        break;
    }
  }

  function onBlur() {
    // Al perder el foco no llegan los keyup: se sueltan las teclas.
    clearKeys();
    if (state === "playing") spaceArmed = true;
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  // ── Update ──────────────────────────────────────────────────────────────────
  function update(dtMs: number) {
    if (state !== "playing") return;
    const dt = dtMs / 1000;

    // Paleta.
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    paddleX = Math.max(
      0,
      Math.min(W - PADDLE_W, paddleX + dir * PADDLE_SPEED * dt),
    );

    // Explosiones.
    for (const exp of explosions) exp.elapsed += dtMs;
    explosions = explosions.filter((e) => e.elapsed < EXPLOSION_DURATION_MS);

    // Pelota: pegada sigue a la paleta; suelta avanza en subpasos ≤ 8 px.
    if (ball.stuck) {
      followPaddle();
      return;
    }
    const distance = Math.hypot(ball.vx, ball.vy) * dt;
    const steps = Math.max(1, Math.ceil(distance / BALL_SUBSTEP_PX));
    const subDt = dt / steps;
    for (let i = 0; i < steps; i++) {
      if (!stepBall(subDt)) break;
    }
  }

  // ── Draw ────────────────────────────────────────────────────────────────────
  // Sin HUD ni overlays: los pinta la plataforma. En 'ready' se ve el muro del
  // nivel 1 con la paleta centrada y la pelota encima.
  function draw() {
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, W, H);
    for (const block of blocks) {
      if (block.alive) drawBlock(ctx, block, palette);
    }
    for (const exp of explosions) drawExplosion(ctx, exp, palette);
    drawPaddle(ctx, paddleX, palette);
    drawBall(ctx, ball.x, ball.y, palette);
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
  startLoop(); // en 'ready' pinta el muro del nivel 1

  // ── API ─────────────────────────────────────────────────────────────────────
  return {
    start() {
      if (destroyed || state !== "ready") return;
      state = "playing";
      spaceArmed = false;
      clearKeys();
      emit();
      startLoop();
    },
    pause() {
      if (destroyed || state === "paused") return;
      pausedFrom = state;
      state = "paused";
      clearKeys();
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
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    },
  };
}
