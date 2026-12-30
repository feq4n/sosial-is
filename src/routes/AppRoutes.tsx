import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import PublicLayout from '@/layouts/PublicLayout';
import DashboardLayout from '@/layouts/DashboardLayout';
import AdminLayout from '@/layouts/AdminLayout';
import { PageLoader } from '@/components/PageLoader';
import { GuestOnly, RequireAuth, RequireRole } from './guards';
import { useAuth } from '@/context/AuthContext';
import { useFeatures } from '@/services/siteConfig';
import { useLocation } from 'react-router-dom';
import Home from '@/pages/public/Home';

const named = <T extends Record<string, unknown>, K extends keyof T>(imp: Promise<T>, k: K) => imp.then((m) => ({ default: m[k] as React.ComponentType }));

const Announcements = lazy(() => named(import('@/pages/public/Announcements'), 'Announcements'));
const AnnouncementDetail = lazy(() => named(import('@/pages/public/Announcements'), 'AnnouncementDetail'));
const Materials = lazy(() => named(import('@/pages/public/Materials'), 'Materials'));
const MaterialDetail = lazy(() => named(import('@/pages/public/Materials'), 'MaterialDetail'));
const Schedule = lazy(() => import('@/pages/public/Schedule'));
const Events = lazy(() => named(import('@/pages/public/Events'), 'Events'));
const EventDetail = lazy(() => named(import('@/pages/public/Events'), 'EventDetail'));
const About = lazy(() => import('@/pages/public/About'));
const Contact = lazy(() => import('@/pages/public/Contact'));
const Staff = lazy(() => import('@/pages/public/Staff'));
const SpecialtyDetail = lazy(() => import('@/pages/public/SpecialtyDetail'));
const Maintenance = lazy(() => import('@/pages/public/Maintenance'));
const CustomPage = lazy(() => import('@/pages/public/CustomPage'));
const NotFound = lazy(() => import('@/pages/public/NotFound'));

