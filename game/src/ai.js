// Team intelligence: where each player should be, who presses the ball, and what a carrier
// does with it. The human's controlled player is the only one this file never moves; the
// screenshot autopilot drives that player through the same decisions an AI carrier makes.
// No drawing and no sound here — only targets and decisions the match loop acts on.

import { FORMATION, PITCH } from './config.js';
import { GOAL_CENTRE_Y, PITCH_BOTTOM, PITCH_LEFT, PITCH_RIGHT, PITCH_TOP, clamp, distance } from './physics.js';

const CENTRE_X = PITCH.x + PITCH.width / 2;

/** A player's formation spot, shifted upfield as the ball moves that way — further when
 *  their own team has the ball, so the attack can actually reach the goal. */
export function homeSpot(player, match) {
  const ball = match.ball;
  const slot = FORMATION[player.slot];
  const base = player.team === 0 ? slot.home : slot.away;
  const attacking = ball.owner >= 0 && match.players[ball.owner].team === player.team;
  const shiftFactor = player.role === 'GK' ? 0.15 : attacking ? 0.5 : 0.28;
  const shift = (ball.x - CENTRE_X) * shiftFactor;
  const x = PITCH.x + base.x * PITCH.width + shift * (player.role === 'GK' ? 0.15 : 1);
  const y = PITCH.y + base.y * PITCH.height + (ball.y - GOAL_CENTRE_Y) * 0.12;
  return {
    x: clamp(x, PITCH_LEFT + 16, PITCH_RIGHT - 16),
    y: clamp(y, PITCH_TOP + 16, PITCH_BOTTOM - 16),
  };
}

/** The goal a team attacks: home (Merapi) attacks right, away (Kancil) attacks left. */
export function attackGoalX(team) {
  return team === 0 ? PITCH_RIGHT : PITCH_LEFT;
}

/** The lane a carrier dribbles down: at the goal, holding the side of the pitch they are
 *  on, so attacks arrive at an angle and the keeper always has a corner to worry about.
 *  The lane is fixed by the carrier's side — never drifting to the middle, where the
 *  keeper eats the shot for free. */
export function attackLane(player) {
  const goalX = attackGoalX(player.team);
  const side = player.y < GOAL_CENTRE_Y ? -1 : 1;
  return { x: goalX, y: GOAL_CENTRE_Y + side * 72 };
}
/** The goal a team defends. */
export function defendGoalX(team) {
  return team === 0 ? PITCH_LEFT : PITCH_RIGHT;
}

