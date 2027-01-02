import MathText from '@/components/MathText';
import GameFullscreen from '../../components/GameFullscreen';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import {
  ArrowLeft, Check, CheckCircle2, ChevronRight, Clipboard, Crown, Heart,
  Info, Lock, LockKeyhole, RotateCcw, Shield, Skull, Sparkles, Swords, Users, Volume2, VolumeX, X, Zap,
} from 'lucide-react';
import { Button, Card, cx, ErrorBanner, PageHeader, SelectField, TextField } from '@/components/ui';
import { useSeo } from '@/hooks/useSeo';
import { letterOf } from '@/lib/quiz';
import { AVATARS, duelClient, stored, type DuelState, type DuelPlayer } from '@/services/duel';
import { listBanks, type Bank } from '@/services/quiz';
import { useAuth } from '@/context/AuthContext';
import './duel-mobile.css';
import { AvatarPicker, Confetti, playSound, ResultBurst, Countdown, RoundWheel, Danger, useDrop, Farewell, PowerFx, POWERS, Podium, PowerGuide, Tutorial, unlockSound, Wheel } from './DuelFx';
import { podium, useDuelShow } from './duelShow';

const message = (e: unknown) => (e as { message?: string })?.message ?? 'Xəta baş verdi';

// Seçim edilməyibsə, ada görə sabit avatar.
function playerAvatar(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return AVATARS[Math.abs(hash) % AVATARS.length];
}

function Lives({ lives, max, small = false }: { lives: number; max: number; small?: boolean }) {
  const from = useDrop(lives);
  return (
    <span className="flex flex-wrap items-center gap-0.5" aria-label={lives > max ? `${lives} can` : `${lives}/${max} can`}>
      {Array.from({ length: Math.max(max, lives, from) }, (_, i) => (
        <span key={i} className="relative inline-flex">
          <Heart aria-hidden className={cx(small ? 'size-3.5' : 'size-4', i < lives ? 'fill-danger text-danger' : 'text-muted/30')} />
          {i >= lives && i < from && ['is-left', 'is-right'].map((side) => <Heart key={side} aria-hidden className={cx('duel-shard absolute inset-0 fill-danger text-danger', side, small ? 'size-3.5' : 'size-4')} />)}
        </span>
      ))}
    </span>
  );
}

function PlayerTile({ player, maxLives, index, reveal }: { player: DuelPlayer; maxLives: number; index: number; reveal: boolean }) {
  const eliminated = player.lives <= 0;
  const justOut = useDrop(player.lives) > 0 && eliminated;
  return (
    <div className={cx(
      'duel-player-tile duel-pop relative min-w-0 rounded-2xl border p-3 transition-all',
      player.me ? 'border-brand/60 bg-brand-soft/70' : 'border-line bg-surface',
      player.hit && reveal && 'border-danger bg-danger-soft',
      eliminated && 'grayscale',
    )} data-me={player.me ? 'true' : 'false'} data-eliminated={eliminated ? 'true' : 'false'}>
      {player.winner && <Crown className="absolute right-2 top-2 size-4 text-warn" aria-label="Qalib" />}
      <div className="flex items-center gap-2">
        <div className={cx('duel-player-avatar grid size-9 shrink-0 place-items-center rounded-xl text-lg', player.me ? 'is-me' : 'bg-surface-2')} aria-hidden="true">
          {eliminated
            ? <span className={cx('duel-ghost', justOut && 'is-new')}>👻<i>{player.avatar ?? playerAvatar(player.name || String(index + 1))}</i></span>
            : player.avatar ?? playerAvatar(player.name || String(index + 1))}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-ink">{player.name}{player.me ? ' · siz' : ''}{player.wins ? ` 🏆${player.wins}` : ''}</p>
          <div className="mt-1"><Lives lives={player.lives} max={maxLives} small /></div>
        </div>
      </div>
      <p className={cx('mt-2 text-[10px] font-semibold', eliminated ? 'text-muted' : player.answered ? 'text-brand' : 'text-muted')}>
        {player.winner ? 'QALİB' : eliminated ? 'OYUNDAN ÇIXDI' : reveal && player.hit ? 'CAN İTİRDİ' : player.power === 'risk' ? '🎲 RİSKƏ GEDİB' : player.power === 'aim' ? '🎯 NİŞAN ALIB' : reveal && player.power === 'shield' ? '🛡️ QORUNUB' : player.answered ? 'CAVAB VERİB' : 'DÜŞÜNÜR'}
      </p>
    </div>
  );
}

