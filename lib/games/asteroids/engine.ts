/**
 * Motor de Asteroids (port a TypeScript de references/started-games/02-asteroids/game.js).
 *
 * - Sin variables globales: todo el estado vive dentro de `createAsteroidsEngine`.
 * - Solo debe ejecutarse en el navegador (usa canvas, window y requestAnimationFrame).
 * - No dibuja HUD ni "GAME OVER": el puntaje, las vidas y el nivel se notifican por callbacks
 *   y los muestra React.
 */

import { DEFAULT_SKIN, type SkinId } from "@/lib/games/types";

export interface AsteroidsCallbacks {
  onScore(score: number): void;
  onLives(lives: number): void;
  onLevel(level: number): void;
  /** Se llama una sola vez por partida. */
  onGameOver(finalScore: number): void;
}

export interface AsteroidsEngine {
  /** Inicia la partida y el bucle. */
  start(): void;
  /** Reinicia el estado (0 puntos, 3 vidas, nivel 1). */
  restart(): void;
  setPaused(paused: boolean): void;
  /** Cancela requestAnimationFrame y quita los listeners. */
  stop(): void;
  /** Cambia la skin en caliente sin reiniciar la partida (SPEC 09). */
  setSkin(skin: SkinId): void;
}

// ── Constantes ────────────────────────────────────────────────────────────────
const W = 800;
const H = 600;

const POWERUP_DROP_CHANCE = 0.15;
const POWERUP_DURATION = 5;
const POWERUP_TTL = 12;
const TRIPLE_SPREAD = 0.18;

const RADII = [0, 16, 30, 50]; // por tamaño 1, 2, 3
const SPEEDS = [0, 85, 55, 32]; // velocidad base por tamaño
const POINTS = [0, 100, 50, 20]; // puntos por tamaño

const MAX_DT = 0.05; // 50 ms
const START_LIVES = 3;
const RESPAWN_DELAY = 2;
const SHIP_COLLISION_FACTOR = 0.82;

const GAME_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Space",
]);

// ── Paletas por skin (SPEC 09) ────────────────────────────────────────────────
interface Palette {
  bg: string;
  ship: string;
  bullet: string;
  /** Color por tamaño de asteroide (índices 1 pequeño, 2 mediano, 3 grande). */
  asteroid: string[];
  powerUp: string;
  particle: string;
  flame: string;
  /** Base del shadowBlur (nave y power-up usan glow + 2; el texto del power-up, glow - 2). */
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
      ship: "#33ff33",
      bullet: "#f2f2f2",
      asteroid: ["#4dc3ff", "#ff4d4d", "#ffb000", "#4dc3ff"],
      powerUp: "#c77dff",
      particle: "#ffb000",
      flame: "#ff9a1f",
      glow: 0,
    };
  }
  if (skin === "clasico") {
    return {
      bg: "#060606",
      ship: "#ffffff",
      bullet: "#ffffff",
      asteroid: ["#858585", "#bdbdbd", "#9e9e9e", "#858585"],
      powerUp: "#e0e0e0",
      particle: "#bdbdbd",
      flame: "#dcdcdc",
      glow: 0,
    };
  }
  const styles = getComputedStyle(document.documentElement);
  const cyan = readToken(styles, "--cyan", "#00f5ff");
  const magenta = readToken(styles, "--magenta", "#ff006e");
  const yellow = readToken(styles, "--yellow", "#f5ff00");
  const green = readToken(styles, "--green", "#00ff88");
  return {
    bg: "#05050f",
    ship: cyan,
    bullet: yellow,
    asteroid: [magenta, green, yellow, magenta],
    powerUp: cyan,
    particle: yellow,
    flame: yellow,
    glow: 8,
  };
}

// ── Utilidades ────────────────────────────────────────────────────────────────
const wrap = (v: number, max: number) => ((v % max) + max) % max;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));

type Ctx = CanvasRenderingContext2D;

