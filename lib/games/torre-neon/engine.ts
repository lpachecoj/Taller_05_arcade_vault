/**
 * Motor de TORRE NEÓN (port a TypeScript de references/started-games/03-tetris/game.js).
 *
 * - Sin variables globales: todo el estado vive dentro de `createTorreNeonEngine`.
 * - Solo debe ejecutarse en el navegador (usa canvas, window y requestAnimationFrame).
 * - No dibuja HUD, textos ni overlays: puntaje y nivel se notifican por callbacks y los
 *   muestra React. La vista previa de la siguiente pieza es solo una forma en un recuadro.
 * - Jugabilidad igual al original: 8 piezas (incluida la tuerca) con elección uniforme,
 *   kicks [0, −1, 1, −2, 2], sin lock delay, mismas fórmulas de puntuación y velocidad.
 *   Solo cambian la presentación (celdas de 28 px, canvas 800×600, neón) y el tope de dt.
 */

import {
  DEFAULT_SKIN,
  type GameCallbacks,
  type GameEngine,
  type SkinId,
} from "@/lib/games/types";

// ── Constantes de juego (sin cambios respecto al original) ────────────────────
const COLS = 10;
const ROWS = 20;
const LINE_SCORES = [0, 100, 300, 500, 800];
const KICKS = [0, -1, 1, -2, 2];
const START_DROP_INTERVAL = 1000; // ms
const MIN_DROP_INTERVAL = 100; // ms
const DROP_STEP = 90; // ms menos por nivel
const LINES_PER_LEVEL = 10;
const HARD_DROP_POINTS = 2; // por fila recorrida
const SOFT_DROP_POINTS = 1; // por fila
const GHOST_ALPHA = 0.2;

/** Matrices de las piezas; el valor de cada celda es el tipo (índice de color). */
const PIECES: readonly (readonly (readonly number[])[])[] = [
  [], // 0 = vacío
  [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ], // I
  [
    [2, 2],
    [2, 2],
  ], // O
  [
    [0, 3, 0],
    [3, 3, 3],
    [0, 0, 0],
  ], // T
  [
    [0, 4, 4],
    [4, 4, 0],
    [0, 0, 0],
  ], // S
  [
    [5, 5, 0],
    [0, 5, 5],
    [0, 0, 0],
  ], // Z
  [
    [6, 0, 0],
    [6, 6, 6],
    [0, 0, 0],
  ], // J
  [
    [0, 0, 7],
    [7, 7, 7],
    [0, 0, 0],
  ], // L
  [
    [8, 8, 8],
    [8, 0, 8],
    [8, 8, 8],
  ], // N (tuerca)
];
const PIECE_TYPES = PIECES.length - 1; // 8

// ── Presentación ──────────────────────────────────────────────────────────────
const W = 800;
const H = 600;
const BLOCK = 28;
const WELL_W = COLS * BLOCK; // 280
const WELL_H = ROWS * BLOCK; // 560
const WELL_X = (W - WELL_W) / 2; // 260
const WELL_Y = 20;
const PREVIEW_CELLS = 4;
const PREVIEW_SIZE = PREVIEW_CELLS * BLOCK; // 112
const PREVIEW_X = WELL_X + WELL_W + BLOCK; // a la derecha del pozo
const PREVIEW_Y = WELL_Y; // alineado arriba
const MAX_DT_MS = 50;

const GAME_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Space",
]);

