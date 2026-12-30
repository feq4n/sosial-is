/** Yarış səsləri: /race/audio/<ad>.mp3 varsa onu, yoxdursa sintez olunmuş ehtiyat səsi çalır. */
const synth = {
  tap: [[520, .05]], tick: [[880, .08]], go: [[440, .1], [660, .18]],
  good: [[523, .09], [659, .09], [784, .18]], bad: [[220, .14], [165, .22]],
  nitro: [[200, .06], [400, .06], [800, .06], [1200, .14]], skid: [[1500, .08], [1300, .14]],
  win: [[523, .12], [659, .12], [784, .12], [1047, .35]], lose: [[392, .18], [330, .18], [262, .4]],
} as const;
type Name = keyof typeof synth;
const FILES = ['engine', 'ambient', 'nitro', 'skid', 'go', 'win', 'lose'];
let ctx: AudioContext | null = null;
let master: GainNode;
const buffers = new Map<string, AudioBuffer>();
let engineNode: { gain: GainNode; set: (rpm: number) => void; stop: () => void } | null = null;
let ambient: AudioBufferSourceNode | null = null;
let muted = false;
try { muted = localStorage.getItem('race-muted') === '1'; } catch { /* yaddaş bağlıdır */ }

export const isMuted = () => muted;
export function setMuted(v: boolean) {
  muted = v;
  try { localStorage.setItem('race-muted', v ? '1' : '0'); } catch { /* yaddaş bağlıdır */ }
  if (ctx) master.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, .05);
}
export function unlockAudio() {
  try {
    if (!ctx) {
      ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
      document.addEventListener('visibilitychange', () => { void (document.hidden ? ctx!.suspend() : ctx!.resume()); });
      void preload(ctx);
    }
    if (ctx.state !== 'running' && !document.hidden) void ctx.resume();
  } catch { /* səs dəstəklənmir */ }
}
// Fayllar səhifə açılan kimi endirilir; toxunuşdan sonra yalnız dekod olunur.
const raw = new Map(FILES.map((n) => [n, typeof fetch === 'function' && typeof window !== 'undefined' ? fetch(`/race/audio/${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null) : null]));
async function preload(c: AudioContext) {
  await Promise.all(FILES.map(async (n) => {
    try {
      const data = await raw.get(n);
      if (!data) return;
      buffers.set(n, await c.decodeAudioData(data.slice(0)));
      if (n === 'engine') stopEngine(); // sintez mühərrik real faylla əvəz olunsun
    } catch { /* fayl yoxdur: ehtiyat səs */ }
  }));
}
function source(name: string, gain: number, loop = false) {
  const s = ctx!.createBufferSource(), g = ctx!.createGain();
  s.buffer = buffers.get(name)!; s.loop = loop; g.gain.value = gain;
  s.connect(g).connect(master); s.start();
  return { s, g };
}
export function play(name: Name) {
  if (muted || !ctx || ctx.state !== 'running') return;
  const file = buffers.has(name) ? name : name === 'go' || name === 'good' ? 'nitro' : name === 'bad' ? 'skid' : null;
  if (file && buffers.has(file)) { source(file, .7); return; }
  let at = ctx.currentTime;
  for (const [freq, len] of synth[name]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = name === 'bad' || name === 'nitro' || name === 'skid' ? 'sawtooth' : 'triangle';
    o.frequency.value = freq;
    g.gain.setValueAtTime(.12, at); g.gain.exponentialRampToValueAtTime(.001, at + len);
    o.connect(g).connect(master); o.start(at); o.stop(at + len);
    at += len;
  }
}
function startEngine() {
  const c = ctx!, gain = c.createGain(); gain.gain.value = 0; gain.connect(master);
  if (buffers.has('engine')) {
    const s = c.createBufferSource(); s.buffer = buffers.get('engine')!; s.loop = true; s.loopStart = .05; s.loopEnd = s.buffer.duration - .05; s.connect(gain); s.start();
    return { gain, set: (r: number) => s.playbackRate.setTargetAtTime(.7 + r, c.currentTime, .12), stop: () => s.stop() };
  }
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.connect(gain);
  const osc = [1, .5].map(() => { const o = c.createOscillator(); o.type = 'sawtooth'; o.connect(f); o.start(); return o; });
  return {
    gain,
    set: (r: number) => { osc.forEach((o, i) => o.frequency.setTargetAtTime((48 + r * 130) * (i ? .5 : 1), c.currentTime, .12)); f.frequency.setTargetAtTime(260 + r * 900, c.currentTime, .12); },
    stop: () => osc.forEach((o) => o.stop()),
  };
}
/** Hər kadrda çağırılır; rpm 0…1. */
export function engine(rpm: number) {
  if (!ctx || ctx.state !== 'running') return;
  engineNode ??= startEngine();
  engineNode.set(Math.min(1, rpm));
  engineNode.gain.gain.setTargetAtTime((.025 + Math.min(1, rpm) * .11) * (buffers.has('engine') ? 2.5 : 1), ctx.currentTime, .15);
  if (!ambient && buffers.has('ambient')) ambient = source('ambient', .2, true).s;
}
export function stopEngine() {
  engineNode?.stop(); engineNode?.gain.disconnect(); engineNode = null;
  ambient?.stop(); ambient = null;
}
export const buzz = (p: number | number[]) => { if (!muted) navigator.vibrate?.(p); };
