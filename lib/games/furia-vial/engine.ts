/**
 * Motor de FURIA VIAL (spec 11-juego-furia-vial).
 *
 * - Sin variables globales: todo el estado vive dentro de `createFuriaVialEngine`.
 * - Solo debe ejecutarse en el navegador (usa canvas, window y requestAnimationFrame).
 * - No dibuja HUD ni textos: puntaje, vidas y nivel se notifican por callbacks y los muestra React.
 */

import {
  DEFAULT_SKIN,
  type GameCallbacks,
  type GameEngine,
  type SkinId,
} from "@/lib/games/types";

// ── Constantes ────────────────────────────────────────────────────────────────
const W = 480;
const H = 640;
const MAX_DT = 0.05; // 50 ms

const ROAD_X = 80;
const ROAD_W = 320;
const LANE_W = 80;
const LANES = 4;

const BIKE_W = 24;
const BIKE_H = 44;
const BIKE_Y = 520;
const BIKE_SPEED = 300; // px/s lateral
const EDGE_FACTOR = 0.7;

const V0 = 240; // px/s de scroll base
const SPEED_UP = 1.3;
const SPEED_DOWN = 0.6;
const SPEED_ACCEL = 0.8 * V0; // px/s²
const LEVEL_SPEED_STEP = 0.08;
const MAX_LEVEL = 12;
const EVENTS_PER_LEVEL = 10;

const START_LIVES = 3;
const INVULNERABLE_TIME = 2;

const BAT_REACH = 72;
const BAT_HALF_H = 36;
const BAT_TIME = 0.25;
const BAT_COOLDOWN = 1.2;
const KNOCK_SPEED = 400;
const KNOCK_TIME = 2;
const COMBO_WINDOW = 3;
const COMBO_MAX = 3;

const PASS_POINTS = 25;
const KNOCK_POINTS = 100;
const DIST_STEP = 100; // px de scroll por punto (10 m)
const MAX_SCORE = 9_999_999; // tope de submit_score

const SPAWN_GAP = 120; // hueco mínimo en y dentro de un carril al generar
const LANE_CHANGE_GAP = 60; // hueco mínimo en y para cambiar de carril
const RIVAL_LANE_SPEED = 140; // px/s lateral al cambiar de carril
const PASS_MARGIN = 30; // histéresis del adelantamiento
const BLOCK_BRAKE_DIST = 110;

const OIL_CONTROL = 0.3;
const OIL_LINGER = 0.7;

const GAME_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Space",
]);

// ── Paleta ────────────────────────────────────────────────────────────────────
interface Palette {
  bg: string;
  road: string;
  line: string;
  edge: string;
  bike: string;
  bat: string;
  corredor: string;
  acosador: string;
  bloqueador: string;
  cone: string;
  oil: string;
  spark: string;
  /** Factor del brillo (`shadowBlur`): 1 = neón, 0 = sin brillo. */
  glow: number;
}

function readToken(
  styles: CSSStyleDeclaration,
  name: string,
  fallback: string,
): string {
  return styles.getPropertyValue(name).trim() || fallback;
}

/** Paleta por skin. `neon` lee los tokens del vault con respaldo hexadecimal. */
function getPalette(skin: SkinId): Palette {
  if (skin === "retro") {
    return {
      bg: "#0a0f0a",
      road: "#121a12",
      line: "rgba(242, 242, 242, 0.35)",
      edge: "rgba(51, 255, 51, 0.35)",
      bike: "#33ff33",
      bat: "#f2f2f2",
      corredor: "#ff4d4d",
      acosador: "#ffb000",
      bloqueador: "#4dc3ff",
      cone: "#ffb000",
      oil: "#4dc3ff",
      spark: "#ffb000",
      glow: 0,
    };
  }
  if (skin === "clasico") {
    return {
      bg: "#060606",
      road: "#161616",
      line: "rgba(255, 255, 255, 0.30)",
      edge: "rgba(255, 255, 255, 0.40)",
      bike: "#ffffff",
      bat: "#bdbdbd",
      corredor: "#9e9e9e",
      acosador: "#dcdcdc",
      bloqueador: "#7a7a7a",
      cone: "#f2f2f2",
      oil: "#8c8c8c",
      spark: "#e0e0e0",
      glow: 0,
    };
  }
  const styles = getComputedStyle(document.documentElement);
  return {
    bg: "#05050f",
    road: "#0b0b1c",
    line: "rgba(245, 255, 0, 0.45)",
    edge: "rgba(230, 233, 255, 0.35)",
    bike: readToken(styles, "--cyan", "#00f5ff"),
    bat: "#e6e9ff",
    corredor: readToken(styles, "--magenta", "#ff006e"),
    acosador: readToken(styles, "--yellow", "#f5ff00"),
    bloqueador: readToken(styles, "--green", "#00ff88"),
    cone: readToken(styles, "--magenta", "#ff006e"),
    oil: "#9d7bff",
    spark: readToken(styles, "--yellow", "#f5ff00"),
    glow: 1,
  };
}

