import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'LIFEQUEST_')
  const target = env.LIFEQUEST_API_ORIGIN || 'http://127.0.0.1:8000'
  const api = { target, rewrite: (path: string) => path.replace(/^\/api/, '') }
  const proxy = {
    '/auth': target,
    '/api/quests': api,
    '/api/progress': api,
    '/api/preferences': api,
    '/api/planner': api,
    '/api/questline-templates': api,
    '/api/journal': api,
    '/api/achievements': api,
    '/api/questlines': api,
    '/api/ai': api,
  }

  return {
    define: { __LIVE_DRAFTS__: JSON.stringify(env.LIFEQUEST_LIVE_DRAFTS === 'true') },
    plugins: [react(), tailwindcss()],
    server: { proxy },
    preview: { proxy },
  }
})
