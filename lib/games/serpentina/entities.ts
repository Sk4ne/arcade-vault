import {
  BONUS_BLINK_MS,
  CELL,
  COLS,
  H,
  ROWS,
  W,
  type FruitKind,
} from "./constants";

export type Dir = "up" | "down" | "left" | "right";
export type Cell = { x: number; y: number };
export type Fruit = Cell & { kind: FruitKind };
export type Bonus = Cell & { remainingMs: number };

/** Colores ya resueltos desde las variables CSS. */
export type Palette = {
  snake: string;
  dead: string;
  bonus: string;
  grid: string;
  border: string;
  bg: string;
  fruits: Record<FruitKind, string>;
};

/** Glow neón: solo la cabeza y las frutas. */
const GLOW = 12;

/** Opacidad del cuerpo (la cabeza va opaca). */
const BODY_ALPHA = 0.85;

/** Margen interior de cada segmento, para que se lean separados. */
const SEGMENT_INSET = 2;

/** Semiperiodo del parpadeo de la estrella (ms). */
const BLINK_HALF_PERIOD_MS = 125;

/** Índice único de una celda, para conjuntos de ocupación. */
export function cellKey(x: number, y: number): number {
  return y * COLS + x;
}

/**
 * Celda libre aleatoria: elige entre la lista de celdas no ocupadas, así que
 * nunca entra en bucle con el tablero casi lleno. `null` si no queda ninguna.
 */
export function randomFreeCell(occupied: ReadonlySet<number>): Cell | null {
  const free: number[] = [];
  for (let i = 0; i < COLS * ROWS; i++) {
    if (!occupied.has(i)) free.push(i);
  }
  if (free.length === 0) return null;
  const i = free[Math.floor(Math.random() * free.length)];
  return { x: i % COLS, y: Math.floor(i / COLS) };
}

// ── Dibujo ────────────────────────────────────────────────────────────────────

/** Fondo, rejilla de 32×24 y borde del tablero. */
export function drawGrid(ctx: CanvasRenderingContext2D, palette: Palette) {
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < COLS; x++) {
    ctx.moveTo(x * CELL + 0.5, 0);
    ctx.lineTo(x * CELL + 0.5, H);
  }
  for (let y = 1; y < ROWS; y++) {
    ctx.moveTo(0, y * CELL + 0.5);
    ctx.lineTo(W, y * CELL + 0.5);
  }
  ctx.stroke();

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);
}

/**
 * Serpiente: cuerpo sin glow con opacidad 0.85 y cabeza con glow y ojos del
 * color de fondo mirando hacia `dir`. Muerta, la cabeza va en `palette.dead`.
 */
export function drawSnake(
  ctx: CanvasRenderingContext2D,
  snake: readonly Cell[],
  dir: Dir,
  palette: Palette,
  dead: boolean,
) {
  const size = CELL - SEGMENT_INSET * 2;

  ctx.save();
  ctx.globalAlpha = BODY_ALPHA;
  ctx.fillStyle = palette.snake;
  for (let i = snake.length - 1; i >= 1; i--) {
    const s = snake[i];
    ctx.fillRect(
      s.x * CELL + SEGMENT_INSET,
      s.y * CELL + SEGMENT_INSET,
      size,
      size,
    );
  }
  ctx.restore();

  const head = snake[0];
  if (!head) return;
  const color = dead ? palette.dead : palette.snake;
  const hx = head.x * CELL;
  const hy = head.y * CELL;

  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = GLOW;
  ctx.fillRect(hx + SEGMENT_INSET, hy + SEGMENT_INSET, size, size);
  ctx.restore();

  // Ojos: dos cuadrados hacia el frente de la marcha.
  const eye = 4;
  const near = 5; // distancia al lateral
  const front = CELL - SEGMENT_INSET - eye - 3; // distancia al frente
  const back = SEGMENT_INSET + 3;
  let eyes: [number, number][];
  switch (dir) {
    case "right":
      eyes = [
        [front, near],
        [front, CELL - near - eye],
      ];
      break;
    case "left":
      eyes = [
        [back, near],
        [back, CELL - near - eye],
      ];
      break;
    case "up":
      eyes = [
        [near, back],
        [CELL - near - eye, back],
      ];
      break;
    case "down":
      eyes = [
        [near, front],
        [CELL - near - eye, front],
      ];
      break;
  }
  ctx.fillStyle = palette.bg;
  for (const [ex, ey] of eyes) ctx.fillRect(hx + ex, hy + ey, eye, eye);
}

/** Fruta normal vectorial con glow; el aspecto depende de `fruit.kind`. */
export function drawFruit(
  ctx: CanvasRenderingContext2D,
  fruit: Fruit,
  palette: Palette,
) {
  const color = palette.fruits[fruit.kind];
  const cx = fruit.x * CELL + CELL / 2;
  const cy = fruit.y * CELL + CELL / 2;

  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = GLOW;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";

  switch (fruit.kind) {
    case "apple": {
      // Cuerpo con hendidura arriba, rabito y hoja.
      ctx.beginPath();
      ctx.arc(cx - 3, cy + 2, 7, 0, Math.PI * 2);
      ctx.arc(cx + 3, cy + 2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 4);
      ctx.lineTo(cx + 1, cy - 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx + 5, cy - 8, 3.5, 1.8, -Math.PI / 6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "orange": {
      // Círculo con anillo interior de piel y una hoja.
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = palette.bg;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy + 1, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(cx + 3, cy - 8, 3.5, 1.8, -Math.PI / 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "lemon": {
      // Elipse inclinada con dos puntas.
      ctx.translate(cx, cy);
      ctx.rotate(-Math.PI / 6);
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, -2);
      ctx.lineTo(-11, 0);
      ctx.lineTo(-8, 2);
      ctx.moveTo(8, -2);
      ctx.lineTo(11, 0);
      ctx.lineTo(8, 2);
      ctx.fill();
      break;
    }
    case "grape": {
      // Racimo de seis uvas en triángulo invertido con rabito.
      const r = 3.2;
      const berries: [number, number][] = [
        [-6, -3],
        [0, -3],
        [6, -3],
        [-3, 2.5],
        [3, 2.5],
        [0, 8],
      ];
      for (const [bx, by] of berries) {
        ctx.beginPath();
        ctx.arc(cx + bx, cy + by, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(cx + 2, cy - 10);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

/**
 * Estrella bonus de cinco puntas con glow. Durante sus últimos
 * BONUS_BLINK_MS parpadea; como depende de `remainingMs`, se congela en pausa.
 */
export function drawBonus(
  ctx: CanvasRenderingContext2D,
  bonus: Bonus,
  palette: Palette,
) {
  if (
    bonus.remainingMs <= BONUS_BLINK_MS &&
    Math.floor(bonus.remainingMs / BLINK_HALF_PERIOD_MS) % 2 === 1
  ) {
    return;
  }
  const cx = bonus.x * CELL + CELL / 2;
  const cy = bonus.y * CELL + CELL / 2;
  const outer = 11;
  const inner = 4.5;

  ctx.save();
  ctx.fillStyle = palette.bonus;
  ctx.shadowColor = palette.bonus;
  ctx.shadowBlur = GLOW;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
