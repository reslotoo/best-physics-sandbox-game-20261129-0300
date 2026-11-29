// Skyhook Foundry — config: world size, palette, tools, materials, tuning.
// One job: every number the rest of the game reads lives here.

export const WORLD = {
  width: 1600,
  height: 900,
  groundY: 780,
  // Canyon gap the Bridge challenge must span (x range with no ground).
  gapLeft: 640,
  gapRight: 980,
  gapFloorY: 900,
  gravity: 900, // px/s^2
  wind: 0, // px/s^2, set by the slider
  timeScale: 1,
  solverIterations: 6,
};

// Dusk-foundry palette: deep indigo sky, amber horizon, warm steel.
export const PALETTE = {
  skyTop: '#1b2140',
  skyMid: '#3a2b52',
  skyLow: '#c96f3b',
  horizon: '#f2a65a',
  groundFill: '#2c2118',
  groundTop: '#4a3423',
  groundEdge: '#6b4a2f',
  steelDark: '#3d4450',
  steel: '#5b6675',
  steelLight: '#8b98ab',
  wood: '#a9713a',
  woodDark: '#7d5023',
  woodLight: '#d19a5b',
  rope: '#c9b18a',
  rubber: '#23262e',
  hudBg: 'rgba(16, 18, 34, 0.88)',
  hudBorder: '#f2a65a',
  text: '#f5ead6',
  textDim: '#b9a98f',
  accent: '#f2a65a',
  danger: '#e5484d',
  ok: '#7ec850',
  balloonRed: '#e5484d',
  balloonBlue: '#4d8fd1',
  balloonGold: '#f2c14e',
};

export const MATERIALS = {
  wood: { density: 1.0, breakStrain: 0.22, restitution: 0.15, friction: 0.6 },
  steel: { density: 2.6, breakStrain: 0.5, restitution: 0.1, friction: 0.45 },
  rubber: { density: 0.8, breakStrain: 0.6, restitution: 0.72, friction: 0.85 },
  rope: { density: 0.25, breakStrain: 0.8, restitution: 0.0, friction: 0.4 },
};

// Tool ids in toolbar order. Keys 1..9,0,G,E select them.
export const TOOLS = [
  { id: 'beam', label: 'Beam', key: '1', hint: 'Drag: steel beam between two points' },
  { id: 'plank', label: 'Plank', key: '2', hint: 'Drag: light wood plank' },
  { id: 'ball', label: 'Ball', key: '3', hint: 'Click: drop a rubber ball' },
  { id: 'wheel', label: 'Wheel', key: '4', hint: 'Click: drop a rolling wheel' },
  { id: 'crate', label: 'Crate', key: '5', hint: 'Click: drop a wooden crate' },
  { id: 'balloon', label: 'Balloon', key: '6', hint: 'Click: balloon (lifts what it ties to)' },
  { id: 'rocket', label: 'Rocket', key: '7', hint: 'Click: rocket, drag to aim, fires on release' },
  { id: 'bomb', label: 'Bomb', key: '8', hint: 'Click: bomb, 3 s fuse' },
  { id: 'rope', label: 'Rope', key: '9', hint: 'Drag: rope between two points' },
  { id: 'spring', label: 'Spring', key: '0', hint: 'Drag: spring between two points' },
  { id: 'anchor', label: 'Anchor', key: 'A', hint: 'Click: pin a sky anchor point' },
  { id: 'grab', label: 'Grab', key: 'G', hint: 'Drag parts around' },
  { id: 'erase', label: 'Erase', key: 'E', hint: 'Click a part to remove it' },
];

export const TUNING = {
  pointRadius: 5,
  ballRadius: 16,
  wheelRadius: 26,
  crateHalf: 22,
  balloonLift: 8600, // upward accel px/s^2 on the balloon point
  balloonRadius: 30,
  rocketThrust: 3000,
  rocketFuel: 2.4, // seconds
  bombFuse: 3.0,
  bombRadius: 190,
  bombImpulse: 1500,
  maxParts: 400,
  breakSpark: 8,
};
