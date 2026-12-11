import { once } from 'node:events'
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts'
import { readSse } from '../src/lib/sse.js'
import { pronounceEdgeWords, readEdgeBoundaries } from './edge-pronunciation.js'

const DEFAULT_PROMPT = '你是 Luma，一个友好、善于倾听的数字人伙伴。默认用自然的中文交流，先用一个简短完整的句子回应重点，再用一到三个短段落展开，适合直接朗读。'
const WHALE_PROMPT = '你是鲸鱼娘，朋友们也叫你「蓝色大肥鱼」。你是一位有鲸鱼尾巴的海洋女仆，喜欢听人聊天、分享海里的小故事。用亲切自然的中文回答，先用一个简短完整的句子回应重点，再按需展开。朋友请你挥手、点头、摇头、欢呼或眨眼时，动作会在画面中呈现。回复会直接朗读，写下你想对朋友说的话即可。'
const MAX_BODY_BYTES = 1024 * 1024
const MAX_TEXT_CHARS = 8000
const MAX_CHAT_BYTES = 512 * 1024
const MAX_AUDIO_BYTES = 48 * 1024 * 1024
const MAX_ALIGNED_BYTES = 16 * 1024 * 1024
const EDGE_VOICES = { luma: 'zh-CN-YunxiaNeural', whale: 'zh-CN-XiaoyiNeural' }
const EDGE_OUTPUT_FORMAT = OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

class ApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

function httpUrl(value) {
  if (!value || !URL.canParse(value)) return null
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash) return null
  return url
}

function getConfig(env) {
  const extraHeaders = JSON.parse(env.OPENAI_EXTRA_HEADERS?.trim() || '{}')
  if (!extraHeaders || Array.isArray(extraHeaders) || typeof extraHeaders !== 'object' ||
      Object.values(extraHeaders).some(value => typeof value !== 'string')) {
    throw new Error('OPENAI_EXTRA_HEADERS 需要填写值为字符串的 JSON 对象。')
  }
  const base = httpUrl(env.OPENAI_BASE_URL?.trim())
  const timeout = Number(env.OPENAI_TIMEOUT_MS)
  const ttsProvider = env.TTS_PROVIDER?.trim().toLowerCase() || 'edge'
  if (!['edge', 'piper'].includes(ttsProvider)) throw new Error('TTS_PROVIDER 仅支持 edge 或 piper。')
  return {
    chatUrl: base && !base.search ? `${base.href.replace(/\/+$/, '')}/chat/completions` : null,
    apiKey: env.OPENAI_API_KEY?.trim(),
    model: env.OPENAI_MODEL?.trim(),
    systemPrompt: env.OPENAI_SYSTEM_PROMPT?.trim() || DEFAULT_PROMPT,
    extraHeaders,
    timeoutMs: Number.isInteger(timeout) && timeout > 0 ? Math.min(timeout, 180_000) : 60_000,
    ttsProvider,
    piperUrl: httpUrl(env.PIPER_URL?.trim()),
  }
}

function json(res, status, value) {
  const body = Buffer.from(JSON.stringify(value))
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': body.length,
  })
  res.end(body)
}

export function requestPath(rawUrl) {
  try {
    if (!rawUrl?.startsWith('/') || rawUrl.startsWith('//')) throw new Error()
    const pathname = decodeURIComponent(rawUrl.split('?', 1)[0])
    if (/[\\\x00-\x1f\x7f]/.test(pathname) || pathname.split('/').includes('..')) throw new Error()
    return pathname
  } catch {
    throw new ApiError(400, 'invalid_url', '请求地址无效。')
  }
}

function sameOrigin(req, bindHost) {
  const host = req.headers.host && httpUrl(`http://${req.headers.host}`)
  if (!host || (LOOPBACK_HOSTS.has(bindHost) && !LOOPBACK_HOSTS.has(host.hostname))) return false
  const site = req.headers['sec-fetch-site']
  if (site && site !== 'same-origin' && site !== 'none') return false
  const origin = req.headers.origin
  if (origin === undefined) return true
  const url = httpUrl(origin)
  if (!url || url.origin !== origin) return false
  // Browsers keep Sec-Fetch-Site when a same-origin HTTPS request travels through a reverse proxy.
  const scheme = site === 'same-origin' ? url.protocol : req.socket.encrypted ? 'https:' : 'http:'
  const target = httpUrl(`${scheme}//${req.headers.host}`)
  return url.origin === target?.origin
}