// ── Paletas por skin (SPEC 08) ────────────────────────────────────────────────
interface Palette {
  bg: string;
  grid: string;
  well: string;
  preview: string;
  /** Color por tipo de pieza (índices 1–8). */
  piece: string[];
  /** shadowBlur de celdas (los marcos usan glow + 2). */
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
      bg: "#0a0f0a",
      grid: "rgba(51, 255, 51, 0.08)",
      well: "#33ff33",
      preview: "#ffb000",
      piece: [
        "",
        "#4dc3ff",
        "#ffe14d",
        "#c77dff",
        "#33ff33",
        "#ff4d4d",
        "#3d7bff",
        "#ff9a1f",
        "#f2f2f2",
      ],
      glow: 0,
    };
  }
  if (skin === "clasico") {
    return {
      bg: "#060606",
      grid: "rgba(255, 255, 255, 0.06)",
      well: "#e0e0e0",
      preview: "#9e9e9e",
      piece: [
        "",
        "#ffffff",
        "#dcdcdc",
        "#bdbdbd",
        "#9e9e9e",
        "#858585",
        "#707070",
        "#ececec",
        "#ffffff",
      ],
      glow: 0,
    };
  }
  const styles = getComputedStyle(document.documentElement);
  const cyan = readToken(styles, "--cyan", "#00f5ff");
  const magenta = readToken(styles, "--magenta", "#ff006e");
  const yellow = readToken(styles, "--yellow", "#f5ff00");
  const green = readToken(styles, "--green", "#00ff88");
  const ink = readToken(styles, "--ink", "#e6e9ff");
  return {
    bg: "#05050f",
    grid: "rgba(0, 245, 255, 0.07)",
    well: cyan,
    preview: magenta,
    // I y J cyan, O y L amarillo, T y Z magenta, S verde, N (tuerca) ink
    piece: ["", cyan, yellow, magenta, green, magenta, cyan, yellow, ink],
    glow: 10,
  };
}

// ── Lógica pura de piezas ─────────────────────────────────────────────────────
type Shape = number[][];
type Board = number[][];

interface Piece {
  type: number;
  shape: Shape;
  x: number;
  y: number;
}

function createBoard(): Board {
  return Array.from({ length: ROWS }, () => new Array<number>(COLS).fill(0));
}

function randomPiece(): Piece {
  const type = Math.floor(Math.random() * PIECE_TYPES) + 1;
  const shape = PIECES[type].map((row) => [...row]);
  return {
    type,
    shape,
    x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2),
    y: 0,
  };
}

