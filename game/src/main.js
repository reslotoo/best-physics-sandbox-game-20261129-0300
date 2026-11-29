// Skyhook Foundry — bootstrap and game loop.
// One job: wire the canvas, HUD, input, world and renderer together; run the
// loop; stage ?shot= scenes for screenshots. All game rules live elsewhere.

import { WORLD, TOOLS, PALETTE } from './config.js';
import { makeRng } from './random.js';
import { World } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { setChallenge, CHALLENGES } from './challenges.js';
import { stageShot } from './shots.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = parseInt(params.get('seed') || '1', 10) || 1;

const rng = makeRng(shotName ? seed : (Date.now() % 2147483647));
const world = new World(rng);
const renderer = new Renderer($('game'));
const sounds = new SoundBank();
const input = new Input(world, {
  onTool: (id) => refreshToolbar(),
  onSpawn: (kind) => { sounds.place(); updateStats(); },
  onErase: () => updateStats(),
  onPause: () => togglePause(),
  onReset: () => resetChallenge(),
  onClear: () => { world.clearParts(); world.snapshotChallengeStart(); updateStats(); },
  onTest: () => {
    if (world.mode === 'bridge' && world.challenge?.state === 'idle') {
      CHALLENGES.bridge.startTest(world);
      updateChallengePanel();
    }
  },
  onSnap: (on) => { $('snap-state').textContent = on ? 'ON' : 'OFF'; },
  onGravity: () => {},
  onWind: () => {},
  onTimeScale: () => {},
});

let lastChallengeState = '';
let wonAnnounced = false;

// ---- HUD: toolbar ---------------------------------------------------------
const toolbar = $('toolbar');
for (const tool of TOOLS) {
  const btn = document.createElement('button');
  btn.className = 'tool';
  btn.dataset.tool = tool.id;
  btn.title = `${tool.label} [${tool.key}] — ${tool.hint}`;
  btn.innerHTML = `<span class="tool-key">${tool.key}</span><span class="tool-label">${tool.label}</span>`;
  btn.addEventListener('click', () => input.setTool(tool.id));
  toolbar.appendChild(btn);
}

function refreshToolbar() {
  for (const btn of toolbar.querySelectorAll('.tool')) {
    btn.classList.toggle('active', btn.dataset.tool === input.tool);
    btn.setAttribute('aria-pressed', btn.dataset.tool === input.tool ? 'true' : 'false');
  }
  const tool = TOOLS.find((t) => t.id === input.tool);
  $('hint').textContent = tool ? `${tool.label}: ${tool.hint}` : '';
}

// ---- HUD: challenge bar ---------------------------------------------------
const challengeBar = $('challenges');
for (const [id, def] of Object.entries(CHALLENGES)) {
  const btn = document.createElement('button');
  btn.className = 'challenge';
  btn.dataset.challenge = id;
  btn.textContent = def.name;
  btn.title = def.brief;
  btn.addEventListener('click', () => selectChallenge(id));
  challengeBar.appendChild(btn);
}

function selectChallenge(id) {
  setChallenge(world, id);
  wonAnnounced = false;
  lastChallengeState = '';
  for (const btn of challengeBar.querySelectorAll('.challenge')) {
    btn.classList.toggle('active', btn.dataset.challenge === id);
  }
  $('test-btn').style.display = id === 'bridge' ? '' : 'none';
  updateChallengePanel();
  updateStats();
}

function resetChallenge() {
  selectChallenge(world.mode);
}

// ---- HUD: controls --------------------------------------------------------
$('pause-btn').addEventListener('click', togglePause);
$('reset-btn').addEventListener('click', resetChallenge);
$('hard-btn').addEventListener('click', () => {
  world.hard = !world.hard;
  $('hard-btn').textContent = world.hard ? 'Hard: ON' : 'Hard: OFF';
  $('hard-btn').classList.toggle('primary', world.hard);
  resetChallenge();
});
$('clear-btn').addEventListener('click', () => { world.clearParts(); world.snapshotChallengeStart(); updateStats(); });
$('test-btn').addEventListener('click', () => {
  if (world.mode === 'bridge' && world.challenge?.state === 'idle') {
    CHALLENGES.bridge.startTest(world);
    updateChallengePanel();
  }
});
$('sound-btn').addEventListener('click', () => {
  sounds.enabled = !sounds.enabled;
  $('sound-btn').textContent = sounds.enabled ? 'Sound: on' : 'Sound: off';
});
$('gravity').addEventListener('input', (e) => {
  world.engine.gravity = parseInt(e.target.value, 10);
  $('gravity-val').textContent = `${e.target.value}`;
});
$('wind').addEventListener('input', (e) => {
  world.engine.wind = parseInt(e.target.value, 10);
  $('wind-val').textContent = `${e.target.value}`;
});
$('speed').addEventListener('input', (e) => {
  WORLD.timeScale = parseFloat(e.target.value);
  $('speed-val').textContent = `${WORLD.timeScale.toFixed(1)}×`;
});
$('snap-btn').addEventListener('click', () => {
  input.snap = !input.snap;
  $('snap-state').textContent = input.snap ? 'ON' : 'OFF';
});

