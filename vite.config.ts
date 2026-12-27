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

function offlineFiles() {
  const wanted = /src\/pages\/(public\/(Quiz|GuestExams)|dashboard\/(Quizzes|Exams))\.tsx$/;
  return {
    name: 'offline-files',
    apply: 'build' as const,
    generateBundle(this: { emitFile: (file: { type: 'asset'; fileName: string; source: string }) => void }, _: unknown, bundle: Record<string, unknown>) {
      type Chunk = { type: string; fileName: string; isEntry: boolean; moduleIds: string[]; imports: string[]; viteMetadata?: { importedCss: Set<string> } };
      const chunks = bundle as Record<string, Chunk>;
      const files = new Set<string>();
      const add = (name: string) => {
        const chunk = chunks[name];
        if (!chunk || files.has(`/${name}`)) return;
        files.add(`/${name}`);
        chunk.viteMetadata?.importedCss.forEach((css) => files.add(`/${css}`));
        chunk.imports?.forEach(add);
      };
      for (const c of Object.values(chunks)) if (c.type === 'chunk' && (c.isEntry || c.moduleIds.some((id) => wanted.test(id)))) add(c.fileName);
      this.emitFile({ type: 'asset', fileName: 'offline-files.json', source: JSON.stringify([...files]) });
    },
  };
}

export default defineConfig(({ command, mode }) => ({
  plugins: [react(), tailwindcss(), requireSupabaseEnv(command, mode), offlineFiles()],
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
