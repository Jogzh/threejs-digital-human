import { lazy, Suspense, useEffect, useState } from 'react'
import { ArrowUpRight, Box, Fish, Headphones, Info, LockKeyhole, MoveHorizontal, PawPrint, Play, Square } from 'lucide-react'
import ChatPanel, { Wave } from './components/ChatPanel'
import AvatarActions from './components/AvatarActions'
import { matchAvatarAction } from './avatar/actions'
import { characters } from './avatar/characters'
import { useConversation } from './hooks/useConversation'
import { useAvatarActions } from './hooks/useAvatarActions'
import { useReplyVoice } from './hooks/useReplyVoice'

const AvatarScene = lazy(() => import('./components/AvatarScene'))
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

function AvatarPanel({ character, thinking, voice, voiceProvider, actions }) {
  const { active, supported } = voice
  const { name, introduction, lipSample } = character
  const gesture = actions.playback?.action
  const speaking = Boolean(active?.playing)
  let state = gesture?.label ?? '等待消息'
  if (thinking) state = '正在思考'
  if (active) state = speaking ? '正在说话' : '正在准备语音'
  const selectedEngine = active?.engine ?? voiceProvider
  const engine = selectedEngine === 'edge' ? `Edge TTS · ${character.edgeVoice}` : selectedEngine === 'piper' ? 'Piper · 中文' : '浏览器语音'
  const testing = active?.id === 'sample'
  const testingLips = active?.id === 'lip-sample'
  const canPreviewLips = actions.ready && typeof Audio !== 'undefined'
  const syncStatus = speaking && active.sync ? ` · ${syncLabels[active.sync]}` : ''

  return (
    <section className="avatar-panel card" aria-label={`数字人 ${name}`}>
      <div className="portrait">
        <Suspense fallback={<div className="portrait-loading" role="status">正在载入数字人…</div>}>
          <AvatarScene character={character} talking={speaking} thinking={thinking && !speaking} playback={actions.playback}
            closeUp={testingLips} facePlayback={voice.facePlayback} ready={actions.ready} onReady={actions.setReady} />
        </Suspense>
        <span className="view-label"><Box size={13} />{testingLips ? '面部近景' : '3D 视窗'}</span>
        <span className="rotate-hint"><MoveHorizontal size={14} />拖动旋转</span>
      </div>
      <div className="identity">
        <div className="identity-title"><h2>{name}</h2><span className={`presence ${active || thinking || gesture ? 'busy' : ''}`} role="status"><i />{state}</span></div>
        {(supported || canPreviewLips) && (
          <div className="identity-samples">
            {supported && <button type="button" className="sample" onClick={() => voice.play('sample', introduction)}>{testing ? <Square size={12} /> : <Play size={13} fill="currentColor" />}{testing ? '停止试听' : '试听声音'}</button>}
            {canPreviewLips && (
              <button type="button" className="sample" title={lipSample.text} onClick={() => voice.play('lip-sample', lipSample.text, lipSample)}>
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

export default function App({ character }) {
  const service = useService()
  const configuredVoice = service?.tts === 'edge' || service?.tts === 'piper' ? service.tts : 'browser'
  const voiceProvider = character.id === 'whale' ? 'edge' : configuredVoice
  const voice = useReplyVoice(voiceProvider, character.id)
  const actions = useAvatarActions()
  const chat = useConversation({
    characterId: character.id,
    onSend(prompt) {
      voice.stop()
      actions.play(matchAvatarAction(prompt, character.id))
    },
    onReplyStart: voice.beginReply,
    onReplyChunk: voice.appendReply,
    onReplyEnd: voice.finishReply,
    onReplyCancel: voice.cancelReply,
  })

  return (
    <div className="studio" data-character={character.id}>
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
            <p>输入文字，听{character.id === 'luma' ? ` ${character.name} ` : character.name}用声音回答。</p>
          </div>
          <div className="studio-links">
            <nav className="character-picker" aria-label="选择对话角色">
              {Object.values(characters).map(option => (
                <a key={option.id} href={option.href} aria-current={option.id === character.id ? 'page' : undefined}
                  onClick={option.id === character.id ? event => event.preventDefault() : undefined}>
                  {option.id === 'whale' ? <Fish size={16} aria-hidden="true" /> : <Wave />}{option.name}
                </a>
              ))}
            </nav>
            <a className="pet-page-link" href="/dsh-pet/" target="_blank" rel="noopener" aria-label="在新标签页打开 DSH 桌宠">
              <PawPrint size={15} />DSH 桌宠<ArrowUpRight size={14} />
            </a>
          </div>
        </div>
        <div className="panels">
          <AvatarPanel character={character} actions={actions} voice={voice} thinking={chat.pendingId !== null} voiceProvider={voiceProvider} />
          <ChatPanel characterName={character.name} chat={chat} voice={voice} />
        </div>
        <footer className="page-foot">
          {character.id === 'whale' && <a className="character-credit" href="/dsh-pet-media/NOTICE.txt" target="_blank" rel="noopener">原型 上善无形 · 设计 ZipZipPipe · CC BY-NC-SA 4.0</a>}
          <span><LockKeyhole size={13} />对话保留在当前页面，刷新后清空。</span>
        </footer>
      </main>
    </div>
  )
}
