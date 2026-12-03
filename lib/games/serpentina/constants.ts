// Juego original (SPEC 09): no hay referencia que portar ni assets.

// Mundo lógico fijo: el canvas se escala por CSS a .crt-screen (4:3).
export const W = 800;
export const H = 600;

// Límite del paso de simulación (milisegundos).
export const MAX_DT_MS = 50;

// Tablero de 32×24 celdas de 25 px: 4:3 nativo, sin letterbox.
export const CELL = 25;
export const COLS = W / CELL; // 32
export const ROWS = H / CELL; // 24

export const INITIAL_LENGTH = 3;
export const START_HEAD = { x: 16, y: 12 } as const; // cuerpo en (15,12) y (14,12)
export const START_DIR = "right" as const;

// Paso = max(MIN_STEP_MS, BASE_STEP_MS − STEP_DECREMENT_MS × (nivel − 1)).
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

export const FRUIT_KINDS: readonly FruitKind[] = [
  "apple",
  "orange",
  "lemon",
  "grape",
];

// Nombres de variables CSS; el motor los resuelve con getComputedStyle al crearse.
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
