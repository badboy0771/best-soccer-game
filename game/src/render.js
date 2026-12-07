// Drawing only: the match state and the current screen in, pixels out. The 1280x720 field
// is scaled to fit the window and centred, the margin filled with the backdrop colour. The
// pitch is striped grass with marked lines and two netted goals; the stands above and below
// it hold supporters who jump when the crowd excitement rises after a goal. Flat shapes and
// canvas text throughout — every pixel comes from this file's own code.

import { FIELD, FONT, GOAL, MATCH, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
import { GOAL_CENTRE_Y, PITCH_BOTTOM, PITCH_LEFT, PITCH_RIGHT, PITCH_TOP } from './physics.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };
const STRIPES = 12;

/** One supporter in the stands: a dot that jumps when the crowd is excited. */
function makeCrowd(random) {
  const crowd = [];
  const rows = [26, 58, 90, FIELD.height - 92, FIELD.height - 60, FIELD.height - 28];
  const palette = [...PALETTE.homeCrowd, ...PALETTE.awayCrowd, '#f2f2f2', '#c9d4c9'];
  for (const y of rows) {
    for (let x = 14; x < FIELD.width - 10; x += 17) {
      crowd.push({
        x: x + (random() - 0.5) * 6,
        y: y + (random() - 0.5) * 5,
        color: palette[Math.floor(random() * palette.length)],
        phase: random() * Math.PI * 2,
        size: 4.5 + random() * 2.5,
      });
    }
  }
  return crowd;
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const crowd = makeCrowd(createRandom(20261207));

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function circle(x, y, radius, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  function drawStands(state, now) {
    context.fillStyle = PALETTE.standTop;
    context.fillRect(0, 0, FIELD.width, PITCH_TOP);
    context.fillStyle = PALETTE.standBottom;
    context.fillRect(0, PITCH_BOTTOM, FIELD.width, FIELD.height - PITCH_BOTTOM);
    const excitement = state.crowd;
    for (const supporter of crowd) {
      const jump = excitement > 0 ? Math.abs(Math.sin(now * 9 + supporter.phase)) * excitement * 9 : 0;
      circle(supporter.x, supporter.y - jump, supporter.size, supporter.color);
    }
  }

  function drawPitch() {
    for (let stripe = 0; stripe < STRIPES; stripe += 1) {
      context.fillStyle = stripe % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      const x = PITCH.x + (stripe * PITCH.width) / STRIPES;
      context.fillRect(x, PITCH.y, PITCH.width / STRIPES + 1, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    // Boundary, halfway line, centre circle and spot.
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, GOAL_CENTRE_Y, 72, 0, Math.PI * 2);
    context.stroke();
    circle(PITCH.x + PITCH.width / 2, GOAL_CENTRE_Y, 4, PALETTE.line);
    // Penalty boxes, six-yard boxes and spots, both ends.
    for (const side of [0, 1]) {
      const edge = side === 0 ? PITCH_LEFT : PITCH_RIGHT;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(edge, edge + dir * 150), GOAL_CENTRE_Y - 150, 150, 300);
      context.strokeRect(Math.min(edge, edge + dir * 64), GOAL_CENTRE_Y - 92, 64, 184);
      circle(edge + dir * 108, GOAL_CENTRE_Y, 4, PALETTE.line);
      // The D: an arc around the penalty spot, only the part outside the box.
      const spotX = edge + dir * 108;
      const arcHalf = Math.acos((150 - 108) / 62);
      context.beginPath();
      if (side === 0) context.arc(spotX, GOAL_CENTRE_Y, 62, -arcHalf, arcHalf);
      else context.arc(spotX, GOAL_CENTRE_Y, 62, Math.PI - arcHalf, Math.PI + arcHalf);
      context.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, start] of [
      [PITCH_LEFT, PITCH_TOP, 0],
      [PITCH_RIGHT, PITCH_TOP, Math.PI / 2],
      [PITCH_RIGHT, PITCH_BOTTOM, Math.PI],
      [PITCH_LEFT, PITCH_BOTTOM, -Math.PI / 2],
    ]) {
      context.beginPath();
      context.arc(cx, cy, 16, start, start + Math.PI / 2);
      context.stroke();
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const edge = side === 0 ? PITCH_LEFT : PITCH_RIGHT;
      const dir = side === 0 ? -1 : 1;
      const x0 = Math.min(edge, edge + dir * GOAL.depth);
      context.fillStyle = 'rgba(255,255,255,0.10)';
      context.fillRect(x0, GOAL_CENTRE_Y - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      context.strokeStyle = PALETTE.net;
      context.lineWidth = 2;
      context.strokeRect(x0, GOAL_CENTRE_Y - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      context.beginPath();
      for (let gx = x0; gx <= x0 + GOAL.depth; gx += 11) {
        context.moveTo(gx, GOAL_CENTRE_Y - GOAL.halfHeight);
        context.lineTo(gx, GOAL_CENTRE_Y + GOAL.halfHeight);
      }
      for (let gy = GOAL_CENTRE_Y - GOAL.halfHeight; gy <= GOAL_CENTRE_Y + GOAL.halfHeight; gy += 11) {
        context.moveTo(x0, gy);
        context.lineTo(x0 + GOAL.depth, gy);
      }
      context.stroke();
      // Goal posts.
      context.fillStyle = '#ffffff';
      context.fillRect(edge - 3, GOAL_CENTRE_Y - GOAL.halfHeight - 3, 6, 8);
      context.fillRect(edge - 3, GOAL_CENTRE_Y + GOAL.halfHeight - 5, 6, 8);
    }
  }

  function drawPlayers(state, now) {
    const { players, ball } = state;
    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      const team = TEAMS[player.team];
      // Shadow, then the shirt, the trim ring and the number.
      context.fillStyle = 'rgba(0,0,0,0.28)';
      context.beginPath();
      context.ellipse(player.x + 2, player.y + PLAYER.radius * 0.75, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
      context.fill();
      circle(player.x, player.y, PLAYER.radius, team.shirt);
      context.strokeStyle = team.trim;
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius - 1.5, 0, Math.PI * 2);
      context.stroke();
      // Facing tick: where the player is looking, and where a dribble goes.
      context.strokeStyle = 'rgba(255,255,255,0.9)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(player.x + Math.cos(player.facing) * (PLAYER.radius - 2), player.y + Math.sin(player.facing) * (PLAYER.radius - 2));
      context.lineTo(player.x + Math.cos(player.facing) * (PLAYER.radius + 6), player.y + Math.sin(player.facing) * (PLAYER.radius + 6));
      context.stroke();
      text(String(player.number), player.x, player.y + 5, 15, '#ffffff', 'center', '700');
      // The controlled player wears a gold ring and a bouncing marker.
      if (index === state.controlled && ball.owner !== index) {
        const pulse = 3 + Math.sin(now * 5) * 1.5;
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(player.x, player.y, PLAYER.radius + 5 + pulse * 0.4, 0, Math.PI * 2);
        context.stroke();
        const bob = Math.sin(now * 6) * 3;
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        context.moveTo(player.x, player.y - PLAYER.radius - 16 + bob);
        context.lineTo(player.x - 7, player.y - PLAYER.radius - 26 + bob);
        context.lineTo(player.x + 7, player.y - PLAYER.radius - 26 + bob);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawBall(state) {
    const { ball } = state;
    // Trail: the fading path of a fast ball, so speed reads at a glance.
    for (let i = 0; i < ball.trail.length; i += 1) {
      const point = ball.trail[i];
      const alpha = (i / ball.trail.length) * 0.35;
      context.fillStyle = `rgba(255,255,255,${alpha})`;
      context.beginPath();
      context.arc(point.x, point.y, 9 * (i / ball.trail.length), 0, Math.PI * 2);
      context.fill();
    }
    // Shadow stays on the grass while a rising shot lifts the ball off it.
    context.fillStyle = PALETTE.ballShadow;
    context.beginPath();
    context.ellipse(ball.x, ball.y + 3, 10, 4.5, 0, 0, Math.PI * 2);
    context.fill();
    const lift = ball.z * 0.55;
    circle(ball.x, ball.y - lift, 9, PALETTE.ball);
    context.fillStyle = '#222222';
    circle(ball.x - 2.5, ball.y - lift - 2, 2.4, '#222222');
    circle(ball.x + 3, ball.y - lift + 2.5, 2, '#222222');
    context.strokeStyle = 'rgba(0,0,0,0.25)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(ball.x, ball.y - lift, 9, 0, Math.PI * 2);
    context.stroke();
  }

  function drawScoreboard(state) {
    const width = 560;
    const x = (FIELD.width - width) / 2;
    const y = 8;
    context.fillStyle = 'rgba(8,20,12,0.88)';
    context.beginPath();
    context.roundRect(x, y, width, 52, 10);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.lineWidth = 1.5;
    context.stroke();
    context.textBaseline = 'middle';
    text(TEAMS[0].short, x + 26, y + 27, 22, TEAMS[0].shirt, 'left', '800');
    text(String(state.score[0]), x + 150, y + 27, 30, PALETTE.text, 'center', '800');
    text('–', x + width / 2, y + 27, 26, PALETTE.muted, 'center', '800');
    text(String(state.score[1]), x + width - 150, y + 27, 30, PALETTE.text, 'center', '800');
    text(TEAMS[1].short, x + width - 26, y + 27, 22, TEAMS[1].shirt, 'right', '800');
    text(formatClock(state.clock), x + width / 2, y + 27, 24, PALETTE.gold, 'center', '700');
    context.textBaseline = 'alphabetic';
  }

  function drawStamina(state) {
    const player = state.players[state.controlled];
    const x = 24;
    const y = FIELD.height - 34;
    const width = 210;
    const height = 12;
    text('STAMINA', x, y - 6, 13, PALETTE.muted, 'left', '700');
    context.fillStyle = 'rgba(0,0,0,0.45)';
    context.fillRect(x, y, width, height);
    const fraction = player.stamina / 100;
    context.fillStyle = fraction > 0.5 ? '#7ed957' : fraction > 0.22 ? '#ffd94d' : '#e8543f';
    context.fillRect(x, y, width * fraction, height);
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
    text('Hold Shift to sprint — it drains stamina', x, y + 30, 13, PALETTE.muted, 'left');
  }

  function drawHints() {
    text('WASD / arrows move   •   Space / X pass   •   Click pass to a spot   •   C shoot   •   P pause   •   R restart', FIELD.width - 24, FIELD.height - 12, 13, PALETTE.muted, 'right');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(x, y, PANEL.width, height, 14);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.2)';
    context.lineWidth = 1.5;
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 82, 46, PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.gold, 'center', '700');
  }

  /** Paint one frame: the stands, the pitch, the players and ball, then the HUD or a panel. */
  function draw(state, screen, best) {
    const now = performance.now() / 1000;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state, now);
    drawPitch();
    drawGoals();
    drawPlayers(state, now);
    drawBall(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('THE MERAPI DERBY', [
        'Merapi FC vs Kancil United — five-a-side football.',
        'Two minutes, one winner. Build the move: pass,',
        'press, sprint — then shoot. The crowd is waiting.',
        best ? `Best result so far: ${best}` : '',
      ], 'Press Space or click to kick off');
      return;
    }
    drawScoreboard(state);
    drawStamina(state);
    drawHints();
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The ball waits for no one — except now.'], 'Press P to resume');
    } else if (state.phase === 'goal') {
      context.textBaseline = 'middle';
      const scorer = TEAMS[state.goalScorer];
      text('GOAL!', FIELD.width / 2, FIELD.height / 2 - 30, 84, PALETTE.gold, 'center', '900');
      text(`${scorer.name} score — ${state.score[0]} : ${state.score[1]}`, FIELD.width / 2, FIELD.height / 2 + 34, 30, PALETTE.text, 'center', '700');
      context.textBaseline = 'alphabetic';
    } else if (screen === SCREEN_OVER) {
      const winner = state.score[0] === state.score[1] ? null : state.score[0] > state.score[1] ? 0 : 1;
      const lines = [
        `${TEAMS[0].name}  ${state.score[0]}  :  ${state.score[1]}  ${TEAMS[1].name}`,
        winner === null ? 'A draw — honours even at the foot of the volcano.' : `${TEAMS[winner].name} win the derby!`,
        `Passes ${state.passes}  •  Shots ${state.shots}`,
        best ? `Best result so far: ${best}` : '',
      ];
      drawPanel('FULL TIME', lines, 'Press R or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}
