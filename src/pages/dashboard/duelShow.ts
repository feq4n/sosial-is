import { useEffect, useRef, useState } from 'react';
import type { DuelPower, DuelState } from '@/services/duel';

export interface Ghost { key: number; avatar: string; name: string }

/** Lobbidə əvvəl olub indi olmayanlar (eyni adlılar ayrıca sayılır). */
export function leftLobby(before: DuelState, after: DuelState) {
  if (before.status !== 'lobby' || after.status !== 'lobby' || before.code !== after.code) return [];
  const rest = after.players.map((p) => p.name);
  return before.players.filter((p) => {
    const i = rest.indexOf(p.name);
    if (i >= 0) rest.splice(i, 1);
    return i < 0;
  });
}

/**
 * Animasiya hadisələri: ardıcıl iki sorğunu müqayisə edir. Effekt yalnız vəziyyət dəyişəndə işləyir,
 * ilk alınan vəziyyət (səhifə yenilənəndə) heç nə oynatmır.
 */
/** Kimin neçənci raundda uduzduğu. Server bunu vermir, ona görə sorğulardan yığılır. */
export interface Outs { code: string; round: number; out: Record<number, number>; unsure: boolean }

export function trackOuts(prev: Outs | null, state: DuelState): Outs {
  const fresh = !prev || prev.code !== state.code || state.status === 'lobby' || state.round < prev.round;
  const base: Outs = fresh ? { code: state.code, round: state.round, out: {}, unsure: false } : prev;
  if (state.status === 'lobby') return base;
  const newly = state.players.filter((p) => p.lives <= 0 && base.out[p.seat] === undefined);
  // Raund buraxılıbsa (arxa fon, yeniləmə) və bir neçə nəfər birdən itibsə, sıra məlum deyil.
  const unsure = base.unsure || (!fresh && state.round - base.round > 1 && newly.length > 1);
  const out = { ...base.out };
  // İlk baxışda artıq uduzmuş olanların raundu bilinmir: onlara yer verilmir.
  if (!fresh && !unsure) {
    // Sual mərhələsində görünürsə: yeni raunddursa əvvəlki raundda uduzub, eyni raunddursa nəticədən əvvəl çıxıb.
    const when = state.status !== 'question' ? state.round : state.round - (base.round < state.round ? 1 : 0.5);
    for (const p of newly) out[p.seat] = when;
  }
  return { code: state.code, round: state.round, out, unsure };
}

/** Qalib 1-ci; qalanlar uduzduqları raunda görə. Eyni raundda uduzanlar eyni yeri bölür. */
export function podium(state: DuelState, outs: Outs | null) {
  const winner = state.players.find((p) => p.winner);
  if (!winner) return [];
  const rest = !outs || outs.unsure ? [] : state.players
    .filter((p) => !p.winner && outs.out[p.seat] !== undefined)
    .sort((a, b) => outs.out[b.seat]! - outs.out[a.seat]!);
  return [{ player: winner, place: 1 }, ...rest.map((player) => ({
    player, place: 2 + rest.filter((q) => outs!.out[q.seat]! > outs!.out[player.seat]!).length,
  })).filter((x) => x.place <= 3)];
}

const outsKey = (code: string) => `duel-outs-${code}`;
function loadOuts(code: string): Outs | null {
  try { return JSON.parse(sessionStorage.getItem(outsKey(code)) ?? 'null') as Outs | null; } catch { return null; }
}

export function useDuelShow(state: DuelState | null) {
  const prev = useRef<DuelState | null>(null);
  const [intro, setIntro] = useState(false);
  const [power, setPower] = useState<{ key: string; id: DuelPower } | null>(null);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const ghostKey = useRef(0);
  const [outs, setOuts] = useState<Outs | null>(null);
  const outsRef = useRef<Outs | null>(null);

  useEffect(() => {
    const before = prev.current;
    prev.current = state;
    if (!state) { setIntro(false); setPower(null); setGhosts([]); return; }
    if (before?.status === 'lobby' && state.status === 'question' && state.round === 1) setIntro(true);
    const next = trackOuts(outsRef.current?.code === state.code ? outsRef.current : loadOuts(state.code), state);
    outsRef.current = next;
    setOuts(next);
    try { sessionStorage.setItem(outsKey(state.code), JSON.stringify(next)); } catch { /* yaddaş bağlıdır */ }
    if (!before) return;
    const used = state.players.find((p) => p.me)?.power;
    if (state.status === 'question' && used && before.status === 'question' && before.round === state.round
      && !before.players.find((p) => p.me)?.power) setPower({ key: `${state.round}-${used}`, id: used });
    else if (state.status !== 'question') setPower(null);
    const left = leftLobby(before, state);
    if (left.length) setGhosts(left.map((p) => ({ key: ++ghostKey.current, avatar: p.avatar ?? '🙂', name: p.name })));
  }, [state]);

  useEffect(() => {
    if (!intro) return;
    const t = window.setTimeout(() => setIntro(false), 2000);
    return () => window.clearTimeout(t);
  }, [intro]);

  useEffect(() => {
    if (!power) return;
    const t = window.setTimeout(() => setPower(null), 1400);
    return () => window.clearTimeout(t);
  }, [power]);
  useEffect(() => {
    if (!ghosts.length) return;
    const t = window.setTimeout(() => setGhosts([]), 2200);
    return () => window.clearTimeout(t);
  }, [ghosts]);

  return { intro, power, ghosts, outs };
}
