/**
 * Motor de SALTO ORBITAL (spec game-jam/salto-orbital/01-anillos-concentricos).
 *
 * - Sin variables globales: todo el estado vive dentro de `createSaltoOrbitalEngine`.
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
const W = 800;
const H = 600;
const CENTER_X = 400;
const CENTER_Y = 300;
const MAX_DT = 0.05; // 50 ms

const RING_RADII = [80, 135, 190, 245];
/** Sentido de giro de cada anillo respecto a la sonda (que es +1). */
const RING_DIR = [-1, 1, -1, 1];
const RING_BASE_SPEED = [0.5, 0.4, 0.55, 0.35];
const RING_MULT = [4, 3, 2, 1];

const SHIP_BASE_SPEED = 1.6;
const SHIP_SPEED_STEP = 0.08;
const SHIP_MAX_SPEED = 2.6;
const ROCK_SPEED_STEP = 0.07;
const ROCK_MAX_SPEED = 1.4;
const ROCK_MAX = 12;
const ROCKS_PER_RING = 3;

const JUMP_TIME = 0.18;
const SHIP_R = 8;
const ROCK_R = 11;
const HIT_FACTOR = 0.85;

const START_LIVES = 3;
const START_RING = 2; // anillo 3 contando desde dentro (índice 0-based)
const START_ANGLE = -Math.PI / 2; // arriba
const INVULNERABLE_TIME = 2;
const ROCK_WARNING_TIME = 1;

const SHARD_POINTS = 100;
const SHARDS_PER_LEVEL = 6;
const SHARD_PICK_DIST = 18;
const EDGE_ARC = 45;
const EDGE_REARM_ARC = 120;
const EDGE_POINTS = 50;
const SURVIVAL_POINTS = 10;
const MAX_SCORE = 9_999_999; // tope de submit_score

const SPAWN_MIN_SHIP_GAP = 1.2; // rad
const SPAWN_MIN_ROCK_GAP = 0.8; // rad
const SHARD_MIN_AHEAD = Math.PI / 2;
const SHARD_MAX_AHEAD = (3 * Math.PI) / 2;

const TAU = Math.PI * 2;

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
  ring: string;
  star: string;
  ship: string;
  rock: string;
  rockFill: string;
  shard: string;
  flash: string;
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

/** Paleta por skin (SPEC 10). `neon` lee los tokens del vault con respaldo hexadecimal. */
function getPalette(skin: SkinId): Palette {
  if (skin === "retro") {
    return {
      bg: "#0a0f0a",
      ring: "rgba(242, 242, 242, 0.22)",
      star: "#ffb000",
      ship: "#33ff33",
      rock: "#ff4d4d",
      rockFill: "rgba(255, 77, 77, 0.18)",
      shard: "#4dc3ff",
      flash: "#f2f2f2",
      glow: 0,
    };
  }
  if (skin === "clasico") {
    return {
      bg: "#060606",
      ring: "rgba(255, 255, 255, 0.20)",
      star: "#dcdcdc",
      ship: "#ffffff",
      rock: "#9e9e9e",
      rockFill: "rgba(158, 158, 158, 0.16)",
      shard: "#e0e0e0",
      flash: "#bdbdbd",
      glow: 0,
    };
  }
  const styles = getComputedStyle(document.documentElement);
  return {
    bg: "#05050f",
    ring: "rgba(230, 233, 255, 0.22)",
    star: readToken(styles, "--yellow", "#f5ff00"),
    ship: readToken(styles, "--cyan", "#00f5ff"),
    rock: readToken(styles, "--magenta", "#ff006e"),
    rockFill: "rgba(255, 0, 110, 0.18)",
    shard: readToken(styles, "--yellow", "#f5ff00"),
    flash: readToken(styles, "--green", "#00ff88"),
    glow: 1,
  };
}

// ── Utilidades ────────────────────────────────────────────────────────────────
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const mod = (a: number) => ((a % TAU) + TAU) % TAU;
/** Distancia angular mínima (0..π) entre dos ángulos. */
const angDist = (a: number, b: number) => {
  const d = mod(a - b);
  return d > Math.PI ? TAU - d : d;
};

const shipSpeed = (level: number) =>
  Math.min(SHIP_BASE_SPEED + SHIP_SPEED_STEP * (level - 1), SHIP_MAX_SPEED);

/** Velocidad angular con signo (rad/s) de los asteroides de un anillo. */
const ringVelocity = (ring: number, level: number) =>
  RING_DIR[ring] *
  Math.min(
    RING_BASE_SPEED[ring] + ROCK_SPEED_STEP * (level - 1),
    ROCK_MAX_SPEED,
  );

const rockTarget = (level: number) => Math.min(4 + level, ROCK_MAX);

