export const SOUNDS = { bell: 'Bell', chime: 'Chime', sunrise: 'Sunrise', silent: 'Silent' };
export type Sound = keyof typeof SOUNDS;

let playing: AudioContext | undefined;

export function quiet() {
  void playing?.close();
  playing = undefined;
}

/** One note that starts at once and fades away. */
function strike(ctx: AudioContext, pitch: number, at: number, length: number, loud: number) {
  const tone = ctx.createOscillator();
  const volume = ctx.createGain();
  tone.frequency.value = pitch;
  volume.gain.setValueAtTime(0, at);
  volume.gain.linearRampToValueAtTime(loud, at + 0.01);
  volume.gain.exponentialRampToValueAtTime(0.0001, at + length);
  tone.connect(volume).connect(ctx.destination);
  tone.start(at);
  tone.stop(at + length);
  return tone;
}

/** The sounds are made here, so there are no audio files to load. Each starts at a time and says how long one round takes. */
const ROUNDS: Record<Exclude<Sound, 'silent'>, { every: number; play: (ctx: AudioContext, at: number, round: number) => OscillatorNode }> = {
  bell: {
    every: 2,
    // The uneven overtones are what make it sound like metal.
    play: (ctx, at) => {
      strike(ctx, 2424, at, 0.6, 0.08);
      strike(ctx, 4752, at, 0.3, 0.04);
      return strike(ctx, 880, at, 1.8, 0.3);
    },
  },
  chime: {
    every: 3,
    play: (ctx, at) => [523, 659, 784, 1047].map((pitch, i) => strike(ctx, pitch, at + i * 0.25, 1.6, 0.2)).at(-1)!,
  },
  sunrise: {
    every: 4,
    // Starts very softly and grows.
    play: (ctx, at, round) =>
      [262, 330, 392, 523, 659].map((pitch, i) => strike(ctx, pitch, at + i * 0.5, 2.5, Math.min(0.25, 0.05 + round * 0.04))).at(-1)!,
  },
};

/** Plays a sound for about this many seconds, in place of any other. */
export function play(sound: Sound, seconds: number) {
  quiet();
  if (sound === 'silent') return;
  const ctx = (playing = new AudioContext());
  const { every, play: round } = ROUNDS[sound];
  const rounds = Math.max(1, Math.round(seconds / every));
  let last: OscillatorNode | undefined;
  for (let i = 0; i < rounds; i++) last = round(ctx, ctx.currentTime + 0.05 + i * every, i);
  last!.onended = () => {
    if (playing === ctx) quiet();
  };
}
