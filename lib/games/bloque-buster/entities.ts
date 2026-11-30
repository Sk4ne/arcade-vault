import {
  BALL_SIZE,
  BASE_BALL_SPEED,
  BLOCKS_ORIGIN_X,
  BLOCKS_ORIGIN_Y,
  BLOCK_H,
  BLOCK_W,
  EXPLOSION_DURATION_MS,
  EXPLOSION_FRAMES,
  MAX_BOUNCE_ANGLE,
  PADDLE_H,
  PADDLE_W,
  PADDLE_Y,
  type BlockColor,
} from "./constants";
import type { Level } from "./levels";

export type Rect = { x: number; y: number; w: number; h: number };

export type Block = Rect & { color: BlockColor; alive: boolean };

export type Explosion = Rect & { color: BlockColor; elapsed: number };

/** Colores ya resueltos desde las variables CSS. */
export type Palette = {
  blocks: Record<BlockColor, string>;
  paddle: string;
  ball: string;
  bg: string;
};

/** Glow neón: solo paleta y pelota. */
const GLOW = 14;

/** Crecimiento por lado (px) en cada paso de la explosión. */
const EXPLOSION_GROW_PX = 4;

/** Muro del nivel en coordenadas del mundo. */
export function buildBlocks(level: Level): Block[] {
  return level.blocks.map((b) => ({
    x: BLOCKS_ORIGIN_X + b.col * BLOCK_W,
    y: BLOCKS_ORIGIN_Y + b.row * BLOCK_H,
    w: BLOCK_W,
    h: BLOCK_H,
    color: b.color,
    alive: true,
  }));
}

/** Solapamiento estricto de dos rectángulos, como en el original. */
export function collideAABB(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}

/**
 * Velocidad de salida al golpear la paleta: el ángulo depende del punto de
 * impacto (centro = vertical, bordes = ±MAX_BOUNCE_ANGLE) y la rapidez es la
 * del nivel (`speed`).
 */
export function paddleBounce(
  ballX: number,
  paddleX: number,
  speed: number,
): { vx: number; vy: number } {
  const ballCenter = ballX + BALL_SIZE / 2;
  const paddleCenter = paddleX + PADDLE_W / 2;
  const offset = Math.max(
    -1,
    Math.min(1, (ballCenter - paddleCenter) / (PADDLE_W / 2)),
  );
  const angle = offset * MAX_BOUNCE_ANGLE;
  const s = BASE_BALL_SPEED * speed;
  return { vx: s * Math.sin(angle), vy: -s * Math.cos(angle) };
}

// ── Dibujo ────────────────────────────────────────────────────────────────────

/** Bloque relleno con borde más claro y 1 px de separación con sus vecinos. */
export function drawBlock(
  ctx: CanvasRenderingContext2D,
  block: Rect & { color: BlockColor },
  palette: Palette,
) {
  const w = block.w - 1;
  const h = block.h - 1;
  ctx.shadowBlur = 0;
  ctx.fillStyle = palette.blocks[block.color];
  ctx.fillRect(block.x, block.y, w, h);
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(block.x + 1, block.y + 1, w - 2, h - 2);
}

/** Explosión en EXPLOSION_FRAMES pasos: el rectángulo crece y se desvanece. */
export function drawExplosion(
  ctx: CanvasRenderingContext2D,
  exp: Explosion,
  palette: Palette,
) {
  const k = Math.min(
    Math.floor((exp.elapsed / EXPLOSION_DURATION_MS) * EXPLOSION_FRAMES),
    EXPLOSION_FRAMES - 1,
  );
  const grow = k * EXPLOSION_GROW_PX;
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1 - k / EXPLOSION_FRAMES;
  ctx.fillStyle = palette.blocks[exp.color];
  ctx.fillRect(
    exp.x - grow,
    exp.y - grow,
    exp.w - 1 + grow * 2,
    exp.h - 1 + grow * 2,
  );
  ctx.globalAlpha = 1;
}

export function drawPaddle(
  ctx: CanvasRenderingContext2D,
  paddleX: number,
  palette: Palette,
) {
  ctx.shadowColor = palette.paddle;
  ctx.shadowBlur = GLOW;
  ctx.fillStyle = palette.paddle;
  ctx.fillRect(paddleX, PADDLE_Y, PADDLE_W, PADDLE_H);
  ctx.shadowBlur = 0;
}

export function drawBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  palette: Palette,
) {
  const r = BALL_SIZE / 2;
  ctx.shadowColor = palette.ball;
  ctx.shadowBlur = GLOW;
  ctx.fillStyle = palette.ball;
  ctx.beginPath();
  ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}