function togglePause() {
  world.paused = !world.paused;
  $('pause-btn').textContent = world.paused ? '▶ Resume' : '⏸ Pause';
}

// ---- HUD: live readouts ----------------------------------------------------
function updateStats() {
  $('stat-parts').textContent = `${world.partCount()} parts`;
  $('stat-integrity').textContent = `Connections intact: ${world.stats.integrity}%`;
  $('stat-breaks').textContent = `${world.stats.breaks} broken`;
}

function updateChallengePanel() {
  const c = world.challenge;
  if (!c) return;
  $('challenge-name').textContent = c.name;
  $('challenge-brief').textContent = c.message;
  const bar = $('challenge-progress');
  const pct = Math.round((c.progress || 0) * 100);
  bar.style.width = `${pct}%`;
  const badge = $('challenge-badge');
  if (c.state === 'won') {
    badge.textContent = `★ ${c.stars} / 3 — WON`;
    badge.className = 'badge won';
  } else if (c.state === 'failed') {
    badge.textContent = 'FAILED — press R to retry';
    badge.className = 'badge failed';
  } else if (c.state === 'testing') {
    badge.textContent = 'LOAD TEST…';
    badge.className = 'badge testing';
  } else {
    badge.textContent = c.id === 'free' ? 'FREE BUILD' : 'IN PROGRESS';
    badge.className = 'badge';
  }
  if (c.state === 'won' && !wonAnnounced) {
    wonAnnounced = true;
    sounds.win();
  }
}

// ---- Pointer + keyboard ---------------------------------------------------
const canvas = $('game');
canvas.addEventListener('pointerdown', (e) => {
  sounds.ensure();
  canvas.setPointerCapture(e.pointerId);
  input.pointerDown(input.toWorld(e.clientX, e.clientY, canvas));
});
canvas.addEventListener('pointermove', (e) => {
  input.pointerMove(input.toWorld(e.clientX, e.clientY, canvas));
});
canvas.addEventListener('pointerup', (e) => {
  input.pointerUp(input.toWorld(e.clientX, e.clientY, canvas));
});
canvas.addEventListener('pointercancel', () => { input.drag = null; input.grabPoint = null; });
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  if (e.key === ' ') e.preventDefault();
  input.key(e.key);
});
window.addEventListener('resize', () => renderer.resize());

// ---- Boot -----------------------------------------------------------------
renderer.resize();
selectChallenge('free');
refreshToolbar();
updateStats();
updateChallengePanel();
$('status').textContent = 'Skyhook Foundry loaded. Pick a tool and build.';

if (shotName) {
  // Screenshot mode: stage the scene synchronously, draw one frame, and
  // mark the page ready so a headless screenshot waits for the real frame.
  const info = stageShot(shotName, world);
  document.title = `Skyhook Foundry — ${info.label}`;
  updateStats();
  updateChallengePanel();
  renderer.draw(world, input, 2.2);
  document.documentElement.setAttribute('data-shot-ready', 'true');
  document.documentElement.setAttribute('data-shot', shotName);
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= 1 / 60) {
      world.step(1 / 60);
      acc -= 1 / 60;
    }
    renderer.draw(world, input, now / 1000);
    // Sound hooks: break / land events from the last step.
    for (const ev of world.engine.events) {
      if (ev.type === 'break') sounds.snap();
      else if (ev.type === 'land') sounds.thud(ev.power);
    }
    if (world.challenge && world.challenge.state !== lastChallengeState) {
      lastChallengeState = world.challenge.state;
      updateChallengePanel();
    }
    updateStatsThrottled(now);
    requestAnimationFrame(frame);
  }
  let lastStats = 0;
  function updateStatsThrottled(now) {
    if (now - lastStats > 200) {
      lastStats = now;
      updateStats();
      updateChallengePanel();
    }
  }
  requestAnimationFrame(frame);
}
