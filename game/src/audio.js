// All sound is synthesised here with WebAudio — no audio files, no network. A whistle is
// two tones, a kick is a short filtered thump, a pass is a softer click, and a goal is a
// swell of filtered noise: the crowd. The context is created on the first user gesture,
// so a page that only stages a screenshot stays silent.

let context = null;
let noiseBuffer = null;

export function ensureAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    const length = context.sampleRate;
    noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return context;
  } catch {
    return null;
  }
}

/** Two-tone pea whistle: `blasts` of 1 (kickoff), 2 (goal) or 3 (full time). */
export function playWhistle(blasts = 1) {
  const audio = ensureAudio();
  if (!audio) return;
  const start = audio.currentTime + 0.02;
  for (let blast = 0; blast < blasts; blast += 1) {
    const at = start + blast * 0.28;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(2350, at);
    oscillator.frequency.setValueAtTime(2150, at + 0.09);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.12, at + 0.02);
    gain.gain.setValueAtTime(0.12, at + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.26);
  }
}

/** The thump of a boot on the ball; `power` 0..1 sets how hard it lands. */
export function playKick(power = 0.6) {
  const audio = ensureAudio();
  if (!audio) return;
  const at = audio.currentTime;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(160 + 90 * power, at);
  oscillator.frequency.exponentialRampToValueAtTime(55, at + 0.12);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.25 + 0.35 * power, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(at);
  oscillator.stop(at + 0.18);
}

/** A goal: the crowd swells, holds, then fades over about two seconds. */
export function playCheer() {
  const audio = ensureAudio();
  if (!audio || !noiseBuffer) return;
  const at = audio.currentTime;
  const source = audio.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(700, at);
  filter.frequency.linearRampToValueAtTime(1100, at + 0.7);
  filter.frequency.linearRampToValueAtTime(800, at + 2.0);
  filter.Q.value = 0.6;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.22, at + 0.25);
  gain.gain.setValueAtTime(0.22, at + 0.9);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 2.1);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(at);
  source.stop(at + 2.2);
}