export default function Duel() {
  return (
    <div onPointerDown={unlockSound}>
      <DuelGame />
      <Tutorial />
    </div>
  );
}

function DuelGame() {
  useSeo('Bilik ruleti');
  const reduceMotion = useReducedMotion();
  const [params, setParams] = useSearchParams();
  const code = params.get('c')?.toUpperCase() ?? '';
  const { user, loading } = useAuth();
  const guest = !user;
  const duel = useMemo(() => duelClient(guest), [guest]);
  const [name, setName] = useState(() => stored.get('duel-guest-name'));
  const [ready, setReady] = useState(false);
  const [avatar, setAvatar] = useState(() => stored.get('duel-avatar'));
  const pickAvatar = (a: string) => {
    setAvatar(a);
    stored.set('duel-avatar', a);
    if (code && (!guest || ready)) void duel.avatar(code, a).catch((e) => setError(message(e)));
  };
  const [state, setState] = useState<DuelState | null>(null);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [bank, setBank] = useState('');
  const [lives, setLives] = useState(3);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [aimRound, setAimRound] = useState(0);
  // Toxunan kimi kilid görünsün: serverin cavabını gözləmədən seçimi yadda saxlayırıq.
  const [pending, setPending] = useState<{ round: number; i: number } | null>(null);
  const [sound, setSound] = useState(() => stored.get('duel-sound') !== 'off');

  useEffect(() => {
    if (guest) return;
    listBanks().then((list) => { setBanks(list); setBank((b) => b || (list[0]?.id ?? '')); }).catch((e) => setError(message(e)));
  }, [guest]);

  const refresh = useCallback(async () => {
    if (!code) return null;
    try {
      const next = await duel.state(code);
      if (!next?.status) return null; // otaq yenilənən an
      setState(next);
      setSyncError('');
      return next;
    } catch (e) {
      setSyncError(message(e));
      return null;
    }
  }, [code, duel]);

  // Oyun bitəndən sonra da (seyrək) yoxla ki, hamı revanşa keçsin; aktiv raundda sayğacı sinxron saxlamaq üçün 1 saniyəlik yenilə.
  useEffect(() => {
    setState(null);
    setError('');
    setSyncError('');
    if (!code || loading || (guest && !ready)) return;
    let live = true;
    let timer: number | undefined;
    let joining = true;
    let polling = false; // eyni anda yalnız bir sorğu dövrü olsun
    const loop = async () => {
      if (!live || document.visibilityState === 'hidden') {
        if (live) timer = window.setTimeout(loop, 1800);
        return;
      }
      if (polling) return;
      polling = true;
      const next = await refresh();
      polling = false;
      if (!live) return;
      const delay = next?.status === 'done' ? 2500 : next?.status === 'lobby' ? 1800 : 1000;
      timer = window.setTimeout(loop, delay);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible' && live && !joining) {
        if (timer) clearTimeout(timer);
        void loop();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    duel.join(code).then(async () => {
      const saved = stored.get('duel-avatar');
      if (saved) await duel.avatar(code, saved).catch(() => {});
      joining = false; if (live) void loop(); }).catch((e) => { joining = false; if (live) setError(message(e)); });
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [code, refresh, duel, loading, guest, ready]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };
  const leave = () => run(async () => { await duel.leave(code); setParams({}); });
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/d?c=${code}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { setError('Linki köçürmək mümkün olmadı. Brauzer icazəsini yoxlayın.'); }
  };

  const sortedPlayers = useMemo(() => state?.players ?? [], [state?.players]);
  const me = sortedPlayers.find((p) => p.me);
  const winner = sortedPlayers.find((p) => p.winner);
  const aliveCount = sortedPlayers.filter((p) => p.lives > 0).length;
  const answeredAliveCount = sortedPlayers.filter((p) => p.lives > 0 && p.answered).length;

  const show = useDuelShow(state);

  const phase = state ? `${state.status}-${state.round}` : '';
  useEffect(() => {
    if (state?.status === 'reveal' && me && (me.lives > 0 || me.hit)) playSound(me.hit ? 'bad' : 'good');
    if (state?.status === 'done' && winner) playSound(winner.me ? 'win' : 'good');
    // yalnız mərhələ dəyişəndə
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  const ticking = state?.status === 'question' && state.left > 0 && state.left <= 5 && !me?.answered ? state.left : 0;
  useEffect(() => { if (ticking) playSound('tick'); }, [ticking]);

  const places = state?.status === 'done' ? podium(state, show.outs) : [];

  if (loading) return null;

  if (guest && (!code || !ready)) return (
    <div className="mx-auto max-w-xl space-y-5 pb-8">
      <PageHeader title="Bilik ruleti" text="Adını yaz, avatarını seç və oyuna qoşul. Hesab lazım deyil." />
      <Card className="space-y-4 p-4 sm:p-5">
        <TextField label="Adın" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
        {!code && <TextField label="Lobbi kodu" value={typed} maxLength={6} autoCapitalize="characters" onChange={(e) => setTyped(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />}
        <AvatarPicker value={avatar} onPick={pickAvatar} />
        <Button className="w-full" size="lg" disabled={name.trim().length < 2 || (!code && typed.length !== 6)}
          onClick={() => { stored.set('duel-guest-name', name.trim()); setReady(true); if (!code) setParams({ c: typed }); }}>Oyuna qoşul</Button>
      </Card>
    </div>
  );

  if (!code) return (
    <div className="mx-auto max-w-4xl space-y-5 pb-8">
      <PageHeader title="Bilik ruleti" text="Dostlarını çağır, sualları cavabla və sonuncu sağ qalan oyunçu ol." />
      {error && <ErrorBanner>{error}</ErrorBanner>}
      <div className="relative isolate overflow-hidden rounded-3xl border border-line bg-surface p-5 shadow-card sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-16 -z-10 size-56 rounded-full bg-brand/10 blur-3xl" />
        <div className="mb-5 sm:float-right sm:mb-0 sm:ml-6"><Wheel size={148} /></div>
        <div className="flex items-center gap-2 text-brand"><Swords className="size-5" /><span className="eyebrow">Bilik · Strategiya · Sağ qal</span></div>
        <h2 className="mt-3 max-w-xl text-2xl font-black leading-tight text-ink sm:text-3xl">Bilik meydanında sonuncu qalan sən ol.</h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted">2–16 nəfər eyni suallara cavab verir. Səhv cavab can aparır. Vaxt bitməmiş qərarını ver, rəqiblərini geridə qoy.</p>
        <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-muted">
          <span className="rounded-full bg-surface-2 px-3 py-1.5">2–16 oyunçu</span><span className="rounded-full bg-surface-2 px-3 py-1.5">20 saniyə</span><span className="rounded-full bg-surface-2 px-3 py-1.5">XP mükafatı</span>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-4 p-4 sm:p-5">
          <div className="flex items-center gap-3"><div className="grid size-11 place-items-center rounded-2xl bg-brand-soft text-brand"><Crown className="size-5" /></div><div><h2 className="font-bold text-ink">Yeni oyun yarat</h2><p className="text-xs text-muted">Lobbini qur və dostlarını dəvət et.</p></div></div>
          <SelectField label="Sual bankı" value={bank} onChange={(e) => setBank(e.target.value)}>
            {banks.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
          </SelectField>
          <SelectField label="Başlanğıc canı" value={lives} onChange={(e) => setLives(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} can</option>)}
          </SelectField>
          <Button className="w-full" size="lg" loading={busy} disabled={!bank} onClick={() => run(async () => setParams({ c: await duel.create(bank, lives) }))}> <Swords className="size-4" /> Lobbi yarat</Button>
        </Card>
        <Card className="flex flex-col justify-between gap-4 p-4 sm:p-5">
          <div className="flex items-center gap-3"><div className="grid size-11 place-items-center rounded-2xl bg-accent-soft text-accent"><Users className="size-5" /></div><div><h2 className="font-bold text-ink">Oyuna qoşul</h2><p className="text-xs text-muted">Dostundan aldığın 6 simvollu kodu daxil et.</p></div></div>
          <TextField label="Lobbi kodu" value={typed} maxLength={6} autoCapitalize="characters" autoCorrect="off" placeholder="Məs: A7K2Q9" onChange={(e) => setTyped(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
          <Button className="w-full" size="lg" variant="secondary" disabled={typed.length !== 6} onClick={() => setParams({ c: typed })}>Oyuna qoşul <ChevronRight className="size-4" /></Button>
        </Card>
      </div>
      <div className="flex items-start gap-3 rounded-2xl bg-surface-2 p-4 text-sm text-muted"><Info className="mt-0.5 size-4 shrink-0" /><p>Lobbini hesabı olanlar yaradır, dəvət linki ilə istənilən adam qoşula bilər. Cavablar və raund nəticələri serverdə yoxlanılır.</p></div>
    </div>
  );

  if (!state) return (
    <div className="mx-auto grid min-h-[55dvh] max-w-md content-center justify-items-center gap-4 text-center">
      <div className="grid size-16 place-items-center rounded-3xl bg-brand-soft text-brand"><Swords className="size-8 animate-pulse" /></div>
      {error || syncError ? <ErrorBanner>{error || syncError}</ErrorBanner> : <><p className="font-bold text-ink">Lobbiyə qoşuluruq…</p><p className="text-sm text-muted">Oyun vəziyyəti yoxlanılır.</p></>}
      <Button variant="ghost" onClick={() => setParams({})}><ArrowLeft className="size-4" /> Geri qayıt</Button>
    </div>
  );

  const { status, question } = state;
  const targets = sortedPlayers.filter((p) => !p.me && p.lives > 0 && !p.answered);
  const aimers = sortedPlayers.filter((p) => me && p.aim === me.seat);
  const locked = pending?.round === state.round ? pending.i : null;
  const answered = !!me?.answered || locked !== null;
  const isReveal = status === 'reveal';
  const progress = status === 'question' ? Math.max(0, Math.min(100, (state.left / (me?.power === 'time' ? 30 : 20)) * 100)) : 100;

  return (
    <div className="duel-page mx-auto max-w-5xl space-y-4 pb-8 sm:space-y-5">
      <header className="duel-arena flex items-center justify-between gap-3 rounded-2xl p-3 sm:p-4">
        <div className="relative z-10 min-w-0"><p className="eyebrow flex items-center gap-1.5"><span className="duel-live-dot" /> BİLİK MEYDANI</p><h1 className="mt-1 truncate text-xl font-black text-ink sm:text-2xl">Bilik ruleti</h1></div>
        <button type="button" aria-pressed={sound} aria-label="Səs" onClick={() => { stored.set('duel-sound', sound ? 'off' : 'on'); setSound(!sound); }}
          className="relative z-10 ml-auto grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-surface/90 text-muted">
          {sound ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
        </button>
        <div className="relative z-10 flex shrink-0 items-center gap-2 rounded-xl border border-line bg-surface/90 px-3 py-2"><span className="text-[10px] font-bold tracking-wider text-muted">LOBİ</span><span className="duel-lobby-code font-mono text-sm font-black text-ink">{state.code}</span></div>
      </header>

      {(error || syncError) && <ErrorBanner>{error || syncError}</ErrorBanner>}
      {(status === 'question' || isReveal) && <GameFullscreen />}
      {(status === 'question' || isReveal) && me?.lives === 1 && <Danger />}
      {show.ghosts.length > 0 && <Farewell ghosts={show.ghosts} />}
      {show.intro && <Countdown avatars={sortedPlayers.map((p) => p.avatar ?? playerAvatar(p.name))} />}

      {status === 'lobby' && (
        <>
          <Card className="relative isolate overflow-hidden p-5 text-center sm:p-7">
            <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-32 bg-gradient-to-b from-brand/10 to-transparent" />
            <Wheel size={104} />
            <h2 className="mt-3 text-2xl font-black text-ink">Oyunçular toplanır</h2>
            <p className="mt-2 text-sm text-muted">Dostlarına kodu göndər. Ən azı 2 oyunçu qoşulanda başlaya bilərsiniz.</p>
            <button type="button" onClick={copyLink} className="mx-auto mt-5 flex min-h-14 w-full max-w-sm items-center justify-between gap-3 rounded-2xl border border-dashed border-brand/50 bg-brand-soft/50 px-4 text-left active:scale-[0.99]">
              <span><span className="block text-[10px] font-bold tracking-widest text-muted">LOBİ KODU</span><span className="font-mono text-2xl font-black tracking-[0.2em] text-ink">{state.code}</span></span>
              <span className="flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-bold text-brand-ink">{copied ? <Check className="size-4" /> : <Clipboard className="size-4" />}{copied ? 'Kopyalandı' : 'Dəvət et'}</span>
            </button>
            <div className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-muted"><Users className="size-4" /> {sortedPlayers.length}/16 oyunçu</div>
            {state.host ? <Button className="mt-5 w-full sm:w-auto" size="lg" disabled={sortedPlayers.length < 2} loading={busy} onClick={() => run(() => duel.start(code))}> <Zap className="size-4" /> Oyunu başlat</Button> : <p className="mt-5 flex items-center justify-center gap-2 text-sm text-muted"><LockKeyhole className="size-4" /> Oyunu lobbi sahibi başladacaq</p>}
            <div className="mt-4"><AvatarPicker value={me?.avatar ?? avatar} onPick={pickAvatar} /></div>
          </Card>
          <PowerGuide />
          <section className="space-y-3"><div className="flex items-center justify-between"><h3 className="font-bold text-ink">Lobbidə olanlar</h3><span className="text-xs text-muted">{sortedPlayers.length} iştirakçı</span></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{sortedPlayers.map((p, i) => <PlayerTile key={`${p.name}-${i}`} player={p} maxLives={state.maxLives} index={i} reveal={false} />)}</div></section>
        </>
      )}

      {(status === 'question' || isReveal) && question && (
        <>
          <section className="duel-arena grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-2xl p-3 sm:p-4">
            <RoundWheel key={state.round} round={state.round} delay={show.intro && state.round === 1 ? 1.8 : 0} />
            <div className="min-w-0">
              <p className="duel-round-kicker text-[10px] font-bold tracking-[0.15em] text-muted">RAUND {state.round}</p>
              <p className="mt-1 text-sm font-bold text-ink">{aliveCount} oyunçu mübarizədədir</p>
              {me && <div className="mt-1"><Lives lives={me.lives} max={state.maxLives} /></div>}
              <p className="mt-1.5 text-[11px] font-semibold text-muted" aria-live="polite">
                {isReveal ? 'Raundun nəticələri' : `${answeredAliveCount}/${aliveCount} oyunçu cavab verib`}
              </p>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <div className={cx('relative grid size-[68px] place-items-center rounded-full', status === 'question' && state.left <= 5 ? 'duel-timer-critical text-danger' : 'text-brand')} role="timer" aria-label={status === 'question' ? `Cavab üçün ${state.left} saniyə qalıb` : 'Raund başa çatıb'}>
                <svg className="duel-ring absolute inset-0 -rotate-90" viewBox="0 0 68 68" aria-hidden="true">
                  <circle cx="34" cy="34" r="30" stroke="currentColor" opacity=".18" />
                  <circle key={state.round} className="value" cx="34" cy="34" r="30" pathLength={100} strokeDasharray="100" strokeDashoffset={status === 'question' ? 100 - progress : 0} />
                </svg>
                <span className="font-mono text-2xl font-black tabular-nums">{status === 'question' ? state.left : '✓'}</span>
              </div>
              {status === 'question' && state.left <= 5 && (
                <span className="duel-last-seconds text-[9px] font-black tracking-wide text-danger" aria-live="polite">SON SANİYƏLƏR</span>
              )}
            </div>
          </section>

          <Card className={cx('duel-question-card relative isolate overflow-hidden p-4 sm:p-7', isReveal && me?.hit && me.pick === null && 'duel-shake')} aria-live="polite">
            <div className="duel-question-glow" />
            {show.power && status === 'question' && <PowerFx key={show.power.key} power={show.power.id} />}
            <div className="flex items-center justify-between gap-2"><span className="rounded-full bg-surface-2 px-3 py-1 text-[10px] font-bold tracking-widest text-muted">SUAL {state.round}</span><span className={cx('rounded-full px-3 py-1 text-[10px] font-bold', isReveal ? 'bg-accent-soft text-accent' : 'bg-warn-soft text-warn')}>{isReveal ? 'RAUND NƏTİCƏSİ' : 'CAVABINI SEÇ'}</span></div>
            <h2 className="duel-question-title mt-5 text-xl font-extrabold leading-snug text-ink sm:mt-6 sm:text-2xl"><MathText text={question.q} /></h2>
            {status === 'question' && me && me.lives > 0 && (
              <div className="mt-4">
                <div className="grid grid-cols-5 gap-1.5">
                  {POWERS.map((power) => (
                    <button key={power.id} type="button" title={power.info} aria-pressed={me.power === power.id}
                      disabled={busy || answered || !!me.power || state.used.includes(power.id) || (power.id === 'aim' && (state.left <= 8 || targets.length === 0))}
                      onClick={() => {
                        if (power.id === 'aim') { setAimRound(aimRound === state.round ? 0 : state.round); return; }
                        setAimRound(0);
                        void run(async () => { await duel.use(code, state.round, power.id); await refresh(); });
                      }}
                      className={cx('flex min-h-14 flex-col items-center justify-center rounded-xl border-2 text-[11px] font-bold text-ink', me.power === power.id ? 'border-brand bg-brand-soft' : 'border-line bg-surface disabled:opacity-40')}>
                      <span aria-hidden="true" className="text-lg">{power.icon}</span>{power.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-center text-[11px] text-muted">{POWERS.find((power) => power.id === me.power)?.info ?? 'Hər biri oyunda 1 dəfə, raundda ən çox 1 gücləndirici'}</p>
                {aimRound === state.round && !me.power && !answered && state.left > 8 && (
                  <div className="mt-2 rounded-xl border border-line bg-surface-2 p-2">
                    <p className="text-xs text-muted">Kim səhv edəcək? {POWERS.find((power) => power.id === 'aim')?.info}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {targets.map((p) => (
                        <button key={p.seat} type="button" disabled={busy} className="min-h-11 rounded-xl border-2 border-line bg-surface px-3 text-sm font-bold text-ink"
                          onClick={() => run(async () => { await duel.use(code, state.round, 'aim', p.seat); setAimRound(0); await refresh(); })}>🎯 {p.name}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {status === 'question' && aimers.length > 0 && (
              <p role="alert" className="mt-3 rounded-xl bg-danger-soft p-3 text-sm font-bold text-danger">🎯 {aimers.map((p) => p.name).join(', ')} səni nişan alıb. Səhv etsən, əlavə can itirəcəksən.</p>
            )}
            <div className="mt-5 grid gap-2.5 sm:mt-6 sm:grid-cols-2">
              {question.o.map((option, i) => {
                const selected = (me?.pick ?? locked) === i;
                const correct = isReveal && question.c === i;
                const wrongPick = isReveal && selected && question.c !== i;
                return (
                  <m.button key={`${state.round}-${i}`} type="button" aria-pressed={selected}
                    initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.045 }}
                    disabled={status !== 'question' || answered || !me || me.lives === 0 || busy || state.left <= 0}
                    onClick={() => {
                      // Optional, very short haptic tap on supported phones; gameplay never depends on it.
                      if (!reduceMotion && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                        try { navigator.vibrate(12); } catch { /* vibration is optional */ }
                      }
                      const round = state.round;
                      setPending({ round, i });
                      void run(async () => {
                        try { await duel.answer(code, round, i); } catch (e) { setPending(null); throw e; }
                        await refresh();
                      });
                    }}
                    className={cx(
                      selected && !isReveal && 'is-locked', correct && 'is-correct', wrongPick && 'is-wrong',
                      'duel-answer group flex min-h-[66px] w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-3 text-left text-sm font-semibold leading-snug sm:min-h-[72px] sm:px-4 sm:text-base',
                      correct ? 'border-success bg-success-soft text-ink' : wrongPick ? 'border-danger bg-danger-soft text-ink' : selected ? 'border-brand bg-brand-soft text-ink' : 'border-line bg-surface-2/70 text-ink',
                      status === 'question' && !answered && me?.lives ? 'active:scale-[0.985] hover:border-brand/60 hover:bg-brand-soft/40' : 'cursor-default',
                      status === 'question' && (answered || !me?.lives) && !selected && 'opacity-65',
                    )}>
                    <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl text-xs font-black', correct ? 'bg-success text-white' : wrongPick ? 'bg-danger text-white' : selected ? 'bg-brand text-brand-ink' : 'bg-surface text-muted')}>{letterOf(i)}</span>
                    <span className="min-w-0 flex-1"><MathText text={option} /></span>
                    {state.hint && <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[11px] text-muted" aria-label={`${state.hint[i]} rəqib seçib`}>👥 {state.hint[i]}</span>}
                    {correct && <CheckCircle2 className="size-5 shrink-0 text-success" />}
                    {wrongPick && <X className="size-5 shrink-0 text-danger" />}
                    {selected && !isReveal && <Lock className="duel-lock size-5 shrink-0 text-brand" aria-label="Kilidləndi" />}
                    {!selected && !isReveal && <ChevronRight className="size-4 shrink-0 text-muted/50 transition-transform group-hover:translate-x-0.5" />}
                  </m.button>
                );
              })}
            </div>
            <AnimatePresence mode="wait">
              {isReveal ? (
                <m.div key="reveal" initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="duel-reveal mt-4 flex items-start gap-3 rounded-2xl bg-surface-2 p-3.5">
                  {me?.hit ? <Skull className="mt-0.5 size-5 shrink-0 text-danger" /> : <Shield className="mt-0.5 size-5 shrink-0 text-success" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-ink">{me?.hit ? `Bu raundda ${me.lost} can itirdin.` : me?.power === 'shield' && me.pick !== question.c ? 'Qorunma səni xilas etdi!' : me?.power === 'risk' && me.pick === question.c ? 'Risk özünü doğrultdu: +2 can!' : 'Bu raundu keçdin!'}</p>
                    <p className="mt-1 text-xs text-muted">Düzgün cavab</p>
                    <p className="mt-0.5 break-words text-sm font-bold text-success"><MathText text={question.c === null ? '' : question.o[question.c] ?? ''} /></p>
                    <p className="mt-1.5 text-xs text-muted">{me && me.lives > 0 ? `${me.lives} canın var.` : 'Canların bitib. Oyunun sonunu izləyə bilərsən.'} Növbəti raund avtomatik başlayacaq.</p>
                  </div>
                </m.div>
              ) : answered ? (
                <m.div key="answered" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} className="duel-waiting-state mt-4 flex items-center gap-3 rounded-2xl bg-brand-soft p-3.5 text-brand">
                  <span className="duel-waiting-icon grid size-9 shrink-0 place-items-center rounded-xl bg-brand/10"><CheckCircle2 className="size-5" /></span>
                  <div className="min-w-0 flex-1"><p className="text-sm font-bold">Cavabın kilidləndi</p><p className="text-xs opacity-80">{answeredAliveCount >= aliveCount ? 'Hamı cavab verdi. Nəticə hazırlanır…' : `${Math.max(0, aliveCount - answeredAliveCount)} oyunçunun cavabı gözlənilir.`} Fikrini dəyişmək olmur.</p></div>
                  <span className="duel-waiting-pips" aria-hidden="true"><i /><i /><i /></span>
                </m.div>
                ) : me?.lives === 0 ? (
                  <m.div key="eliminated" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 rounded-2xl bg-danger-soft p-3.5 text-sm font-semibold text-danger">Canların bitib. Oyunun sonunu izləyə bilərsən.</m.div>
                ) : null}
            </AnimatePresence>
          </Card>
          {isReveal && me && (me.lives > 0 || me.hit) && <ResultBurst key={state.round} lost={me.hit ? me.lost : 0} />}

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2"><h3 className="font-bold text-ink">Oyunçular</h3><span className="text-xs text-muted">{aliveCount}/{sortedPlayers.length} sağ qalıb</span></div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{sortedPlayers.map((p, i) => <PlayerTile key={`${p.name}-${i}`} player={p} maxLives={state.maxLives} index={i} reveal={isReveal} />)}</div>
          </section>
        </>
      )}

      {status === 'done' && (
        <Card className="relative isolate overflow-hidden p-6 text-center sm:p-10">
          <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-40 bg-gradient-to-b from-warn/15 to-transparent" />
          {winner && <Confetti />}
          {winner
            ? <Podium entries={places.map(({ player: p, place }) => ({ name: p.name, avatar: p.avatar ?? playerAvatar(p.name), place }))} />
            : <div className="duel-win-emblem mx-auto grid size-20 place-items-center rounded-3xl bg-warn-soft text-warn"><Shield className="size-10" /></div>}
          <h2 className="mt-2 text-3xl font-black text-ink">{winner ? (winner.me ? 'Meydanda sən qaldın!' : `${winner.name} qalib gəldi!`) : 'Bu dəfə qalib yoxdur'}</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted">{winner ? (winner.me ? `Rəqiblərini geridə qoydun.${guest ? '' : ' Qələbən hesabına əlavə edildi.'}` : 'Bu dəfə alınmadı. Revanş vaxtıdır.') : 'Bütün oyunçular eyni raundda mübarizəni dayandırdı.'}</p>
          {!guest && winner?.me && state.xp > 0 && <div className="mx-auto mt-5 inline-flex items-center gap-2 rounded-2xl bg-brand-soft px-5 py-3 text-brand"><Sparkles className="size-5" /><span className="text-2xl font-black">+{state.xp} XP</span></div>}
          {!guest && winner?.me && state.xp === 0 && <p className="mt-3 text-xs text-muted">XP yazılmadı.</p>}
          {state.bonus > 0 && <p className="mt-3 text-sm font-bold text-brand">🎲 Risk bonusu: +{state.bonus} XP</p>}
          <ol className="mx-auto mt-5 max-w-sm space-y-1.5 text-left" aria-label="Bu otaqda qələbələr">
            {sortedPlayers.map((p) => ({ ...p, total: (p.wins ?? 0) + (p.winner ? 1 : 0) })).sort((x, y) => y.total - x.total).map((p, i) => (
              <li key={p.seat} className={cx('duel-pop flex items-center gap-3 rounded-xl px-3 py-2', p.me ? 'bg-brand-soft' : 'bg-surface-2')} style={{ animationDelay: `${i * 0.08}s` }}>
                <span className="text-xl" aria-hidden="true">{p.avatar ?? playerAvatar(p.name)}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-bold text-ink">{p.name}</span>
                <span className="text-sm font-black text-ink">🏆 {p.total}</span>
              </li>
            ))}
          </ol>
          <div className="mx-auto mt-6 max-w-sm space-y-2">
            {state.host
              ? <Button className="w-full" size="lg" loading={busy} onClick={() => run(async () => { setAimRound(0); await duel.rematch(code); await refresh(); })}><RotateCcw className="size-4" /> Eyni otaqda yenidən oyna</Button>
              : <p className="text-sm font-semibold text-muted" role="status"><span className="duel-bob mr-1 inline-block">⏳</span> Otaqda qal. Sahib yeni oyun açanda avtomatik keçəcəksən.</p>}
            <Button className="w-full" variant="ghost" onClick={leave}>Otaqdan çıx</Button>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="flex items-center gap-2 text-xs text-muted"><LockKeyhole className="size-3.5" /> Oyun vəziyyəti serverlə sinxronlaşdırılır</p>
        {status !== 'done' && <Button size="sm" variant="ghost" className="text-danger" onClick={leave}>Oyundan çıx</Button>}
      </div>
    </div>
  );
}
