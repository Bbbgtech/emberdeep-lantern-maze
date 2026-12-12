// Maze generation and pathfinding for Emberdeep.
// A maze is a grid of cells; each cell knows which of its four walls stand.
// Generation is a recursive backtracker, then a few walls are knocked down
// ("braiding") so the maze has loops and more than one way through.

export const DIRS = [
  { x: 0, y: -1, wall: 'n', opp: 's' },
  { x: 1, y: 0, wall: 'e', opp: 'w' },
  { x: 0, y: 1, wall: 's', opp: 'n' },
  { x: -1, y: 0, wall: 'w', opp: 'e' },
];

/** Deterministic PRNG (mulberry32) so a seed always builds the same maze. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateMaze(width, height, rand, braid = 0.12) {
  const cells = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      cells.push({ x, y, n: true, e: true, s: true, w: true, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? null : cells[y * width + x]);
  const stack = [at(0, 0)];
  stack[0].seen = true;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cur.x + d.x, cur.y + d.y) }))
      .filter((o) => o.next && !o.next.seen);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { d, next } = options[Math.floor(rand() * options.length)];
    cur[d.wall] = false;
    next[d.opp] = false;
    next.seen = true;
    stack.push(next);
  }
  // Braid: open some dead ends into loops.
  for (const cell of cells) {
    const walls = DIRS.filter((d) => cell[d.wall] && at(cell.x + d.x, cell.y + d.y));
    const open = 4 - DIRS.filter((d) => cell[d.wall]).length;
    if (open === 1 && walls.length > 0 && rand() < braid * 3) {
      const d = walls[Math.floor(rand() * walls.length)];
      cell[d.wall] = false;
      at(cell.x + d.x, cell.y + d.y)[d.opp] = false;
    } else if (walls.length > 0 && rand() < braid * 0.25) {
      const d = walls[Math.floor(rand() * walls.length)];
      cell[d.wall] = false;
      at(cell.x + d.x, cell.y + d.y)[d.opp] = false;
    }
  }
  for (const cell of cells) cell.seen = false;
  return { width, height, cells, at };
}

/** Breadth-first distances from (sx, sy); -1 where unreachable. */
export function distances(maze, sx, sy) {
  const dist = new Int32Array(maze.width * maze.height).fill(-1);
  const queue = [maze.at(sx, sy)];
  dist[sy * maze.width + sx] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    for (const d of DIRS) {
      if (cur[d.wall]) continue;
      const next = maze.at(cur.x + d.x, cur.y + d.y);
      if (!next || dist[next.y * maze.width + next.x] !== -1) continue;
      dist[next.y * maze.width + next.x] = dist[cur.y * maze.width + cur.x] + 1;
      queue.push(next);
    }
  }
  return dist;
}

/** Shortest path of cells from (sx, sy) to (tx, ty), start excluded, or null. */
export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Int32Array(maze.width * maze.height).fill(-2);
  const queue = [maze.at(sx, sy)];
  prev[sy * maze.width + sx] = -1;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    if (cur.x === tx && cur.y === ty) break;
    for (const d of DIRS) {
      if (cur[d.wall]) continue;
      const next = maze.at(cur.x + d.x, cur.y + d.y);
      if (!next || prev[next.y * maze.width + next.x] !== -2) continue;
      prev[next.y * maze.width + next.x] = cur.y * maze.width + cur.x;
      queue.push(next);
    }
  }
  if (prev[ty * maze.width + tx] === -2) return null;
  const path = [];
  let idx = ty * maze.width + tx;
  while (idx !== -1 && idx !== sy * maze.width + sx) {
    path.push({ x: idx % maze.width, y: Math.floor(idx / maze.width) });
    idx = prev[idx];
  }
  return path.reverse();
}