// ── Utilidades ────────────────────────────────────────────────────────────────
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const laneX = (lane: number) => ROAD_X + LANE_W * (lane + 0.5);
const laneOf = (x: number) =>
  Math.min(LANES - 1, Math.max(0, Math.floor((x - ROAD_X) / LANE_W)));
const lvl = (level: number) => Math.min(level, MAX_LEVEL);
const baseSpeed = (level: number) =>
  V0 * (1 + LEVEL_SPEED_STEP * (lvl(level) - 1));
const maxRivals = (level: number) =>
  Math.round(3 + ((lvl(level) - 1) * 5) / 11);
const maxHazards = (level: number) => Math.min(1 + Math.floor(level / 3), 4);

/** Solapamiento AABB entre dos rectángulos dados por centro y tamaño. */
function overlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return Math.abs(ax - bx) < (aw + bw) / 2 && Math.abs(ay - by) < (ah + bh) / 2;
}

// ── Entidades ─────────────────────────────────────────────────────────────────
type RivalKind = "corredor" | "acosador" | "bloqueador";

const RIVAL_SIZE: Record<RivalKind, { w: number; h: number }> = {
  corredor: { w: 24, h: 44 },
  acosador: { w: 18, h: 46 },
  bloqueador: { w: 34, h: 46 },
};

interface Rival {
  kind: RivalKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Carril de destino (la x converge hacia él). */
  lane: number;
  /** Velocidad como múltiplo de la base de nivel. */
  vMul: number;
  /** true si está por detrás de la moto (en pantalla, más abajo). */
  behind: boolean;
  /** Ya puntuó adelantamiento (o fue derribado): no vuelve a puntuar. */
  passed: boolean;
  /** Ya dañó al jugador: no vuelve a colisionar. */
  spent: boolean;
  knocked: boolean;
  knockT: number;
  knockVx: number;
  rot: number;
  spin: number;
  /** Temporizador del cambio de carril (corredor) o de enfriamiento (resto). */
  laneTimer: number;
}

interface Hazard {
  kind: "cone" | "oil";
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
}

