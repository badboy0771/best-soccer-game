// Boot and the one loop: input is read every frame, the match advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the crowd and the AI's tie-breaks. ?shot=start|play|goal|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createMatch, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_PASS, EVENT_SHOOT } from './match.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { ensureAudio, playCheer, playKick, playWhistle } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch();
const renderer = createRenderer(canvas);
// A handle for automated play-tests: the match state, live, under window.__game.
window.__game = { match };

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.view);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and goals.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    ensureAudio();
    match.reset(0);
    accumulator = 0;
    screen = SCREEN_PLAY;
    playWhistle(1);
    announce('Kick off. Merapi FC versus Kancil United.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    playWhistle(3);
    const { score } = match.state;
    if (score[0] > score[1]) {
      const margin = score[0] - score[1];
      const label = `Merapi ${score[0]}–${score[1]} Kancil`;
      const bestMargin = best ? Number.parseInt(best.split('|')[0], 10) : 0;
      if (margin > bestMargin) {
        best = `${margin}|${label}`;
        saveBest(best);
      }
    }
    announce(`Full time. Merapi FC ${score[0]}, Kancil United ${score[1]}.`);
  }

  function handleActions(actions) {
    if (screen === SCREEN_TITLE && (actions & (ACTION_CONFIRM | ACTION_PASS))) startGame();
    else if (screen === SCREEN_OVER && (actions & (ACTION_CONFIRM | ACTION_PASS | ACTION_RESTART))) startGame();
    else if (actions & ACTION_RESTART && screen === SCREEN_PLAY) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function humanInput(actions) {
    const mouse = input.mouse();
    return {
      move: input.moveVector(),
      sprint: input.sprinting(),
      pass: Boolean(actions & ACTION_PASS),
      shoot: Boolean(actions & ACTION_SHOOT),
      clickPass: input.takeClickPass(),
      aimY: mouse.inside ? mouse.y : undefined,
    };
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) return;
    const events = match.step(STEP, humanInput(actions));
    if (events & EVENT_GOAL) {
      playCheer();
      playWhistle(2);
      const { score } = match.state;
      announce(`Goal! Merapi FC ${score[0]}, Kancil United ${score[1]}.`);
    }
    if (events & EVENT_OVER) endGame();
    if (events & EVENT_KICK) playKick(0.5);
    if (events & EVENT_PASS) playKick(0.35);
    if (events & EVENT_SHOOT) playKick(1);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    // Actions are read once per frame and handed to every sub-step; a pass or shot only
    // fires while the controlled player actually has the ball, so repeats are harmless.
    handleActions(actions);
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const bestLabel = best ? best.split('|')[1] : '';
    renderer.draw(match.state, screen, bestLabel);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Merapi FC versus Kancil United. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
