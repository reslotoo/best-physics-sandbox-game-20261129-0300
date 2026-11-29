// Skyhook Foundry — input: mouse + keyboard.
// One job: turn pointer gestures into world edits for the active tool, and
// keyboard shortcuts into tool switches and sim controls. It never draws.

import { TOOLS, TUNING } from './config.js';
import * as parts from './parts.js';

const SNAP = 20;

export class Input {
  constructor(world, hooks) {
    this.world = world;
    this.hooks = hooks; // { onTool, onPause, onReset, onClear, onTest, onChallenge, onGravity, onWind, onTimeScale, onSnap }
    this.tool = 'beam';
    this.snap = true;
    this.drag = null; // {x0,y0,x,y,aiming}
    this.grabPoint = null;
    this.mouse = { x: 0, y: 0, down: false };
  }

  toWorld(clientX, clientY, canvas) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1600 / rect.width;
    const scaleY = 900 / rect.height;
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
  }

  snapPos(p) {
    if (!this.snap) return p;
    return { x: Math.round(p.x / SNAP) * SNAP, y: Math.round(p.y / SNAP) * SNAP };
  }

  setTool(id) {
    if (!TOOLS.some((t) => t.id === id)) return;
    this.tool = id;
    this.drag = null;
    this.grabPoint = null;
    this.hooks.onTool(id);
  }

  pointerDown(pos) {
    const w = this.world;
    const p = this.snapPos(pos);
    this.mouse.down = true;
    if (this.tool === 'grab') {
      this.grabPoint = parts.nearestPoint(w.engine, pos.x, pos.y, 40);
      return;
    }
    if (this.tool === 'erase') {
      const n = w.removePartsAt(pos.x, pos.y, 26);
      if (n > 0) this.hooks.onErase?.();
      this.drag = { x0: pos.x, y0: pos.y, x: pos.x, y: pos.y, erasing: true };
      return;
    }
    if (this.tool === 'beam' || this.tool === 'plank' || this.tool === 'rope' || this.tool === 'spring') {
      this.drag = { x0: p.x, y0: p.y, x: p.x, y: p.y };
      return;
    }
    if (this.tool === 'rocket') {
      this.drag = { x0: pos.x, y0: pos.y, x: pos.x, y: pos.y, aiming: true };
      return;
    }
    // Click-to-spawn tools.
    this.spawnAt(this.tool, pos);
  }

  pointerMove(pos) {
    this.mouse.x = pos.x;
    this.mouse.y = pos.y;
    const w = this.world;
    if (this.drag?.erasing) {
      w.removePartsAt(pos.x, pos.y, 26);
      return;
    }
    if (this.drag) {
      const p = this.snapPos(pos);
      this.drag.x = this.drag.aiming ? pos.x : p.x;
      this.drag.y = this.drag.aiming ? pos.y : p.y;
      return;
    }
    if (this.grabPoint) {
      const gp = this.grabPoint;
      gp.x = pos.x;
      gp.y = pos.y;
      gp.px = pos.x;
      gp.py = pos.y;
    }
  }

  pointerUp(pos) {
    const w = this.world;
    this.mouse.down = false;
    if (this.grabPoint) { this.grabPoint = null; return; }
    const d = this.drag;
    this.drag = null;
    if (!d || d.erasing) return;
    const p = this.snapPos(pos);
    if (d.aiming) {
      const dx = d.x0 - d.x;
      const dy = d.y0 - d.y;
      const angle = Math.atan2(dy, dx);
      const r = parts.buildRocket(w.engine, d.x0, d.y0, angle);
      r.data.firing = true;
      r.data.fired = true;
      w.addPart(r);
      this.hooks.onSpawn?.('rocket');
      return;
    }
    const len = Math.hypot(p.x - d.x0, p.y - d.y0);
    if (len < 24) return; // a tap is not a beam
    let part = null;
    if (this.tool === 'beam') part = parts.buildBeam(w.engine, d.x0, d.y0, p.x, p.y, 'steel');
    else if (this.tool === 'plank') part = parts.buildBeam(w.engine, d.x0, d.y0, p.x, p.y, 'wood');
    else if (this.tool === 'rope') part = parts.buildRope(w.engine, d.x0, d.y0, p.x, p.y);
    else if (this.tool === 'spring') part = parts.buildSpring(w.engine, d.x0, d.y0, p.x, p.y);
    if (part) {
      w.addPart(part);
      this.hooks.onSpawn?.(this.tool);
    }
  }

  spawnAt(tool, pos) {
    const w = this.world;
    let part = null;
    if (tool === 'ball') part = parts.buildBall(w.engine, pos.x, pos.y);
    else if (tool === 'wheel') part = parts.buildWheel(w.engine, pos.x, pos.y);
    else if (tool === 'crate') part = parts.buildCrate(w.engine, pos.x, pos.y);
    else if (tool === 'balloon') {
      const colors = ['#e5484d', '#4d8fd1', '#f2c14e'];
      part = parts.buildBalloon(w.engine, pos.x, pos.y, colors[w.partCount() % 3]);
    } else if (tool === 'bomb') part = parts.buildBomb(w.engine, pos.x, pos.y);
    else if (tool === 'anchor') part = parts.buildAnchor(w.engine, pos.x, pos.y);
    if (part) {
      w.addPart(part);
      this.hooks.onSpawn?.(tool);
    }
  }

  key(key) {
    const k = key.toLowerCase();
    const byKey = TOOLS.find((t) => t.key.toLowerCase() === k);
    if (byKey) { this.setTool(byKey.id); return; }
    if (k === ' ') { this.hooks.onPause(); return; }
    if (k === 'r') { this.hooks.onReset(); return; }
    if (k === 'c') { this.hooks.onClear(); return; }
    if (k === 's') { this.snap = !this.snap; this.hooks.onSnap(this.snap); return; }
    if (k === 't') { this.hooks.onTest(); return; }
    if (k === '1' || k === '2' || k === '3') {
      // challenge shortcuts are handled by the HUD buttons; ignore here.
    }
  }
}
