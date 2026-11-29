// Skyhook Foundry — renderer.
// One job: draw the whole scene on the canvas each frame — dusk sky, ground,
// beacon, parts (with stress colouring), particles, drag preview. The DOM
// toolbar/HUD is index.html's job; this file only paints the canvas.

import { WORLD, PALETTE, TUNING } from './config.js';

function stressColor(strain, breakStrain) {
  // Green -> amber -> red as a constraint approaches its breaking strain.
  const t = Math.min(1, strain / Math.max(0.05, breakStrain));
  if (t < 0.5) {
    const u = t / 0.5;
    return mixColor('#7ec850', '#f2c14e', u);
  }
  const u = (t - 0.5) / 0.5;
  return mixColor('#f2c14e', '#e5484d', u);
}

function mixColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const out = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${out[0]},${out[1]},${out[2]})`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.stars = [];
    for (let i = 0; i < 90; i++) {
      this.stars.push({
        x: (i * 173.3) % WORLD.width,
        y: ((i * 97.7) % 320) + 10,
        r: 0.6 + ((i * 7) % 10) / 8,
        tw: (i % 5) * 0.7,
      });
    }
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth || 1600;
    const h = this.canvas.clientHeight || 900;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(this.canvas.width / WORLD.width, 0, 0, this.canvas.height / WORLD.height, 0, 0);
  }

  draw(world, input, time) {
    const ctx = this.ctx;
    const W = WORLD.width;
    const H = WORLD.height;
    ctx.save();
    if (world.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
    }

    this.drawSky(ctx, time);
    this.drawBeacon(ctx, time, world);
    this.drawGround(ctx);
    this.drawSkyBeam(ctx);
    this.drawParts(ctx, world, time);
    this.drawParticles(ctx, world);
    this.drawDragPreview(ctx, input);
    ctx.restore();
  }

  drawSky(ctx, time) {
    const g = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(0.82, PALETTE.skyLow);
    g.addColorStop(1, PALETTE.horizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    // Stars (upper sky only) with a slow twinkle.
    ctx.fillStyle = '#ffffff';
    for (const s of this.stars) {
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(time * 0.8 + s.tw);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Low sun + far crane silhouettes on the horizon.
    ctx.fillStyle = 'rgba(242, 166, 90, 0.9)';
    ctx.beginPath();
    ctx.arc(1380, 640, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(27, 33, 64, 0.55)';
    ctx.fillRect(90, 560, 14, 220);
    ctx.fillRect(90, 560, 150, 12);
    ctx.fillRect(96, 600, 8, 180);
    ctx.fillRect(1480, 600, 12, 180);
    ctx.fillRect(1480, 600, -110, 10);
  }

  drawBeacon(ctx, time, world) {
    const b = world.beaconPos();
    const pulse = 1 + 0.08 * Math.sin(time * 2.2);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = 'rgba(242, 193, 78, 0.35)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, b.r + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#f2c14e';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SKY BEACON', b.x, b.y + b.r + 20);
  }

  drawGround(ctx) {
    const g = WORLD.groundY;
    ctx.fillStyle = PALETTE.groundFill;
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(WORLD.gapLeft, g);
    ctx.lineTo(WORLD.gapLeft, WORLD.gapFloorY);
    ctx.lineTo(WORLD.gapRight, WORLD.gapFloorY);
    ctx.lineTo(WORLD.gapRight, g);
    ctx.lineTo(WORLD.width, g);
    ctx.lineTo(WORLD.width, WORLD.height);
    ctx.lineTo(0, WORLD.height);
    ctx.closePath();
    ctx.fill();
    // Top crust + rivet dots on the plateaus.
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(0, g, WORLD.gapLeft, 10);
    ctx.fillRect(WORLD.gapRight, g, WORLD.width - WORLD.gapRight, 10);
    ctx.fillStyle = PALETTE.groundEdge;
    for (let x = 20; x < WORLD.gapLeft; x += 60) {
      ctx.fillRect(x, g + 16, 26, 4);
    }
    for (let x = WORLD.gapRight + 20; x < WORLD.width; x += 60) {
      ctx.fillRect(x, g + 16, 26, 4);
    }
    // Canyon walls: hazard stripes.
    ctx.save();
    ctx.beginPath();
    ctx.rect(WORLD.gapLeft - 4, g, 8, WORLD.gapFloorY - g);
    ctx.rect(WORLD.gapRight - 4, g, 8, WORLD.gapFloorY - g);
    ctx.clip();
    ctx.fillStyle = '#e8b13c';
    for (let y = g; y < WORLD.gapFloorY; y += 18) {
      ctx.fillRect(WORLD.gapLeft - 4, y, 8, 9);
      ctx.fillRect(WORLD.gapRight - 4, y + 9, 8, 9);
    }
    ctx.restore();
    ctx.fillStyle = '#241a12';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THE GAP', (WORLD.gapLeft + WORLD.gapRight) / 2, WORLD.gapFloorY - 12);
  }

  drawSkyBeam(ctx) {
    // The high steel beam across the yard (a static segment at y=210).
    ctx.strokeStyle = PALETTE.steelDark;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(180, 210);
    ctx.lineTo(520, 210);
    ctx.stroke();
    ctx.fillStyle = PALETTE.steelLight;
    for (let x = 200; x <= 500; x += 50) {
      ctx.beginPath();
      ctx.arc(x, 210, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SKY BEAM — tie ropes here', 530, 196);
  }

  drawParts(ctx, world) {
    for (const part of world.partsList) {
      // A part whose every constraint snapped is destroyed: its points are
      // free debris now, and drawing a line between them stretches a "ghost
      // beam" across the scene (the cover's table bomb exposed this — its
      // broken beam rendered 570 px long, lying across the whole left bank).
      // Crates need all six edges gone before they vanish; balloons keep
      // rendering from their points even if their tie rope snaps.
      const dead = part.constraints.length && part.constraints.every((c) => c.broken);
      if (dead && (part.kind === 'beam' || part.kind === 'plank' || part.kind === 'rope' || part.kind === 'spring' || part.kind === 'crate')) continue;
      if (part.kind === 'beam' || part.kind === 'plank') this.drawBar(ctx, part);
      else if (part.kind === 'ball') this.drawBall(ctx, part);
      else if (part.kind === 'wheel') this.drawWheel(ctx, part);
      else if (part.kind === 'crate') this.drawCrate(ctx, part);
      else if (part.kind === 'balloon') this.drawBalloon(ctx, part);
      else if (part.kind === 'rocket') this.drawRocket(ctx, part);
      else if (part.kind === 'bomb') this.drawBomb(ctx, part);
      else if (part.kind === 'rope') this.drawLine(ctx, part, PALETTE.rope, 2);
      else if (part.kind === 'spring') this.drawSpring(ctx, part);
      else if (part.kind === 'anchor') this.drawAnchor(ctx, part);
    }
  }

  drawBar(ctx, part) {
    const c = part.constraints[0];
    if (!c) return;
    const a = c.a;
    const b = c.b;
    const steel = part.data.material === 'steel';
    const col = steel ? PALETTE.steel : stressColor(c.strain, c.breakStrain);
    const w = c.width;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (steel) {
      // Rivets along a steel beam.
      ctx.fillStyle = PALETTE.steelLight;
      const n = Math.max(2, Math.floor(len / 46));
      for (let i = 1; i < n; i++) {
        ctx.beginPath();
        ctx.arc(a.x + (dx * i) / n, a.y + (dy * i) / n, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Wood grain: a thin darker line down the middle.
      ctx.strokeStyle = 'rgba(125, 80, 35, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(a.x + nx * 1.5, a.y + ny * 1.5);
      ctx.lineTo(b.x + nx * 1.5, b.y + ny * 1.5);
      ctx.stroke();
    }
    // Joint bolts.
    ctx.fillStyle = '#2c2118';
    for (const p of [a, b]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBall(ctx, part) {
    const p = part.points[0];
    ctx.fillStyle = '#c9404d';
    ctx.beginPath();
    ctx.arc(p.x, p.y, TUNING.ballRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7e2430';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, TUNING.ballRadius - 5, 0.4, 1.6);
    ctx.stroke();
  }

  drawWheel(ctx, part) {
    const hub = part.points[0];
    const rim = part.points[1];
    ctx.fillStyle = PALETTE.rubber;
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, TUNING.wheelRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#565d6b';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Spokes rotate with the rim point.
    const ang = Math.atan2(rim.y - hub.y, rim.x - hub.x);
    ctx.strokeStyle = '#c9b18a';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const a = ang + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(hub.x + Math.cos(a) * (TUNING.wheelRadius - 4), hub.y + Math.sin(a) * (TUNING.wheelRadius - 4));
      ctx.stroke();
    }
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(hub.x, hub.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawCrate(ctx, part) {
    const pts = part.points;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = PALETTE.wood;
    ctx.fill();
    ctx.strokeStyle = PALETTE.woodDark;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.moveTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.stroke();
  }

  drawBalloon(ctx, part) {
    const lift = part.points[0];
    const basket = part.points[1];
    const col = part.data.color || PALETTE.balloonRed;
    // Rope from envelope to basket.
    ctx.strokeStyle = PALETTE.rope;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lift.x - 12, lift.y + 18);
    ctx.lineTo(basket.x - 6, basket.y - 4);
    ctx.moveTo(lift.x + 12, lift.y + 18);
    ctx.lineTo(basket.x + 6, basket.y - 4);
    ctx.stroke();
    // Envelope.
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(lift.x, lift.y, 26, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(lift.x - 8, lift.y - 10, 7, 12, -0.4, 0, Math.PI * 2);
    ctx.fill();
    // Basket.
    ctx.fillStyle = '#7d5023';
    ctx.fillRect(basket.x - 8, basket.y - 6, 16, 14);
    ctx.strokeStyle = '#4a2f14';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(basket.x - 8, basket.y - 6, 16, 14);
  }

  drawRocket(ctx, part) {
    const p = part.points[0];
    const a = part.data.angle;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a + Math.PI / 2);
    if (part.data.firing && part.data.fuel > 0) {
      // Flame.
      const fl = 22 + Math.random() * 14;
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(-6, 12);
      ctx.lineTo(0, 12 + fl);
      ctx.lineTo(6, 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e5484d';
      ctx.beginPath();
      ctx.moveTo(-3, 12);
      ctx.lineTo(0, 12 + fl * 0.55);
      ctx.lineTo(3, 12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#dfe6ef';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(8, 6);
    ctx.lineTo(5, 14);
    ctx.lineTo(-5, 14);
    ctx.lineTo(-8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5b6675';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#e5484d';
    ctx.beginPath();
    ctx.arc(0, -2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawBomb(ctx, part) {
    const p = part.points[0];
    const urgent = part.data.fuse < 1;
    ctx.fillStyle = urgent && Math.floor(performance.now() / 120) % 2 === 0 ? '#e5484d' : '#23262e';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#565d6b';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Fuse + spark.
    ctx.strokeStyle = '#c9b18a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + 6, p.y - 9);
    ctx.quadraticCurveTo(p.x + 12, p.y - 16, p.x + 8, p.y - 20);
    ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(p.x + 8, p.y - 20, 3 + Math.random() * 2, 0, Math.PI * 2);
    ctx.fill();
    // Fuse countdown ring.
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 17, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * part.data.fuse) / TUNING.bombFuse);
    ctx.stroke();
  }

  drawLine(ctx, part, color, width) {
    const a = part.points[0];
    const b = part.points[1];
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    // Slight sag for ropes.
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 + (part.kind === 'rope' ? 8 : 0);
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.stroke();
  }

  drawSpring(ctx, part) {
    const a = part.points[0];
    const b = part.points[1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const coils = 7;
    ctx.strokeStyle = '#c9d4e2';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < coils; i++) {
      const t = i / coils;
      const off = i % 2 === 0 ? 7 : -7;
      ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
    }
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  drawAnchor(ctx, part) {
    const p = part.points[0];
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7d5a17';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#2c2118';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚓', p.x, p.y + 3);
  }

  drawParticles(ctx, world) {
    for (const pt of world.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = pt.kind === 'smoke' ? a * 0.4 : a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (pt.kind === 'smoke' ? 1 + (1 - a) : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawDragPreview(ctx, input) {
    const d = input?.drag;
    if (!d || d.erasing) return;
    if (d.aiming) {
      // Rocket aim arrow.
      const ang = Math.atan2(d.y0 - d.y, d.x0 - d.x);
      ctx.save();
      ctx.translate(d.x0, d.y0);
      ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(242, 166, 90, 0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(90, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(242, 166, 90, 0.9)';
      ctx.beginPath();
      ctx.moveTo(90, 0);
      ctx.lineTo(76, -7);
      ctx.lineTo(76, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }
    const len = Math.hypot(d.x - d.x0, d.y - d.y0);
    if (len < 4) return;
    ctx.strokeStyle = 'rgba(245, 234, 214, 0.85)';
    ctx.lineWidth = input.tool === 'beam' ? 9 : input.tool === 'plank' ? 7 : 2;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(d.x0, d.y0);
    ctx.lineTo(d.x, d.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(len)} px`, d.x + 10, d.y - 8);
  }
}