/** Rotación horaria: transpuesta + reverso. */
function rotateCW(shape: Shape): Shape {
  const rows = shape.length;
  const cols = shape[0].length;
  const result: Shape = Array.from({ length: cols }, () =>
    new Array<number>(rows).fill(0),
  );
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function dropIntervalFor(level: number): number {
  return Math.max(
    MIN_DROP_INTERVAL,
    START_DROP_INTERVAL - (level - 1) * DROP_STEP,
  );
}

// ── Motor ─────────────────────────────────────────────────────────────────────
export function createTorreNeonEngine(
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
  options: { skin?: SkinId } = {},
): GameEngine {
  const ctx = canvas.getContext("2d");
  if (!ctx)
    throw new Error(
      "TORRE NEÓN: no se pudo obtener el contexto 2D del canvas.",
    );

  let pal = getPalette(options.skin ?? DEFAULT_SKIN);

  let board: Board = createBoard();
  let current: Piece = randomPiece();
  let next: Piece = randomPiece();
  let score = 0;
  let lines = 0;
  let level = 1;
  let dropInterval = START_DROP_INTERVAL;
  let dropAccum = 0;
  let gameOver = false;
  let gameOverSent = false;

  let running = false;
  let paused = false;
  let rafId = 0;
  let lastTime: number | null = null;

  // Últimos valores enviados a React (los callbacks solo se llaman si cambian)
  let reportedScore = -1;
  let reportedLevel = -1;

  function sync() {
    if (score !== reportedScore) {
      reportedScore = score;
      callbacks.onScore(score);
    }
    if (level !== reportedLevel) {
      reportedLevel = level;
      callbacks.onLevel(level);
    }
    if (gameOver && !gameOverSent) {
      gameOverSent = true;
      callbacks.onGameOver(score);
    }
  }

  // ── Reglas (portadas de game.js) ────────────────────────────────────────────
  function collide(shape: Shape, ox: number, oy: number): boolean {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const nx = ox + c;
        const ny = oy + r;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx]) return true;
      }
    }
    return false;
  }

  function tryRotate() {
    const rotated = rotateCW(current.shape);
    for (const kick of KICKS) {
      if (!collide(rotated, current.x + kick, current.y)) {
        current.shape = rotated;
        current.x += kick;
        return;
      }
    }
  }

  function merge() {
    for (let r = 0; r < current.shape.length; r++)
      for (let c = 0; c < current.shape[r].length; c++)
        if (current.shape[r][c])
          board[current.y + r][current.x + c] = current.shape[r][c];
  }

  function clearLines() {
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].every((v) => v !== 0)) {
        board.splice(r, 1);
        board.unshift(new Array<number>(COLS).fill(0));
        cleared++;
        r++;
      }
    }
    if (cleared) {
      lines += cleared;
      score += (LINE_SCORES[cleared] ?? 0) * level;
      level = Math.floor(lines / LINES_PER_LEVEL) + 1;
      dropInterval = dropIntervalFor(level);
    }
  }

  function ghostY(): number {
    let gy = current.y;
    while (!collide(current.shape, current.x, gy + 1)) gy++;
    return gy;
  }

  function spawn() {
    current = next;
    next = randomPiece();
    if (collide(current.shape, current.x, current.y)) gameOver = true;
  }

  function lockPiece() {
    merge();
    clearLines();
    spawn();
  }

  function hardDrop() {
    const gy = ghostY();
    score += (gy - current.y) * HARD_DROP_POINTS;
    current.y = gy;
    lockPiece();
  }

  function softDrop() {
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
      score += SOFT_DROP_POINTS;
    } else {
      lockPiece();
    }
  }

  function initGame() {
    board = createBoard();
    score = 0;
    lines = 0;
    level = 1;
    dropInterval = START_DROP_INTERVAL;
    dropAccum = 0;
    gameOver = false;
    gameOverSent = false;
    next = randomPiece();
    spawn();
  }

  // ── Dibujo ──────────────────────────────────────────────────────────────────
  function drawCell(
    px: number,
    py: number,
    type: number,
    alpha = 1,
    glow = true,
  ) {
    if (!type || !ctx) return;
    const color = pal.piece[type];
    ctx.globalAlpha = alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = glow ? pal.glow : 0;
    ctx.fillStyle = color;
    ctx.fillRect(px + 1, py + 1, BLOCK - 2, BLOCK - 2);
    // brillo superior (como el original)
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
    ctx.fillRect(px + 1, py + 1, BLOCK - 2, 4);
    ctx.globalAlpha = 1;
  }

  function drawShape(
    shape: Shape,
    originX: number,
    originY: number,
    alpha = 1,
    glow = true,
  ) {
    for (let r = 0; r < shape.length; r++)
      for (let c = 0; c < shape[r].length; c++)
        drawCell(
          originX + c * BLOCK,
          originY + r * BLOCK,
          shape[r][c],
          alpha,
          glow,
        );
  }

  function strokeFrame(
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
  ) {
    if (!ctx) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowColor = color;
    ctx.shadowBlur = pal.glow + 2;
    ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
    ctx.restore();
  }

  function drawGrid() {
    if (!ctx) return;
    ctx.save();
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < COLS; c++) {
      const x = WELL_X + c * BLOCK + 0.5;
      ctx.moveTo(x, WELL_Y);
      ctx.lineTo(x, WELL_Y + WELL_H);
    }
    for (let r = 1; r < ROWS; r++) {
      const y = WELL_Y + r * BLOCK + 0.5;
      ctx.moveTo(WELL_X, y);
      ctx.lineTo(WELL_X + WELL_W, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawPreview() {
    strokeFrame(PREVIEW_X, PREVIEW_Y, PREVIEW_SIZE, PREVIEW_SIZE, pal.preview);
    const shape = next.shape;
    const offX = Math.floor((PREVIEW_CELLS - shape[0].length) / 2);
    const offY = Math.floor((PREVIEW_CELLS - shape.length) / 2);
    drawShape(shape, PREVIEW_X + offX * BLOCK, PREVIEW_Y + offY * BLOCK);
  }

  function draw() {
    if (!ctx) return;
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);

    drawGrid();
    strokeFrame(WELL_X, WELL_Y, WELL_W, WELL_H, pal.well);

    // tablero fijo
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        drawCell(WELL_X + c * BLOCK, WELL_Y + r * BLOCK, board[r][c]);

    // pieza fantasma y pieza actual (tras el fin no se dibuja la pieza que no cupo)
    if (!gameOver) {
      drawShape(
        current.shape,
        WELL_X + current.x * BLOCK,
        WELL_Y + ghostY() * BLOCK,
        GHOST_ALPHA,
        false,
      );
      drawShape(
        current.shape,
        WELL_X + current.x * BLOCK,
        WELL_Y + current.y * BLOCK,
      );
    }

    drawPreview();
  }

  // ── Bucle ───────────────────────────────────────────────────────────────────
  function scheduleFrame() {
    rafId = requestAnimationFrame(loop);
  }

  function loop(ts: number) {
    rafId = 0;
    if (!running) return;
    if (lastTime === null) lastTime = ts;
    const dt = Math.min(ts - lastTime, MAX_DT_MS);
    lastTime = ts;

    if (!paused && !gameOver) {
      dropAccum += dt;
      if (dropAccum >= dropInterval) {
        dropAccum = 0;
        if (!collide(current.shape, current.x, current.y + 1)) current.y++;
        else lockPiece();
      }
      sync();
    }

    draw();
    // Tras el fin no se programan más frames (restart vuelve a arrancar el bucle)
    if (!gameOver) scheduleFrame();
  }

  // ── Teclado ─────────────────────────────────────────────────────────────────
  function isActive() {
    return running && !paused && !gameOver;
  }

  function onKeyDown(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (!isActive()) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();

    // Acciones discretas: un keydown = una acción (la autorrepetición la da el SO)
    switch (e.code) {
      case "ArrowLeft":
        if (!collide(current.shape, current.x - 1, current.y)) current.x--;
        break;
      case "ArrowRight":
        if (!collide(current.shape, current.x + 1, current.y)) current.x++;
        break;
      case "ArrowDown":
        softDrop();
        break;
      case "ArrowUp":
      case "KeyX":
        tryRotate();
        break;
      case "Space":
        hardDrop();
        break;
      default:
        return;
    }
    sync();
    if (gameOver) draw(); // el bucle ya no dibujará el estado final
  }

  function addListeners() {
    window.addEventListener("keydown", onKeyDown);
  }

  function removeListeners() {
    window.removeEventListener("keydown", onKeyDown);
  }

  // ── API pública ─────────────────────────────────────────────────────────────
  function start() {
    if (running) return;
    running = true;
    paused = false;
    lastTime = null;
    initGame();
    reportedScore = reportedLevel = -1;
    sync();
    addListeners();
    scheduleFrame();
  }

  function restart() {
    if (!running) {
      start();
      return;
    }
    paused = false;
    lastTime = null;
    initGame();
    reportedScore = reportedLevel = -1;
    sync();
    if (!rafId) scheduleFrame();
  }

  function setPaused(value: boolean) {
    if (paused === value) return;
    paused = value;
    lastTime = null; // evita un salto de dt al reanudar
  }

  function setSkin(skin: SkinId) {
    pal = getPalette(skin);
    draw(); // redibuja también en pausa o tras el fin; no toca el estado de juego
  }

  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
    rafId = 0;
    removeListeners();
  }

  return { start, restart, setPaused, stop, setSkin };
}
