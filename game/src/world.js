// Skyhook Foundry — world state and simulation step.
// One job: own the engine, the parts, the static ground, particles, and the
// per-frame update (rockets burn, bombs tick, balloons drift, challenges score).
// Rendering lives in render.js; challenge rules live in challenges.js.

import { Engine } from './engine.js';
import { WORLD, TUNING, PALETTE } from './config.js';
import * as parts from './parts.js';

export const BEACON = { x: 1300, y: 150, r: 46 };
export const BEACON_HARD = { x: 1400, y: 120, r: 46 };

export class World {
  constructor(rng) {
    this.rng = rng;
    this.engine = new Engine();
    this.partsList = [];
    this.particles = [];
    this.shake = 0;
    this.time = 0;
    this.paused = false;
    this.mode = 'free'; // 'free' | 'bridge' | 'skyhook' | 'topple'
    this.hard = false; // hard variants: double load, higher beacon, wider keep
    this.challenge = null; // set by challenges.js via setChallenge
    this.stats = { breaks: 0, placed: 0, integrity: 100, startConstraints: 0 };
    this.buildGround();
  }

  beaconPos() {
    return this.hard ? BEACON_HARD : BEACON;
  }

  buildGround() {
    const e = this.engine;
    const g = WORLD.groundY;
    // Left plateau, right plateau, canyon floor, side walls, sky beam.
    e.addSegment(0, g, WORLD.gapLeft, g, 0.6);
    e.addSegment(WORLD.gapRight, g, WORLD.width, g, 0.6);
    e.addSegment(WORLD.gapLeft, g, WORLD.gapLeft, WORLD.gapFloorY, 0.6);
    e.addSegment(WORLD.gapRight, WORLD.gapFloorY, WORLD.gapRight, g, 0.6);
    e.addSegment(WORLD.gapLeft, WORLD.gapFloorY, WORLD.gapRight, WORLD.gapFloorY, 0.8);
    e.addSegment(0, 0, 0, WORLD.height, 0.5);
    e.addSegment(WORLD.width, 0, WORLD.width, WORLD.height, 0.5);
    // High steel beam the player can rope things to.
    e.addSegment(180, 210, 520, 210, 0.3);
  }

  addPart(part) {
    if (this.partsList.length >= TUNING.maxParts) return null;
    this.partsList.push(part);
    this.stats.placed++;
    return part;
  }

  removePart(part) {
    for (const p of part.points) this.engine.removePoint(p);
    this.partsList = this.partsList.filter((q) => q !== part);
  }

  removePartsAt(x, y, radius = 26) {
    const hit = this.partsList.filter((part) =>
      part.points.some((p) => Math.hypot(p.x - x, p.y - y) < radius + p.radius));
    for (const part of hit) this.removePart(part);
    return hit.length;
  }

  clearParts() {
    for (const part of [...this.partsList]) this.removePart(part);
    this.particles.length = 0;
    this.stats.breaks = 0;
    this.stats.placed = 0;
  }

  spawnSmoke(x, y, vx, vy, color, size, life) {
    this.particles.push({ x, y, vx, vy, color, size, life, maxLife: life, kind: 'smoke' });
  }

