// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh match, steered by an autopilot that drives the controlled player
// the way a human would — chase the ball, dribble upfield, pass when pressed, shoot when
// close — so every frame is what a real game looks like, and the same scene always gives
// the same frame: there is no randomness in the match.
import { STEP } from './config.js';
import { GOAL_CENTRE_Y, distance } from './physics.js';
import { attackGoalX, attackLane, carrierDecision, directionTo } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The autopilot's input for one step: what the controlled player does right now. */
function autopilot(match) {
  const state = match.state;
  const controlled = state.players[state.controlled];
  const input = { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, clickPass: null, aimY: GOAL_CENTRE_Y };
  if (state.phase !== 'play') return input;
  if (state.ball.owner === state.controlled) {
    const decision = carrierDecision(controlled, state);
    if (decision && decision.type === 'shoot') {
      input.shoot = true;
      input.aimY = decision.aimY ?? GOAL_CENTRE_Y;
    } else if (decision && decision.type === 'pass') input.pass = true;
    else {
      input.move = directionTo(controlled, attackLane(controlled));
      input.sprint = distance(controlled.x, controlled.y, attackGoalX(0), GOAL_CENTRE_Y) > 200;
    }
    return input;
  }
  const target = state.ball.owner >= 0 ? state.players[state.ball.owner] : state.ball;
  input.move = directionTo(controlled, target);
  input.sprint = distance(controlled.x, controlled.y, target.x, target.y) > 150;
  return input;
}

/** Run the match forward this many seconds under the autopilot. */
function simulate(match, seconds) {
  for (let index = 0; index < seconds / STEP; index += 1) {
    match.step(STEP, autopilot(match));
  }
}

/**
 * Set `match` to the named scene (start, play, goal or end; any other name is start) and
 * return the screen to draw over it and the best result to show.
 */
export function stageShot(name, match) {
  match.reset(0);
  if (name === 'play') {
    simulate(match, 16);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'goal') {
    simulate(match, 11);
    match.stageGoal(0);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'end') {
    match.stageFinal(2, 1);
    return { screen: SCREEN_OVER, best: 'Merapi 2–1 Kancil' };
  }
  return { screen: SCREEN_TITLE, best: '' };
}