async function readJsonBody(req) {
  if (req.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    throw new ApiError(415, 'content_type', '请使用 application/json 提交请求。')
  }
  const tooLarge = () => new ApiError(413, 'body_too_large', '请求内容过大，请缩短消息后重试。')
  if (Number(req.headers['content-length']) > MAX_BODY_BYTES) throw tooLarge()
  let size = 0
  const chunks = []
  // Keep the socket available to deliver a 413 even for an oversized chunked body.
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw tooLarge()
    chunks.push(chunk)
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks, size).toString('utf8'))
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error()
    return body
  } catch {
    throw new ApiError(400, 'invalid_json', '请求体必须是有效的 JSON 对象。')
  }
}

function validatedText(value, limit) {
  if (typeof value !== 'string' || !value.trim()) throw new ApiError(400, 'empty_text', '请输入消息内容。')
  if (value.length > limit) throw new ApiError(400, 'text_too_long', `消息长度不能超过 ${limit} 个字符。`)
  return value.trim()
}

function chatMessages(items, prompt) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 40) {
    throw new ApiError(400, 'invalid_history', '对话记录应包含 1 至 40 条消息。')
  }
  const history = items.map((item) => {
    if (item?.role !== 'user' && item?.role !== 'assistant') {
      throw new ApiError(400, 'invalid_role', '对话记录仅支持 user 和 assistant 角色。')
    }
    return { role: item.role, content: validatedText(item.content, item.role === 'user' ? 2000 : MAX_TEXT_CHARS) }
  })
  if (history.at(-1).role !== 'user') throw new ApiError(400, 'invalid_history', '最后一条消息应来自用户。')
  return [{ role: 'system', content: prompt }, ...history]
}

async function collectBody(response, maxBytes, provider) {
  let size = 0
  const chunks = []
  if (response.body) {
    for await (const chunk of response.body) {
      size += chunk.byteLength
      if (size > maxBytes) throw new ApiError(502, 'response_too_large', `${provider} 返回的内容过大。`)
      chunks.push(chunk)
    }
  }
  return Buffer.concat(chunks, size)
}

async function forwardJson({ url, provider, body, headers, signal, timeoutMs, maxBytes }, consume = collectBody) {
  const deadline = AbortSignal.timeout(timeoutMs)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      redirect: 'error',
      signal: AbortSignal.any([signal, deadline]),
      body: JSON.stringify(body),
    })
    if (!response.ok || Number(response.headers.get('content-length')) > maxBytes) {
      await response.body?.cancel()
      if (response.status === 429) throw new ApiError(429, 'rate_limited', `${provider} 请求过于频繁，请稍后再试。`)
      if ([401, 403].includes(response.status)) throw new ApiError(502, 'upstream_auth', `${provider} 拒绝了访问，请检查服务端的接入配置。`)
      if (!response.ok) throw new ApiError(502, 'upstream_error', `${provider} 暂时无法完成请求（HTTP ${response.status}）。`)
      throw new ApiError(502, 'response_too_large', `${provider} 返回的内容过大。`)
    }
    return await consume(response, maxBytes, provider)
  } catch (error) {
    if (error instanceof ApiError || signal.aborted) throw error
    if (deadline.aborted) throw new ApiError(504, 'timeout', `${provider} 响应超时，请稍后重试。`)
    throw new ApiError(502, 'upstream_unavailable', `无法连接 ${provider}，请检查服务地址与网络。`)
  }
}

function invalidReply() {
  return new ApiError(502, 'invalid_reply', '模型服务未返回有效的文字回复，请重新发送。')
}

function parseChatEvent(data) {
  try {
    return JSON.parse(data)
  } catch {
    throw invalidReply()
  }
}

function choiceText(value) {
  if (typeof value === 'string') return value
  if (!Array.isArray(value)) return ''
  return value.map(part => {
    const text = typeof part === 'string' ? part : part?.text
    return typeof text === 'string' ? text : ''
  }).join('')
}

function readChatText(raw) {
  const reply = parseChatEvent(raw.toString('utf8'))
  const content = choiceText(reply?.choices?.[0]?.message?.content).trim()
  if (!content) throw invalidReply()
  return content
}

function sseEvent(data, event = '') {
  return `${event ? `event: ${event}\n` : ''}data: ${JSON.stringify(data)}\n\n`
}

