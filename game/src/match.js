// The match itself: the two teams, the ball, the score, the clock and the phases of play.
// No drawing and no browser here: step() advances one fixed step from the human's input and
// returns what happened as bit flags, so the caller can play sounds and announce it. The
// human always controls the Merapi player closest to the action; control switches on its
// own when possession changes, the way a real game's player-switch does.

import { BALL, FORMATION, MATCH, PASS, PITCH, PLAYER, TEAMS } from './config.js';
import { acceleratePlayer, clamp, distance, GOAL_CENTRE_Y, PITCH_BOTTOM, PITCH_LEFT, PITCH_RIGHT, PITCH_TOP, separatePlayers, settleBallInNet, stepBall } from './physics.js';
import { attackGoalX, attackLane, bestPassReceiver, carrierDecision, directionTo, leadTarget, moveTarget } from './ai.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;
export const EVENT_SHOOT = 16;

const CENTRE = { x: PITCH.x + PITCH.width / 2, y: GOAL_CENTRE_Y };

function makePlayer(team, slot) {
  const spec = FORMATION[slot];
  return {
    team,
    slot,
    role: spec.role,
    number: spec.number,
    x: CENTRE.x,
    y: CENTRE.y,
    vx: 0,
    vy: 0,
    facing: team === 0 ? 0 : Math.PI,
    stamina: PLAYER.staminaMax,
    stealCooldown: 0,
    protectUntil: 0,
    retrapUntil: 0,
    hasBallSince: 0,
    sprinting: false,
  };
}

