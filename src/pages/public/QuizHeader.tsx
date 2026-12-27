import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/hooks/useNotifications';

const bell = (to: string, count: number) => (
  <Link to={to} aria-label={count ? `Bildirişlər, ${count} oxunmamış` : 'Bildirişlər'} className="relative grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface">
    <Bell aria-hidden className="size-5" />
    {count > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-xs font-bold leading-5 text-white">{count > 9 ? '9+' : count}</span>}
  </Link>
);
function StudentSide() {
  const { profile } = useAuth();
  const { unread } = useNotifications();
  const initials = `${profile?.firstName?.[0] ?? ''}${profile?.lastName?.[0] ?? ''}`.toUpperCase();
  return <Side name={profile?.firstName} initials={initials} to="/dashboard/notifications" count={unread} />;
}
function Side({ name, initials, to, count }: { name?: string; initials: string; to: string; count: number }) {
  return (
    <>
      <p className="min-w-0 flex-1 truncate text-xl font-black">Salam{name ? `, ${name}` : ''}! 👋</p>
      {bell(to, count)}
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-dark font-bold text-white">{initials}</span>
    </>
  );
}
/** Qonağın şəxsi bildirişi yoxdur: zəng ümumi elanlara aparır. */
export function QuizHeader({ guestName, className }: { guestName?: string; className?: string }) {
  return (
    <div className={`mb-3 flex items-center gap-2 md:hidden ${className ?? ''}`}>
      {guestName ? <Side name={guestName} initials={guestName.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()} to="/announcements" count={0} /> : <StudentSide />}
    </div>
  );
}

export const TrophyArt = () => (
  <svg aria-hidden viewBox="0 0 64 64" className="pointer-events-none absolute right-3 top-3 size-16 md:hidden">
    <path d="M18 8h28v16a14 14 0 0 1-28 0z" fill="#fbbf24" />
    <path d="M18 13H8c0 10 5 15 12 15M46 13h10c0 10-5 15-12 15" fill="none" stroke="#fbbf24" strokeWidth="4" />
    <path d="M28 37h8v10h-8zM19 47h26v9H19z" fill="#f59e0b" />
    <path d="M25 13v12" stroke="#fde68a" strokeWidth="4" strokeLinecap="round" />
  </svg>
);
export const TargetArt = () => (
  <svg aria-hidden viewBox="0 0 64 64" className="size-16 shrink-0 md:hidden">
    {[[28, '#087a50'], [21, '#fff'], [14, '#087a50'], [7, '#fff']].map(([r, c]) => <circle key={r} cx="30" cy="34" r={r} fill={String(c)} />)}
    <path d="M30 34 55 9" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
    <path d="m50 6 2 10 10 2-6-7z" fill="#f59e0b" />
  </svg>
);
