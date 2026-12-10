/**
 * Motor de FROGGER (spec game-jam/frogger/01-frogger-core).
 *
 * - Sin variables globales: todo el estado vive dentro de `createFroggerEngine`.
 * - Solo debe ejecutarse en el navegador (usa canvas, window y requestAnimationFrame).
 * - No dibuja score, nivel ni vidas: se notifican por callbacks y los muestra React.
 *   El canvas solo dibuja el mapa, las entidades, la rana y la barra de tiempo.
 */

import {
  DEFAULT_SKIN,
  type GameCallbacks,
  type GameEngine,
  type SkinId,
} from "@/lib/games/types";

// ── Cuadrícula ────────────────────────────────────────────────────────────────
const COLS = 16;
const ROWS = 14;
const CELL = 40; // px
const CANVAS_W = COLS * CELL; // 640
const CANVAS_H = ROWS * CELL; // 560

// Zonas (índice de fila, 0 = arriba)
const ROW_GOALS = 0;
const ROW_RIVER_TOP = 1;
const ROW_RIVER_BOT = 6;
const ROW_SAFE_MID = 7;
const ROW_ROAD_TOP = 8;
const ROW_ROAD_BOT = 12;
const ROW_START = 13;

// ── Reglas ────────────────────────────────────────────────────────────────────
const START_LIVES = 3;
const START_COL = COLS / 2; // columna central de la salida
const JUMP_MS = 120;
const MAX_DT_MS = 50;

/** Cada nivel acelera todas las velocidades un 15 %. */
const LEVEL_SPEED_GROWTH = 1.15;
/** Las velocidades de los carriles se definen en px/frame (a 60 fps) y se guardan en celdas/s. */
const PX_FRAME_TO_CELLS_S = 60 / CELL;
/** Ciclo de las tortugas: 3 s visibles, 1,5 s bajo el agua. */
const TURTLE_VISIBLE_MS = 3000;
const TURTLE_SUBMERGED_MS = 1500;
const TURTLE_CYCLE_MS = TURTLE_VISIBLE_MS + TURTLE_SUBMERGED_MS;
/** Aviso: en el último tramo de la fase visible las tortugas parpadean antes de hundirse. */
const TURTLE_WARN_MS = 1000;
const TURTLE_BLINK_MS = 120;
const TURTLE_BLINK_ALPHA = 0.25;

// ── Tipos locales ─────────────────────────────────────────────────────────────
type Direction = "up" | "down" | "left" | "right";

interface Entity {
  col: number;
  width: number;
  type: "car" | "truck" | "log" | "turtle";
  submerged?: boolean;
  /** Solo tortugas: desfase (ms) dentro del ciclo de inmersión del grupo. */
  phase?: number;
}

interface Lane {
  row: number;
  /** Celdas por segundo (ya escalada por nivel). */
  speed: number;
  dir: 1 | -1;
  /** Longitud del bucle (celdas): al salir por un borde, la entidad reaparece `period` celdas atrás. */
  period: number;
  entities: Entity[];
}

interface Frog {
  col: number;
  row: number;
  animating: boolean;
  animT: number;
  targetCol: number;
  targetRow: number;
}

// ── Mapa de carriles ──────────────────────────────────────────────────────────
interface LaneDef {
  row: number;
  dir: 1 | -1;
  /** Velocidad base en px/frame (rango carretera 1,5–4; río 1–3). */
  px: number;
  widths: number[];
  /** Hueco mínimo (celdas) entre entidades consecutivas. */
  gap: number;
  /** Solo río: tipo de entidad. En carretera el tipo se deduce del ancho (3 → camión). */
  river?: "log" | "turtle";
}

const ROAD_LANES: LaneDef[] = [
  { row: 8, dir: 1, px: 2, widths: [3, 1, 3], gap: 5 },
  { row: 9, dir: -1, px: 3, widths: [1, 2, 1, 2], gap: 5 },
  { row: 10, dir: 1, px: 2.5, widths: [2, 1, 2], gap: 5 },
  { row: 11, dir: -1, px: 3, widths: [3, 3, 3], gap: 4 },
  { row: 12, dir: 1, px: 4, widths: [1, 1, 1], gap: 6 },
];

