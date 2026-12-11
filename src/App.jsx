import { lazy, Suspense, useEffect, useState } from 'react'
import { ArrowUpRight, Box, Headphones, Info, LockKeyhole, MoveHorizontal, PawPrint, Play, Square } from 'lucide-react'
import ChatPanel, { Wave } from './components/ChatPanel'
import AvatarActions from './components/AvatarActions'
import { matchAvatarAction } from './avatar/actions'
import { useConversation } from './hooks/useConversation'
import { useAvatarActions } from './hooks/useAvatarActions'
import { useReplyVoice } from './hooks/useReplyVoice'
import lipSample from './assets/luma-lip-sync.json'
import lipSampleUrl from './assets/luma-lip-sync.wav?url'

const AvatarScene = lazy(() => import('./components/AvatarScene'))
const introduction = '你好，我是 Luma。很高兴见到你，今天想聊些什么？'
const lipSampleClip = { audio: lipSampleUrl, phonemes: lipSample.phonemes, engine: 'piper' }
const syncLabels = { phoneme: '音素同步', word: '词级对齐', audio: '节奏同步' }

function useService() {
  const [service, setService] = useState(null)
  useEffect(() => {
    const controller = new AbortController()
    async function check() {
      try {
        const response = await fetch('/api/health', { signal: controller.signal })
        if (!response.ok) throw new Error()
        const data = await response.json()
        if (!controller.signal.aborted) setService(data)
      } catch {
        if (!controller.signal.aborted) setService({ ok: false })
      }
    }
    void check()
    return () => controller.abort()
  }, [])
  return service
}

function modelLabel(service) {
  if (!service) return '读取模型配置中'
  if (!service.ok) return '服务未连接'
  if (!service.configured) return '模型待配置'
  if (service.model === 'deepseek-v4.1-flash-baidu') return 'DeepSeek V4.1 Flash'
  return service.model
}

function AvatarPanel({ thinking, voice, voiceProvider, actions }) {
  const { active, supported } = voice
  const gesture = actions.playback?.action
  const speaking = Boolean(active?.playing)
  let state = gesture?.label ?? '等待消息'
  if (thinking) state = '正在思考'
  if (active) state = speaking ? '正在说话' : '正在准备语音'
  const selectedEngine = active?.engine ?? voiceProvider
  const engine = selectedEngine === 'edge' ? 'Edge TTS · 云夏' : selectedEngine === 'piper' ? 'Piper · 中文' : '浏览器语音'
  const testing = active?.id === 'sample'
  const testingLips = active?.id === 'lip-sample'
  const canPreviewLips = actions.ready && typeof Audio !== 'undefined'
  const syncStatus = speaking && active.sync ? ` · ${syncLabels[active.sync]}` : ''

  return (
    <section className="avatar-panel card" aria-label="数字人 Luma">
      <div className="portrait">
        <Suspense fallback={<div className="portrait-loading" role="status">正在载入数字人…</div>}>
          <AvatarScene talking={speaking} thinking={thinking && !speaking} playback={actions.playback}
            closeUp={testingLips} facePlayback={voice.facePlayback} ready={actions.ready} onReady={actions.setReady} />
        </Suspense>
        <span className="view-label"><Box size={13} />{testingLips ? '面部近景' : '3D 视窗'}</span>
        <span className="rotate-hint"><MoveHorizontal size={14} />拖动旋转</span>
      </div>
      <div className="identity">
        <div className="identity-title"><h2>Luma</h2><span className={`presence ${active || thinking || gesture ? 'busy' : ''}`} role="status"><i />{state}</span></div>
        {(supported || canPreviewLips) && (
          <div className="identity-samples">
            {supported && <button type="button" className="sample" onClick={() => voice.play('sample', introduction)}>{testing ? <Square size={12} /> : <Play size={13} fill="currentColor" />}{testing ? '停止试听' : '试听声音'}</button>}
            {canPreviewLips && (
              <button type="button" className="sample" title={lipSample.text} onClick={() => voice.play('lip-sample', lipSample.text, lipSampleClip)}>
                {testingLips ? '停止口型试听' : '口型试听'}
              </button>
            )}
          </div>
        )}
      </div>
      {actions.ready && <AvatarActions activeId={gesture?.id} onAction={actions.play} />}
      <div className="voice-panel">
        <div className="voice-icon"><Headphones size={20} strokeWidth={1.7} /></div>
        <div className="voice-label"><strong id="auto-label">自动朗读回复</strong><small>{supported || speaking ? engine + syncStatus : '当前浏览器无法朗读'}</small></div>
        <button className="switch" role="switch" aria-labelledby="auto-label" aria-checked={voice.automatic && supported} onClick={voice.toggleAuto} disabled={!supported}><span /></button>
      </div>
      {voice.error && <p className="voice-error" role="status"><Info size={14} />{voice.error}</p>}
    </section>
  )
}

export default function App() {
  const service = useService()
  const voiceProvider = service?.tts === 'edge' || service?.tts === 'piper' ? service.tts : 'browser'
  const voice = useReplyVoice(voiceProvider)
  const actions = useAvatarActions()
  const chat = useConversation({
    onSend(prompt) {
      voice.stop()
      actions.play(matchAvatarAction(prompt))
    },
    onReplyStart: voice.beginReply,
    onReplyChunk: voice.appendReply,
    onReplyEnd: voice.finishReply,
    onReplyCancel: voice.cancelReply,
  })

  return (
    <div className="studio">
      <header className="masthead">
        <div className="masthead-inner">
          <div className="brand"><Wave className="brand-mark" /><span>Luma <b>Studio</b></span></div>
          <span className={`model-status ${service?.configured ? 'configured' : ''}`}><i />{modelLabel(service)}</span>
        </div>
      </header>
      <main className="workspace">
        <div className="page-heading">
          <div>
            <h1>数字人对话<span className="heading-dot" aria-hidden="true" /></h1>
            <p>输入文字，听 Luma 用声音回答。</p>
          </div>
          <a className="pet-page-link" href="/dsh-pet/" target="_blank" rel="noopener" aria-label="在新标签页打开 DSH 桌宠">
            <PawPrint size={15} />DSH 桌宠<ArrowUpRight size={14} />
          </a>
        </div>
        <div className="panels">
          <AvatarPanel actions={actions} voice={voice} thinking={chat.pendingId !== null} voiceProvider={voiceProvider} />
          <ChatPanel chat={chat} voice={voice} />
        </div>
        <footer className="page-foot"><LockKeyhole size={13} />对话保留在当前页面，刷新后清空。</footer>
      </main>
    </div>
  )
}