function nearestOutfielder(players, team, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const player of players) {
    if (player.team !== team || player.role === 'GK') continue;
    const d = distance(player.x, player.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/**
 * Where a player wants to go this step, as a point on the pitch. The goalkeeper guards the
 * line and rushes a loose ball near the goal; the nearest outfielder presses the carrier;
 * the rest hold a shifted formation spot, and the carrier's teammates push up for a pass.
 */
export function moveTarget(player, match) {
  const { ball, players } = match;
  // A pass is coming to this player: run to meet it, so passes connect.
  if (ball.owner === -1 && ball.intended >= 0 && players[ball.intended] === player) {
    return { x: ball.x, y: ball.y };
  }
  const ownGoalX = defendGoalX(player.team);
  if (player.role === 'GK') {
    // A keeper reacts to a shot, they do not teleport: for the first blink after the
    // kick they hold their ground, then dive at the ball's crossing point.
    const shotAge = ball.shotAt !== undefined ? match.elapsed - ball.shotAt : Infinity;
    if (ball.owner === -1 && shotAge < 0.12) return { x: player.x, y: player.y };
    // A carrier closing on the goal: step out and cut the angle to the shooter.
    const carrier = ball.owner >= 0 ? players[ball.owner] : null;
    if (carrier && carrier.team !== player.team) {
      const distToGoal = distance(carrier.x, carrier.y, ownGoalX, GOAL_CENTRE_Y);
      if (distToGoal < 320) {
        // Stay on the line and shade toward the shooter: the corners stay open,
        // so a well-placed shot beats the keeper and a central one does not.
        const out = player.team === 0 ? 1 : -1;
        return {
          x: ownGoalX + out * 34,
          y: GOAL_CENTRE_Y + (carrier.y - GOAL_CENTRE_Y) * 0.25,
        };
      }
    }
    // A loose ball near the goal — or a shot flying at it — is the keeper's to cut out.
    const towardGoal = player.team === 0 ? ball.vx < -200 : ball.vx > 200;
    const shotComing = ball.owner === -1 && Math.hypot(ball.vx, ball.vy) > 420 && towardGoal
      && distance(ball.x, ball.y, ownGoalX, GOAL_CENTRE_Y) < 380;
    const looseNearGoal = ball.owner === -1 && distance(ball.x, ball.y, ownGoalX, GOAL_CENTRE_Y) < 220;
    if (shotComing || looseNearGoal) {
      // Meet the ball where it crosses the goal line, not where it is now.
      const steps = Math.abs(ball.x - ownGoalX) / (Math.abs(ball.vx) || 1);
      return { x: ball.x, y: ball.y + ball.vy * steps };
    }
    return {
      x: ownGoalX + (player.team === 0 ? 34 : -34),
      y: GOAL_CENTRE_Y + (ball.y - GOAL_CENTRE_Y) * 0.25,
    };
  }
  const carrier = ball.owner >= 0 ? players[ball.owner] : null;
  if (carrier && carrier.team !== player.team) {
    const presser = nearestOutfielder(players, player.team, carrier.x, carrier.y);
    if (presser === player) return { x: carrier.x, y: carrier.y };
  }
  if (ball.owner === -1) {
    const chaser = nearestOutfielder(players, player.team, ball.x, ball.y);
    if (chaser === player) return { x: ball.x, y: ball.y };
  }
  const spot = homeSpot(player, match);
  if (carrier && carrier.team === player.team) {
    // Forwards make runs into the box ahead of the carrier; the rest push up behind.
    const up = player.team === 0 ? 1 : -1;
    if (player.role === 'FW') {
      spot.x = attackGoalX(player.team) - up * 200;
    } else {
      spot.x = clamp(spot.x + up * 120, PITCH_LEFT + 16, PITCH_RIGHT - 16);
    }
  }
  return spot;
}

/** A unit vector from a player toward a point, or {0,0} when already there. */
export function directionTo(player, target) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const length = Math.hypot(dx, dy);
  if (length < 6) return { x: 0, y: 0 };
  return { x: dx / length, y: dy / length };
}

/**
 * What an AI carrier does with the ball: shoot when close to goal, pass when pressed and a
 * teammate is open, else keep dribbling. Returns { type: 'shoot' }, { type: 'pass', to }
 * with the receiver, or null to keep the ball.
 */
export function carrierDecision(player, match) {
  const { ball, players } = match;
  const goalX = attackGoalX(player.team);
  const goalDist = distance(player.x, player.y, goalX, GOAL_CENTRE_Y);
  if (goalDist < 190 && ball.z === 0) {
    // Take the far corner — the keeper shades toward the shooter, so the opposite
    // corner is the open one — but no finish is perfect: the placement wobbles by
    // up to 25 px, so some shots drift back toward the keeper and get saved.
    // (A human aims with the mouse and places it exactly; the AI does not.)
    const keeper = players.find((p) => p.team !== player.team && p.role === 'GK');
    const corner = keeper && keeper.y < GOAL_CENTRE_Y ? 46 : -46;
    const wobble = ((((player.number * 53 + Math.floor(match.elapsed * 7)) % 51) + 51) % 51) - 25;
    return { type: 'shoot', aimY: GOAL_CENTRE_Y + corner + wobble };
  }
  let nearestFoe = Infinity;
  for (const foe of players) {
    if (foe.team === player.team) continue;
    nearestFoe = Math.min(nearestFoe, distance(player.x, player.y, foe.x, foe.y));
  }
  if (nearestFoe < 34) {
    // Pass to the teammate whose nearest opponent is farthest away, preferring forward.
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== player.team || mate === player || mate.role === 'GK') continue;
      let foeDist = Infinity;
      for (const foe of players) {
        if (foe.team === player.team) continue;
        foeDist = Math.min(foeDist, distance(mate.x, mate.y, foe.x, foe.y));
      }
      const forward = player.team === 0 ? mate.x - player.x : player.x - mate.x;
      const score = foeDist + forward * 0.35;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (best) return { type: 'pass', to: best };
  }
  return null;
}

/** The most open teammate of `player`, for a human pass aimed at no one in particular. */
export function bestPassReceiver(player, match) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of match.players) {
    if (mate.team !== player.team || mate === player || mate.role === 'GK') continue;
    let foeDist = Infinity;
    for (const foe of match.players) {
      if (foe.team === player.team) continue;
      foeDist = Math.min(foeDist, distance(mate.x, mate.y, foe.x, foe.y));
    }
    const forward = player.team === 0 ? mate.x - player.x : player.x - mate.x;
    const score = foeDist + forward * 0.4;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Where a pass should be aimed for a moving receiver: ahead of them by their velocity. */
export function leadTarget(receiver) {
  return {
    x: receiver.x + receiver.vx * 0.22,
    y: receiver.y + receiver.vy * 0.22,
  };
}