const RIVER_LANES: LaneDef[] = [
  { row: 1, dir: 1, px: 2, widths: [2, 3, 2, 3], gap: 3, river: "log" },
  { row: 2, dir: -1, px: 2, widths: [3, 3, 4], gap: 4, river: "log" },
  { row: 3, dir: 1, px: 1.5, widths: [2, 3, 2, 3], gap: 3, river: "turtle" },
  { row: 4, dir: -1, px: 2.5, widths: [4, 2, 4], gap: 4, river: "log" },
  { row: 5, dir: 1, px: 1, widths: [3, 4, 3], gap: 4, river: "log" },
  { row: 6, dir: -1, px: 1.5, widths: [3, 3, 2, 3], gap: 2, river: "turtle" },
];

/**
 * Reintroduce por el lado opuesto una entidad que salió del carril, conservando la
 * separación del bucle (`lane.period`).
 */
function wrapEntity(entity: Entity, lane: Lane): void {
  if (lane.dir === 1 && entity.col >= COLS) entity.col -= lane.period;
  else if (lane.dir === -1 && entity.col + entity.width <= 0) {
    entity.col += lane.period;
  }
}

function buildLane(def: LaneDef, speedScale: number): Lane {
  const n = def.widths.length;
  const totalWidth = def.widths.reduce((sum, w) => sum + w, 0);
  const maxWidth = Math.max(...def.widths);
  // El bucle debe cubrir el ancho visible más la entidad más larga para que la
  // reentrada no se vea; el sobrante se reparte a partes iguales entre los huecos.
  const period = Math.max(totalWidth + n * def.gap, COLS + maxWidth);
  const spacing = (period - totalWidth) / n;

  const lane: Lane = {
    row: def.row,
    speed: def.px * PX_FRAME_TO_CELLS_S * speedScale,
    dir: def.dir,
    period,
    entities: [],
  };

  let col = def.row * 2; // desfase por carril para que no estén alineados
  def.widths.forEach((width, i) => {
    const type: Entity["type"] = def.river
      ? def.river
      : width >= 3
        ? "truck"
        : "car";
    const entity: Entity = { col, width, type };
    if (type === "turtle") {
      entity.phase = (i * 1100 + def.row * 700) % TURTLE_CYCLE_MS;
      entity.submerged = entity.phase >= TURTLE_VISIBLE_MS;
    }
    wrapEntity(entity, lane);
    lane.entities.push(entity);
    col += width + spacing;
  });
  return lane;
}

/** Carriles de carretera (filas 8–12) y de río (filas 1–6) para un nivel dado. */
export function buildLanes(level: number): Lane[] {
  const speedScale = LEVEL_SPEED_GROWTH ** (level - 1);
  return [...ROAD_LANES, ...RIVER_LANES].map((def) =>
    buildLane(def, speedScale),
  );
}

// ── Bocas destino (fila 0): 5 bocas de 2 columnas ─────────────────────────────
const GOAL_STARTS = [1, 4, 7, 10, 13];
const GOAL_WIDTH = 2;

// ── Tiempo de ronda ───────────────────────────────────────────────────────────
const ROUND_TIME_BASE_MS = 15000;
const ROUND_TIME_STEP_MS = 1000; // menos por nivel
const ROUND_TIME_MIN_MS = 8000;
const TIME_BAR_H = 6;

// ── Puntuación ────────────────────────────────────────────────────────────────
const POINTS_PER_ROW = 10; // por fila avanzada por primera vez en la ronda
const POINTS_GOAL = 50; // por ocupar una boca
const POINTS_ROUND = 200; // por completar la ronda
const POINTS_PER_SECOND = 10; // bonus: segundos restantes × 10 al ocupar una boca

function roundTimeMs(level: number): number {
  return Math.max(
    ROUND_TIME_MIN_MS,
    ROUND_TIME_BASE_MS - (level - 1) * ROUND_TIME_STEP_MS,
  );
}

const KEY_DIRECTIONS: Record<string, Direction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

