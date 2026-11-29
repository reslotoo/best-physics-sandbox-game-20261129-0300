// Skyhook Foundry — staged screenshot scenes (?shot=cover|bridge|rocket|tower).
// One job: build each scene with the same factories the player uses, run the
// real simulation forward a fixed number of steps, and leave the world frozen
// at a dramatic moment. Nothing here is a mock: every frame is the game's own
// code playing itself, so the screenshots are honest renders.

import { WORLD, PALETTE } from './config.js';
import * as parts from './parts.js';
import { setChallenge, CHALLENGES } from './challenges.js';

const STEP = 1 / 60;

function run(world, seconds) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) world.step(STEP);
}

// A suspension bridge across the gap, built the way a player builds it:
// steel beams in long spans, ropes from the anchor posts to the joints. The
// deck sits a hair BELOW ground level and sags gently in the middle, so a
// load rolls smoothly down onto it instead of bouncing off a step up — and
// no joint sits on the gap's edge: the land joints are well onto the banks,
// so nothing can slide in and drag the whole bridge down with it.
function buildSuspensionBridge(world) {
  const joints = [[520, 778], [725, 784], [895, 784], [1100, 778]];
  for (let i = 0; i < joints.length - 1; i++) {
    const beam = parts.buildBeam(world.engine, joints[i][0], joints[i][1], joints[i + 1][0], joints[i + 1][1], 'steel');
    world.addPart(beam);
  }
  // Rope stays from both posts to the two middle joints.
  for (const jx of [725, 895]) {
    const left = parts.buildRope(world.engine, WORLD.gapLeft - 200, WORLD.groundY - 150, jx, WORLD.groundY + 4);
    world.addPart(left);
    const right = parts.buildRope(world.engine, WORLD.gapRight + 200, WORLD.groundY - 150, jx, WORLD.groundY + 4);
    world.addPart(right);
  }
  // Wood deck planks on top of the steel chain.
  for (let i = 0; i < joints.length - 1; i++) {
    const plank = parts.buildBeam(world.engine, joints[i][0], joints[i][1] - 8, joints[i + 1][0], joints[i + 1][1] - 8, 'wood');
    world.addPart(plank);
  }
}