export function createFuriaVialEngine(
  canvas: HTMLCanvasElement,
  callbacks: GameCallbacks,
  options: { skin?: SkinId } = {},
): GameEngine {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo obtener el contexto 2D del canvas");
  const c: CanvasRenderingContext2D = ctx;

  let palette = getPalette(options.skin ?? DEFAULT_SKIN);

  // ── Estado ──────────────────────────────────────────────────────────────────
  let running = false;
  let paused = false;
  let over = false;
  let gameOverSent = false;
  let rafId = 0;
  let lastTime: number | null = null;

  let score = 0;
  let lives = START_LIVES;
  let level = 1;
  let events = 0; // adelantamientos + derribos

  let bikeX = laneX(1);
  let speed = V0;
  let roadOffset = 0;
  let distAccum = 0;
  let invulnerable = 0;
  let invulnerableClock = 0;
  let oilTimer = 0;
  let lastDir: 1 | -1 = 1;

  let batTimer = 0; // > 0 mientras dura el golpe
  let batCooldown = 0;
  let batSide: 1 | -1 = 1;

  let combo = 1;
  let comboTimer = 0;

  let rivals: Rival[] = [];
  let hazards: Hazard[] = [];
  let particles: Particle[] = [];
  let rivalSpawnTimer = 1;
  let hazardSpawnTimer = 2;

  const keys = { left: false, right: false, up: false, down: false };

  // Últimos valores enviados a React: los callbacks solo se invocan si cambian.
  let sentScore: number | null = null;
  let sentLives: number | null = null;
  let sentLevel: number | null = null;

  function emit() {
    if (score !== sentScore) {
      sentScore = score;
      callbacks.onScore(score);
    }
    if (lives !== sentLives) {
      sentLives = lives;
      callbacks.onLives(lives);
    }
    if (level !== sentLevel) {
      sentLevel = level;
      callbacks.onLevel(level);
    }
  }

  function addScore(points: number) {
    score = Math.min(score + points, MAX_SCORE);
  }

  function addEvent() {
    events++;
    level = Math.min(MAX_LEVEL, 1 + Math.floor(events / EVENTS_PER_LEVEL));
  }

  function resetState() {
    over = false;
    gameOverSent = false;
    score = 0;
    lives = START_LIVES;
    level = 1;
    events = 0;
    bikeX = laneX(1);
    speed = V0;
    roadOffset = 0;
    distAccum = 0;
    invulnerable = 0;
    invulnerableClock = 0;
    oilTimer = 0;
    lastDir = 1;
    batTimer = 0;
    batCooldown = 0;
    batSide = 1;
    combo = 1;
    comboTimer = 0;
    rivals = [];
    hazards = [];
    particles = [];
    rivalSpawnTimer = 1;
    hazardSpawnTimer = 2;
    keys.left = keys.right = keys.up = keys.down = false;
    lastTime = null;
    sentScore = null;
    sentLives = null;
    sentLevel = null;
  }

  // ── Generación ──────────────────────────────────────────────────────────────
  /** ¿El carril tiene hueco de `gap` px en y alrededor de `y`? (ignora a `except`). */
  function laneFree(
    lane: number,
    y: number,
    gap: number,
    except?: Rival,
    withHazards = false,
  ): boolean {
    for (const r of rivals) {
      if (r === except || r.knocked) continue;
      if ((r.lane === lane || laneOf(r.x) === lane) && Math.abs(r.y - y) < gap)
        return false;
    }
    if (withHazards) {
      for (const h of hazards) {
        if (laneOf(h.x) === lane && Math.abs(h.y - y) < gap) return false;
      }
    }
    return true;
  }

  function activeRivals() {
    return rivals.filter((r) => !r.knocked);
  }

  function spawnRival() {
    if (activeRivals().length >= maxRivals(level)) return;

    const roll = Math.random();
    let kind: RivalKind =
      roll < 0.5 ? "corredor" : roll < 0.78 ? "acosador" : "bloqueador";
    if (
      kind === "bloqueador" &&
      rivals.filter((r) => r.kind === "bloqueador" && !r.knocked).length >= 2
    ) {
      kind = "corredor";
    }

    const y = kind === "acosador" ? H + 80 : -80;
    const candidates = [0, 1, 2, 3].filter((l) =>
      laneFree(l, y, SPAWN_GAP, undefined, true),
    );
    if (candidates.length === 0) return;

    let lane = candidates[Math.floor(Math.random() * candidates.length)];
    // El bloqueador prefiere nacer en el carril del jugador.
    if (kind === "bloqueador" && candidates.includes(laneOf(bikeX))) {
      lane = laneOf(bikeX);
    }

    const size = RIVAL_SIZE[kind];
    rivals.push({
      kind,
      x: laneX(lane),
      y,
      w: size.w,
      h: size.h,
      lane,
      vMul:
        kind === "corredor" ? rand(0.9, 1.1) : kind === "acosador" ? 1.15 : 0.7,
      behind: kind === "acosador",
      passed: false,
      spent: false,
      knocked: false,
      knockT: 0,
      knockVx: 0,
      rot: 0,
      spin: 0,
      laneTimer: kind === "corredor" ? rand(3, 6) : 0,
    });
  }

  function spawnHazard() {
    if (level < 2 || hazards.length >= maxHazards(level)) return;
    const y = -40;
    const candidates = [0, 1, 2, 3].filter((l) =>
      laneFree(l, y, SPAWN_GAP, undefined, true),
    );
    if (candidates.length === 0) return;
    const lane = candidates[Math.floor(Math.random() * candidates.length)];
    if (Math.random() < 0.5) {
      hazards.push({ kind: "cone", x: laneX(lane), y, w: 20, h: 20 });
    } else {
      hazards.push({
        kind: "oil",
        x: laneX(lane) + rand(-12, 12),
        y,
        w: 48,
        h: 28,
      });
    }
  }

  // ── Efectos ─────────────────────────────────────────────────────────────────
  function burst(x: number, y: number, n = 14) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(40, 200);
      const life = rand(0.3, 0.7);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life,
        max: life,
      });
    }
  }

  // ── Bate ────────────────────────────────────────────────────────────────────
  /** ¿El rival está dentro del alcance del bate hacia el lado `side`? */
  function inReach(r: Rival, side: 1 | -1): boolean {
    const cx = bikeX + side * (BIKE_W / 2 + BAT_REACH / 2);
    return overlap(cx, BIKE_Y, BAT_REACH, BAT_HALF_H * 2, r.x, r.y, r.w, r.h);
  }

  function swingBat() {
    if (batCooldown > 0) return;
    batCooldown = BAT_COOLDOWN;
    batTimer = BAT_TIME;

    let best: { side: 1 | -1; dist: number } | null = null;
    for (const r of rivals) {
      if (r.knocked) continue;
      for (const side of [-1, 1] as const) {
        if (!inReach(r, side)) continue;
        const dist = Math.abs(r.x - bikeX);
        if (!best || dist < best.dist) best = { side, dist };
      }
    }
    batSide = best ? best.side : lastDir;
  }

  function knockDown(r: Rival) {
    r.knocked = true;
    r.passed = true; // un derribo no cuenta además como adelantamiento
    r.knockT = 0;
    r.knockVx = batSide * KNOCK_SPEED;
    r.spin = batSide * 9;
    combo = comboTimer > 0 ? Math.min(combo + 1, COMBO_MAX) : 1;
    comboTimer = COMBO_WINDOW;
    addScore(KNOCK_POINTS * combo);
    addEvent();
    burst(r.x, r.y, 12);
  }

  // ── Fin de partida ──────────────────────────────────────────────────────────
  function endGame() {
    over = true;
    emit(); // onScore y onLives(0)
    if (!gameOverSent) {
      gameOverSent = true;
      callbacks.onGameOver(score);
    }
  }

  function hitBike() {
    burst(bikeX, BIKE_Y);
    lives = Math.max(0, lives - 1);
    invulnerable = INVULNERABLE_TIME;
    invulnerableClock = 0;
    if (lives === 0) endGame();
  }

  // ── Actualización ───────────────────────────────────────────────────────────
  function update(dt: number) {
    if (comboTimer > 0) {
      comboTimer = Math.max(0, comboTimer - dt);
      if (comboTimer === 0) combo = 1;
    }
    if (batTimer > 0) batTimer = Math.max(0, batTimer - dt);
    if (batCooldown > 0) batCooldown = Math.max(0, batCooldown - dt);
    if (oilTimer > 0) oilTimer = Math.max(0, oilTimer - dt);

    // Moto: movimiento lateral continuo, limitado a la carretera.
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const control = oilTimer > 0 ? OIL_CONTROL : 1;
    const minX = ROAD_X + BIKE_W / 2;
    const maxX = ROAD_X + ROAD_W - BIKE_W / 2;
    bikeX = Math.min(
      maxX,
      Math.max(minX, bikeX + dir * BIKE_SPEED * control * dt),
    );
    const onEdge = bikeX <= minX + 0.01 || bikeX >= maxX - 0.01;

    // Velocidad de scroll suavizada hacia el objetivo.
    const base = baseSpeed(level);
    const target =
      keys.up && !keys.down
        ? base * SPEED_UP
        : keys.down && !keys.up
          ? base * SPEED_DOWN
          : base;
    const dv = SPEED_ACCEL * dt;
    speed =
      speed < target
        ? Math.min(target, speed + dv)
        : Math.max(target, speed - dv);

    let scroll = speed * (onEdge ? EDGE_FACTOR : 1);

    // Un bloqueador justo delante frena el avance mientras no se esquive o derribe.
    for (const r of rivals) {
      if (r.kind !== "bloqueador" || r.knocked) continue;
      const gap = BIKE_Y - BIKE_H / 2 - (r.y + r.h / 2);
      if (
        gap >= 0 &&
        gap < BLOCK_BRAKE_DIST &&
        Math.abs(r.x - bikeX) < (r.w + BIKE_W) / 2
      ) {
        scroll = Math.min(scroll, r.vMul * base);
      }
    }

    roadOffset += scroll * dt;
    distAccum += scroll * dt;
    while (distAccum >= DIST_STEP) {
      distAccum -= DIST_STEP;
      addScore(1);
    }

    // Rivales.
    const bikeLane = laneOf(bikeX);
    for (const r of rivals) {
      r.y += (scroll - r.vMul * base) * dt;

      if (r.knocked) {
        r.knockT += dt;
        r.x += r.knockVx * dt;
        r.rot += r.spin * dt;
        continue;
      }

      // Convergencia lateral hacia el carril de destino.
      const tx = laneX(r.lane);
      const step = RIVAL_LANE_SPEED * dt;
      r.x += Math.abs(tx - r.x) <= step ? tx - r.x : Math.sign(tx - r.x) * step;

      // IA.
      r.laneTimer -= dt;
      if (r.kind === "corredor") {
        if (r.laneTimer <= 0) {
          const options = [r.lane - 1, r.lane + 1]
            .filter((l) => l >= 0 && l < LANES)
            .sort(() => Math.random() - 0.5);
          const free = options.find((l) =>
            laneFree(l, r.y, LANE_CHANGE_GAP, r),
          );
          if (free !== undefined) {
            r.lane = free;
            r.laneTimer = rand(3, 6);
          } else {
            r.laneTimer = 1;
          }
        }
      } else if (r.laneTimer <= 0 && r.lane !== bikeLane) {
        const aligned =
          r.kind === "acosador"
            ? Math.abs(r.y - BIKE_Y) <= 40
            : r.y < BIKE_Y && BIKE_Y - r.y < 420;
        if (aligned) {
          const next = r.lane + Math.sign(bikeLane - r.lane);
          if (laneFree(next, r.y, LANE_CHANGE_GAP, r)) {
            r.lane = next;
            r.laneTimer = 0.7;
          } else {
            r.laneTimer = 0.3;
          }
        }
      }

      // Adelantamiento: pasa de estar por delante a quedar por detrás de la moto.
      if (r.behind && r.y < BIKE_Y - PASS_MARGIN) r.behind = false;
      else if (!r.behind && r.y > BIKE_Y + PASS_MARGIN) {
        r.behind = true;
        if (!r.passed) {
          r.passed = true;
          addScore(PASS_POINTS);
          addEvent();
        }
      }
    }
    rivals = rivals.filter((r) =>
      r.knocked ? r.knockT < KNOCK_TIME : r.y < H + 140 && r.y > -160,
    );

    // Obstáculos: se mueven con la pista.
    for (const h of hazards) h.y += scroll * dt;
    hazards = hazards.filter((h) => h.y < H + 60);

    // Generación.
    rivalSpawnTimer -= dt;
    if (rivalSpawnTimer <= 0) {
      spawnRival();
      rivalSpawnTimer = rand(0.7, 1.5);
    }
    hazardSpawnTimer -= dt;
    if (hazardSpawnTimer <= 0) {
      spawnHazard();
      hazardSpawnTimer = rand(2, 4);
    }

    // Golpe de bate: derriba a los rivales dentro del alcance del lado elegido.
    if (batTimer > 0) {
      for (const r of rivals) {
        if (!r.knocked && inReach(r, batSide)) knockDown(r);
      }
    }

    // Aceite: siempre afecta, también con invulnerabilidad.
    for (const h of hazards) {
      if (
        h.kind === "oil" &&
        overlap(bikeX, BIKE_Y, BIKE_W, BIKE_H, h.x, h.y, h.w, h.h)
      ) {
        oilTimer = OIL_LINGER;
      }
    }

    // Colisiones con rivales y conos.
    if (invulnerable > 0) {
      invulnerable = Math.max(0, invulnerable - dt);
      invulnerableClock += dt;
    } else {
      let hit = false;
      for (const r of rivals) {
        if (r.knocked || r.spent) continue;
        if (overlap(bikeX, BIKE_Y, BIKE_W, BIKE_H, r.x, r.y, r.w, r.h)) {
          r.spent = true;
          hit = true;
          break;
        }
      }
      if (!hit) {
        const i = hazards.findIndex(
          (h) =>
            h.kind === "cone" &&
            overlap(bikeX, BIKE_Y, BIKE_W, BIKE_H, h.x, h.y, h.w, h.h),
        );
        if (i >= 0) {
          hazards.splice(i, 1);
          hit = true;
        }
      }
      if (hit) hitBike();
    }

    // Partículas.
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    particles = particles.filter((p) => p.life > 0);
  }

  // ── Dibujo ──────────────────────────────────────────────────────────────────
  function draw() {
    c.globalAlpha = 1;
    c.shadowBlur = 0;
    c.setLineDash([]);
    c.fillStyle = palette.bg;
    c.fillRect(0, 0, W, H);

    // Escenario lateral: postes que pasan con la pista.
    c.strokeStyle = palette.edge;
    c.lineWidth = 2;
    for (let y = (roadOffset % 60) - 60; y < H; y += 60) {
      c.strokeRect(36, y, 8, 18);
      c.strokeRect(W - 44, y, 8, 18);
    }

    // Carretera.
    c.fillStyle = palette.road;
    c.fillRect(ROAD_X, 0, ROAD_W, H);
    c.strokeStyle = palette.edge;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(ROAD_X, 0);
    c.lineTo(ROAD_X, H);
    c.moveTo(ROAD_X + ROAD_W, 0);
    c.lineTo(ROAD_X + ROAD_W, H);
    c.stroke();

    c.strokeStyle = palette.line;
    c.lineWidth = 2;
    c.setLineDash([26, 22]);
    c.lineDashOffset = -(roadOffset % 48);
    c.beginPath();
    for (let i = 1; i < LANES; i++) {
      c.moveTo(ROAD_X + LANE_W * i, 0);
      c.lineTo(ROAD_X + LANE_W * i, H);
    }
    c.stroke();
    c.setLineDash([]);
    c.lineDashOffset = 0;

    for (const h of hazards) drawHazard(h);
    for (const r of rivals) drawRival(r);
    if (!over) drawBike();
    drawParticles();
  }

  function glowOn(color: string, blur: number) {
    c.shadowColor = color;
    c.shadowBlur = blur * palette.glow;
  }

  /** Silueta de moto vista desde arriba, centrada en (0, 0) y apuntando hacia arriba. */
  function traceBike(kind: RivalKind | "player") {
    c.beginPath();
    if (kind === "acosador") {
      // Estrecha, con carenado en punta.
      c.moveTo(0, -23);
      c.lineTo(7, -8);
      c.lineTo(5, 22);
      c.lineTo(-5, 22);
      c.lineTo(-7, -8);
      c.closePath();
      c.moveTo(0, -8);
      c.lineTo(0, 16);
    } else if (kind === "bloqueador") {
      // Ancha, con maletas laterales.
      c.moveTo(-6, -14);
      c.lineTo(6, -14);
      c.lineTo(7, 22);
      c.lineTo(-7, 22);
      c.closePath();
      c.moveTo(-12, -16);
      c.lineTo(12, -16);
      c.rect(-17, 0, 9, 20);
      c.rect(8, 0, 9, 20);
      c.rect(-2.5, -23, 5, 8);
    } else {
      // Moto simple (corredor y jugador).
      c.moveTo(-5, -12);
      c.lineTo(5, -12);
      c.lineTo(6, 10);
      c.lineTo(-6, 10);
      c.closePath();
      c.moveTo(-11, -14);
      c.lineTo(11, -14);
      c.rect(-2.5, -22, 5, 9);
      c.rect(-2.5, 13, 5, 9);
    }
  }

  function drawRival(r: Rival) {
    const color = palette[r.kind];
    const fade = r.knocked ? Math.min(1, (KNOCK_TIME - r.knockT) / 0.5) : 1;
    c.save();
    c.globalAlpha = Math.max(0, fade);
    c.translate(r.x, r.y);
    c.rotate(r.rot);
    glowOn(color, 10);
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.lineJoin = "round";
    c.lineCap = "round";
    traceBike(r.kind);
    c.stroke();
    c.restore();
    c.shadowBlur = 0;
    c.globalAlpha = 1;
  }

  function drawBike() {
    // Parpadea mientras es invulnerable.
    if (invulnerable > 0 && Math.floor(invulnerableClock * 10) % 2 === 1)
      return;
    c.save();
    c.translate(bikeX, BIKE_Y);
    glowOn(palette.bike, 12);
    c.strokeStyle = palette.bike;
    c.fillStyle = palette.bike;
    c.lineWidth = 2;
    c.lineJoin = "round";
    c.lineCap = "round";
    traceBike("player");
    c.stroke();
    // Casco relleno: distingue la moto del jugador de un corredor.
    c.beginPath();
    c.arc(0, -2, 4, 0, Math.PI * 2);
    c.fill();

    // Bate visible durante el golpe: barrido de lado a lado dentro del alcance.
    if (batTimer > 0) {
      const k = 1 - batTimer / BAT_TIME;
      const a = -0.5 + k;
      c.scale(batSide, 1);
      glowOn(palette.bat, 10);
      c.strokeStyle = palette.bat;
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(BIKE_W / 2, 0);
      c.lineTo(BIKE_W / 2 + Math.cos(a) * BAT_REACH, Math.sin(a) * BAT_REACH);
      c.stroke();
    }
    c.restore();
    c.shadowBlur = 0;
  }

  function drawHazard(h: Hazard) {
    c.save();
    c.translate(h.x, h.y);
    c.lineWidth = 2;
    c.lineJoin = "round";
    if (h.kind === "cone") {
      glowOn(palette.cone, 8);
      c.strokeStyle = palette.cone;
      c.beginPath();
      c.moveTo(0, -10);
      c.lineTo(10, 10);
      c.lineTo(-10, 10);
      c.closePath();
      c.stroke();
      c.beginPath();
      c.moveTo(-5, 2);
      c.lineTo(5, 2);
      c.stroke();
    } else {
      glowOn(palette.oil, 8);
      c.strokeStyle = palette.oil;
      c.fillStyle = palette.oil;
      c.globalAlpha = 0.22;
      c.beginPath();
      c.ellipse(0, 0, h.w / 2, h.h / 2, 0, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
      c.stroke();
    }
    c.restore();
    c.shadowBlur = 0;
  }

  function drawParticles() {
    c.fillStyle = palette.spark;
    for (const p of particles) {
      c.globalAlpha = Math.max(0, p.life / p.max);
      c.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
    c.globalAlpha = 1;
  }

  // ── Bucle ───────────────────────────────────────────────────────────────────
  function frame(ts: number) {
    rafId = 0;
    if (!running) return;
    if (lastTime === null) lastTime = ts;
    const dt = Math.min((ts - lastTime) / 1000, MAX_DT);
    lastTime = ts;

    if (!paused && !over) update(dt);
    emit();
    draw();

    // Al terminar la partida se cancela el bucle; `restart()` programa uno nuevo.
    if (over) return;
    rafId = requestAnimationFrame(frame);
  }

  function scheduleLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(frame);
  }

  // ── Entrada ─────────────────────────────────────────────────────────────────
  function isFormTarget(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement | null)?.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  function onKeyDown(e: KeyboardEvent) {
    if (isFormTarget(e)) return;
    if (paused || over) {
      // En pausa o tras el fin, las flechas no deben desplazar la página. Espacio no se bloquea:
      // activa los botones enfocados (REANUDAR, el modal).
      if (e.code.startsWith("Arrow")) e.preventDefault();
      return;
    }

    if (GAME_KEYS.has(e.code)) e.preventDefault();

    switch (e.code) {
      case "ArrowLeft":
        keys.left = true;
        lastDir = -1;
        break;
      case "ArrowRight":
        keys.right = true;
        lastDir = 1;
        break;
      case "ArrowUp":
        keys.up = true;
        break;
      case "ArrowDown":
        keys.down = true;
        break;
      case "Space":
        if (!e.repeat) swingBat();
        break;
    }
  }

  function onKeyUp(e: KeyboardEvent) {
    if (e.code === "ArrowLeft") keys.left = false;
    else if (e.code === "ArrowRight") keys.right = false;
    else if (e.code === "ArrowUp") keys.up = false;
    else if (e.code === "ArrowDown") keys.down = false;
  }

  function onBlur() {
    keys.left = keys.right = keys.up = keys.down = false;
  }

  // ── API pública ─────────────────────────────────────────────────────────────
  return {
    start() {
      if (running) return;
      running = true;
      paused = false;
      resetState();
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      window.addEventListener("blur", onBlur);
      emit();
      scheduleLoop();
    },
    restart() {
      paused = false;
      resetState();
      emit();
      if (running) scheduleLoop();
    },
    setPaused(p: boolean) {
      paused = p;
      lastTime = null;
    },
    setSkin(skin: SkinId) {
      palette = getPalette(skin);
      draw(); // también en pausa o tras el fin de partida
    },
    stop() {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    },
  };
}
