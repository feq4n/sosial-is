import { describe, expect, it } from 'vitest';
import { leftLobby, podium, trackOuts, type Outs } from '@/pages/dashboard/duelShow';
import type { DuelState } from '@/services/duel';

const state = (status: DuelState['status'], round: number, lives: number[], winner = -1) => ({
  code: 'ABC123', status, round,
  players: lives.map((l, i) => ({ seat: i + 1, name: `P${i + 1}`, lives: l, winner: i === winner })),
}) as unknown as DuelState;
const play = (...states: DuelState[]) => states.reduce<Outs | null>((o, s) => trackOuts(o, s), null);
const places = (s: DuelState, o: Outs | null) => podium(s, o).map((x) => [x.player.seat, x.place]);

describe('Bilik ruleti: final yerləri', () => {
  it('sonra uduzan daha yuxarı yer tutur', () => {
    const end = state('done', 3, [0, 0, 0, 1], 3);
    const o = play(state('question', 1, [1, 1, 1, 1]), state('reveal', 1, [0, 1, 1, 1]), state('reveal', 2, [0, 0, 1, 1]), state('reveal', 3, [0, 0, 0, 1]), end);
    expect(places(end, o)).toEqual([[4, 1], [3, 2], [2, 3]]);
  });
  it('qaçırılan nəticə yalançı bərabərlik yaratmır', () => {
    const end = state('done', 2, [0, 0, 1], 2);
    const o = play(state('question', 1, [1, 1, 1]), state('question', 2, [0, 1, 1]), state('reveal', 2, [0, 0, 1]), end);
    expect(places(end, o)).toEqual([[3, 1], [2, 2], [1, 3]]);
  });
  it('eyni raundda uduzanlar yeri bölür', () => {
    const end = state('done', 1, [0, 0, 1], 2);
    expect(places(end, play(state('question', 1, [1, 1, 1]), state('reveal', 1, [0, 0, 1]), end))).toEqual([[3, 1], [1, 2], [2, 2]]);
  });
  it('sıra bilinmirsə yalnız qalib göstərilir', () => {
    const end = state('done', 6, [0, 0, 1], 2);
    expect(places(end, play(end))).toEqual([[3, 1]]);
    expect(places(end, play(state('question', 1, [1, 1, 1]), end))).toEqual([[3, 1]]);
  });
  it('revanşda köhnə nəticə silinir', () => {
    const o = play(state('question', 1, [1, 1]), state('done', 2, [0, 1], 1), state('lobby', 0, [1, 1]));
    expect(o?.out).toEqual({});
  });
  it('lobbidən çıxanı tapır', () => {
    expect(leftLobby(state('lobby', 0, [3, 3]), state('lobby', 0, [3])).map((p) => p.name)).toEqual(['P2']);
  });
});
