import { createAsteroidsGame } from "./asteroids/engine";
import { createBloqueBusterGame } from "./bloque-buster/engine";
import { createCaidaGame } from "./caida/engine";
import { createSerpentinaGame } from "./serpentina/engine";
import type { PlayableGame } from "./types";

// Juegos con motor real. Sus ids deben coincidir con los de public.games
// que tienen playable = true; el resto de fichas siguen simuladas.
export const PLAYABLE_GAMES: Record<string, PlayableGame> = {
  rocas: {
    create: createAsteroidsGame,
    lives: 3,
    hasLevel: true,
    extraStats: [],
    controls: [
      { keys: ["←", "→"], label: "rotar" },
      { keys: ["↑"], label: "propulsar" },
      { keys: ["ESPACIO"], label: "disparar" },
    ],
    startKey: "Space",
    ariaLabel: "ROCAS: campo de asteroides",
  },
  caida: {
    create: createCaidaGame,
    lives: null,
    hasLevel: true,
    extraStats: [{ key: "lines", label: "Líneas", initial: 0 }],
    controls: [
      { keys: ["←", "→"], label: "mover" },
      { keys: ["↑", "X"], label: "rotar" },
      { keys: ["↓"], label: "bajar" },
      { keys: ["ESPACIO"], label: "caída" },
    ],
    startKey: "Space",
    ariaLabel: "CAÍDA: tablero de piezas",
  },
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
};

export function getPlayableGame(id: string): PlayableGame | undefined {
  return Object.hasOwn(PLAYABLE_GAMES, id) ? PLAYABLE_GAMES[id] : undefined;
}
