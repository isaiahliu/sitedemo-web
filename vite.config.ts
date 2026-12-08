import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Cloudflare Pages 只需要静态产物：构建输出 dist/，public/ 里的 _redirects / _headers 会原样带过去。
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: false,
    // 把不常变动的依赖拆成独立 chunk：业务代码发版时用户仍能命中 vendor 缓存
    // Vite 8 / rolldown 已把 advancedChunks 改名为 codeSplitting
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'supabase', test: /node_modules[\\/]@supabase/ },
            { name: 'query', test: /node_modules[\\/]@tanstack/ },
            { name: 'vendor', test: /node_modules[\\/]/ },
          ],
        },
      },
    },
  },
})
