import { Bell, Bookmark, CalendarDays, CalendarClock, ClipboardList, LayoutDashboard, NotebookPen, ListChecks, Heart, Send, Settings2, UserRound, Flag } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/hooks/useNotifications';
import { useStaffUnread } from '@/hooks/useStaffUnread';
import { useText } from '@/services/siteConfig';
import AppShell, { type NavItem } from './AppShell';

export default function DashboardLayout() {
  const { role } = useAuth();
  const t = useText();
  const { unread } = useNotifications();
  const unreadReplies = useStaffUnread('student');
  const items: NavItem[] = [
    { to: '/dashboard', label: t('dash.nav.overview'), icon: <LayoutDashboard className="size-5" />, end: true },
    { to: '/dashboard/schedule', label: t('dash.nav.schedule'), icon: <CalendarDays className="size-5" /> },
    { to: '/dashboard/colloquium', label: t('dash.nav.colloquium'), icon: <CalendarClock className="size-5" /> },
    { to: '/dashboard/exams', label: t('dash.nav.exams'), icon: <NotebookPen className="size-5" /> },
    { to: '/dashboard/quizzes', label: 'Testlər', icon: <ListChecks className="size-5" /> },
    { to: '/dashboard/duel', label: 'Bilik ruleti', icon: <Heart className="size-5" /> },
    { to: '/dashboard/race', label: 'Bilik Yarışı', icon: <Flag className="size-5" /> },
    { to: '/dashboard/forms', label: t('dash.nav.forms'), icon: <ClipboardList className="size-5" /> },
    { to: '/dashboard/messages', label: t('dash.nav.messages'), icon: <Send className="size-5" />, badge: unreadReplies },
    { to: '/dashboard/saved', label: t('dash.nav.saved'), icon: <Bookmark className="size-5" /> },
    { to: '/dashboard/notifications', label: t('dash.nav.notifications'), icon: <Bell className="size-5" />, badge: unread },
    { to: '/dashboard/profile', label: t('dash.nav.profile'), icon: <UserRound className="size-5" /> },
    ...(role === 'admin' || role === 'editor' ? [{ to: '/admin', label: t('dash.nav.admin'), icon: <Settings2 className="size-5" /> }] : []),
  ];
  return <AppShell items={items} title={t('dash.title')} />;
}