const Login = lazy(() => import('@/pages/auth/Login'));
const Register = lazy(() => import('@/pages/auth/Register'));
const ForgotPassword = lazy(() => import('@/pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('@/pages/auth/ResetPassword'));

const Overview = lazy(() => import('@/pages/dashboard/Overview'));
const Profile = lazy(() => import('@/pages/dashboard/Profile'));
const Saved = lazy(() => import('@/pages/dashboard/Saved'));
const Notifications = lazy(() => import('@/pages/dashboard/Notifications'));
const PersonalSchedule = lazy(() => import('@/pages/dashboard/PersonalSchedule'));
const Colloquium = lazy(() => import('@/pages/dashboard/Colloquium'));
const SentMessages = lazy(() => import('@/pages/dashboard/SentMessages'));
const Quiz = lazy(() => import('@/pages/public/Quiz'));
const Quizzes = lazy(() => import('@/pages/dashboard/Quizzes'));
const Duel = lazy(() => import('@/pages/dashboard/Duel'));
const Race = lazy(() => import('@/pages/dashboard/Race'));
const GuestExams = lazy(() => import('@/pages/public/GuestExams'));
const AdminQuizzes = lazy(() => import('@/pages/admin/Quizzes'));
const Exams = lazy(() => import('@/pages/dashboard/Exams'));
const AdminExams = lazy(() => named(import('@/pages/admin/Exams'), 'AdminExams'));

const AdminOverview = lazy(() => import('@/pages/admin/Overview'));
const AdminGuide = lazy(() => import('@/pages/admin/Guide'));
const AdminAnnouncements = lazy(() => named(import('@/pages/admin/Content'), 'AdminAnnouncements'));
const AdminMaterials = lazy(() => named(import('@/pages/admin/Content'), 'AdminMaterials'));
const AdminEvents = lazy(() => named(import('@/pages/admin/Content'), 'AdminEvents'));
const AdminSpecialties = lazy(() => named(import('@/pages/admin/Specialties'), 'AdminSpecialties'));
const AdminUsers = lazy(() => named(import('@/pages/admin/People'), 'AdminUsers'));
const AdminRoster = lazy(() => named(import('@/pages/admin/Roster'), 'AdminRoster'));
const AdminMessages = lazy(() => named(import('@/pages/admin/People'), 'AdminMessages'));
const AdminSite = lazy(() => named(import('@/pages/admin/Site'), 'AdminSite'));
const AdminFaq = lazy(() => named(import('@/pages/admin/Site'), 'AdminFaq'));
const AdminFooter = lazy(() => named(import('@/pages/admin/Site'), 'AdminFooter'));
const AdminAppearance = lazy(() => import('@/pages/admin/Appearance'));
const AdminActivity = lazy(() => named(import('@/pages/admin/Activity'), 'AdminActivity'));
const AdminPages = lazy(() => named(import('@/pages/admin/Pages'), 'AdminPages'));
const AdminInbox = lazy(() => named(import('@/pages/admin/Inbox'), 'AdminInbox'));
const AdminTeam = lazy(() => named(import('@/pages/admin/Team'), 'AdminTeam'));
const AdminTimetable = lazy(() => named(import('@/pages/admin/Timetable'), 'AdminTimetable'));
const AdminColloquium = lazy(() => named(import('@/pages/admin/Colloquium'), 'AdminColloquium'));
const AdminForms = lazy(() => named(import('@/pages/admin/Forms'), 'AdminForms'));
const AdminFormEditor = lazy(() => named(import('@/pages/admin/FormEditor'), 'AdminFormEditor'));
const AdminFormResponses = lazy(() => named(import('@/pages/admin/FormResponses'), 'AdminFormResponses'));
const StudentForms = lazy(() => import('@/pages/dashboard/Forms'));
const FormSubmission = lazy(() => import('@/pages/dashboard/FormSubmission'));
const FormEntry = lazy(() => import('@/pages/public/FormEntry'));

/** Texniki iş rejimi: admin/redaktordan başqa hamıya növbə səhifəsi; giriş və şifrə bərpası yolları açıq qalır. */
const OPEN_DURING_MAINTENANCE = /^\/(login|forgot-password|reset-password)\/?$/;
function useMaintenanceBlocked() {
  const { maintenance } = useFeatures();
  const { role, user, loading } = useAuth();
  const { pathname } = useLocation();
  if (!maintenance.enabled || OPEN_DURING_MAINTENANCE.test(pathname)) return false;
  if (loading) return false;
  return !(user && (role === 'admin' || role === 'editor'));
}

export default function AppRoutes() {
  const blocked = useMaintenanceBlocked();
  if (blocked) return <Suspense fallback={<PageLoader />}><Maintenance /></Suspense>;
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="announcements" element={<Announcements />} />
          <Route path="announcements/:id" element={<AnnouncementDetail />} />
          <Route path="materials" element={<Materials />} />
          <Route path="materials/:id" element={<MaterialDetail />} />
          <Route path="schedule" element={<Schedule />} />
          <Route path="events" element={<Events />} />
          <Route path="events/:id" element={<EventDetail />} />
          <Route path="about" element={<About />} />
          <Route path="specialties/:code" element={<SpecialtyDetail />} />
          <Route path="staff" element={<Staff />} />
          <Route path="team" element={<Navigate to="/staff" replace />} />
          <Route path="contact" element={<Contact />} />
          <Route path="p/:slug" element={<CustomPage />} />
        </Route>

        <Route element={<GuestOnly />}>
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
        </Route>

        {/* Şifrə bərpası keçidi istifadəçini müvəqqəti sessiya ilə daxil edir, ona görə GuestOnly xaricindədir */}
        <Route path="reset-password" element={<ResetPassword />} />

        {/* Formun paylaşım linki: giriş tələb etmir. Qonaq ad, soyad və e-poçt yazıb davam edir; məhdud auditoriyalı formlar yenə də giriş istəyir. */}
        <Route element={<PublicLayout />}><Route path="f/:slug" element={<FormEntry />} /></Route>
        {/* Bilik ruleti dəvət linki: qonaqlar da qoşula bilər */}
        <Route element={<PublicLayout />}><Route path="y" element={<div className="mx-auto w-full max-w-5xl px-4 py-8"><Race /></div>} /></Route>
        <Route element={<PublicLayout />}><Route path="d" element={<div className="mx-auto w-full max-w-5xl px-4 py-8"><Duel /></div>} /></Route>
        <Route element={<PublicLayout />}><Route path="t/:token" element={<Quiz />} /></Route>
        <Route element={<PublicLayout />}><Route path="i/:token" element={<GuestExams />} /></Route>

        <Route element={<RequireAuth />}>
          <Route path="dashboard" element={<DashboardLayout />}>
            <Route index element={<Overview />} />
            <Route path="profile" element={<Profile />} />
            <Route path="saved" element={<Saved />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="schedule" element={<PersonalSchedule />} />
            <Route path="colloquium" element={<Colloquium />} />
            <Route path="exams" element={<Exams />} />
            <Route path="quizzes" element={<Quizzes />} />
            <Route path="duel" element={<Duel />} />
            <Route path="race" element={<Race />} />
            <Route path="forms" element={<StudentForms />} />
            <Route path="forms/:formId" element={<FormSubmission />} />
            <Route path="messages" element={<SentMessages />} />
          </Route>

          <Route element={<RequireRole roles={['admin', 'editor']} />}>
            <Route path="admin" element={<AdminLayout />}>
              <Route index element={<AdminOverview />} />
              <Route path="announcements" element={<AdminAnnouncements />} />
              <Route path="materials" element={<AdminMaterials />} />
              <Route path="events" element={<AdminEvents />} />
              <Route path="inbox" element={<AdminInbox />} />
              <Route path="guide" element={<AdminGuide />} />
              <Route element={<RequireRole roles={['admin']} />}>
                <Route path="specialties" element={<AdminSpecialties />} />
                <Route path="timetable" element={<AdminTimetable />} />
                <Route path="colloquium" element={<AdminColloquium />} />
                <Route path="exams" element={<AdminExams />} />
                <Route path="quizzes" element={<AdminQuizzes />} />
                <Route path="team" element={<AdminTeam />} />
                <Route path="faq" element={<AdminFaq />} />
                <Route path="footer" element={<AdminFooter />} />
                <Route path="site" element={<AdminSite />} />
                <Route path="appearance" element={<AdminAppearance />} />
                <Route path="activity" element={<AdminActivity />} />
                <Route path="pages" element={<AdminPages />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="roster" element={<AdminRoster />} />
                <Route path="messages" element={<AdminMessages />} />
                <Route path="forms" element={<AdminForms />} />
                <Route path="forms/new" element={<AdminFormEditor />} />
                <Route path="forms/:id" element={<AdminFormEditor />} />
                <Route path="forms/:id/responses" element={<AdminFormResponses />} />
              </Route>
            </Route>
          </Route>
        </Route>

        <Route element={<PublicLayout />}><Route path="*" element={<NotFound />} /></Route>
      </Routes>
    </Suspense>
  );
}