function glow(ctx: Ctx, color: string, blur: number) {
  ctx.shadowColor = color;
  ctx.shadowBlur = Math.max(0, blur);
}

// ── Entidades ─────────────────────────────────────────────────────────────────
class Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttl = 1.1;
  radius = 2;
  dead = false;

  constructor(x: number, y: number, angle: number) {
    const SPEED = 520;
    this.x = x;
    this.y = y;
    this.vx = Math.cos(angle) * SPEED;
    this.vy = Math.sin(angle) * SPEED;
  }

  update(dt: number) {
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw(ctx: Ctx, pal: Palette) {
    ctx.save();
    ctx.fillStyle = pal.bullet;
    glow(ctx, pal.bullet, pal.glow);
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

class Asteroid {
  x: number;
  y: number;
  size: number;
  radius: number;
  dead = false;
  vx: number;
  vy: number;
  rotSpeed: number;
  rot: number;
  verts: Array<[number, number]> = [];

  constructor(x: number, y: number, size = 3) {
    this.x = x;
    this.y = y;
    this.size = size;
    this.radius = RADII[size];

    const angle = rand(0, Math.PI * 2);
    const speed = SPEEDS[size] + rand(-15, 15);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.rotSpeed = rand(-1.2, 1.2);
    this.rot = rand(0, Math.PI * 2);

    // Polígono irregular
    const n = randInt(8, 13);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = this.radius * rand(0.6, 1.0);
      this.verts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  }

  update(dt: number) {
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
    this.rot += this.rotSpeed * dt;
  }

  split(): Asteroid[] {
    if (this.size <= 1) return [];
    return [
      new Asteroid(this.x, this.y, this.size - 1),
      new Asteroid(this.x, this.y, this.size - 1),
    ];
  }

  draw(ctx: Ctx, pal: Palette) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    const color = pal.asteroid[this.size];
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    glow(ctx, color, pal.glow);
    ctx.beginPath();
    ctx.moveTo(this.verts[0][0], this.verts[0][1]);
    for (let i = 1; i < this.verts.length; i++)
      ctx.lineTo(this.verts[i][0], this.verts[i][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}

class PowerUp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius = 12;
  ttl = POWERUP_TTL;
  dead = false;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    const angle = rand(0, Math.PI * 2);
    const speed = rand(20, 40);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
  }

  update(dt: number) {
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  /** `clock` es el reloj del juego (segundos): se congela en pausa. */
  draw(ctx: Ctx, pal: Palette, clock: number) {
    if (this.ttl < 2 && Math.floor(this.ttl * 8) % 2 === 0) return;
    const pulse = 0.85 + Math.sin((clock * 1000) / 150) * 0.15;
    ctx.save();
    glow(ctx, pal.powerUp, pal.glow + 2);
    ctx.translate(this.x, this.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = pal.powerUp;
    ctx.lineWidth = 2;
    const r = this.radius * pulse;
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = pal.powerUp;
    glow(ctx, pal.powerUp, pal.glow - 2);
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("3x", this.x, this.y);
    ctx.restore();
  }
}

class Ship {
  x = W / 2;
  y = H / 2;
  angle = -Math.PI / 2;
  vx = 0;
  vy = 0;
  radius = 12;
  thrusting = false;
  /** Longitud de la llama (0 = sin llama este frame); se decide en update para no parpadear en pausa. */
  flame = 0;
  invincible = 3;
  shootCooldown = 0;
  dead = false;
  tripleShot = 0;

  constructor() {
    this.reset();
  }

  reset() {
    this.x = W / 2;
    this.y = H / 2;
    this.angle = -Math.PI / 2;
    this.vx = 0;
    this.vy = 0;
    this.radius = 12;
    this.thrusting = false;
    this.flame = 0;
    this.invincible = 3;
    this.shootCooldown = 0;
    this.dead = false;
  }

  update(dt: number, keys: Record<string, boolean>) {
    if (this.dead) return;
    if (this.invincible > 0) this.invincible -= dt;
    if (this.shootCooldown > 0) this.shootCooldown -= dt;
    if (this.tripleShot > 0) this.tripleShot -= dt;

    const ROT = 3.5; // rad/s
    const THRUST = 260; // px/s²
    const DRAG = 0.987;

    if (keys["ArrowLeft"]) this.angle -= ROT * dt;
    if (keys["ArrowRight"]) this.angle += ROT * dt;

    this.thrusting = !!keys["ArrowUp"];
    if (this.thrusting) {
      this.vx += Math.cos(this.angle) * THRUST * dt;
      this.vy += Math.sin(this.angle) * THRUST * dt;
    }
    this.flame = this.thrusting && Math.random() > 0.35 ? rand(6, 14) : 0;

    this.vx *= DRAG;
    this.vy *= DRAG;
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
  }

  tryShoot(): Bullet[] {
    if (this.shootCooldown > 0 || this.dead) return [];
    this.shootCooldown = 0.2;
    const NOSE = 21;
    const ox = this.x + Math.cos(this.angle) * NOSE;
    const oy = this.y + Math.sin(this.angle) * NOSE;
    if (this.tripleShot > 0) {
      return [
        new Bullet(ox, oy, this.angle - TRIPLE_SPREAD),
        new Bullet(ox, oy, this.angle),
        new Bullet(ox, oy, this.angle + TRIPLE_SPREAD),
      ];
    }
    return [new Bullet(ox, oy, this.angle)];
  }

  draw(ctx: Ctx, pal: Palette) {
    if (this.dead) return;
    // Parpadeo durante la invencibilidad de reaparición
    if (this.invincible > 0 && Math.floor(this.invincible * 8) % 2 === 0)
      return;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    ctx.strokeStyle = pal.ship;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    glow(ctx, pal.ship, pal.glow + 2);

    // Silueta clásica: triángulo con muesca trasera
    ctx.beginPath();
    ctx.moveTo(20, 0); // nariz
    ctx.lineTo(-12, -9); // ala izquierda
    ctx.lineTo(-7, 0); // muesca trasera
    ctx.lineTo(-12, 9); // ala derecha
    ctx.closePath();
    ctx.stroke();

    // Llama del propulsor
    if (this.flame > 0) {
      ctx.strokeStyle = pal.flame;
      glow(ctx, pal.flame, pal.glow);
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.lineTo(-8 - this.flame, 0);
      ctx.lineTo(-8, 4);
      ctx.stroke();
    }

    ctx.restore();
  }
}

class Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  ttl: number;
  dead = false;
  color?: string;

  constructor(x: number, y: number, color?: string) {
    this.x = x;
    this.y = y;
    this.color = color;
    const angle = rand(0, Math.PI * 2);
    const speed = rand(30, 130);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.life = rand(0.4, 1.1);
    this.ttl = this.life;
  }

  update(dt: number) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw(ctx: Ctx, pal: Palette) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.ttl / this.life);
    ctx.strokeStyle = this.color ?? pal.particle;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(this.x - this.vx * 0.05, this.y - this.vy * 0.05);
    ctx.stroke();
    ctx.restore();
  }
}

// ── Motor ─────────────────────────────────────────────────────────────────────
type GameState = "playing" | "dead" | "gameover";

export function createAsteroidsEngine(
  canvas: HTMLCanvasElement,
  callbacks: AsteroidsCallbacks,
  options: { skin?: SkinId } = {},
): AsteroidsEngine {
  const ctx = canvas.getContext("2d");
  if (!ctx)
    throw new Error("Asteroids: no se pudo obtener el contexto 2D del canvas.");

  let pal = getPalette(options.skin ?? DEFAULT_SKIN);

  // Entrada
  const keys: Record<string, boolean> = {};
  const justPressed: Record<string, boolean> = {};

  // Estado del juego
  let ship = new Ship();
  let bullets: Bullet[] = [];
  let asteroids: Asteroid[] = [];
  let particles: Particle[] = [];
  let powerUps: PowerUp[] = [];
  let score = 0;
  let lives = START_LIVES;
  let level = 1;
  let state: GameState = "playing";
  let deadTimer = 0;
  let powerUpSpawned = false;
  let killsSinceSpawn = 0;
  let clock = 0; // reloj de juego (s), no avanza en pausa

  // Ciclo de vida
  let running = false;
  let paused = false;
  let rafId = 0;
  let lastTime: number | null = null;

  // Últimos valores notificados (los callbacks solo se llaman si cambian)
  let reportedScore = -1;
  let reportedLives = -1;
  let reportedLevel = -1;
  let gameOverNotified = false;

  function sync() {
    if (score !== reportedScore) {
      reportedScore = score;
      callbacks.onScore(score);
    }
    if (lives !== reportedLives) {
      reportedLives = lives;
      callbacks.onLives(lives);
    }
    if (level !== reportedLevel) {
      reportedLevel = level;
      callbacks.onLevel(level);
    }
  }

  function clearInput() {
    for (const k of Object.keys(keys)) keys[k] = false;
    for (const k of Object.keys(justPressed)) justPressed[k] = false;
  }

  function pressed(code: string): boolean {
    const val = justPressed[code];
    justPressed[code] = false;
    return !!val;
  }

  function spawnAsteroids(count: number) {
    const SAFE_DIST = 130;
    for (let i = 0; i < count; i++) {
      let x: number;
      let y: number;
      do {
        x = rand(0, W);
        y = rand(0, H);
      } while (Math.hypot(x - W / 2, y - H / 2) < SAFE_DIST);
      asteroids.push(new Asteroid(x, y, 3));
    }
  }

  function initGame() {
    ship = new Ship();
    bullets = [];
    asteroids = [];
    particles = [];
    powerUps = [];
    powerUpSpawned = false;
    killsSinceSpawn = 0;
    score = 0;
    lives = START_LIVES;
    level = 1;
    state = "playing";
    deadTimer = 0;
    gameOverNotified = false;
    clearInput();
    spawnAsteroids(4);
  }

  function nextLevel() {
    level++;
    bullets = [];
    particles = [];
    powerUps = [];
    powerUpSpawned = false;
    killsSinceSpawn = 0;
    ship.reset();
    spawnAsteroids(3 + level);
  }

  function explode(x: number, y: number, count = 8, color?: string) {
    for (let i = 0; i < count; i++) particles.push(new Particle(x, y, color));
  }

  function killShip() {
    explode(ship.x, ship.y, 14);
    ship.dead = true;
    lives--;
    if (lives <= 0) {
      state = "gameover";
    } else {
      state = "dead";
      deadTimer = RESPAWN_DELAY;
    }
  }

  // ── Update ──────────────────────────────────────────────────────────────────
  function update(dt: number) {
    if (state === "gameover") {
      particles.forEach((p) => p.update(dt));
      particles = particles.filter((p) => !p.dead);
      return;
    }

    if (state === "dead") {
      deadTimer -= dt;
      particles.forEach((p) => p.update(dt));
      particles = particles.filter((p) => !p.dead);
      asteroids.forEach((a) => a.update(dt));
      if (deadTimer <= 0) {
        state = "playing";
        ship.reset();
      }
      return;
    }

    // Disparar
    if (pressed("Space")) {
      bullets.push(...ship.tryShoot());
    }

    ship.update(dt, keys);
    bullets.forEach((b) => b.update(dt));
    asteroids.forEach((a) => a.update(dt));
    particles.forEach((p) => p.update(dt));
    powerUps.forEach((p) => p.update(dt));

    bullets = bullets.filter((b) => !b.dead);
    particles = particles.filter((p) => !p.dead);
    powerUps = powerUps.filter((p) => !p.dead);

    for (const p of powerUps) {
      if (!p.dead && dist(ship, p) < ship.radius + p.radius) {
        p.dead = true;
        ship.tripleShot = POWERUP_DURATION;
      }
    }

    // Bala vs asteroide
    const newAsteroids: Asteroid[] = [];
    for (const b of bullets) {
      for (const a of asteroids) {
        if (!a.dead && !b.dead && dist(b, a) < a.radius) {
          b.dead = true;
          a.dead = true;
          score += POINTS[a.size];
          explode(a.x, a.y, a.size * 5, pal.asteroid[a.size]);
          newAsteroids.push(...a.split());
          if (!powerUpSpawned) {
            killsSinceSpawn++;
            const guaranteed = killsSinceSpawn >= 5;
            if (guaranteed || Math.random() < POWERUP_DROP_CHANCE) {
              powerUps.push(new PowerUp(a.x, a.y));
              powerUpSpawned = true;
            }
          }
        }
      }
    }
    asteroids = asteroids.filter((a) => !a.dead).concat(newAsteroids);
    bullets = bullets.filter((b) => !b.dead);

    // Nave vs asteroide
    if (ship.invincible <= 0) {
      for (const a of asteroids) {
        if (dist(ship, a) < ship.radius + a.radius * SHIP_COLLISION_FACTOR) {
          killShip();
          break;
        }
      }
    }

    // Nivel completado
    if (state === "playing" && asteroids.length === 0) nextLevel();
  }

  // ── Draw (sin HUD ni overlays: los muestra React) ───────────────────────────
  function draw() {
    const c = ctx as Ctx;
    c.fillStyle = pal.bg;
    c.fillRect(0, 0, W, H);

    particles.forEach((p) => p.draw(c, pal));
    asteroids.forEach((a) => a.draw(c, pal));
    powerUps.forEach((p) => p.draw(c, pal, clock));
    bullets.forEach((b) => b.draw(c, pal));
    ship.draw(c, pal);
  }

  // ── Bucle ───────────────────────────────────────────────────────────────────
  function loop(ts: number) {
    if (!running) return;
    const dt = lastTime === null ? 0 : Math.min((ts - lastTime) / 1000, MAX_DT);
    lastTime = ts;

    if (!paused) {
      clock += dt;
      update(dt);
      sync();
      if (state === "gameover" && !gameOverNotified) {
        gameOverNotified = true;
        callbacks.onGameOver(score);
      }
    }
    draw();
    rafId = requestAnimationFrame(loop);
  }

  // ── Teclado ─────────────────────────────────────────────────────────────────
  function isActive() {
    return running && !paused && state !== "gameover";
  }

  function onKeyDown(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (!isActive()) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (!keys[e.code]) justPressed[e.code] = true;
    keys[e.code] = true;
  }

  function onKeyUp(e: KeyboardEvent) {
    keys[e.code] = false;
  }

  function addListeners() {
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
  }

  function removeListeners() {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
  }

  // ── API pública ─────────────────────────────────────────────────────────────
  function start() {
    if (running) return;
    running = true;
    paused = false;
    lastTime = null;
    initGame();
    reportedScore = reportedLives = reportedLevel = -1;
    sync();
    addListeners();
    rafId = requestAnimationFrame(loop);
  }

  function restart() {
    if (!running) {
      start();
      return;
    }
    paused = false;
    lastTime = null;
    initGame();
    reportedScore = reportedLives = reportedLevel = -1;
    sync();
  }

  function setPaused(value: boolean) {
    if (paused === value) return;
    paused = value;
    lastTime = null; // evita un salto de dt al reanudar
    clearInput();
  }

  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
    removeListeners();
    clearInput();
  }

  function setSkin(skin: SkinId) {
    pal = getPalette(skin);
    draw(); // redibuja también en pausa o tras el fin; no toca el estado de juego
  }

  return { start, restart, setPaused, stop, setSkin };
}
