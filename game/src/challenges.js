// Skyhook Foundry — the three challenges (goals beyond free play).
// One job: set up each challenge's starting scene and decide when it is won.
// A challenge is { id, name, brief, setup(world), update(world, dt), state }.
// state: 'idle' | 'running' | 'won'; progress 0..1; stars 0..3.

import { WORLD, TUNING, PALETTE } from './config.js';
import * as parts from './parts.js';

function anchorPost(world, x, baseY, topY) {
  // A pre-built steel post with a pinned anchor on top (for ropes).
  const post = parts.buildBeam(world.engine, x, baseY, x, topY, 'steel');
  post.points[0].pinned = true;
  post.points[0].invMass = 0;
  world.addPart(post);
  return parts.buildAnchor(world.engine, x, topY - 6);
}

export const CHALLENGES = {
  free: {
    id: 'free',
    name: 'Free Build',
    brief: 'An open yard. Build anything: bridges, cranes, catapults, flying machines.',
    setup(world) { /* empty yard, just the ground and sky beam */ },
    update() {},
  },

  bridge: {
    id: 'bridge',
    name: 'Bridge the Gap',
    brief: 'Span the canyon with beams and planks, then press LOAD TEST: a heavy crate must roll across the bridge. If it reaches the far bank with the bridge standing, you win. Hard: three stars need a leaner bridge (10 parts).',
    setup(world) {
      // Anchor posts stand well back from the gap so the load's path onto the
      // bridge stays clear; their ropes are the suspension stays.
      anchorPost(world, WORLD.gapLeft - 200, WORLD.groundY, WORLD.groundY - 150);
      anchorPost(world, WORLD.gapRight + 200, WORLD.groundY, WORLD.groundY - 150);
      // A few starter planks on the left bank so the player is not starting cold.
      const p1 = parts.buildBeam(world.engine, 520, WORLD.groundY - 8, 600, WORLD.groundY - 8, 'wood');
      world.addPart(p1);
    },
    update(world, dt) {
      const st = world.challenge.state;
      if (st === 'idle') return;
      if (st === 'testing') {
        // The load under test.
        const crate = world.challenge.testCrate;
        if (!crate || !world.partsList.includes(crate)) {
          world.challenge.state = 'failed';
          world.challenge.message = 'The load was lost. Rebuild and test again.';
          return;
        }
        const cx = (crate.points[0].x + crate.points[2].x) / 2;
        const cy = (crate.points[0].y + crate.points[2].y) / 2;
        world.challenge.progress = Math.max(0, Math.min(1, (cx - WORLD.gapLeft) / (WORLD.gapRight - WORLD.gapLeft)));
        // The load must be low AND stay there: it has to land on the far
        // bank and rest, not just fly low over the finish line. A crate
        // crossing at speed spends ~0.07 s in the zone, so the 0.5 s hold
        // only passes for a load that actually arrived and settled.
        if (cx > WORLD.gapRight + 40 && cy > WORLD.groundY - 40) {
          world.challenge.holdTime = (world.challenge.holdTime || 0) + dt;
        } else {
          world.challenge.holdTime = 0;
        }
        if (world.challenge.holdTime > 0.5) {
          world.challenge.state = 'won';
          const broken = world.stats.breaks;
          // Stars reward both a clean crossing and an economical bridge:
          // overbuilding with spare steel and rope costs stars, so the
          // cheapest sound bridge — not the heaviest — earns three.
          // Hard: three stars need a leaner bridge (10 parts, not 14).
          const used = world.partCount();
          const cap3 = world.hard ? 10 : 14;
          const cap2 = world.hard ? 16 : 22;
          world.challenge.stars = broken === 0 && used <= cap3 ? 3 : broken <= 2 && used <= cap2 ? 2 : 1;
          world.challenge.message = `Load crossed! ${world.challenge.stars} star${world.challenge.stars > 1 ? 's' : ''} — ${broken} break${broken === 1 ? '' : 's'}, ${used} parts.`;
        } else if (cy > WORLD.gapFloorY - 30) {
          // Crate fell to the canyon floor: fail.
          world.challenge.state = 'failed';
          world.challenge.message = 'The load fell into the canyon. Rebuild stronger.';
        }
      }
    },
    startTest(world) {
      if (world.challenge.state !== 'idle') return;
      const crate = parts.buildCrate(world.engine, WORLD.gapLeft - 130, WORLD.groundY - 60);
      world.addPart(crate);
      // Nudge the crate toward the gap so it rolls onto the bridge.
      crate.points[0].px -= 10;
      crate.points[1].px -= 10;
      crate.points[2].px -= 10;
      crate.points[3].px -= 10;
      world.challenge.testCrate = crate;
      // Hard: no extra load — the same crossing, but three stars need a
      // leaner bridge (10 parts instead of 14). A double load was tried
      // and dropped: the stacked crates stall in the deck's sag, and
      // sequential loads drop into the canyon when the starter plank
      // shifts after the first crossing.
      world.challenge.holdTime = 0;
      world.challenge.state = 'testing';
      world.challenge.message = 'Load test running — the crate is rolling…';
    },
  },

  skyhook: {
    id: 'skyhook',
    name: 'Skyhook Lift',
    brief: 'Lift the payload crate into the sky beacon (the glowing ring). Balloons lift, rockets push — tie them to the crate with ropes. Hard: the beacon moves higher and further away.',
    setup(world) {
      // Payload crate waiting on the left bank, plus two balloons pre-tied nearby.
      const crate = parts.buildCrate(world.engine, 320, WORLD.groundY - 30);
      world.addPart(crate);
      world.challenge.payload = crate;
      const b1 = parts.buildBalloon(world.engine, 320, WORLD.groundY - 220, PALETTE.balloonRed);
      world.addPart(b1);
      const b2 = parts.buildBalloon(world.engine, 400, WORLD.groundY - 220, PALETTE.balloonBlue);
      world.addPart(b2);
    },
    update(world) {
      const st = world.challenge.state;
      if (st === 'won' || st === 'idle') return;
      const payload = world.challenge.payload;
      if (!payload || !world.partsList.includes(payload)) {
        world.challenge.state = 'failed';
        world.challenge.message = 'The payload was lost. Reset and try again.';
        return;
      }
      const cx = (payload.points[0].x + payload.points[2].x) / 2;
      const cy = (payload.points[0].y + payload.points[2].y) / 2;
      const b = world.beaconPos();
      const d = Math.hypot(cx - b.x, cy - b.y);
      world.challenge.progress = Math.max(0, Math.min(1, 1 - d / 700));
      // The win zone is the ring plus a generous margin: a balloon rig
      // drifts and bobs, so the payload only has to reach the ring's
      // neighbourhood, not thread its exact centre.
      if (d < b.r + 50) {
        world.challenge.state = 'won';
        const used = world.partCount();
        world.challenge.stars = used <= 8 ? 3 : used <= 14 ? 2 : 1;
        world.challenge.message = `Beacon reached! ${world.challenge.stars} star${world.challenge.stars > 1 ? 's' : ''} — ${used} parts used.`;
      }
    },
  },

  topple: {
    id: 'topple',
    name: 'Topple the Keep',
    brief: 'A wooden keep stands on the right bank. Knock at least 70% of its blocks off their perches — wrecking ball, bomb, or a good old shove. Hard: a wider keep, 16 blocks.',
    setup(world) {
      // The keep: a 3-wide, 4-high stack of crates on the right plateau.
      // Hard: 4 wide (16 blocks) — the wrecking ball alone cannot clear
      // 70 percent of it, so the player needs the ball plus a bomb or a
      // second swing.
      const cols = world.hard ? 4 : 3;
      const baseX = 1180;
      const baseY = WORLD.groundY;
      const blocks = [];
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < cols; col++) {
          const x = baseX + col * 58 - 58;
          const y = baseY - 24 - row * 58;
          const c = parts.buildCrate(world.engine, x, y, 22);
          world.addPart(c);
          blocks.push({ part: c, sx: x, sy: y });
        }
      }
      world.challenge.blocks = blocks;
      // A wrecking ball hanging from a pinned anchor on the sky beam, ready to swing.
      parts.buildAnchor(world.engine, 700, 210);
      const ball = parts.buildBall(world.engine, 700, 300);
      world.addPart(ball);
      const rope = parts.buildRope(world.engine, 700, 210, 700, 300);
      world.addPart(rope);
    },
    update(world) {
      const st = world.challenge.state;
      if (st === 'won' || st === 'idle') return;
      const blocks = world.challenge.blocks || [];
      let moved = 0;
      for (const b of blocks) {
        const cx = (b.part.points[0].x + b.part.points[2].x) / 2;
        const cy = (b.part.points[0].y + b.part.points[2].y) / 2;
        // A block counts only if it moved, fell, AND tipped over: shoving
        // the whole keep sideways, or sliding a block down to a lower
        // surface while it stays upright, must not count as toppling it.
        // The top edge starts horizontal; a fallen block's top edge tilts.
        const topAngle = Math.atan2(
          b.part.points[1].y - b.part.points[0].y,
          b.part.points[1].x - b.part.points[0].x,
        );
        if (Math.hypot(cx - b.sx, cy - b.sy) > 60 && cy > b.sy + 10 && Math.abs(topAngle) > 0.35) moved++;
      }
      world.challenge.progress = blocks.length ? moved / blocks.length : 0;
      world.challenge.message = `Blocks displaced: ${moved}/${blocks.length} · Target: ${Math.ceil(blocks.length * 0.7)} — knock the keep down.`;
      if (world.challenge.progress >= 0.7) {
        world.challenge.state = 'won';
        // Three stars need a fast, deliberate topple: the wrecking ball
        // alone does it in about a second once released, so the 45 s
        // threshold gave the same rating to a fumbled minute as to a clean
        // first swing. 20 s still leaves room to aim; 60 s is a slow win.
        const t = Math.round(world.time);
        world.challenge.stars = t <= 20 ? 3 : t <= 60 ? 2 : 1;
        world.challenge.message = `Keep toppled in ${t}s! ${world.challenge.stars} star${world.challenge.stars > 1 ? 's' : ''}.`;
      }
    },
  },
};

export function setChallenge(world, id) {
  const def = CHALLENGES[id] || CHALLENGES.free;
  world.clearParts();
  world.mode = id;
  world.time = 0;
  world.challenge = {
    id: def.id,
    name: def.name,
    brief: def.brief,
    // Bridge waits for the player to press LOAD TEST; skyhook/topple run at once.
    state: id === 'bridge' || id === 'free' ? 'idle' : 'running',
    progress: 0,
    stars: 0,
    holdTime: 0,
    message: def.brief,
    update: def.update.bind(def),
  };
  def.setup(world);
  world.snapshotChallengeStart();
  return world.challenge;
}
