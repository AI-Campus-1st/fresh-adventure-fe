import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// The browser calls the API at the relative path /v1 (ARCHITECTURE §3.4, main #88).
// During development the Vite dev server forwards /v1 to the backend; in Compose, Nginx does the same.
// API_PROXY_TARGET has no VITE_ prefix, so it stays on the dev server and is not exposed to the browser.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.API_PROXY_TARGET || 'http://localhost:8000';

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/v1': { target, changeOrigin: true },
      },
    },
  };
});
