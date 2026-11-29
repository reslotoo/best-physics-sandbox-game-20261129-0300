// Skyhook Foundry — verlet physics engine.
// One job: points, constraints, collisions, breakage. No rendering, no game rules.
//
// A point is a verlet particle: position, previous position, inverse mass,
// a collision radius, and flags. A constraint links two points with a rest
// length and a material; each step it reports its strain so the renderer can
// colour beams by stress and the world can snap them when they are overloaded.

import { WORLD, MATERIALS } from './config.js';

export function makePoint(x, y, opts = {}) {
  return {
    x, y,
    px: x, py: y,
    invMass: opts.pinned ? 0 : (opts.invMass ?? 1),
    radius: opts.radius ?? 5,
    pinned: !!opts.pinned,
    material: opts.material ?? 'wood',
    lift: opts.lift ?? 0, // extra vertical accel (balloons are negative gravity)
    thrustX: 0, thrustY: 0, // set per-step by rockets
    tag: opts.tag ?? '',
    id: opts.id ?? 0,
  };
}

export function makeConstraint(a, b, opts = {}) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rest = opts.rest ?? Math.hypot(dx, dy);
  return {
    a, b,
    rest,
    stiffness: opts.stiffness ?? 1,
    kind: opts.kind ?? 'rod', // 'rod' | 'rope' | 'spring'
    material: opts.material ?? 'wood',
    breakStrain: opts.breakStrain ?? MATERIALS[opts.material ?? 'wood'].breakStrain,
    strain: 0, // |len - rest| / rest, refreshed every solve
    broken: false,
    width: opts.width ?? 6,
  };
}

export class Engine {
  constructor() {
    this.points = [];
    this.constraints = [];
    this.segments = []; // static colliders: {x1,y1,x2,y2,friction}
    this.events = []; // {type:'break'|'collide'|'land', x, y, power, point}
    this.nextId = 1;
    this.gravity = WORLD.gravity;
    this.wind = WORLD.wind;
  }

  addPoint(p) {
    p.id = this.nextId++;
    this.points.push(p);
    return p;
  }

  addConstraint(c) {
    this.constraints.push(c);
    return c;
  }

  addSegment(x1, y1, x2, y2, friction = 0.6) {
    this.segments.push({ x1, y1, x2, y2, friction });
    return this.segments[this.segments.length - 1];
  }

  removePoint(p) {
    this.points = this.points.filter((q) => q !== p);
    this.constraints = this.constraints.filter((c) => c.a !== p && c.b !== p);
  }

  removeConstraint(c) {
    this.constraints = this.constraints.filter((q) => q !== c);
  }

  // One fixed step (dt seconds). Order: forces -> verlet -> constraints -> collide.
  // Events accumulate across the sub-steps of one world step; the world clears
  // them at the start of its step and reads them at the end.
  step(dt) {
    const g = this.gravity;
    const w = this.wind;
    for (const p of this.points) {
      if (p.pinned || p.invMass === 0) continue;
      // A balloon bag is a big, draggy envelope: it rises at a steady,
      // controllable speed instead of accelerating forever and shooting
      // off the top of the world. Without this drag a balloon rig passes
      // the sky beacon at hundreds of px/s and can never hover in it.
      const drag = p.lift > 0 ? 0.82 : 0.995;
      const vx = (p.x - p.px) * drag;
      const vy = (p.y - p.py) * drag;
      p.px = p.x;
      p.py = p.y;
      p.x += vx + (w + p.thrustX) * dt * dt;
      p.y += vy + (g - p.lift + p.thrustY) * dt * dt;
      p.thrustX = 0;
      p.thrustY = 0;
    }

    for (let iter = 0; iter < WORLD.solverIterations; iter++) {
      for (const c of this.constraints) {
        if (c.broken) continue;
        const dx = c.b.x - c.a.x;
        const dy = c.b.y - c.a.y;
        const len = Math.hypot(dx, dy) || 0.0001;
        c.strain = Math.abs(len - c.rest) / c.rest;
        if (c.kind === 'rope' && len <= c.rest) continue; // slack rope does nothing
        let diff = (len - c.rest) / len;
        if (c.kind === 'spring') diff *= 0.35; // soft spring
        else diff *= c.stiffness;
        const w1 = c.a.invMass;
        const w2 = c.b.invMass;
        const sum = w1 + w2;
        if (sum === 0) continue;
        const ox = dx * diff;
        const oy = dy * diff;
        c.a.x += ox * (w1 / sum);
        c.a.y += oy * (w1 / sum);
        c.b.x -= ox * (w2 / sum);
        c.b.y -= oy * (w2 / sum);
      }
    }

    // Breakage: evaluated after solving, so strain is the solved strain.
    for (const c of this.constraints) {
      if (!c.broken && c.strain > c.breakStrain) {
        c.broken = true;
        this.events.push({
          type: 'break',
          x: (c.a.x + c.b.x) / 2,
          y: (c.a.y + c.b.y) / 2,
          power: Math.min(1, c.strain),
          material: c.material,
        });
      }
    }
    this.constraints = this.constraints.filter((c) => !c.broken);

    this.collideSegments();
    this.collideConstraints();
    this.collidePoints();
    this.collideBounds();
  }