const FACING_ANGLE: Record<Direction, number> = {
  up: 0,
  right: Math.PI / 2,
  down: Math.PI,
  left: -Math.PI / 2,
};

// ── Colisiones y soporte ──────────────────────────────────────────────────────
/** Margen del hitbox de la rana en una celda (la rana ocupa [col + m, col + 1 − m]). */
const FROG_HITBOX_MARGIN = 0.1;

/** true si algún vehículo de la fila de la rana solapa con su hitbox. */
function checkRoadCollision(frog: Frog, lanes: Lane[]): boolean {
  if (frog.row < ROW_ROAD_TOP || frog.row > ROW_ROAD_BOT) return false;
  const left = frog.col + FROG_HITBOX_MARGIN;
  const right = frog.col + 1 - FROG_HITBOX_MARGIN;
  return lanes.some(
    (lane) =>
      lane.row === frog.row &&
      lane.entities.some((e) => right > e.col && left < e.col + e.width),
  );
}

/**
 * Entidad del río sobre la que descansa la rana (el centro de la rana cae dentro de su
 * rango), o null. Una tortuga sumergida no da soporte.
 */
function getSupport(frog: Frog, lanes: Lane[]): Entity | null {
  if (frog.row < ROW_RIVER_TOP || frog.row > ROW_RIVER_BOT) return null;
  const center = frog.col + 0.5;
  for (const lane of lanes) {
    if (lane.row !== frog.row) continue;
    for (const e of lane.entities) {
      if (center >= e.col && center < e.col + e.width) {
        return e.type === "turtle" && e.submerged ? null : e;
      }
    }
  }
  return null;
}

/** Índice de la boca libre que corresponde a `frog.col`; -1 si es muro o está ocupada. */
function checkGoal(frog: Frog, goals: boolean[]): number {
  const col = Math.round(frog.col);
  const i = GOAL_STARTS.findIndex(
    (start) => col >= start && col < start + GOAL_WIDTH,
  );
  return i === -1 || goals[i] ? -1 : i;
}

function createFrog(): Frog {
  return {
    col: START_COL,
    row: ROW_START,
    animating: false,
    animT: 0,
    targetCol: START_COL,
    targetRow: ROW_START,
  };
}

// ── Paletas por skin (SPEC 09) ────────────────────────────────────────────────
interface Palette {
  safe: string;
  river: string;
  road: string;
  wall: string;
  mouth: string;
  mouthBorder: string;
  roadLine: string;
  logBody: string;
  logLine: string;
  turtle: string;
  turtleDetail: string;
  truckTrailer: string;
  vehicles: string[];
  frog: string;
  frogEye: string;
  timeOk: string;
  timeWarn: string;
  timeLow: string;
  glow: number;
}

function readToken(
  styles: CSSStyleDeclaration,
  name: string,
  fallback: string,
): string {
  return styles.getPropertyValue(name).trim() || fallback;
}

