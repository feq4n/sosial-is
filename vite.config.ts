import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Production build-də Supabase dəyişənləri yoxdursa build dayanır: əks halda canlı sayt səssizcə
 * saxta "Nümunə" məzmunla açılardı. Bilərəkdən nümunə build üçün: ALLOW_SAMPLE_BUILD=true.
 */
function requireSupabaseEnv(command: string, mode: string) {
  return {
    name: 'require-supabase-env',
    buildStart() {
      if (command !== 'build' || mode !== 'production' || process.env.ALLOW_SAMPLE_BUILD === 'true') return;
      const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env };
      const url = env.VITE_SUPABASE_URL;
      const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY;
      if (!url || !key) {
        throw new Error('VITE_SUPABASE_URL və VITE_SUPABASE_PUBLISHABLE_KEY təyin edilməyib: sayt nümunə məzmunla yığılardı. Vercel → Environment Variables bölməsində təyin edin (və ya ALLOW_SAMPLE_BUILD=true).');
      }
    },
  };
}

export default defineConfig(({ command, mode }) => ({
  plugins: [react(), tailwindcss(), requireSupabaseEnv(command, mode)],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      output: {
        manualChunks: {
          supabase: ['@supabase/supabase-js'],
          motion: ['motion/react'],
          react: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    globals: true,
    include: ['tests/**/*.test.{ts,tsx}'],
    css: false,
    // /schedule 29 qrupun cədvəlini render edir; yavaş maşınlarda 5 san. kifayət etmir.
    testTimeout: 20000,
  },
}));