  spawnSparks(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 60 + this.rng() * 260;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
        color, size: 2 + this.rng() * 3, life: 0.4 + this.rng() * 0.5, maxLife: 0.9,
        kind: 'spark',
      });
    }
  }

  spawnDebris(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 40 + this.rng() * 200;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
        color, size: 3 + this.rng() * 5, life: 0.8 + this.rng() * 0.8, maxLife: 1.6,
        kind: 'debris',
      });
    }
  }

  step(dt) {
    if (this.paused) return;
    const scaled = dt * WORLD.timeScale;
    this.time += scaled;
    const sub = 2;
    const h = scaled / sub;
    this.engine.events.length = 0;

    // Timed parts update before the physics sub-steps.
    for (const part of [...this.partsList]) {
      if (part.kind === 'rocket' && part.data.firing && !part.data.exploded) {
        const p = part.points[0];
        if (part.data.fuel > 0) {
          part.data.fuel -= scaled;
          const bx = p.x - Math.cos(part.data.angle) * 16;
          const by = p.y - Math.sin(part.data.angle) * 16;
          this.spawnSmoke(bx, by, -Math.cos(part.data.angle) * 40 + (this.rng() - 0.5) * 30, -Math.sin(part.data.angle) * 40 + 40, '#c8b8a0', 6 + this.rng() * 6, 0.9);
          if (this.rng() < 0.5) this.spawnSparks(bx, by, 1, '#ffb347');
        } else {
          part.data.firing = false;
        }
      }
      if (part.kind === 'bomb' && !part.data.exploded) {
        part.data.fuse -= scaled;
        const p = part.points[0];
        if (this.rng() < 0.3) this.spawnSparks(p.x + 8, p.y - 12, 1, '#ffd76a');
        if (part.data.fuse <= 0) {
          part.data.exploded = true;
          this.engine.explode(p.x, p.y, TUNING.bombRadius, TUNING.bombImpulse);
          this.spawnSparks(p.x, p.y, 26, '#ffb347');
          this.spawnSmoke(p.x, p.y, 0, -30, '#5a5148', 26, 1.4);
          this.spawnDebris(p.x, p.y, 14, '#3d4450');
          this.shake = 14;
          this.removePart(part);
        }
      }
      if (part.kind === 'balloon') {
        const lift = part.points[0];
        // Lift ramps up over ~1.5 s: a balloon that yanks at full force the
        // instant it is tied snaps its own rope under the shock load.
        part.data.ramp = Math.min(1, (part.data.ramp ?? 0) + scaled / 1.5);
        lift.lift = TUNING.balloonLift * part.data.ramp;
        // Balloons wobble gently and drift with the wind.
        lift.x += Math.sin(this.time * 1.3 + lift.id) * 0.12;
      }
      if (part.kind === 'wheel') {
        const hub = part.points[0];
        const vx = hub.x - hub.px;
        part.data.spin += vx * 0.02;
      }
    }

    for (let i = 0; i < sub; i++) {
      // Thrust is an acceleration: set it fresh before every sub-step (the
      // engine consumes and clears it while integrating each point).
      for (const part of this.partsList) {
        if (part.kind === 'rocket' && part.data.firing && part.data.fuel > 0) {
          const p = part.points[0];
          p.thrustX = Math.cos(part.data.angle) * TUNING.rocketThrust;
          p.thrustY = Math.sin(part.data.angle) * TUNING.rocketThrust;
        }
      }
      this.engine.step(h);
    }

    // Engine events -> particles + stats + sound hooks (world.events is read by main.js).
    for (const ev of this.engine.events) {
      if (ev.type === 'break') {
        this.stats.breaks++;
        this.spawnDebris(ev.x, ev.y, 6, ev.material === 'steel' ? '#8b98ab' : '#a9713a');
        this.spawnSparks(ev.x, ev.y, 3, '#ffd76a');
      } else if (ev.type === 'land' && ev.power > 0.45) {
        this.spawnSmoke(ev.x, ev.y, 0, -14, '#8a7a66', 5, 0.5);
      }
    }

    // Particles.
    for (const pt of this.particles) {
      pt.life -= scaled;
      pt.x += pt.vx * scaled;
      pt.y += pt.vy * scaled;
      pt.vy += (pt.kind === 'smoke' ? -30 : 320) * scaled;
      pt.vx *= 0.985;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    this.shake = Math.max(0, this.shake - scaled * 26);

    // Integrity: surviving constraints vs the count when the challenge started.
    const total = this.engine.constraints.length;
    const start = Math.max(1, this.stats.startConstraints);
    this.stats.integrity = Math.max(0, Math.round((total / start) * 100));

    if (this.challenge) this.challenge.update(this, scaled);
  }

  snapshotChallengeStart() {
    this.stats.startConstraints = Math.max(1, this.engine.constraints.length);
    this.stats.breaks = 0;
  }

  partCount() {
    return this.partsList.length;
  }
}
