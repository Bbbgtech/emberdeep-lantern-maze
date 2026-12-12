// Emberdeep rendering: stone corridors lit by a flickering lantern,
// fog-of-war memory, a filling map, and the gate's glow.
import { DIFFICULTIES } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_WIN = 'win';
export const SCREEN_PAUSE = 'pause';

const INK = '#0a1210';
const PARCHMENT = '#e8dcc0';
const AMBER = '#ffb347';
const EMBER = '#ff7a2f';

function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const cs = Math.floor((seconds % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${cs}`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camX = 0;
    this.camY = 0;
    this.motes = [];
    for (let i = 0; i < 70; i += 1) {
      this.motes.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, v: 0.008 + Math.random() * 0.03, p: Math.random() * 6.28 });
    }
    this.bursts = [];
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.tile = Math.max(34, Math.min(64, Math.min(this.w, this.h) / 11));
  }

  burst(x, y, color) {
    for (let i = 0; i < 22; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.4 + Math.random() * 1.6;
      this.bursts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6, life: 1, color });
    }
  }

  draw(world, screen, now, ui) {
    const { ctx, w, h, tile } = this;
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, w, h);
    const p = world.player;
    const mazeW = world.maze.width * tile;
    const mazeH = world.maze.height * tile;
    const clampCam = (v, mazeSize, view) => (mazeSize <= view ? (mazeSize - view) / 2 : Math.max(-tile, Math.min(mazeSize - view + tile, v)));
    const targetX = clampCam((p.px + 0.5) * tile - w / 2, mazeW, w);
    const targetY = clampCam((p.py + 0.5) * tile - h / 2, mazeH, h);
    if (ui.snapCamera) {
      this.camX = targetX;
      this.camY = targetY;
    } else {
      this.camX += (targetX - this.camX) * 0.12;
      this.camY += (targetY - this.camY) * 0.12;
    }
    this.drawMaze(world, now);
    this.drawDarkness(world, now);
    this.drawMotes(now);
    if (screen !== SCREEN_TITLE) {
      this.drawHud(world, ui);
      this.drawMap(world);
      this.drawCompass(world);
    }
    if (screen === SCREEN_TITLE) this.drawTitle(world, ui, now);
    if (screen === SCREEN_WIN) this.drawWin(world, ui);
    if (screen === SCREEN_PAUSE) this.drawPause(ui);
    if (ui.touch) this.drawPad(ui);
  }

  cellXY(cx, cy) {
    return [cx * this.tile - this.camX, cy * this.tile - this.camY];
  }

  drawMaze(world, now) {
    const { ctx, tile } = this;
    const maze = world.maze;
    const x0 = Math.max(0, Math.floor(this.camX / tile) - 1);
    const y0 = Math.max(0, Math.floor(this.camY / tile) - 1);
    const x1 = Math.min(maze.width - 1, Math.ceil((this.camX + this.w) / tile) + 1);
    const y1 = Math.min(maze.height - 1, Math.ceil((this.camY + this.h) / tile) + 1);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cx = x0; cx <= x1; cx += 1) {
        const [sx, sy] = this.cellXY(cx, cy);
        const v = hash(cx, cy);
        // Stone floor with worn variation and cracks.
        ctx.fillStyle = `rgb(${26 + v * 10}, ${38 + v * 12}, ${36 + v * 10})`;
        ctx.fillRect(sx, sy, tile + 1, tile + 1);
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx + 0.5, sy + 0.5, tile - 1, tile - 1);
        if (v > 0.72) {
          ctx.strokeStyle = 'rgba(0,0,0,0.35)';
          ctx.beginPath();
          ctx.moveTo(sx + tile * v, sy + tile * 0.2);
          ctx.lineTo(sx + tile * (1 - v * 0.6), sy + tile * 0.55);
          ctx.lineTo(sx + tile * v * 0.7, sy + tile * 0.85);
          ctx.stroke();
        }
        if (v < 0.14) {
          ctx.fillStyle = 'rgba(120,160,130,0.20)';
          ctx.beginPath();
          ctx.ellipse(sx + tile * (0.25 + v), sy + tile * 0.8, tile * 0.22, tile * 0.1, 0, 0, 6.29);
          ctx.fill();
        }
      }
    }
    // Gate portal.
    this.drawGate(world, now);
    // Shards.
    for (const shard of world.shards.values()) {
      if (!shard.taken) this.drawShard(shard, now);
    }
    // Start marker: a worn ring of stones.
    const [stx, sty] = this.cellXY(world.start.x, world.start.y);
    ctx.strokeStyle = 'rgba(232,220,192,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(stx + tile / 2, sty + tile / 2, tile * 0.3, 0, 6.29);
    ctx.stroke();
    // Walls: thick stone with a lit top edge.
    const wall = Math.max(7, tile * 0.18);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cx = x0; cx <= x1; cx += 1) {
        const cell = maze.at(cx, cy);
        const [sx, sy] = this.cellXY(cx, cy);
        const v = hash(cx * 3 + 1, cy * 5 + 2);
        const body = `rgb(${52 + v * 16}, ${66 + v * 16}, ${62 + v * 14})`;
        const top = `rgb(${96 + v * 22}, ${112 + v * 20}, ${100 + v * 18})`;
        const drawWall = (wx, wy, ww, wh, horizontal) => {
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fillRect(wx + 2, wy + 3, ww, wh);
          ctx.fillStyle = body;
          ctx.fillRect(wx, wy, ww, wh);
          ctx.fillStyle = top;
          if (horizontal) ctx.fillRect(wx, wy, ww, Math.max(2, wall * 0.34));
          else ctx.fillRect(wx, wy, Math.max(2, wall * 0.34), wh);
          ctx.strokeStyle = 'rgba(0,0,0,0.4)';
          ctx.lineWidth = 1;
          ctx.strokeRect(wx + 0.5, wy + 0.5, ww - 1, wh - 1);
        };
        if (cell.n) drawWall(sx - wall / 2, sy - wall / 2, tile + wall, wall, true);
        if (cell.w) drawWall(sx - wall / 2, sy - wall / 2, wall, tile + wall, false);
        if (cy === maze.height - 1 && cell.s) drawWall(sx - wall / 2, sy + tile - wall / 2, tile + wall, wall, true);
        if (cx === maze.width - 1 && cell.e) drawWall(sx + tile - wall / 2, sy - wall / 2, wall, tile + wall, false);
      }
    }
    this.drawPlayer(world, now);
    this.drawBursts();
  }

  drawGate(world, now) {
    const { ctx, tile } = this;
    const [sx, sy] = this.cellXY(world.gate.x, world.gate.y);
    const cx = sx + tile / 2;
    const cy = sy + tile / 2;
    const pulse = 0.75 + Math.sin(now * 2.4) * 0.25;
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, tile * 1.5);
    glow.addColorStop(0, `rgba(255,190,90,${0.55 * pulse})`);
    glow.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - tile * 1.5, cy - tile * 1.5, tile * 3, tile * 3);
    // Stone arch with a swirling doorway.
    ctx.fillStyle = '#5d6f66';
    ctx.fillRect(cx - tile * 0.34, cy - tile * 0.42, tile * 0.14, tile * 0.84);
    ctx.fillRect(cx + tile * 0.2, cy - tile * 0.42, tile * 0.14, tile * 0.84);
    ctx.fillRect(cx - tile * 0.38, cy - tile * 0.5, tile * 0.76, tile * 0.16);
    const door = ctx.createLinearGradient(cx, cy - tile * 0.34, cx, cy + tile * 0.42);
    door.addColorStop(0, '#ffe9b0');
    door.addColorStop(0.55, '#ffb347');
    door.addColorStop(1, '#ff7a2f');
    ctx.fillStyle = door;
    ctx.beginPath();
    ctx.moveTo(cx - tile * 0.2, cy + tile * 0.42);
    ctx.lineTo(cx - tile * 0.2, cy - tile * 0.14);
    ctx.quadraticCurveTo(cx, cy - tile * 0.4, cx + tile * 0.2, cy - tile * 0.14);
    ctx.lineTo(cx + tile * 0.2, cy + tile * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,240,0.75)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i += 1) {
      const yy = cy - tile * 0.18 + i * tile * 0.2 + Math.sin(now * 3 + i * 2.1) * 2;
      ctx.beginPath();
      ctx.moveTo(cx - tile * 0.13, yy);
      ctx.quadraticCurveTo(cx, yy - tile * 0.09, cx + tile * 0.13, yy);
      ctx.stroke();
    }
  }

  drawShard(shard, now) {
    const { ctx, tile } = this;
    const [sx, sy] = this.cellXY(shard.x, shard.y);
    const cx = sx + tile / 2;
    const cy = sy + tile / 2 + Math.sin(now * 2.6 + shard.phase) * tile * 0.05;
    const r = tile * 0.17;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, tile * 0.55);
    glow.addColorStop(0, 'rgba(255,170,70,0.5)');
    glow.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - tile * 0.55, cy - tile * 0.55, tile * 1.1, tile * 1.1);
    ctx.fillStyle = EMBER;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.5);
    ctx.lineTo(cx + r * 0.75, cy);
    ctx.lineTo(cx, cy + r * 1.5);
    ctx.lineTo(cx - r * 0.75, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.5);
    ctx.lineTo(cx + r * 0.75, cy);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.fill();
  }

  drawPlayer(world, now) {
    const { ctx, tile } = this;
    const p = world.player;
    const [sx, sy] = this.cellXY(p.px, p.py);
    const cx = sx + tile / 2;
    const bob = p.moving ? Math.abs(Math.sin(now * 14)) * tile * 0.045 : Math.sin(now * 2) * tile * 0.012;
    const cy = sy + tile / 2 - bob;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(cx, sy + tile * 0.82, tile * 0.24, tile * 0.09, 0, 0, 6.29);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = '#274b43';
    ctx.beginPath();
    ctx.moveTo(cx, cy - tile * 0.34);
    ctx.quadraticCurveTo(cx + tile * 0.3, cy - tile * 0.1, cx + tile * 0.26, cy + tile * 0.34);
    ctx.quadraticCurveTo(cx, cy + tile * 0.42, cx - tile * 0.26, cy + tile * 0.34);
    ctx.quadraticCurveTo(cx - tile * 0.3, cy - tile * 0.1, cx, cy - tile * 0.34);
    ctx.fill();
    ctx.fillStyle = '#1d3a34';
    ctx.beginPath();
    ctx.moveTo(cx, cy - tile * 0.34);
    ctx.quadraticCurveTo(cx + tile * 0.3, cy - tile * 0.1, cx + tile * 0.26, cy + tile * 0.34);
    ctx.quadraticCurveTo(cx + tile * 0.08, cy + tile * 0.38, cx, cy + tile * 0.36);
    ctx.closePath();
    ctx.fill();
    // Hood and face in shadow.
    ctx.fillStyle = '#35685a';
    ctx.beginPath();
    ctx.arc(cx, cy - tile * 0.24, tile * 0.17, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#101c18';
    ctx.beginPath();
    ctx.arc(cx + p.dir.x * tile * 0.045, cy - tile * 0.21 + p.dir.y * tile * 0.03, tile * 0.105, 0, 6.29);
    ctx.fill();
    // Scarf.
    ctx.fillStyle = '#c96f2e';
    ctx.fillRect(cx - tile * 0.13, cy - tile * 0.1, tile * 0.26, tile * 0.07);
    // Lantern held out toward the facing direction.
    const lx = cx + p.dir.x * tile * 0.34 + (p.dir.y !== 0 ? tile * 0.2 : 0);
    const ly = cy + tile * 0.08 + p.dir.y * tile * 0.16;
    const flicker = 0.85 + Math.sin(now * 11) * 0.08 + Math.sin(now * 23.7) * 0.07;
    const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, tile * 0.85);
    glow.addColorStop(0, `rgba(255,205,110,${0.75 * flicker})`);
    glow.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - tile * 0.85, ly - tile * 0.85, tile * 1.7, tile * 1.7);
    ctx.strokeStyle = '#2b2b26';
    ctx.lineWidth = 2;
    ctx.strokeRect(lx - tile * 0.085, ly - tile * 0.11, tile * 0.17, tile * 0.24);
    ctx.fillStyle = '#ffdf9e';
    ctx.fillRect(lx - tile * 0.055, ly - tile * 0.07, tile * 0.11, tile * 0.16);
    ctx.beginPath();
    ctx.moveTo(lx, ly - tile * 0.11);
    ctx.lineTo(lx, ly - tile * 0.19);
    ctx.stroke();
  }

  drawBursts() {
    const { ctx, tile } = this;
    this.bursts = this.bursts.filter((b) => b.life > 0);
    for (const b of this.bursts) {
      b.x += b.vx * 0.016;
      b.y += b.vy * 0.016;
      b.vy += 0.02;
      b.life -= 0.022;
      const [sx, sy] = this.cellXY(b.x, b.y);
      ctx.globalAlpha = Math.max(0, b.life);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(sx + tile / 2, sy + tile / 2, 2.4, 0, 6.29);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawDarkness(world, now) {
    const { ctx, w, h, tile } = this;
    const p = world.player;
    const [sx, sy] = this.cellXY(p.px, p.py);
    const cx = sx + tile / 2;
    const cy = sy + tile / 2;
    const light = DIFFICULTIES[world.difficulty].light * tile;
    const flicker = 1 + Math.sin(now * 9.3) * 0.02 + Math.sin(now * 17.1) * 0.015;
    // Explored memory stays faintly visible; the rest is deep dark.
    ctx.save();
    ctx.fillStyle = 'rgba(4,8,7,0.965)';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    for (const key of world.explored) {
      const [ex, ey] = key.split(',').map(Number);
      const [mx, my] = this.cellXY(ex, ey);
      if (mx < -tile || my < -tile || mx > w || my > h) continue;
      ctx.rect(mx, my, tile, tile);
    }
    ctx.fill('evenodd');
    ctx.restore();
    ctx.fillStyle = 'rgba(4,8,7,0.55)';
    ctx.fillRect(0, 0, w, h);
    // Lantern light: warm pool with a soft edge, drawn as light over the dark.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pool = ctx.createRadialGradient(cx, cy, tile * 0.2, cx, cy, light * flicker);
    pool.addColorStop(0, 'rgba(255,190,100,0.34)');
    pool.addColorStop(0.55, 'rgba(255,160,70,0.16)');
    pool.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(cx - light, cy - light, light * 2, light * 2);
    ctx.restore();
    // Vignette.
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  drawMotes(now) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(255,190,110,0.5)';
    for (const m of this.motes) {
      const x = ((m.x + Math.sin(now * 0.2 + m.p) * 0.01) % 1) * w;
      const y = ((m.y - now * m.v) % 1 + 1) % 1 * h;
      ctx.globalAlpha = 0.18 + 0.3 * (0.5 + 0.5 * Math.sin(now * 1.7 + m.p));
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, 6.29);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  panel(x, y, pw, ph) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(10,18,16,0.82)';
    ctx.strokeStyle = 'rgba(232,220,192,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, pw, ph, 8);
    ctx.fill();
    ctx.stroke();
  }

  drawHud(world, ui) {
    const { ctx, w } = this;
    const items = [
      ['LEVEL', String(world.level)],
      ['TIME', formatTime(world.time)],
      ['MOVES', String(world.moves)],
      ['SHARDS', `${world.shardsGot} / ${world.shardsTotal}`],
      ['SCORE', String(ui.score)],
    ];
    const pw = Math.min(w - 24, 560);
    this.panel((w - pw) / 2, 12, pw, 52);
    const slot = pw / items.length;
    ctx.textAlign = 'center';
    items.forEach(([label, value], i) => {
      const x = (w - pw) / 2 + slot * (i + 0.5);
      ctx.fillStyle = 'rgba(232,220,192,0.55)';
      ctx.font = '600 10px Georgia, serif';
      ctx.fillText(label, x, 30);
      ctx.fillStyle = label === 'SHARDS' ? AMBER : PARCHMENT;
      ctx.font = '700 19px Georgia, serif';
      ctx.fillText(value, x, 54);
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(232,220,192,0.5)';
    ctx.font = '12px Georgia, serif';
    if (w > 700) ctx.fillText('Arrows / WASD move · click to walk · P pause · R restart · M mute', 16, this.h - 16);
  }

  drawMap(world) {
    const { ctx, w } = this;
    const maze = world.maze;
    const cell = Math.max(3, Math.min(7, 150 / maze.width));
    const mw = maze.width * cell;
    const mh = maze.height * cell;
    const x = w - mw - 18;
    const y = 76;
    this.panel(x - 8, y - 8, mw + 16, mh + 30);
    ctx.fillStyle = 'rgba(232,220,192,0.55)';
    ctx.font = '600 10px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('MAP', x, y + mh + 16);
    const pct = Math.round((world.explored.size / (maze.width * maze.height)) * 100);
    ctx.textAlign = 'right';
    ctx.fillText(`${pct}% charted`, x + mw, y + mh + 16);
    ctx.textAlign = 'left';
    for (const key of world.explored) {
      const [ex, ey] = key.split(',').map(Number);
      ctx.fillStyle = 'rgba(150,180,160,0.75)';
      ctx.fillRect(x + ex * cell, y + ey * cell, cell - 0.5, cell - 0.5);
    }
    for (const shard of world.shards.values()) {
      if (!shard.taken && world.explored.has(`${shard.x},${shard.y}`)) {
        ctx.fillStyle = EMBER;
        ctx.fillRect(x + shard.x * cell + cell * 0.25, y + shard.y * cell + cell * 0.25, cell * 0.5, cell * 0.5);
      }
    }
    if (world.explored.has(`${world.gate.x},${world.gate.y}`)) {
      ctx.fillStyle = AMBER;
      ctx.beginPath();
      ctx.arc(x + (world.gate.x + 0.5) * cell, y + (world.gate.y + 0.5) * cell, cell * 0.55, 0, 6.29);
      ctx.fill();
    }
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(x + (world.player.px + 0.5) * cell, y + (world.player.py + 0.5) * cell, Math.max(2.2, cell * 0.5), 0, 6.29);
    ctx.fill();
  }

  drawCompass(world) {
    const { ctx, w, tile } = this;
    if (world.explored.has(`${world.gate.x},${world.gate.y}`)) return;
    const [gx, gy] = this.cellXY(world.gate.x, world.gate.y);
    const cx = gx + tile / 2;
    const cy = gy + tile / 2;
    if (cx > 0 && cx < w && cy > 0 && cy < this.h) return;
    const px = w / 2;
    const py = this.h / 2;
    const angle = Math.atan2(cy - py, cx - px);
    const ex = Math.max(34, Math.min(w - 34, px + Math.cos(angle) * (w / 2 - 40)));
    const ey = Math.max(84, Math.min(this.h - 40, py + Math.sin(angle) * (this.h / 2 - 50)));
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(255,179,71,0.9)';
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-7, -6);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-7, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(232,220,192,0.65)';
    ctx.font = '11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('gate', ex, ey + 22);
    ctx.textAlign = 'left';
  }

  drawTitle(world, ui, now) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(5,10,9,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    const cy = h * 0.3;
    ctx.fillStyle = AMBER;
    ctx.font = `700 ${Math.min(72, w * 0.11)}px Georgia, serif`;
    ctx.fillText('EMBERDEEP', w / 2, cy);
    ctx.fillStyle = PARCHMENT;
    ctx.font = `italic ${Math.min(22, w * 0.04)}px Georgia, serif`;
    ctx.fillText('the lantern maze', w / 2, cy + 38);
    ctx.font = '16px Georgia, serif';
    ctx.fillStyle = 'rgba(232,220,192,0.85)';
    const lines = [
      'Carry your lantern through the stone dark.',
      'Find the glowing gate. Gather ember shards on the way.',
      'Your map fills as you walk. Every run is timed and counted.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, w / 2, cy + 86 + i * 24));
    // Difficulty choices.
    const bw = Math.min(190, (w - 64) / 3);
    const by = cy + 176;
    DIFFICULTIES.forEach((diff, i) => {
      const x = w / 2 + (i - 1) * (bw + 14) - bw / 2;
      const selected = ui.difficulty === i;
      ctx.fillStyle = selected ? 'rgba(255,160,70,0.2)' : 'rgba(10,18,16,0.8)';
      ctx.strokeStyle = selected ? AMBER : 'rgba(232,220,192,0.3)';
      ctx.lineWidth = selected ? 2 : 1;
      ctx.beginPath();
      ctx.roundRect(x, by, bw, 74, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = selected ? AMBER : PARCHMENT;
      ctx.font = '700 18px Georgia, serif';
      ctx.fillText(diff.name, x + bw / 2, by + 28);
      ctx.fillStyle = 'rgba(232,220,192,0.7)';
      ctx.font = '12px Georgia, serif';
      const words = diff.blurb.split(' ');
      let line = '';
      let ly = by + 48;
      for (const word of words) {
        if ((line + word).length > 24) {
          ctx.fillText(line.trim(), x + bw / 2, ly);
          ly += 15;
          line = '';
        }
        line += `${word} `;
      }
      ctx.fillText(line.trim(), x + bw / 2, ly);
      ui.buttons.push({ id: `diff${i}`, x, y: by, w: bw, h: 74 });
    });
    const pulse = 0.65 + Math.sin(now * 3) * 0.35;
    ctx.fillStyle = `rgba(255,220,160,${pulse})`;
    ctx.font = '700 20px Georgia, serif';
    ctx.fillText('Press Enter or tap to descend', w / 2, by + 126);
    ctx.fillStyle = 'rgba(232,220,192,0.55)';
    ctx.font = '13px Georgia, serif';
    ctx.fillText('Arrow keys or WASD to move · click a corridor to walk there · swipe on touch', w / 2, by + 154);
    if (ui.best) ctx.fillText(`Best descent: level ${ui.best.level} · score ${ui.best.score}`, w / 2, by + 180);
    ctx.textAlign = 'left';
  }

  drawWin(world, ui) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(5,10,9,0.6)';
    ctx.fillRect(0, 0, w, h);
    const pw = Math.min(440, w - 32);
    const ph = 330;
    const x = (w - pw) / 2;
    const y = (h - ph) / 2;
    this.panel(x, y, pw, ph);
    ctx.textAlign = 'center';
    ctx.fillStyle = AMBER;
    ctx.font = '700 34px Georgia, serif';
    ctx.fillText('The gate opens', w / 2, y + 56);
    ctx.fillStyle = PARCHMENT;
    ctx.font = '16px Georgia, serif';
    ctx.fillText(`Level ${world.level} cleared`, w / 2, y + 86);
    const rows = [
      ['Time', formatTime(world.time)],
      ['Moves', `${world.moves} (par ${world.par})`],
      ['Ember shards', `${world.shardsGot} / ${world.shardsTotal}`],
      ['Map charted', `${Math.round((world.explored.size / (world.maze.width * world.maze.height)) * 100)}%`],
      ['Level score', String(world.levelScore())],
      ['Total score', String(ui.score)],
    ];
    rows.forEach(([label, value], i) => {
      const ry = y + 128 + i * 28;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(232,220,192,0.65)';
      ctx.fillText(label, x + 44, ry);
      ctx.textAlign = 'right';
      ctx.fillStyle = PARCHMENT;
      ctx.font = '700 16px Georgia, serif';
      ctx.fillText(value, x + pw - 44, ry);
      ctx.font = '16px Georgia, serif';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = AMBER;
    ctx.font = '700 18px Georgia, serif';
    ctx.fillText(`Press Enter for level ${world.level + 1}`, w / 2, y + ph - 26);
    ctx.textAlign = 'left';
  }

  drawPause(ui) {
    const { ctx, w, h } = this;
    ctx.fillStyle = 'rgba(5,10,9,0.62)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = PARCHMENT;
    ctx.font = '700 36px Georgia, serif';
    ctx.fillText('Paused', w / 2, h / 2 - 30);
    ctx.font = '16px Georgia, serif';
    ctx.fillStyle = 'rgba(232,220,192,0.8)';
    ctx.fillText('P or Esc to resume · R to restart the level · M to mute', w / 2, h / 2 + 8);
    ctx.fillText(ui.muted ? 'Sound is off' : 'Sound is on', w / 2, h / 2 + 36);
    ctx.textAlign = 'left';
  }

  drawPad(ui) {
    const { ctx, w, h } = this;
    const size = 56;
    const cx = w - size * 2.2;
    const cy = h - size * 2.2;
    const pads = [
      { id: 'up', x: cx, y: cy - size, label: '▲' },
      { id: 'down', x: cx, y: cy + size, label: '▼' },
      { id: 'left', x: cx - size, y: cy, label: '◀' },
      { id: 'right', x: cx + size, y: cy, label: '▶' },
    ];
    for (const pad of pads) {
      ctx.fillStyle = 'rgba(10,18,16,0.55)';
      ctx.strokeStyle = 'rgba(232,220,192,0.35)';
      ctx.beginPath();
      ctx.roundRect(pad.x, pad.y, size - 6, size - 6, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(232,220,192,0.85)';
      ctx.font = '20px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(pad.label, pad.x + (size - 6) / 2, pad.y + size / 2 + 4);
      ui.buttons.push({ ...pad, w: size - 6, h: size - 6 });
    }
    ctx.textAlign = 'left';
  }
}
