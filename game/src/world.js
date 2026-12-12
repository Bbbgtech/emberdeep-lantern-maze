// Emberdeep world state: levels, the lantern-bearer, shards, timer, moves.
import { DIRS, distances, findPath, generateMaze, rng } from './maze.js';

export const DIFFICULTIES = [
  { id: 'wanderer', name: 'Wanderer', blurb: 'A gentle dark. Wide lantern light.', light: 4.6, sizeBonus: 0, braid: 0.16 },
  { id: 'delver', name: 'Delver', blurb: 'The intended descent.', light: 3.6, sizeBonus: 2, braid: 0.11 },
  { id: 'deepdark', name: 'Deepdark', blurb: 'A candle against the deep. Bigger mazes.', light: 2.7, sizeBonus: 5, braid: 0.07 },
];

const STEP_TIME = 0.16; // seconds to cross one cell

export class World {
  constructor(seed = 1, difficulty = 1) {
    this.baseSeed = seed;
    this.difficulty = difficulty;
    this.level = 1;
    this.totalShards = 0;
    this.totalTime = 0;
    this.loadLevel(1);
  }

  loadLevel(level) {
    this.level = level;
    const diff = DIFFICULTIES[this.difficulty];
    const rand = rng(this.baseSeed * 100003 + level * 9176 + this.difficulty * 131);
    const width = 13 + level * 2 + diff.sizeBonus;
    const height = 9 + level * 2 + Math.floor(diff.sizeBonus / 2);
    this.maze = generateMaze(width, height, rand, diff.braid);
    this.start = { x: 0, y: height - 1 };
    // The gate stands at the far end of the longest walk from the start.
    const dist = distances(this.maze, this.start.x, this.start.y);
    let far = 0;
    for (let i = 0; i < dist.length; i += 1) if (dist[i] > dist[far]) far = i;
    this.gate = { x: far % width, y: Math.floor(far / width) };
    this.par = dist[far];
    // Ember shards hide in dead ends and far corners.
    this.shards = new Map();
    const wanted = 4 + level;
    const spots = [];
    for (const cell of this.maze.cells) {
      const open = DIRS.filter((d) => !cell[d.wall]).length;
      const d = dist[cell.y * width + cell.x];
      if (d > 4 && !(cell.x === this.gate.x && cell.y === this.gate.y)) {
        spots.push({ cell, score: (open === 1 ? 100 : 0) + d + rand() * 20 });
      }
    }
    spots.sort((a, b) => b.score - a.score);
    for (const spot of spots.slice(0, wanted)) {
      this.shards.set(`${spot.cell.x},${spot.cell.y}`, { x: spot.cell.x, y: spot.cell.y, taken: false, phase: rand() * 6.28 });
    }
    this.shardsTotal = this.shards.size;
    this.shardsGot = 0;
    this.player = { x: this.start.x, y: this.start.y, px: this.start.x, py: this.start.y, dir: { x: 1, y: 0 }, moving: null, queue: [] };
    this.explored = new Set();
    this.time = 0;
    this.moves = 0;
    this.won = false;
    this.events = [];
    this.reveal();
  }

  reveal() {
    const light = DIFFICULTIES[this.difficulty].light;
    const { x, y } = this.player;
    const r = Math.ceil(light);
    for (let cy = y - r; cy <= y + r; cy += 1) {
      for (let cx = x - r; cx <= x + r; cx += 1) {
        if (this.maze.at(cx, cy) && Math.hypot(cx - x, cy - y) <= light + 0.4) {
          this.explored.add(`${cx},${cy}`);
        }
      }
    }
  }

  /** Queue a step in direction index 0..3, if the wall allows it. */
  step(dirIndex) {
    const d = DIRS[dirIndex];
    const from = this.player.queue.length > 0
      ? this.player.queue[this.player.queue.length - 1]
      : (this.player.moving ? this.player.moving.to : { x: this.player.x, y: this.player.y });
    const cell = this.maze.at(from.x, from.y);
    if (!cell || cell[d.wall]) return false;
    const to = { x: from.x + d.x, y: from.y + d.y };
    if (!this.maze.at(to.x, to.y)) return false;
    this.player.queue.push(to);
    this.player.dir = { x: d.x, y: d.y };
    return true;
  }

  /** Walk to a cell by the shortest open path (mouse / touch). */
  walkTo(tx, ty) {
    const from = this.player.moving ? this.player.moving.to : { x: this.player.x, y: this.player.y };
    const path = findPath(this.maze, from.x, from.y, tx, ty);
    if (!path) return false;
    this.player.queue = path;
    return true;
  }

  update(dt) {
    if (this.won) return;
    this.time += dt;
    const p = this.player;
    if (!p.moving && p.queue.length > 0) {
      const to = p.queue.shift();
      p.moving = { from: { x: p.x, y: p.y }, to, t: 0 };
      p.dir = { x: to.x - p.x, y: to.y - p.y };
    }
    if (p.moving) {
      p.moving.t += dt / STEP_TIME;
      const t = Math.min(1, p.moving.t);
      const ease = t * t * (3 - 2 * t);
      p.px = p.moving.from.x + (p.moving.to.x - p.moving.from.x) * ease;
      p.py = p.moving.from.y + (p.moving.to.y - p.moving.from.y) * ease;
      if (t >= 1) {
        p.x = p.moving.to.x;
        p.y = p.moving.to.y;
        p.px = p.x;
        p.py = p.y;
        p.moving = null;
        this.moves += 1;
        this.events.push('step');
        this.reveal();
        const shard = this.shards.get(`${p.x},${p.y}`);
        if (shard && !shard.taken) {
          shard.taken = true;
          this.shardsGot += 1;
          this.totalShards += 1;
          this.events.push('shard');
        }
        if (p.x === this.gate.x && p.y === this.gate.y) {
          this.won = true;
          this.totalTime += this.time;
          this.events.push('win');
        }
      }
    }
  }

  /** Score for the finished level: gate, shards, speed against par. */
  levelScore() {
    const speed = Math.max(0, Math.round((this.par * 1.6 - this.time) * 4));
    const lean = Math.max(0, (this.par * 2 - this.moves) * 3);
    return 500 + this.shardsGot * 150 + speed + lean;
  }
}
