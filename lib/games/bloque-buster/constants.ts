// Valores copiados de references/started-games/04-arkanoid/game.js y levels.js,
// salvo los marcados como "nuevo" (mecánicas decididas en SPEC 08).

// Mundo lógico fijo: el canvas se escala por CSS a .crt-screen (4:3).
export const W = 800;
export const H = 600;

// Límite del paso de simulación (milisegundos).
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

// Nombres de variables CSS resueltos con getComputedStyle al crear el motor.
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
