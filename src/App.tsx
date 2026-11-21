import { lazy, Suspense } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/components/Toast';
import AppRoutes from '@/routes/AppRoutes';
import { useTimetable } from '@/services/timetable';
import { InstallPrompt } from '@/components/InstallPrompt';

// Sosial İş AI çatı ayrıca (lazy) yüklənir: ilk səhifə yükünə təsir etmir
const ChatWidget = lazy(() => import('@/components/chat/ChatWidget'));

export default function App() {
  // Dərc olunmuş cədvəli yükləyir; dəyişəndə bütün ağac yenidən çəkilir (data/timetable.ts canlı bağlamalarla işləyir).
  useTimetable();
  return (
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <AppRoutes />
              <InstallPrompt />
              <Suspense fallback={null}><ChatWidget /></Suspense>
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </MotionConfig>
    </BrowserRouter>
  );
}
