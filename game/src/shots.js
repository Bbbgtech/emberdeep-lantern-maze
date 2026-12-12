// Screenshot scenes behind ?shot=title|play|deep|win&seed=N.
// Each scene plays the real rules forward with an autopilot that walks the
// shortest path to the gate (detouring for one shard), so the frame is what
// a real run looks like and the same seed always gives the same frame.
import { findPath } from './maze.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

function walk(world, target, maxSteps) {
  let steps = 0;
  while (steps < maxSteps && !world.won) {
    const p = world.player;
    if (!p.moving && p.queue.length === 0) {
      const path = findPath(world.maze, p.x, p.y, target.x, target.y);
      if (!path || path.length === 0) break;
      world.walkTo(target.x, target.y);
    }
    world.update(1 / 30);
    steps += 1;
  }
}

export function stageShot(name, world, ui) {
  if (name === 'title') {
    const shard = [...world.shards.values()][0];
    if (shard) walk(world, shard, 4000);
    walk(world, world.gate, 500);
    return SCREEN_TITLE;
  }
  if (name === 'win') {
    const shard = [...world.shards.values()][0];
    if (shard) walk(world, shard, 4000);
    walk(world, world.gate, 8000);
    ui.score += world.levelScore();
    return SCREEN_WIN;
  }
  if (name === 'deep') {
    world.loadLevel(4);
    walk(world, world.gate, 700);
    return SCREEN_PLAY;
  }
  // play: partway through level 1, map partly charted, gate still ahead.
  walk(world, world.gate, 320);
  return SCREEN_PLAY;
}
