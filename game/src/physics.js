// Ball and player physics, with no drawing and no browser in it: rolling friction, the
// shot that rises and falls, bounces off the pitch edges and the goal frame, and the goal
// itself when the ball crosses a goal line inside the mouth. Players accelerate toward the
// speed they are asked for and are pushed gently apart when they collide.

import { BALL, GOAL, PITCH, PLAYER } from './config.js';

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** Where the pitch ends on each side, in field coordinates. */
export const PITCH_LEFT = PITCH.x;
export const PITCH_RIGHT = PITCH.x + PITCH.width;
export const PITCH_TOP = PITCH.y;
export const PITCH_BOTTOM = PITCH.y + PITCH.height;
export const GOAL_CENTRE_Y = PITCH.y + PITCH.height / 2;

/** True when (x, y) is inside a goal mouth's vertical span. */
export function insideMouth(y) {
  return Math.abs(y - GOAL_CENTRE_Y) <= GOAL.halfHeight;
}

/**
 * Roll the ball one step. Returns 'home' when Merapi scored (right goal), 'away' when
 * Kancil scored (left goal), or null. A ball past the line outside the mouth bounces back,
 * as if off a board; inside the mouth it drops into the net and stops.
 */
export function stepBall(ball, dt) {
  const keep = BALL.friction ** dt;
  ball.vx *= keep;
  ball.vy *= keep;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  // Top and bottom boards: the ball always bounces.
  if (ball.y < PITCH_TOP + BALL.radius) {
    ball.y = PITCH_TOP + BALL.radius;
    ball.vy = Math.abs(ball.vy);
  } else if (ball.y > PITCH_BOTTOM - BALL.radius) {
    ball.y = PITCH_BOTTOM - BALL.radius;
    ball.vy = -Math.abs(ball.vy);
  }
  // Left end: a goal for Kancil inside the mouth, a bounce outside it.
  if (ball.x < PITCH_LEFT + BALL.radius) {
    if (insideMouth(ball.y) && ball.z < 26) return 'away';
    ball.x = PITCH_LEFT + BALL.radius;
    ball.vx = Math.abs(ball.vx);
  } else if (ball.x > PITCH_RIGHT - BALL.radius) {
    if (insideMouth(ball.y) && ball.z < 26) return 'home';
    ball.x = PITCH_RIGHT - BALL.radius;
    ball.vx = -Math.abs(ball.vx);
  }
  return null;
}

/** Stop a scored ball inside the net so the goal scene can show it there. */
export function settleBallInNet(ball, side) {
  if (side === 'home') ball.x = PITCH_RIGHT + GOAL.depth - BALL.radius;
  else ball.x = PITCH_LEFT - GOAL.depth + BALL.radius;
  ball.y = GOAL_CENTRE_Y;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
}

/**
 * Steer a player toward a target velocity: accelerate, never teleport, and clamp the
 * position inside the pitch. `maxSpeed` already accounts for stamina and the ball.
 */
export function acceleratePlayer(player, wantX, wantY, maxSpeed, dt) {
  const targetX = wantX * maxSpeed;
  const targetY = wantY * maxSpeed;
  const accel = PLAYER.acceleration * dt;
  player.vx += clamp(targetX - player.vx, -accel, accel);
  player.vy += clamp(targetY - player.vy, -accel, accel);
  player.x = clamp(player.x + player.vx * dt, PITCH_LEFT + PLAYER.radius, PITCH_RIGHT - PLAYER.radius);
  player.y = clamp(player.y + player.vy * dt, PITCH_TOP + PLAYER.radius, PITCH_BOTTOM - PLAYER.radius);
  if (Math.hypot(player.vx, player.vy) > 12) {
    player.facing = Math.atan2(player.vy, player.vx);
  }
}

/** Push overlapping players apart so the pack never stacks into one dot. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (dist === 0 || dist >= min) continue;
      const push = (min - dist) / 2;
      const nx = dx / dist;
      const ny = dy / dist;
      a.x = clamp(a.x - nx * push, PITCH_LEFT + PLAYER.radius, PITCH_RIGHT - PLAYER.radius);
      a.y = clamp(a.y - ny * push, PITCH_TOP + PLAYER.radius, PITCH_BOTTOM - PLAYER.radius);
      b.x = clamp(b.x + nx * push, PITCH_LEFT + PLAYER.radius, PITCH_RIGHT - PLAYER.radius);
      b.y = clamp(b.y + ny * push, PITCH_TOP + PLAYER.radius, PITCH_BOTTOM - PLAYER.radius);
    }
  }
}