// ── Entidades ─────────────────────────────────────────────────────────────────
interface Jump {
  from: number;
  to: number;
  /** Segundos transcurridos del salto. */
  t: number;
}

interface Rock {
  ring: number;
  angle: number;
  /** Segundos de parpadeo restantes; mientras sea > 0 no es sólido. */
  warn: number;
  /** Si puede volver a dar la bonificación de salto al límite. */
  armed: boolean;
  /** Vértices del polígono irregular (radio y ángulo local). */
  shape: { r: number; a: number }[];
  rot: number;
  spin: number;
}

interface Shard {
  ring: number;
  angle: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
}

interface Flash {
  x: number;
  y: number;
  life: number;
}

const FLASH_TIME = 0.4;

function makeShape(): Rock["shape"] {
  const n = 7 + Math.floor(Math.random() * 3);
  const shape: Rock["shape"] = [];
  for (let i = 0; i < n; i++) {
    shape.push({
      a: (i / n) * TAU + rand(-0.2, 0.2),
      r: ROCK_R * rand(0.75, 1.15),
    });
  }
  return shape;
}

export function createSaltoOrbitalEngine(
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
  let shardsCollected = 0;
  let survivalTime = 0;

  let shipAngle = START_ANGLE;
  let shipRing = START_RING;
  let jump: Jump | null = null;
  /** Dirección (+1 afuera, −1 adentro) de una pulsación hecha en pleno salto. */
  let queuedJump: 1 | -1 | null = null;
  let invulnerable = 0;
  let invulnerableClock = 0;

  let rocks: Rock[] = [];
  let shard: Shard = { ring: 0, angle: 0 };
  let particles: Particle[] = [];
  let flashes: Flash[] = [];
  let pulse = 0;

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

  function resetState() {
    over = false;
    gameOverSent = false;
    score = 0;
    lives = START_LIVES;
    level = 1;
    shardsCollected = 0;
    survivalTime = 0;
    shipAngle = START_ANGLE;
    shipRing = START_RING;
    jump = null;
    queuedJump = null;
    invulnerable = 0;
    invulnerableClock = 0;
    rocks = [];
    particles = [];
    flashes = [];
    lastTime = null;
    sentScore = null;
    sentLives = null;
    sentLevel = null;
    fillRocks();
    spawnShard();
  }

  // ── Posiciones ──────────────────────────────────────────────────────────────
  /** Radio actual de la sonda (interpolado linealmente durante el salto). */
  function shipRadius(): number {
    if (!jump) return RING_RADII[shipRing];
    const k = Math.min(jump.t / JUMP_TIME, 1);
    return (
      RING_RADII[jump.from] + (RING_RADII[jump.to] - RING_RADII[jump.from]) * k
    );
  }

  function shipPos() {
    const r = shipRadius();
    return {
      x: CENTER_X + Math.cos(shipAngle) * r,
      y: CENTER_Y + Math.sin(shipAngle) * r,
    };
  }

  const polar = (ring: number, angle: number) => ({
    x: CENTER_X + Math.cos(angle) * RING_RADII[ring],
    y: CENTER_Y + Math.sin(angle) * RING_RADII[ring],
  });

  /** Anillo en el que está (o hacia el que va) la sonda, para elegir esquirlas. */
  const currentRing = () => (jump ? jump.to : shipRing);

  // ── Asteroides ──────────────────────────────────────────────────────────────
  /** Da de alta un asteroide en el anillo con menos asteroides (empate: el más interior). */
  function spawnRock(): boolean {
    const counts = RING_RADII.map(
      (_, ring) => rocks.filter((r) => r.ring === ring).length,
    );
    let ring = -1;
    for (let i = 0; i < counts.length; i++) {
      if (counts[i] >= ROCKS_PER_RING) continue;
      if (ring === -1 || counts[i] < counts[ring]) ring = i;
    }
    if (ring === -1) return false;

    for (let attempt = 0; attempt < 40; attempt++) {
      const angle = rand(0, TAU);
      if (angDist(angle, shipAngle) < SPAWN_MIN_SHIP_GAP) continue;
      const clash = rocks.some(
        (r) => r.ring === ring && angDist(angle, r.angle) < SPAWN_MIN_ROCK_GAP,
      );
      if (clash) continue;
      rocks.push({
        ring,
        angle,
        warn: ROCK_WARNING_TIME,
        armed: true,
        shape: makeShape(),
        rot: rand(0, TAU),
        spin: rand(-1.5, 1.5),
      });
      return true;
    }
    return false;
  }

  function fillRocks() {
    const target = rockTarget(level);
    while (rocks.length < target) {
      if (!spawnRock()) break;
    }
  }

  // ── Esquirla ────────────────────────────────────────────────────────────────
  /** Una sola esquirla, fija, en un anillo distinto al de la sonda y por delante. */
  function spawnShard() {
    const here = currentRing();
    const options = RING_RADII.map((_, i) => i).filter((i) => i !== here);
    shard = {
      ring: options[Math.floor(Math.random() * options.length)],
      angle: mod(shipAngle + rand(SHARD_MIN_AHEAD, SHARD_MAX_AHEAD)),
    };
  }

  // ── Efectos ─────────────────────────────────────────────────────────────────
  function burst(x: number, y: number) {
    for (let i = 0; i < 16; i++) {
      const a = rand(0, TAU);
      const s = rand(40, 200);
      const life = rand(0.4, 0.9);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life,
        max: life,
        color: i % 2 === 0 ? palette.ship : palette.rock,
      });
    }
  }

  // ── Salto ───────────────────────────────────────────────────────────────────
  /** Bonificación por saltar con un asteroide sólido del anillo de origen justo por delante. */
  function checkEdgeJump() {
    const radius = RING_RADII[shipRing];
    for (const rock of rocks) {
      if (rock.ring !== shipRing || rock.warn > 0 || !rock.armed) continue;
      const ahead = mod(rock.angle - shipAngle);
      if (ahead * radius <= EDGE_ARC) {
        rock.armed = false;
        addScore(EDGE_POINTS * level);
        const p = shipPos();
        flashes.push({ x: p.x, y: p.y, life: FLASH_TIME });
      }
    }
  }

  /** Inicia un salto de un anillo; no hace nada en los anillos extremos. */
  function startJump(dir: 1 | -1) {
    const to = shipRing + dir;
    if (to < 0 || to >= RING_RADII.length) return;
    checkEdgeJump();
    jump = { from: shipRing, to, t: 0 };
  }

  function requestJump(dir: 1 | -1) {
    if (jump) {
      queuedJump = dir; // como máximo una pulsación guardada
      return;
    }
    startJump(dir);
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

  function hitShip() {
    const p = shipPos();
    burst(p.x, p.y);
    lives = Math.max(0, lives - 1);
    invulnerable = INVULNERABLE_TIME;
    invulnerableClock = 0;
    if (lives === 0) endGame();
  }

  // ── Actualización ───────────────────────────────────────────────────────────
  function update(dt: number) {
    pulse += dt;

    // La sonda gira en sentido horario (en canvas, ángulo creciente).
    shipAngle += shipSpeed(level) * dt;

    if (jump) {
      jump.t += dt;
      if (jump.t >= JUMP_TIME) {
        shipRing = jump.to;
        jump = null;
        if (queuedJump !== null) {
          const dir = queuedJump;
          queuedJump = null;
          startJump(dir);
        }
      }
    }

    // Asteroides: giran por anillo, parpadean al nacer y rearman la bonificación al alejarse.
    for (const rock of rocks) {
      rock.angle = mod(rock.angle + ringVelocity(rock.ring, level) * dt);
      rock.rot += rock.spin * dt;
      if (rock.warn > 0) rock.warn = Math.max(0, rock.warn - dt);
      if (
        !rock.armed &&
        angDist(rock.angle, shipAngle) * RING_RADII[rock.ring] > EDGE_REARM_ARC
      ) {
        rock.armed = true;
      }
    }
    fillRocks();

    // Esquirla.
    const p = shipPos();
    const sp = polar(shard.ring, shard.angle);
    if (Math.hypot(p.x - sp.x, p.y - sp.y) < SHARD_PICK_DIST) {
      addScore(SHARD_POINTS * RING_MULT[shard.ring]);
      shardsCollected++;
      level = Math.floor(shardsCollected / SHARDS_PER_LEVEL) + 1;
      spawnShard();
    }

    // Colisión con asteroides sólidos.
    if (invulnerable > 0) {
      invulnerable = Math.max(0, invulnerable - dt);
      invulnerableClock += dt;
    } else {
      const limit = (ROCK_R + SHIP_R) * HIT_FACTOR;
      for (const rock of rocks) {
        if (rock.warn > 0) continue;
        const rp = polar(rock.ring, rock.angle);
        if (Math.hypot(p.x - rp.x, p.y - rp.y) < limit) {
          hitShip();
          break;
        }
      }
    }
    if (over) return;

    // Supervivencia: +10 por cada segundo completo de juego activo.
    survivalTime += dt;
    while (survivalTime >= 1) {
      survivalTime -= 1;
      addScore(SURVIVAL_POINTS);
    }

    // Partículas y destellos.
    for (const part of particles) {
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      part.life -= dt;
    }
    particles = particles.filter((part) => part.life > 0);
    for (const f of flashes) f.life -= dt;
    flashes = flashes.filter((f) => f.life > 0);
  }

  // ── Dibujo ──────────────────────────────────────────────────────────────────
  function draw() {
    c.globalAlpha = 1;
    c.shadowBlur = 0;
    c.fillStyle = palette.bg;
    c.fillRect(0, 0, W, H);

    // Anillos en trazo tenue.
    c.lineWidth = 1.5;
    c.strokeStyle = palette.ring;
    for (const r of RING_RADII) {
      c.beginPath();
      c.arc(CENTER_X, CENTER_Y, r, 0, TAU);
      c.stroke();
    }

    // Estrella central con brillo.
    c.shadowColor = palette.star;
    c.shadowBlur = 24 * palette.glow;
    c.fillStyle = palette.star;
    c.beginPath();
    c.arc(CENTER_X, CENTER_Y, 14, 0, TAU);
    c.fill();
    c.shadowBlur = 0;

    drawShard();
    for (const rock of rocks) drawRock(rock);
    drawParticles();
    drawFlashes();
    if (!over) drawShip();
  }

  function drawShard() {
    const p = polar(shard.ring, shard.angle);
    const s = 8 + Math.sin(pulse * 6) * 1.5;
    c.shadowColor = palette.shard;
    c.shadowBlur = 12 * palette.glow;
    c.strokeStyle = palette.shard;
    c.lineWidth = 2;
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(p.x, p.y - s);
    c.lineTo(p.x + s * 0.7, p.y);
    c.lineTo(p.x, p.y + s);
    c.lineTo(p.x - s * 0.7, p.y);
    c.closePath();
    c.stroke();
    c.shadowBlur = 0;
  }

  function drawRock(rock: Rock) {
    const p = polar(rock.ring, rock.angle);
    const solid = rock.warn <= 0;
    // Mientras parpadea solo se ve el contorno, a destellos.
    c.globalAlpha = solid
      ? 1
      : Math.floor(rock.warn * 8) % 2 === 0
        ? 0.9
        : 0.25;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(rock.rot);
    c.beginPath();
    rock.shape.forEach((v, i) => {
      const x = Math.cos(v.a) * v.r;
      const y = Math.sin(v.a) * v.r;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
    c.closePath();
    c.shadowColor = palette.rock;
    c.shadowBlur = (solid ? 10 : 4) * palette.glow;
    c.strokeStyle = palette.rock;
    c.lineWidth = 2;
    c.lineJoin = "round";
    if (solid) {
      c.fillStyle = palette.rockFill;
      c.fill();
    } else {
      c.setLineDash([4, 3]);
    }
    c.stroke();
    c.setLineDash([]);
    c.restore();
    c.shadowBlur = 0;
    c.globalAlpha = 1;
  }

  function drawShip() {
    // Parpadea mientras es invulnerable.
    if (invulnerable > 0 && Math.floor(invulnerableClock * 10) % 2 === 1)
      return;
    const p = shipPos();
    c.save();
    c.translate(p.x, p.y);
    // Rumbo tangente al giro horario.
    c.rotate(shipAngle + Math.PI / 2);
    c.shadowColor = palette.ship;
    c.shadowBlur = 10 * palette.glow;
    c.strokeStyle = palette.ship;
    c.lineWidth = 2;
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(SHIP_R + 2, 0);
    c.lineTo(-SHIP_R + 1, -SHIP_R + 1);
    c.lineTo(-SHIP_R + 4, 0);
    c.lineTo(-SHIP_R + 1, SHIP_R - 1);
    c.closePath();
    c.stroke();
    c.restore();
    c.shadowBlur = 0;
  }

  function drawParticles() {
    for (const part of particles) {
      c.globalAlpha = Math.max(0, part.life / part.max);
      c.fillStyle = part.color;
      c.fillRect(part.x - 1.5, part.y - 1.5, 3, 3);
    }
    c.globalAlpha = 1;
  }

  function drawFlashes() {
    for (const f of flashes) {
      const k = 1 - f.life / FLASH_TIME;
      c.globalAlpha = 1 - k;
      c.shadowColor = palette.flash;
      c.shadowBlur = 12 * palette.glow;
      c.strokeStyle = palette.flash;
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(f.x, f.y, 10 + k * 26, 0, TAU);
      c.stroke();
    }
    c.shadowBlur = 0;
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
  function onKeyDown(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (paused || over) {
      // En pausa o tras el fin, las flechas no deben desplazar la página. Espacio no se bloquea:
      // activa los botones enfocados (REANUDAR, el modal).
      if (e.code.startsWith("Arrow")) e.preventDefault();
      return;
    }

    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;

    if (e.code === "ArrowUp")
      requestJump(1); // hacia la órbita exterior
    else if (e.code === "ArrowDown") requestJump(-1); // hacia la órbita interior
  }

  // ── API pública ─────────────────────────────────────────────────────────────
  return {
    start() {
      if (running) return;
      running = true;
      paused = false;
      resetState();
      window.addEventListener("keydown", onKeyDown);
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
      if (p) queuedJump = null; // una pulsación guardada no sobrevive a la pausa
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
    },
  };
}