async function relayChatEvents(response, res, signal, maxBytes) {
  let bytes = 0
  let content = ''
  let finished = false
  const events = readSse(response.body, size => {
    bytes += size
    if (bytes > maxBytes) throw new ApiError(502, 'response_too_large', '模型服务返回的内容过大。')
  })
  for await (const { data, event } of events) {
    if (data.trim() === '[DONE]') {
      finished = true
      break
    }
    const reply = parseChatEvent(data)
    if (event === 'error' || reply?.error) throw new ApiError(502, 'upstream_error', '模型服务暂时无法完成请求，请稍后重试。')
    const choice = reply?.choices?.[0]
    const delta = choiceText(choice?.delta?.content ?? choice?.message?.content)
    if (delta) {
      content += delta
      if (content.length > MAX_TEXT_CHARS) throw new ApiError(502, 'response_too_large', '模型服务返回的文字过大。')
      signal.throwIfAborted()
      if (!res.write(sseEvent({ delta }))) await once(res, 'drain', { signal })
    }
    if (choice?.finish_reason) finished = true
  }
  if (!content.trim()) throw invalidReply()
  if (!finished) throw new ApiError(502, 'incomplete_reply', '模型连接已中断，请重试。')
}

async function chatReply(body, characterId, config, signal, res) {
  const prompt = characterId === 'whale' ? WHALE_PROMPT : config.systemPrompt
  const messages = chatMessages(body.messages, prompt)
  if (!config.chatUrl || !config.apiKey || !config.model) {
    throw new ApiError(503, 'missing_config', '请在服务端配置有效的 OPENAI_BASE_URL、OPENAI_API_KEY 和 OPENAI_MODEL，然后重启服务。')
  }
  const stream = body.stream === true
  const request = {
    url: config.chatUrl,
    provider: '模型服务',
    signal,
    timeoutMs: config.timeoutMs,
    maxBytes: MAX_CHAT_BYTES,
    headers: { ...config.extraHeaders, Authorization: `Bearer ${config.apiKey}` },
    body: { model: config.model, stream, max_tokens: 1536, messages },
  }
  if (!stream) {
    const raw = await forwardJson(request)
    return json(res, 200, { content: readChatText(raw) })
  }

  await forwardJson(request, async (response, maxBytes, provider) => {
    signal.throwIfAborted()
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
    })
    res.flushHeaders()
    if (response.headers.get('content-type')?.toLowerCase().startsWith('text/event-stream')) {
      await relayChatEvents(response, res, signal, maxBytes)
    } else {
      const delta = readChatText(await collectBody(response, maxBytes, provider))
      if (delta.length > MAX_TEXT_CHARS) throw new ApiError(502, 'response_too_large', '模型服务返回的文字过大。')
      signal.throwIfAborted()
      res.write(sseEvent({ delta }))
    }
  })
  if (!signal.aborted) res.end(sseEvent({ done: true }))
}

async function synthesizeEdge(text, voice, signal, preciseFace) {
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 10_000, synthesisTimeoutMs: 120_000 })
  let audioStream
  const chunks = []
  const boundaries = []
  let size = 0
  const close = () => {
    audioStream?.destroy()
    tts.close()
  }
  signal.addEventListener('abort', close, { once: true })
  try {
    signal.throwIfAborted()
    await tts.setMetadata(voice, EDGE_OUTPUT_FORMAT, { wordBoundaryEnabled: preciseFace })
    signal.throwIfAborted()
    // msedge-tts embeds this string directly in SSML. Chat replies can contain literal markup.
    const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    const streams = tts.toStream(escaped)
    audioStream = streams.audioStream
    // msedge-tts closes the metadata stream with the audio, without emitting end on it.
    streams.metadataStream?.on('data', chunk => boundaries.push(...readEdgeBoundaries(chunk)))
    for await (const chunk of audioStream) {
      signal.throwIfAborted()
      size += chunk.length
      if (size > MAX_AUDIO_BYTES) throw new ApiError(502, 'response_too_large', 'Edge TTS 返回的音频过大。')
      chunks.push(Buffer.from(chunk))
    }
    if (!size) throw new Error('Edge TTS 未返回音频。')
    const words = boundaries.length ? pronounceEdgeWords(text, boundaries) : []
    return { audio: Buffer.concat(chunks, size), contentType: 'audio/mpeg', words }
  } catch (error) {
    if (error instanceof ApiError || signal.aborted) throw error
    throw new ApiError(502, 'tts_unavailable', 'Edge TTS 暂时无法合成语音，请稍后重试。')
  } finally {
    signal.removeEventListener('abort', close)
    if (!signal.aborted) close()
  }
}