/** neon: tokens del vault (con respaldo hex); retro y clasico: constantes sin lectura del DOM. */
function getPalette(skin: SkinId): Palette {
  if (skin === "retro") {
    return {
      safe: "#0f2a0f",
      river: "#0b1a4a",
      road: "#0c0f0c",
      wall: "#050a05",
      mouth: "#2a8a2a",
      mouthBorder: "#ffb000",
      roadLine: "rgba(242, 242, 242, 0.2)",
      logBody: "#a05f22",
      logLine: "#5a3410",
      turtle: "#168070",
      turtleDetail: "#0b4d42",
      truckTrailer: "#a0a0a0",
      vehicles: ["#ff4d4d", "#ffb000", "#4dc3ff"],
      frog: "#33ff33",
      frogEye: "#f2f2f2",
      timeOk: "#33ff33",
      timeWarn: "#ffb000",
      timeLow: "#ff4d4d",
      glow: 0,
    };
  }
  if (skin === "clasico") {
    return {
      safe: "#121212",
      river: "#161a1e",
      road: "#060606",
      wall: "#0c0c0c",
      mouth: "#636363",
      mouthBorder: "#e0e0e0",
      roadLine: "rgba(255, 255, 255, 0.18)",
      logBody: "#8a8a8a",
      logLine: "#4a4a4a",
      turtle: "#787878",
      turtleDetail: "#3a3a3a",
      truckTrailer: "#707070",
      vehicles: ["#cfcfcf", "#a8a8a8", "#8a8a8a"],
      frog: "#ffffff",
      frogEye: "#4a4a4a",
      timeOk: "#8a8a8a",
      timeWarn: "#bdbdbd",
      timeLow: "#ffffff",
      glow: 0,
    };
  }
  const styles = getComputedStyle(document.documentElement);
  const cyan = readToken(styles, "--cyan", "#00f5ff");
  const magenta = readToken(styles, "--magenta", "#ff006e");
  const yellow = readToken(styles, "--yellow", "#f5ff00");
  const green = readToken(styles, "--green", "#00ff88");
  return {
    safe: "#0b3a1c",
    river: "#06203d",
    road: "#08080f",
    wall: "#05180d",
    mouth: "#1f7a3a",
    mouthBorder: yellow,
    roadLine: "rgba(255, 255, 255, 0.16)",
    logBody: "#a8692c",
    logLine: "#4d2c0f",
    turtle: "#1c8a4a",
    turtleDetail: "#0d5a2c",
    truckTrailer: "#8a8f9c",
    vehicles: [magenta, yellow, cyan],
    frog: green,
    frogEye: "#ffffff",
    timeOk: green,
    timeWarn: yellow,
    timeLow: magenta,
    glow: 8,
  };
}

/**
 * Motor de la partida. Pasos de la spec ya cubiertos: constantes y tipos (2), carriles (3)
 * y bucle con entrada, salto y dibujo (4). Colisiones, rondas y muertes llegan en 5–7.
 */
