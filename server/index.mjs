import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { createChatApiHandler, requestPath } from './chat-api.js'
import { loadServerEnv } from './env.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = resolve(root, 'dist')
const env = loadServerEnv(root)
const apiHandler = createChatApiHandler(env)
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
}

function plain(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(message)
}

async function servePage(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return plain(res, 405, '不支持该请求方法。')
  }
  const pathname = requestPath(req.url)
  if (pathname.split('/').some((item) => item.startsWith('.'))) return plain(res, 404, '资源不存在。')
  try {
    const file = await realpath(join(dist, pathname === '/' ? 'index.html' : pathname))
    if (!file.startsWith(dist + sep)) return plain(res, 404, '资源不存在。')
    const info = await stat(file)
    if (!info.isFile()) return plain(res, 404, '资源不存在。')
    res.writeHead(200, {
      'Content-Type': mimeTypes[extname(file)] || 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    })
    if (req.method === 'HEAD') return res.end()
    await pipeline(createReadStream(file), res)
  } catch (error) {
    if (res.destroyed || res.headersSent) return
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      if (pathname === '/') return plain(res, 503, '请先运行 npm run build 生成页面。')
      return plain(res, 404, '资源不存在。')
    }
    plain(res, 500, '页面暂时无法读取。')
  }
}

const host = env.HOST || '127.0.0.1'
const port = Number(env.PORT || 4173)
const server = createServer((req, res) => apiHandler(req, res, () => servePage(req, res)))
server.listen(port, host, () => {
  console.log(`Luma 已启动 http://${host.includes(':') ? `[${host}]` : host}:${server.address().port}`)
})