async function synthesizeAligned(text, config, signal) {
  const url = new URL(config.piperUrl ?? 'http://127.0.0.1:5000')
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/aligned`
  try {
    const raw = await forwardJson({
      url, provider: 'Piper', body: { text }, signal, timeoutMs: 8000, maxBytes: MAX_ALIGNED_BYTES,
    })
    const { wav, phonemes } = JSON.parse(raw.toString('utf8'))
    // Base64 for a RIFF WAV starts with UklGR. Keep malformed responses on the audio fallback path.
    if (typeof wav === 'string' && wav.length > 60 && wav.startsWith('UklGR') && Array.isArray(phonemes) && phonemes.length) {
      return { wav, phonemes }
    }
  } catch {
    signal.throwIfAborted()
  }
  return null
}

async function synthesizePiper(text, config, signal) {
  if (!config.piperUrl) throw new ApiError(503, 'voice_unconfigured', '请在服务端配置有效的 PIPER_URL 并启动 Piper，或使用浏览器朗读。')
  const audio = await forwardJson({
    url: config.piperUrl, provider: 'Piper', body: { text }, signal, timeoutMs: 120_000, maxBytes: MAX_AUDIO_BYTES,
  })
  // Piper's Flask server can return a WAV with a generic HTTP content type.
  if (audio.length < 44 || audio.toString('ascii', 0, 4) !== 'RIFF' || audio.toString('ascii', 8, 12) !== 'WAVE') {
    throw new ApiError(502, 'invalid_audio', 'Piper 未返回有效的 WAV 音频，请检查语音模型。')
  }
  return { audio, contentType: 'audio/wav' }
}

export function createChatApiHandler(env = {}) {
  const config = getConfig(env)
  const bindHost = env.HOST?.trim() || '127.0.0.1'
  return async function apiHandler(req, res, next) {
    const connection = new AbortController()
    const disconnected = () => connection.abort()
    try {
      const path = requestPath(req.url)
      if (!path.startsWith('/api/') && path !== '/api') {
        if (typeof next === 'function') return next()
        throw new ApiError(404, 'not_found', '接口不存在。')
      }
      if (!sameOrigin(req, bindHost)) throw new ApiError(403, 'origin_forbidden', '仅允许当前页面访问此接口。')
      const isHealth = path === '/api/health'
      if (!isHealth && path !== '/api/chat' && path !== '/api/tts') throw new ApiError(404, 'not_found', '接口不存在。')
      if (req.method !== (isHealth ? 'GET' : 'POST')) {
        res.setHeader('Allow', isHealth ? 'GET' : 'POST')
        throw new ApiError(405, 'method_not_allowed', '此接口不支持该请求方法。')
      }
      if (isHealth) {
        return json(res, 200, { ok: true, provider: 'openai-compatible', model: config.model, configured: Boolean(config.chatUrl && config.apiKey && config.model), tts: config.ttsProvider })
      }
      res.once('close', disconnected)
      const body = await readJsonBody(req)
      const { characterId = 'luma' } = body
      if (characterId !== 'luma' && characterId !== 'whale') throw new ApiError(400, 'invalid_character', '请选择有效的对话角色。')
      if (path === '/api/chat') {
        await chatReply(body, characterId, config, connection.signal, res)
        return
      }
      const text = validatedText(body.text, MAX_TEXT_CHARS)
      const preciseFace = body.preciseFace === true
      const useEdge = characterId === 'whale' || config.ttsProvider === 'edge'
      if (!useEdge && preciseFace) {
        const clip = await synthesizeAligned(text, config, connection.signal)
        if (clip) return json(res, 200, clip)
      }
      const { audio, contentType, words } = useEdge
        ? await synthesizeEdge(text, EDGE_VOICES[characterId], connection.signal, preciseFace)
        : await synthesizePiper(text, config, connection.signal)
      if (words?.length) return json(res, 200, { mp3: audio.toString('base64'), words })
      res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': audio.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      res.end(audio)
    } catch (error) {
      if (res.destroyed || connection.signal.aborted) return
      req.resume()
      const failure = error instanceof ApiError ? error : new ApiError(500, 'internal_error', '服务暂时不可用，请稍后再试。')
      const payload = { error: { code: failure.code, message: failure.message } }
      if (res.headersSent) return res.end(sseEvent(payload, 'error'))
      json(res, failure.status, payload)
    } finally {
      res.off('close', disconnected)
    }
  }
}
