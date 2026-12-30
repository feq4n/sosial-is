let ctx: AudioContext | null = null;
let muted = false;
try { muted = localStorage.getItem('race-muted') === '1'; } catch { /* yaddaş bağlıdır */ }
export const isMuted = () => muted;
export function setMuted(v: boolean) { muted = v; try { localStorage.setItem('race-muted', v ? '1' : '0'); } catch { /* yaddaş bağlıdır */ } }
/** Mobil brauzerlər səsə yalnız toxunuşdan sonra icazə verir. */
export function unlockAudio() {
  try { ctx ??= new AudioContext(); if (ctx.state !== 'running') void ctx.resume(); } catch { /* səs dəstəklənmir */ }
}
const sounds = {
  tap: [[520, .05]], tick: [[880, .06]], go: [[440, .09], [660, .14]],
  good: [[523, .09], [659, .09], [784, .18]], bad: [[220, .14], [165, .22]],
  nitro: [[200, .06], [400, .06], [800, .06], [1200, .14]],
  win: [[523, .12], [659, .12], [784, .12], [1047, .35]],
} as const;
export function play(name: keyof typeof sounds) {
  if (muted || !ctx || ctx.state !== 'running') return;
  let at = ctx.currentTime;
  for (const [freq, len] of sounds[name]) {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = name === 'bad' || name === 'nitro' ? 'sawtooth' : 'triangle';
    o.frequency.value = freq;
    g.gain.setValueAtTime(.12, at); g.gain.exponentialRampToValueAtTime(.001, at + len);
    o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + len);
    at += len;
  }
}
/** Maşın irəli atılanda motorun dövr səsi. */
export function rev() {
  if (muted || !ctx || ctx.state !== 'running') return;
  const at = ctx.currentTime; const o = ctx.createOscillator(); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
  o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 600;
  o.frequency.setValueAtTime(55, at); o.frequency.exponentialRampToValueAtTime(190, at + .7); o.frequency.exponentialRampToValueAtTime(70, at + 1.5);
  g.gain.setValueAtTime(.001, at); g.gain.exponentialRampToValueAtTime(.18, at + .15); g.gain.exponentialRampToValueAtTime(.001, at + 1.5);
  o.connect(f).connect(g).connect(ctx.destination); o.start(at); o.stop(at + 1.5);
}
export const buzz = (p: number | number[]) => { if (!muted) navigator.vibrate?.(p); };