export function createFroggerEngine(
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
  options: { skin?: SkinId } = {},
): GameEngine {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D no disponible");
  let palette = getPalette(options.skin ?? DEFAULT_SKIN);

  // Estado de partida
  let lives = START_LIVES;
  let score = 0;
  let level = 1;
  let over = false;
  let frog: Frog = createFrog();
  let lanes: Lane[] = buildLanes(level);
  const goals: boolean[] = GOAL_STARTS.map(() => false);
  let facing: Direction = "up";
  let pendingDir: Direction | null = null;
  let timeLeft = roundTimeMs(level);
  let clock = 0; // ms de juego (sin pausa), para el ciclo de las tortugas
  let bestRow = ROW_START; // fila más avanzada de la ronda (puntos por avanzar)

  // Control del bucle
  let paused = false;
  let running = false;
  let rafId = 0;
  let lastTime: number | null = null;

  // Últimos valores notificados (solo se notifica al cambiar)
  let sentScore = -1;
  let sentLives = -1;
  let sentLevel = -1;

  function emitScore() {
    if (score === sentScore) return;
    sentScore = score;
    callbacks.onScore(score);
  }
  function emitLives() {
    if (lives === sentLives) return;
    sentLives = lives;
    callbacks.onLives(lives);
  }
  function emitLevel() {
    if (level === sentLevel) return;
    sentLevel = level;
    callbacks.onLevel(level);
  }
  function emitAll() {
    sentScore = sentLives = sentLevel = -1;
    emitScore();
    emitLives();
    emitLevel();
  }

  // ── Lógica ──────────────────────────────────────────────────────────────────
  function resetFrog() {
    frog = createFrog();
    facing = "up";
    pendingDir = null;
    timeLeft = roundTimeMs(level);
  }

  /** Ronda completada (5 bocas llenas): sube de nivel, más rápido y con menos tiempo. */
  function completeRound() {
    goals.fill(false);
    bestRow = ROW_START;
    level += 1;
    lanes = buildLanes(level);
    resetFrog(); // rana en la salida y temporizador del nuevo nivel
    emitLevel();
  }

  /**
   * Celda de destino al terminar un salto: puntos por avanzar y, en la fila de metas,
   * ocupar una boca (o morir si es muro o ya está ocupada).
   */
  function resolveLanding() {
    if (frog.row < bestRow) {
      score += (bestRow - frog.row) * POINTS_PER_ROW;
      bestRow = frog.row;
    }
    if (frog.row !== ROW_GOALS) return;

    const mouth = checkGoal(frog, goals);
    if (mouth === -1) {
      killFrog();
      return;
    }
    goals[mouth] = true;
    score += POINTS_GOAL + Math.floor(timeLeft / 1000) * POINTS_PER_SECOND;
    if (goals.every(Boolean)) {
      score += POINTS_ROUND;
      completeRound();
    } else {
      resetFrog();
    }
  }

  /**
   * Peligros de la celda actual (la rana quieta): vehículo, agua o borde del río.
   * En el río la rana viaja con su soporte. Devuelve true si murió.
   */
  function checkHazards(dt: number): boolean {
    if (checkRoadCollision(frog, lanes)) {
      killFrog();
      return true;
    }
    if (frog.row >= ROW_RIVER_TOP && frog.row <= ROW_RIVER_BOT) {
      const support = getSupport(frog, lanes);
      const lane = lanes.find((l) => l.row === frog.row);
      if (!support || !lane) {
        killFrog(); // agua o tortuga sumergida
        return true;
      }
      frog.col += (lane.speed * lane.dir * dt) / 1000;
      if (frog.col < -0.5 || frog.col > COLS - 0.5) {
        killFrog(); // arrastrada fuera del mapa
        return true;
      }
    }
    return false;
  }

  /**
   * Muerte de la rana: resta una vida. Con 0 vidas notifica `onLives(0)` y después
   * `onGameOver(score)` (una sola vez); si no, vuelve a la salida con el tiempo completo.
   */
  function killFrog() {
    if (over) return;
    lives -= 1;
    if (lives <= 0) {
      lives = 0;
      over = true;
      pendingDir = null;
      emitScore();
      emitLives();
      callbacks.onGameOver(score);
      return;
    }
    emitLives();
    resetFrog();
  }

  function startJump(dir: Direction) {
    // La rana puede ir arrastrada por un tronco con columna fraccionaria: se ajusta a la celda.
    const fromCol = Math.round(frog.col);
    let targetCol = fromCol;
    let targetRow = frog.row;
    if (dir === "up") targetRow -= 1;
    else if (dir === "down") targetRow += 1;
    else if (dir === "left") targetCol -= 1;
    else targetCol += 1;

    if (
      targetCol < 0 ||
      targetCol >= COLS ||
      targetRow < 0 ||
      targetRow >= ROWS
    ) {
      return; // no puede salir del mapa
    }
    frog.col = fromCol;
    frog.targetCol = targetCol;
    frog.targetRow = targetRow;
    frog.animating = true;
    frog.animT = 0;
    facing = dir;
  }

  function update(dt: number) {
    if (over) return;
    clock += dt;

    for (const lane of lanes) {
      const delta = (lane.speed * lane.dir * dt) / 1000;
      for (const entity of lane.entities) {
        entity.col += delta;
        wrapEntity(entity, lane);
        if (entity.type === "turtle") {
          entity.submerged =
            (clock + (entity.phase ?? 0)) % TURTLE_CYCLE_MS >=
            TURTLE_VISIBLE_MS;
        }
      }
    }

    if (!frog.animating && pendingDir) {
      startJump(pendingDir);
      pendingDir = null;
    }
    if (frog.animating) {
      frog.animT += dt;
      if (frog.animT >= JUMP_MS) {
        frog.col = frog.targetCol;
        frog.row = frog.targetRow;
        frog.animating = false;
        frog.animT = 0;
        resolveLanding();
      }
    }

    if (!frog.animating && checkHazards(dt)) {
      emitScore();
      emitLives();
      emitLevel();
      return;
    }

    timeLeft -= dt;
    if (timeLeft <= 0) killFrog();

    emitScore();
    emitLives();
    emitLevel();
  }

  // ── Dibujo ──────────────────────────────────────────────────────────────────
  function fillRow(row: number, color: string) {
    if (!ctx) return;
    ctx.fillStyle = color;
    ctx.fillRect(0, row * CELL, CANVAS_W, CELL);
  }

  function drawFrogShape(cx: number, cy: number, jumping: boolean) {
    if (!ctx) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(FACING_ANGLE[facing]);
    ctx.shadowColor = palette.frog;
    ctx.shadowBlur = palette.glow;
    ctx.fillStyle = palette.frog;
    // Patas: más extendidas durante el salto
    const spread = jumping ? 15 : 11;
    const reach = jumping ? 13 : 8;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sx * spread, -reach, 4, 6, sx * 0.5, 0, Math.PI * 2);
      ctx.ellipse(sx * spread, reach, 4, 6, -sx * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Cuerpo 28×24
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Ojos (hacia delante, es decir, arriba antes de rotar)
    for (const sx of [-1, 1]) {
      ctx.fillStyle = palette.frogEye;
      ctx.beginPath();
      ctx.arc(sx * 6, -9, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.arc(sx * 6, -10, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGoals() {
    if (!ctx) return;
    fillRow(ROW_GOALS, palette.wall);
    GOAL_STARTS.forEach((startCol, i) => {
      const x = startCol * CELL;
      const w = GOAL_WIDTH * CELL;
      ctx.fillStyle = palette.mouth;
      ctx.fillRect(x + 3, 3, w - 6, CELL - 6);
      ctx.strokeStyle = palette.mouthBorder;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 3, 3, w - 6, CELL - 6);
      if (goals[i]) {
        const saved = facing;
        facing = "up";
        drawFrogShape(x + w / 2, CELL / 2, false);
        facing = saved;
      }
    });
  }

  function drawVehicle(entity: Entity, lane: Lane) {
    if (!ctx) return;
    const x = entity.col * CELL;
    const y = lane.row * CELL;
    const w = entity.width * CELL;
    const color = palette.vehicles[lane.row % palette.vehicles.length];
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = palette.glow;
    if (entity.type === "truck") {
      const cabW = CELL - 6;
      const frontRight = lane.dir === 1;
      const trailerX = frontRight ? x + 3 : x + 3 + cabW;
      const cabX = frontRight ? x + w - 3 - cabW : x + 3;
      ctx.fillStyle = palette.truckTrailer;
      ctx.fillRect(trailerX, y + 7, w - 6 - cabW, CELL - 14);
      ctx.fillStyle = color;
      ctx.fillRect(cabX, y + 7, cabW, CELL - 14);
    } else {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x + 3, y + 8, w - 6, CELL - 16, 5);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    // Ruedas
    ctx.fillStyle = "#000000";
    for (const wx of [x + 10, x + w - 10]) {
      for (const wy of [y + 8, y + CELL - 8]) {
        ctx.beginPath();
        ctx.arc(wx, wy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawLog(entity: Entity, lane: Lane) {
    if (!ctx) return;
    const x = entity.col * CELL;
    const y = lane.row * CELL;
    const w = entity.width * CELL;
    ctx.fillStyle = palette.logBody;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 7, w - 4, CELL - 14, 8);
    ctx.fill();
    ctx.strokeStyle = palette.logLine;
    ctx.lineWidth = 2;
    for (const ly of [y + 14, y + 20, y + 26]) {
      ctx.beginPath();
      ctx.moveTo(x + 8, ly);
      ctx.lineTo(x + w - 8, ly);
      ctx.stroke();
    }
  }

  function drawTurtles(entity: Entity, lane: Lane) {
    if (!ctx) return;
    // Parpadeo de aviso: solo visual, siguen dando soporte hasta que se sumergen.
    const cyclePos = (clock + (entity.phase ?? 0)) % TURTLE_CYCLE_MS;
    const warning =
      !entity.submerged && cyclePos >= TURTLE_VISIBLE_MS - TURTLE_WARN_MS;
    const dimmed =
      warning &&
      Math.floor(
        (cyclePos - (TURTLE_VISIBLE_MS - TURTLE_WARN_MS)) / TURTLE_BLINK_MS,
      ) %
        2 ===
        1;
    for (let i = 0; i < entity.width; i++) {
      const cx = (entity.col + i) * CELL + CELL / 2;
      const cy = lane.row * CELL + CELL / 2;
      if (entity.submerged) {
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.strokeStyle = palette.turtle;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(cx, cy, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      ctx.save();
      if (dimmed) ctx.globalAlpha = TURTLE_BLINK_ALPHA;
      ctx.fillStyle = palette.turtle;
      ctx.beginPath();
      ctx.arc(cx, cy, 15, 0, Math.PI * 2);
      ctx.fill();
      // Escamas
      ctx.strokeStyle = palette.turtleDetail;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.moveTo(cx - 15, cy);
      ctx.lineTo(cx + 15, cy);
      ctx.moveTo(cx, cy - 15);
      ctx.lineTo(cx, cy + 15);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawTimeBar() {
    if (!ctx) return;
    const ratio = Math.max(0, Math.min(1, timeLeft / roundTimeMs(level)));
    ctx.fillStyle =
      ratio > 0.5
        ? palette.timeOk
        : ratio > 0.25
          ? palette.timeWarn
          : palette.timeLow;
    ctx.fillRect(0, 0, CANVAS_W * ratio, TIME_BAR_H);
  }

  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    // Zonas
    drawGoals();
    for (let r = ROW_RIVER_TOP; r <= ROW_RIVER_BOT; r++) {
      fillRow(r, palette.river);
    }
    fillRow(ROW_SAFE_MID, palette.safe);
    for (let r = ROW_ROAD_TOP; r <= ROW_ROAD_BOT; r++) {
      fillRow(r, palette.road);
    }
    fillRow(ROW_START, palette.safe);
    // Separadores de carriles de carretera
    ctx.strokeStyle = palette.roadLine;
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 12]);
    for (let r = ROW_ROAD_TOP + 1; r <= ROW_ROAD_BOT; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * CELL);
      ctx.lineTo(CANVAS_W, r * CELL);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Entidades
    for (const lane of lanes) {
      for (const entity of lane.entities) {
        if (entity.type === "log") drawLog(entity, lane);
        else if (entity.type === "turtle") drawTurtles(entity, lane);
        else drawVehicle(entity, lane);
      }
    }

    // Rana (con interpolación durante el salto)
    let fx = frog.col;
    let fy = frog.row;
    if (frog.animating) {
      const t = Math.min(1, frog.animT / JUMP_MS);
      fx = frog.col + (frog.targetCol - frog.col) * t;
      fy = frog.row + (frog.targetRow - frog.row) * t;
    }
    drawFrogShape(fx * CELL + CELL / 2, fy * CELL + CELL / 2, frog.animating);

    drawTimeBar();
  }

  // ── Bucle y entrada ─────────────────────────────────────────────────────────
  function frame(ts: number) {
    if (!running) return;
    const dt = lastTime === null ? 0 : Math.min(ts - lastTime, MAX_DT_MS);
    lastTime = ts;
    if (!paused) update(dt);
    draw();
    rafId = requestAnimationFrame(frame);
  }

  function onKeyDown(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const dir = KEY_DIRECTIONS[e.code];
    if (!dir) return; // P, Esc y demás no se tratan aquí
    e.preventDefault();
    if (paused || over || e.repeat) return;
    pendingDir = dir;
  }

  function resetGame() {
    lives = START_LIVES;
    score = 0;
    level = 1;
    over = false;
    lanes = buildLanes(level);
    goals.fill(false);
    clock = 0;
    bestRow = ROW_START;
    resetFrog();
    lastTime = null;
    emitAll();
  }

  return {
    start() {
      resetGame();
      running = true;
      window.addEventListener("keydown", onKeyDown);
      rafId = requestAnimationFrame(frame);
    },
    restart() {
      resetGame();
    },
    setPaused(value: boolean) {
      paused = value;
      lastTime = null;
    },
    stop() {
      running = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
    },
    setSkin(skin: SkinId) {
      palette = getPalette(skin);
      draw(); // redibuja también en pausa o tras el fin; no toca el estado de juego
    },
  };
}
