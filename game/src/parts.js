// Skyhook Foundry — part factories.
// One job: turn a tool gesture into engine points + constraints, and remember
// enough about each part (kind, material, live data) for the world, the
// renderer and the challenges to use it. Every factory returns a part record:
// { kind, points, constraints, data }.

import { makePoint, makeConstraint } from './engine.js';
import { MATERIALS, TUNING } from './config.js';

function invMassFor(material, size = 1) {
  return 1 / (MATERIALS[material].density * size);
}

// Reuse an existing point near (x, y) so beams, ropes and springs join into
// one structure; otherwise split the nearest beam the drag lands on (so a
// rope can hang from the middle of a beam); otherwise create a fresh point.
// This is what makes a bridge built from several beams hold together instead
// of falling apart.
export function pointAt(engine, x, y, opts = {}) {
  const near = nearestPoint(engine, x, y, 14);
  if (near) return near;
  const split = splitConstraintAt(engine, x, y, 14, opts);
  if (split) return split;
  return engine.addPoint(makePoint(x, y, opts));
}

// If (x, y) lies within `radius` of a constraint's segment, cut that
// constraint in two at the closest point on it and return the new joint.
export function splitConstraintAt(engine, x, y, radius, opts = {}) {
  let best = null;
  let bestD = radius;
  for (const c of engine.constraints) {
    if (c.broken) continue;
    const dx = c.b.x - c.a.x;
    const dy = c.b.y - c.a.y;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((x - c.a.x) * dx + (y - c.a.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = c.a.x + dx * t;
    const py = c.a.y + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (d < bestD) { best = { c, px, py }; bestD = d; }
  }
  if (!best) return null;
  const p = engine.addPoint(makePoint(best.px, best.py, {
    invMass: 1 / MATERIALS[opts.material ?? 'wood'].density,
    radius: 6,
    material: opts.material ?? 'wood',
  }));
  const { c } = best;
  engine.removeConstraint(c);
  engine.addConstraint(makeConstraint(c.a, p, {
    kind: c.kind, material: c.material, stiffness: c.stiffness, width: c.width,
    breakStrain: c.breakStrain,
  }));
  engine.addConstraint(makeConstraint(p, c.b, {
    kind: c.kind, material: c.material, stiffness: c.stiffness, width: c.width,
    breakStrain: c.breakStrain,
  }));
  return p;
}

// A rigid bar between two points. `material` decides weight and break strain.
export function buildBeam(engine, x1, y1, x2, y2, material) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const inv = invMassFor(material, Math.max(1, len / 90));
  const a = pointAt(engine, x1, y1, { invMass: inv, radius: 6, material });
  const b = pointAt(engine, x2, y2, { invMass: inv, radius: 6, material });
  const c = engine.addConstraint(makeConstraint(a, b, {
    kind: 'rod', material, width: material === 'steel' ? 9 : 7,
  }));
  return { kind: material === 'steel' ? 'beam' : 'plank', points: [a, b], constraints: [c], data: { material, len } };
}

export function buildBall(engine, x, y) {
  const p = engine.addPoint(makePoint(x, y, {
    invMass: invMassFor('rubber', 1.2), radius: TUNING.ballRadius, material: 'rubber',
  }));
  return { kind: 'ball', points: [p], constraints: [], data: {} };
}

export function buildWheel(engine, x, y) {
  const hub = engine.addPoint(makePoint(x, y, {
    invMass: invMassFor('rubber', 2.2), radius: TUNING.wheelRadius, material: 'rubber',
  }));
  const rim = engine.addPoint(makePoint(x + TUNING.wheelRadius, y, {
    invMass: invMassFor('rubber', 0.6), radius: 4, material: 'rubber',
  }));
  const spoke = engine.addConstraint(makeConstraint(hub, rim, {
    kind: 'rod', material: 'steel', stiffness: 1, width: 4,
  }));
  return { kind: 'wheel', points: [hub, rim], constraints: [spoke], data: { spin: 0 } };
}

// A wooden crate: 4 corners, 4 edges, 2 diagonals. Heavy enough to load-test.
export function buildCrate(engine, x, y, half = TUNING.crateHalf) {
  const inv = invMassFor('wood', 3);
  const corners = [
    engine.addPoint(makePoint(x - half, y - half, { invMass: inv, radius: 6, material: 'wood' })),
    engine.addPoint(makePoint(x + half, y - half, { invMass: inv, radius: 6, material: 'wood' })),
    engine.addPoint(makePoint(x + half, y + half, { invMass: inv, radius: 6, material: 'wood' })),
    engine.addPoint(makePoint(x - half, y + half, { invMass: inv, radius: 6, material: 'wood' })),
  ];
  const edges = [];
  const pairs = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
  for (const [i, j] of pairs) {
    edges.push(engine.addConstraint(makeConstraint(corners[i], corners[j], {
      kind: 'rod', material: 'wood', width: 6,
    })));
  }
  return { kind: 'crate', points: corners, constraints: edges, data: { half } };
}

// A balloon: a lifting point with a basket point under it, tied by a rope.
// Tie it to something by dragging a rope from its basket.
export function buildBalloon(engine, x, y, color) {
  const lift = engine.addPoint(makePoint(x, y, {
    invMass: invMassFor('rope', 4), radius: TUNING.balloonRadius, material: 'rope',
    lift: TUNING.balloonLift,
  }));
  const basket = engine.addPoint(makePoint(x, y + 58, {
    invMass: invMassFor('wood', 1), radius: 7, material: 'wood',
  }));
  const tie = engine.addConstraint(makeConstraint(lift, basket, {
    kind: 'rope', material: 'rope', width: 2,
  }));
  return {
    kind: 'balloon', points: [lift, basket], constraints: [tie],
    data: { color, popped: false },
  };
}

// A rocket: one thrust point. Aim by dragging; it fires on release, burns
// TUNING.rocketFuel seconds, then goes inert.
export function buildRocket(engine, x, y, angle) {
  const p = engine.addPoint(makePoint(x, y, {
    invMass: invMassFor('steel', 1.6), radius: 10, material: 'steel',
  }));
  return {
    kind: 'rocket', points: [p], constraints: [],
    data: { angle, fuel: TUNING.rocketFuel, firing: false, fired: false },
  };
}

export function buildBomb(engine, x, y) {
  const p = engine.addPoint(makePoint(x, y, {
    invMass: invMassFor('steel', 2), radius: 12, material: 'steel',
  }));
  return {
    kind: 'bomb', points: [p], constraints: [],
    data: { fuse: TUNING.bombFuse, exploded: false },
  };
}

export function buildRope(engine, x1, y1, x2, y2) {
  const a = pointAt(engine, x1, y1, { invMass: invMassFor('rope', 0.5), radius: 4, material: 'rope' });
  const b = pointAt(engine, x2, y2, { invMass: invMassFor('rope', 0.5), radius: 4, material: 'rope' });
  const c = engine.addConstraint(makeConstraint(a, b, {
    kind: 'rope', material: 'rope', width: 2,
  }));
  return { kind: 'rope', points: [a, b], constraints: [c], data: {} };
}

export function buildSpring(engine, x1, y1, x2, y2) {
  const a = pointAt(engine, x1, y1, { invMass: invMassFor('steel', 0.7), radius: 5, material: 'steel' });
  const b = pointAt(engine, x2, y2, { invMass: invMassFor('steel', 0.7), radius: 5, material: 'steel' });
  const c = engine.addConstraint(makeConstraint(a, b, {
    kind: 'spring', material: 'steel', width: 4,
  }));
  return { kind: 'spring', points: [a, b], constraints: [c], data: {} };
}

// A pinned sky anchor: a fixed point other parts can rope to. If it lands on
// an existing joint it pins that joint in place (bolting a beam to the sky).
export function buildAnchor(engine, x, y) {
  const p = pointAt(engine, x, y, { pinned: true, radius: 7, material: 'steel' });
  p.pinned = true;
  p.invMass = 0;
  return { kind: 'anchor', points: [p], constraints: [], data: {} };
}

// Find the nearest existing point within `radius` (for snapping drags onto parts).
export function nearestPoint(engine, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (const p of engine.points) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}