export function createMatch() {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let slot = 0; slot < FORMATION.length; slot += 1) players.push(makePlayer(team, slot));
  }
  const ball = {
    x: CENTRE.x, y: CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0,
    owner: -1, intended: -1, lastTouchTeam: 0, passTime: -10, trail: [],
  };
  const state = {
    players, ball,
    score: [0, 0],
    clock: MATCH.durationSeconds,
    elapsed: 0,
    phase: 'kickoff',
    phaseTimer: MATCH.kickoffPauseSeconds,
    goalScorer: -1,
    crowd: 0,
    controlled: 3,
    kickoffTeam: 0,
    passes: 0,
    shots: 0,
  };

  /** Line the teams up and give the ball to the kickoff team's number 9. */
  function reset(kickoffTeam) {
    state.kickoffTeam = kickoffTeam;
    for (const player of players) {
      const spec = FORMATION[player.slot];
      const base = player.team === 0 ? spec.home : spec.away;
      player.x = PITCH.x + base.x * PITCH.width;
      player.y = PITCH.y + base.y * PITCH.height;
      player.vx = 0;
      player.vy = 0;
      player.facing = player.team === 0 ? 0 : Math.PI;
      player.stamina = PLAYER.staminaMax;
      player.stealCooldown = 0;
      player.protectUntil = 0;
      player.retrapUntil = 0;
    }
    const kicker = players[kickoffTeam * FORMATION.length + 3];
    kicker.x = CENTRE.x - (kickoffTeam === 0 ? 14 : -14);
    kicker.y = CENTRE.y;
    ball.x = CENTRE.x;
    ball.y = CENTRE.y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = players.indexOf(kicker);
    ball.intended = -1;
    ball.lastTouchTeam = kickoffTeam;
    ball.passTime = -10;
    ball.trail.length = 0;
    state.phase = 'kickoff';
    state.phaseTimer = MATCH.kickoffPauseSeconds;
    state.goalScorer = -1;
    state.controlled = kickoffTeam === 0 ? players.indexOf(kicker) : nearestMerapiToBall();
  }

  function nearestMerapiToBall() {
    let best = 3;
    let bestDist = Infinity;
    for (let i = 0; i < players.length; i += 1) {
      const player = players[i];
      if (player.team !== 0 || player.role === 'GK') continue;
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  /** Who the human controls follows possession: the carrier, or the nearest chaser. */
  function updateControlled() {
    if (ball.owner >= 0 && players[ball.owner].team === 0) state.controlled = ball.owner;
    else state.controlled = nearestMerapiToBall();
  }

  function maxSpeedFor(player, wantsSprint) {
    let speed = PLAYER.walkSpeed;
    if (player === players[ball.owner]) speed = PLAYER.withBallSpeed;
    if (wantsSprint && player.stamina > 0) speed = Math.max(speed, PLAYER.sprintSpeed);
    // A goalkeeper dives at full pace for a shot flying at their goal.
    if (player.role === 'GK' && ball.owner === -1 && Math.hypot(ball.vx, ball.vy) > 420) {
      speed = Math.max(speed, PLAYER.sprintSpeed);
    }
    if (player.stamina < PLAYER.tiredBelow) speed *= PLAYER.tiredFactor;
    return speed;
  }

  function spendStamina(player, sprinting, moving, dt) {
    if (sprinting && moving) player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    else if (moving) player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.recoverWalk * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.recoverIdle * dt);
    player.sprinting = sprinting && moving && player.stamina > 0;
  }

  function gainPossession(index) {
    ball.owner = index;
    ball.intended = -1;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
    const player = players[index];
    player.hasBallSince = state.elapsed;
    player.protectUntil = state.elapsed + 0.35;
    player.facing = player.team === 0 ? 0 : Math.PI;
  }

  /** A pass or a shot leaves the carrier's foot: the ball flies, the receiver is named. */
  function kickBall(from, targetX, targetY, speed, lift, intended) {
    const dx = targetX - ball.x;
    const dy = targetY - ball.y;
    const length = Math.hypot(dx, dy) || 1;
    ball.owner = -1;
    ball.intended = intended;
    ball.lastTouchTeam = from.team;
    ball.passTime = state.elapsed;
    ball.shotAt = undefined;
    ball.vx = (dx / length) * speed;
    ball.vy = (dy / length) * speed;
    ball.vz = lift;
    from.retrapUntil = state.elapsed + PASS.retrapDelay;
    return ball;
  }

  function doPass(from) {
    const receiver = bestPassReceiver(from, state);
    if (!receiver) return 0;
    const target = leadTarget(receiver);
    kickBall(from, target.x, target.y, BALL.passSpeed, 0, players.indexOf(receiver));
    state.passes += 1;
    return EVENT_PASS;
  }

  function doPassToPoint(from, point) {
    const receiver = bestPassReceiver(from, state);
    kickBall(from, point.x, point.y, BALL.passSpeed, 0, receiver ? players.indexOf(receiver) : -1);
    state.passes += 1;
    return EVENT_PASS;
  }

  function doShoot(from, aimY) {
    const goalX = attackGoalX(from.team);
    const mouth = GOAL_CENTRE_Y + clamp(aimY - GOAL_CENTRE_Y, -46, 46);
    kickBall(from, goalX, mouth, BALL.shootSpeed, BALL.shootLift, -1);
    ball.shotAt = state.elapsed;
    state.shots += 1;
    return EVENT_SHOOT;
  }

  /** A loose ball a player reaches is trapped — the named receiver at any pass speed. */
  function tryTrap(player) {
    if (ball.owner !== -1) return false;
    // A rising shot clears outfielders; the goalkeeper can still reach one under the bar.
    if (ball.z > 26) return false;
    if (ball.z > 20 && player.role !== 'GK') return false;
    if (state.elapsed < player.retrapUntil) return false;
    const speed = Math.hypot(ball.vx, ball.vy);
    // A diving goalkeeper reaches further than an outfielder — but only for a ball
    // they can actually get a hand to: a shot screaming past at full pace beats
    // them unless it comes almost straight at them; a slower ball they smother.
    const reach = player.role === 'GK'
      ? (speed > 600 ? 16 : BALL.trapRadius + 12)
      : BALL.trapRadius;
    if (distance(player.x, player.y, ball.x, ball.y) > reach) return false;
    const isIntended = players.indexOf(player) === ball.intended;
    const gkSave = player.role === 'GK' && speed < 800;
    // A defender standing in the passing lane cuts the ball out once it has slowed
    // below a sprinted pass; a fresh pass at full pace goes straight past them.
    const intercept = player.team !== ball.lastTouchTeam && speed < 450;
    if (!isIntended && !gkSave && !intercept && speed >= BALL.trapSpeed) return false;
    gainPossession(players.indexOf(player));
    return true;
  }

  /** A presser close to the carrier knocks the ball loose. */
  function trySteal(foe, carrier) {
    if (state.elapsed < foe.stealCooldown || state.elapsed < carrier.protectUntil) return false;
    if (distance(foe.x, foe.y, carrier.x, carrier.y) > PLAYER.stealRadius) return false;
    foe.stealCooldown = state.elapsed + PLAYER.stealCooldown;
    const dx = carrier.x - foe.x;
    const dy = carrier.y - foe.y;
    const length = Math.hypot(dx, dy) || 1;
    ball.owner = -1;
    ball.intended = -1;
    ball.lastTouchTeam = foe.team;
    ball.passTime = state.elapsed;
    ball.vx = (dx / length) * 150 + carrier.vx * 0.3;
    ball.vy = (dy / length) * 150 + carrier.vy * 0.3;
    carrier.retrapUntil = state.elapsed + PASS.retrapDelay;
    return true;
  }

  function moveCarrierBall() {
    if (ball.owner === -1) return;
    const owner = players[ball.owner];
    ball.x = owner.x + Math.cos(owner.facing) * BALL.dribbleGap;
    ball.y = owner.y + Math.sin(owner.facing) * BALL.dribbleGap;
    ball.z = 0;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
  }

  function recordTrail() {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 420 && ball.owner === -1) {
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 10) ball.trail.shift();
    } else if (ball.trail.length > 0) ball.trail.shift();
  }

  /**
   * One fixed step. `human` is { move, sprint, pass, shoot, clickPass, aimY } from the input
   * layer; it is only read while the match is in play. Returns EVENT_* flags.
   */
  function step(dt, human) {
    let events = 0;
    state.elapsed += dt;
    if (state.crowd > 0) state.crowd = Math.max(0, state.crowd - dt * 0.3);

    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) reset(1 - state.goalScorer);
      return events;
    }
    if (state.phase === 'over') return events;
    if (state.phase === 'kickoff') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'play';
        events |= EVENT_KICK;
      }
      return events;
    }

    // The clock runs only while the ball is in play.
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      return events | EVENT_OVER;
    }

    updateControlled();
    const controlled = players[state.controlled];

    for (let i = 0; i < players.length; i += 1) {
      const player = players[i];
      const isControlled = i === state.controlled;
      const hasBall = ball.owner === i;
      let want = { x: 0, y: 0 };
      let sprint = false;
      if (isControlled) {
        want = human.move;
        sprint = human.sprint && (want.x !== 0 || want.y !== 0);
      } else if (hasBall) {
        const decision = carrierDecision(player, state);
        if (decision && decision.type === 'shoot') events |= doShoot(player, decision.aimY ?? GOAL_CENTRE_Y);
        else if (decision && decision.type === 'pass') {
          const target = leadTarget(decision.to);
          kickBall(player, target.x, target.y, BALL.passSpeed, 0, players.indexOf(decision.to));
          state.passes += 1;
          events |= EVENT_PASS;
        } else {
          // Dribble straight down the lane at the goal; the presser is dealt with by
          // passing, not by veering — veering only lets the defence shepherd the
          // carrier into the middle, where the keeper eats the shot.
          const goalX = attackGoalX(player.team);
          want = directionTo(player, attackLane(player));
          sprint = distance(player.x, player.y, goalX, GOAL_CENTRE_Y) > 200 && player.stamina > 30;
        }
      } else {
        const target = moveTarget(player, state);
        want = directionTo(player, target);
        sprint = distance(player.x, player.y, target.x, target.y) > 220 && player.stamina > 30;
      }
      // A goalkeeper with the ball punts it upfield instead of holding it.
      if (hasBall && player.role === 'GK' && state.elapsed - player.hasBallSince > 0.7) {
        events |= doPass(player);
      }
      const speed = maxSpeedFor(player, sprint);
      acceleratePlayer(player, want.x, want.y, speed, dt);
      spendStamina(player, sprint, want.x !== 0 || want.y !== 0, dt);
    }
    separatePlayers(players);

    // The human's one-shot actions, only for the controlled carrier.
    if (ball.owner === state.controlled) {
      if (human.shoot) events |= doShoot(controlled, human.aimY ?? GOAL_CENTRE_Y);
      else if (human.clickPass) events |= doPassToPoint(controlled, human.clickPass);
      else if (human.pass) events |= doPass(controlled);
    }

    moveCarrierBall();
    if (ball.owner === -1) {
      const scored = stepBall(ball, dt);
      if (ball.passTime > -10 && state.elapsed - ball.passTime > 1.5) ball.intended = -1;
      if (scored) {
        const team = scored === 'home' ? 0 : 1;
        state.score[team] += 1;
        state.goalScorer = team;
        state.phase = 'goal';
        state.phaseTimer = MATCH.goalPauseSeconds;
        state.crowd = 1;
        settleBallInNet(ball, scored);
        return events | EVENT_GOAL;
      }
      for (const player of players) tryTrap(player);
    } else {
      const carrier = players[ball.owner];
      for (let i = 0; i < players.length; i += 1) {
        const foe = players[i];
        if (foe.team === carrier.team) continue;
        if (trySteal(foe, carrier)) break;
      }
    }
    recordTrail();
    return events;
  }

  /** Stage a finished match for a screenshot: a score, a stopped clock, full time. The
   *  pass and shot counts are staged to match the scoreline, as the score is. */
  function stageFinal(homeScore, awayScore) {
    reset(0);
    state.score = [homeScore, awayScore];
    state.passes = 11 + homeScore + awayScore;
    state.shots = homeScore + awayScore + 4;
    state.clock = 0;
    state.phase = 'over';
    state.goalScorer = -1;
  }

  /** Stage a goal scene: the ball in the net, the crowd up, the banner showing. */
  function stageGoal(team) {
    reset(1 - team);
    ball.owner = -1;
    state.score[team] += 1;
    state.goalScorer = team;
    state.phase = 'goal';
    state.phaseTimer = MATCH.goalPauseSeconds * 0.6;
    state.crowd = 1;
    settleBallInNet(ball, team === 0 ? 'home' : 'away');
  }

  reset(0);
  return { state, reset, step, stageFinal, stageGoal, TEAMS };
}
