import { fileURLToPath } from 'node:url'
import { defineConfig, normalizePath } from 'vite'
import react from '@vitejs/plugin-react'
import { createChatApiHandler } from './server/chat-api.js'
import { loadServerEnv } from './server/env.js'

const root = fileURLToPath(new URL('.', import.meta.url))
const env = loadServerEnv(root)

function installMiddleware(server, host) {
  const bindHost = host === true ? '0.0.0.0' : host
  const api = createChatApiHandler({ ...env, HOST: bindHost })
  server.middlewares.use((req, res, next) => {
    req.url = req.url.replace(/^\/dsh-pet(?=\?|$)/, '/dsh-pet/')
    return api(req, res, next)
  })
}

export default defineConfig({
  build: { rollupOptions: { input: { luma: `${root}index.html`, pet: `${root}dsh-pet/index.html` } } },
  plugins: [react(), {
    name: 'luma-api',
    configureServer(server) { installMiddleware(server, server.config.server.host) },
    configurePreviewServer(server) { installMiddleware(server, server.config.preview.host) },
  }],
  server: {
    host: env.HOST || '127.0.0.1',
    fs: {
      // Keep Vite's default deny patterns alongside the application's private directories.
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.voice/**', `${normalizePath(root)}server/**`],
    },
  },
  preview: { host: env.HOST || '127.0.0.1', port: Number(env.PORT || 4173) },
})