  collideSegments() {
    for (const p of this.points) {
      if (p.pinned) continue;
      for (const s of this.segments) {
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = s.x1 + dx * t;
        const cy = s.y1 + dy * t;
        let nx = p.x - cx;
        let ny = p.y - cy;
        let dist = Math.hypot(nx, ny);
        if (dist >= p.radius) continue;
        if (dist < 0.0001) { nx = 0; ny = -1; dist = 1; }
        nx /= dist;
        ny /= dist;
        // Velocity before the push, then reflect the normal part (restitution)
        // and damp the tangential part (friction).
        const vx = p.x - p.px;
        const vy = p.y - p.py;
        const push = p.radius - dist;
        p.x += nx * push;
        p.y += ny * push;
        const vn = vx * nx + vy * ny;
        if (vn < 0) {
          const rest = MATERIALS[p.material].restitution;
          const tx = -ny;
          const ty = nx;
          const vt = vx * tx + vy * ty;
          if (-vn > 0.8) {
            // A real impact: bounce with restitution, damp the slide with
            // friction, and report hard landings for sound + dust.
            const newVn = -vn * rest;
            const newVt = vt * (1 - s.friction * 0.3);
            p.px = p.x - (nx * newVn + tx * newVt);
            p.py = p.y - (ny * newVn + ty * newVt);
            if (-vn * 120 > 260) {
              this.events.push({ type: 'land', x: p.x, y: p.y, power: Math.min(1, (-vn * 120) / 900), material: p.material });
            }
          } else {
            // Resting contact: kill the velocity into the surface, keep the
            // slide, and bleed only a little of it away so loads roll but
            // eventually settle instead of sliding forever.
            const keep = 1 - s.friction * 0.008;
            const nvx = (vx - vn * nx) * keep;
            const nvy = vy - vn * ny;
            p.px = p.x - nvx;
            p.py = p.y - nvy;
          }
        }
      }
    }
  }

  // Beams, planks, ropes and springs are surfaces too: a point that is not
  // one of the constraint's own ends is pushed out of the capsule around the
  // segment, so crates and balls can roll along a bridge deck instead of
  // falling between its joints.
  collideConstraints() {
    for (const p of this.points) {
      if (p.pinned) continue;
      for (const c of this.constraints) {
        if (c.broken || c.a === p || c.b === p) continue;
        const dx = c.b.x - c.a.x;
        const dy = c.b.y - c.a.y;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - c.a.x) * dx + (p.y - c.a.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = c.a.x + dx * t;
        const cy = c.a.y + dy * t;
        let nx = p.x - cx;
        let ny = p.y - cy;
        let dist = Math.hypot(nx, ny);
        const min = p.radius + c.width / 2;
        if (dist >= min) continue;
        if (dist < 0.0001) { nx = 0; ny = -1; dist = 1; }
        nx /= dist;
        ny /= dist;
        p.x += nx * (min - dist);
        p.y += ny * (min - dist);
      }
    }
  }

  collidePoints() {
    const pts = this.points;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      if (a.radius <= 0) continue;
      for (let j = i + 1; j < pts.length; j++) {
        const b = pts[j];
        if (b.radius <= 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const overlap = min - d;
        const w1 = a.invMass;
        const w2 = b.invMass;
        const sum = w1 + w2;
        if (sum === 0) continue;
        a.x -= nx * overlap * (w1 / sum);
        a.y -= ny * overlap * (w1 / sum);
        b.x += nx * overlap * (w2 / sum);
        b.y += ny * overlap * (w2 / sum);
      }
    }
  }

  collideBounds() {
    for (const p of this.points) {
      if (p.pinned) continue;
      if (p.x < p.radius) { p.x = p.radius; }
      if (p.x > WORLD.width - p.radius) { p.x = WORLD.width - p.radius; }
      if (p.y > WORLD.height - p.radius) {
        p.y = WORLD.height - p.radius;
        p.py = p.y; // kill vertical velocity on the floor
      }
    }
  }

  // Radial blast: push points away, snap constraints near the centre.
  explode(x, y, radius, impulse) {
    for (const p of this.points) {
      if (p.pinned || p.invMass === 0) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > radius) continue;
      const fall = 1 - d / radius;
      const kick = impulse * fall;
      p.px -= (dx / d) * kick * 0.016;
      p.py -= (dy / d) * kick * 0.016;
    }
    for (const c of this.constraints) {
      const mx = (c.a.x + c.b.x) / 2;
      const my = (c.a.y + c.b.y) / 2;
      if (Math.hypot(mx - x, my - y) < radius * 0.7) {
        c.broken = true;
        this.events.push({ type: 'break', x: mx, y: my, power: 1, material: c.material });
      }
    }
    this.constraints = this.constraints.filter((c) => !c.broken);
  }
}
