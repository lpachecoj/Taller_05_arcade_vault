// Sin "use client": solo lo importa GamePlayer, que ya es componente cliente.
import type { ComponentType, Ref } from "react";
import type { GameCallbacks, GameHandle, SkinId } from "@/lib/games/types";
import { AsteroidsCanvas } from "@/components/games/asteroids-canvas";
import { TorreNeonCanvas } from "@/components/games/torre-neon-canvas";
import { FroggerCanvas } from "@/components/games/frogger-canvas";
import { SaltoOrbitalCanvas } from "@/components/games/salto-orbital-canvas";
import { FuriaVialCanvas } from "@/components/games/furia-vial-canvas";

export interface PlayableGame {
  Component: ComponentType<
    GameCallbacks & { ref?: Ref<GameHandle>; skin?: SkinId }
  >;
  /** Valor inicial de Vidas en el HUD al empezar o reiniciar. */
  startLives: number;
  /** false → el HUD muestra "—" en Vidas. */
  usesLives: boolean;
  /** false → el HUD muestra "—" en Nivel. */
  usesLevel: boolean;
  /** true → el reproductor muestra el selector de skin (SPEC 08). */
  skins?: boolean;
}

/** Juegos con motor real, por `id` de GAMES. Los que no están aquí usan la simulación. */
export const GAME_REGISTRY: Partial<Record<string, PlayableGame>> = {
  asteroids: {
    Component: AsteroidsCanvas,
    startLives: 3,
    usesLives: true,
    usesLevel: true,
    skins: true,
  },
  "torre-neon": {
    Component: TorreNeonCanvas,
    startLives: 0,
    usesLives: false,
    usesLevel: true,
    skins: true,
  },
  frogger: {
    Component: FroggerCanvas,
    startLives: 3,
    usesLives: true,
    usesLevel: true,
    skins: true,
  },
  "salto-orbital": {
    Component: SaltoOrbitalCanvas,
    startLives: 3,
    usesLives: true,
    usesLevel: true,
    skins: true,
  },
  "furia-vial": {
    Component: FuriaVialCanvas,
    startLives: 3,
    usesLives: true,
    usesLevel: true,
    skins: true,
  },
};