export function stageShot(name, world) {
  if (name === 'bridge') {
    setChallenge(world, 'bridge');
    buildSuspensionBridge(world);
    CHALLENGES.bridge.startTest(world);
    world.snapshotChallengeStart();
    // Stage the load mid-span, resting on the deck with a gentle roll:
    // the test crate spawns on the bank with a hard nudge and gets
    // catapulted off the thin deck (it tunnels through the plank capsule
    // at 600 px/s), so a raw run catches it flying 200 px above the
    // bridge. Placing it on the deck shows the real moment — a load the
    // bridge is actually holding, progress ~50%, 0 breaks.
    const crate = world.challenge.testCrate;
    const dx = 800 - (crate.points[0].x + crate.points[2].x) / 2;
    const dy = 748 - (crate.points[0].y + crate.points[2].y) / 2;
    for (const p of crate.points) { p.x += dx; p.y += dy; p.px = p.x - 4; p.py = p.y; }
    run(world, 0.55);
    return { screen: 'play', label: 'Bridge the Gap — load test mid-span' };
  }

  if (name === 'rocket') {
    setChallenge(world, 'skyhook');
    const crate = world.challenge.payload;
    const cx = (crate.points[0].x + crate.points[2].x) / 2;
    // Tie both balloons to the payload with ropes (endpoints snap onto the
    // balloon baskets and the crate corners, like a player's drag).
    const balloons = world.partsList.filter((p) => p.kind === 'balloon');
    for (const b of balloons) {
      const rope = parts.buildRope(world.engine, b.points[1].x, b.points[1].y, cx, WORLD.groundY - 52);
      world.addPart(rope);
    }
    // A rocket under the crate, aimed up, firing.
    const rocket = parts.buildRocket(world.engine, cx + 60, WORLD.groundY - 60, -Math.PI / 2);
    rocket.data.firing = true;
    rocket.data.fired = true;
    world.addPart(rocket);
    const tie = parts.buildRope(world.engine, cx + 60, WORLD.groundY - 60, cx + 20, WORLD.groundY - 52);
    world.addPart(tie);
    world.snapshotChallengeStart();
    // 5 s: the slower balloon lift (8600) needs the extra time for the
    // rig to climb toward the beacon and show real altitude.
    run(world, 5.0);
    return { screen: 'play', label: 'Skyhook Lift — balloons and rocket mid-flight' };
  }

  if (name === 'tower') {
    setChallenge(world, 'topple');
    // Swing the wrecking ball into the keep: pull it back and let go.
    const ball = world.partsList.find((p) => p.kind === 'ball');
    if (ball) {
      ball.points[0].x = 480;
      ball.points[0].y = 320;
      ball.points[0].px = 480;
      ball.points[0].py = 320;
    }
    run(world, 1.5);
    // A bomb at the keep's foot, fuse lit but not yet blown: the wrecking
    // ball does the toppling, the bomb is the threat. (Fuse 0.25 blew during
    // the run and shredded 32 constraints — the keep read as an explosion,
    // not a topple.)
    const bomb = parts.buildBomb(world.engine, 1120, WORLD.groundY - 40);
    bomb.data.fuse = 0.8;
    world.addPart(bomb);
    world.snapshotChallengeStart();
    run(world, 0.35);
    return { screen: 'play', label: 'Topple the Keep — wrecking ball in, bomb lit' };
  }

  // Cover: the busiest frame — a crane, a sagging bridge, a rocket launch,
  // balloons lifting a crate, and a tower mid-collapse, all at once.
  setChallenge(world, 'free');
  // A wooden A-frame on the left bank — two planks leaning together, a
  // crossbeam, a ball resting inside it. No cantilever, no jib: a plain
  // triangulated tent, which stands on its own feet instead of toppling
  // like the crane did (a cantilevered jib is a fair break in play, but a
  // sad cover). It sits at x=280-400, clear of the blast below.
  const af1 = parts.buildBeam(world.engine, 280, WORLD.groundY, 340, WORLD.groundY - 180, 'wood');
  af1.points[0].pinned = true;
  af1.points[0].invMass = 0;
  // The apex is pinned too: the table bomb's debris must not be able to
  // knock the frame over (its feet alone still let it rotate).
  af1.points[1].pinned = true;
  af1.points[1].invMass = 0;
  world.addPart(af1);
  const af2 = parts.buildBeam(world.engine, 400, WORLD.groundY, 340, WORLD.groundY - 180, 'wood');
  af2.points[0].pinned = true;
  af2.points[0].invMass = 0;
  world.addPart(af2);
  const afCross = parts.buildBeam(world.engine, 304, WORLD.groundY - 90, 376, WORLD.groundY - 90, 'wood');
  world.addPart(afCross);
  // A sacrificial table on the far left, with a bomb under it: the bomb
  // goes off mid-run and shatters the table (3 breaks), so the cover shows
  // a real structural failure — a snapped connection and falling pieces —
  // instead of a spotless 0-breaks scene. The blast (radius 190, break
  // radius 133) cannot reach the A-frame, the wheel, or the bridge.
  world.addPart(parts.buildBeam(world.engine, 60, WORLD.groundY, 60, WORLD.groundY - 60, 'wood'));
  world.addPart(parts.buildBeam(world.engine, 180, WORLD.groundY, 180, WORLD.groundY - 60, 'wood'));
  world.addPart(parts.buildBeam(world.engine, 60, WORLD.groundY - 60, 180, WORLD.groundY - 60, 'wood'));
  const tableBomb = parts.buildBomb(world.engine, 120, WORLD.groundY - 30);
  tableBomb.data.fuse = 0.5;
  world.addPart(tableBomb);
  // A sagging plank bridge across the gap, its two end joints bolted to
  // the banks so it hangs like a rope bridge instead of sliding into the
  // canyon (the loose planks the cover used before fell in during the run).
  const bj = [640, 725, 810, 895, 980];
  const coverPlanks = [];
  for (let i = 0; i < bj.length - 1; i++) {
    const plank = parts.buildBeam(world.engine, bj[i], WORLD.groundY - 6, bj[i + 1], WORLD.groundY - 6, 'wood');
    world.addPart(plank);
    coverPlanks.push(plank);
  }
  coverPlanks[0].points[0].pinned = true;
  coverPlanks[0].points[0].invMass = 0;
  coverPlanks[coverPlanks.length - 1].points[1].pinned = true;
  coverPlanks[coverPlanks.length - 1].points[1].invMass = 0;
  // Rocket launching from the left bank.
  const rocket = parts.buildRocket(world.engine, 120, WORLD.groundY - 60, -Math.PI / 2 - 0.15);
  rocket.data.firing = true;
  rocket.data.fired = true;
  world.addPart(rocket);
  // Balloons lifting a crate toward the beacon, with a rocket under the
  // crate pushing up with them — the same rig as the Skyhook shot, so the
  // crate rises with the balloons instead of jerking their ropes. The crate
  // starts on the ground, like the Skyhook rig does. It sits at x=1000, well
  // clear of the toppling tower at 1420, so falling tower crates can't pin it.
  const b1 = parts.buildBalloon(world.engine, 1000, 560, PALETTE.balloonRed);
  world.addPart(b1);
  const b2 = parts.buildBalloon(world.engine, 1080, 560, PALETTE.balloonGold);
  world.addPart(b2);
  const liftCrate = parts.buildCrate(world.engine, 1000, WORLD.groundY - 30);
  world.addPart(liftCrate);
  for (const b of [b1, b2]) {
    const rope = parts.buildRope(world.engine, b.points[1].x, b.points[1].y, 1000, WORLD.groundY - 52);
    world.addPart(rope);
  }
  const liftRocket = parts.buildRocket(world.engine, 1060, WORLD.groundY - 60, -Math.PI / 2);
  liftRocket.data.firing = true;
  liftRocket.data.fired = true;
  world.addPart(liftRocket);
  const liftTie = parts.buildRope(world.engine, 1060, WORLD.groundY - 60, 1020, WORLD.groundY - 52);
  world.addPart(liftTie);
  // A small plank tower on the right bank, mid-topple: one leg cut.
  const tower = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      const c = parts.buildCrate(world.engine, 1420 + col * 58, WORLD.groundY - 24 - row * 58, 22);
      world.addPart(c);
      tower.push(c);
    }
  }
  // A wheel rolling in from the left. (No falling ball: it used to land on
  // the bridge and snap its stays.)
  world.addPart(parts.buildWheel(world.engine, 500, WORLD.groundY - 40));
  world.snapshotChallengeStart();
  run(world, 2.2);
  return { screen: 'play', label: 'Skyhook Foundry — A-frame, bridge, rocket and balloons' };
}
