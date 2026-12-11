import { useEffect, useRef, useState } from 'react'
import { ArrowUp, BookOpen, CalendarDays, ChevronRight, CornerDownLeft, Lightbulb, MessageCircle, MoveHorizontal, Plus, RotateCcw, Square, Volume2, Waves } from 'lucide-react'
import { inputLimit } from '../hooks/useConversation'

const lumaTopics = [
  { icon: CalendarDays, label: '安排今天的小目标', prompt: '帮我安排一个今天就能完成的小目标。' },
  { icon: Lightbulb, label: '一起想个新点子', prompt: '一起想个新点子吧，可以从日常生活开始。' },
  { icon: BookOpen, label: '讲个轻松的故事', prompt: '给我讲一个轻松、有点奇遇的小故事。' },
]
const whaleTopics = [
  { icon: MoveHorizontal, label: '请鲸鱼娘摇摇头', prompt: '鲸鱼娘，请摇摇头。' },
  { icon: Waves, label: '聊聊你的鲸鱼尾巴', prompt: '你的鲸鱼尾巴能做什么？' },
  { icon: BookOpen, label: '听一个海底小故事', prompt: '给我讲一个海底的小故事吧。' },
]
const clock = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })

export function Wave({ className = '' }) {
  return <span className={`wave ${className}`} aria-hidden="true"><i /><i /><i /><i /><i /></span>
}

function Welcome({ characterName, onSend }) {
  const topics = characterName === '鲸鱼娘' ? whaleTopics : lumaTopics
  return (
    <div className="welcome">
      <div className="welcome-avatar"><Wave /></div>
      <h3>嗨，我是{characterName === 'Luma' ? ' Luma' : characterName}<span className="welcome-period">.</span></h3>
      <p>今天想聊些什么？</p>
      <div className="topics">
        {topics.map(({ icon: Icon, label, prompt }) => (
          <button className="topic" key={label} onClick={() => onSend(prompt)}>
            <Icon size={17} aria-hidden="true" /><span>{label}</span><ChevronRight size={15} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  )
}

function Turn({ characterName, turn, last, pendingId, voice, retry }) {
  const reading = voice.active?.id === turn.id
  const pending = pendingId === turn.id
  return (
    <article className="turn">
      <div className="user-message">
        <div className="message-byline">你 <time>{clock.format(turn.sentAt)}</time></div>
        <p className="bubble">{turn.prompt}</p>
      </div>
      {turn.answer && (
        <div className="assistant-message">
          <div className="message-byline"><Wave className="byline-wave" /> {characterName} <time>{clock.format(turn.receivedAt)}</time></div>
          <p className="bubble" aria-busy={pending}>{turn.answer}</p>
          {voice.supported && (!pending || reading) && (
            <button className="text-action" onClick={() => voice.play(turn.id, turn.answer)}>
              {reading ? <Square size={13} /> : <Volume2 size={14} />}{reading ? '停止' : '朗读'}
            </button>
          )}
        </div>
      )}
      {pending && <p className="thinking-line" role="status"><Wave /> {characterName} {turn.answer ? '正在回复…' : '正在思考…'}</p>}
      {turn.error && (
        <div className="error-note" role="status">
          <span>{turn.error}</span>
          {last && <button className="text-action" onClick={() => retry(turn.prompt, turn.id)}><RotateCcw size={13} />重试</button>}
        </div>
      )}
    </article>
  )
}

export default function ChatPanel({ characterName = 'Luma', chat, voice }) {
  const [draft, setDraft] = useState('')
  const list = useRef(null)
  const field = useRef(null)
  const { turns, pendingId, send } = chat
  const recipient = characterName === 'Luma' ? ' Luma ' : characterName

  useEffect(() => {
    if (turns.length && list.current) list.current.scrollTop = list.current.scrollHeight
  }, [turns])

  function submit(event) {
    event.preventDefault()
    if (!draft.trim() || pendingId !== null) return
    void send(draft)
    setDraft('')
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
      event.preventDefault()
      event.currentTarget.form.requestSubmit()
    }
  }

  function reset() {
    chat.reset()
    voice.stop()
    setDraft('')
    field.current?.focus({ preventScroll: true })
  }

  return (
    <section className="chat card" aria-labelledby="chat-title">
      <div className="chat-heading">
        <h2 id="chat-title"><MessageCircle size={20} strokeWidth={1.8} />对话</h2>
        <button className="new-chat" disabled={!turns.length && !draft} onClick={reset}><Plus size={15} />新对话</button>
      </div>
      <div className="chat-history" ref={list} aria-label="当前对话">
        {turns.length === 0 ? <Welcome characterName={characterName} onSend={send} /> : (
          <div className="transcript" role="log" aria-live="polite" aria-relevant="additions text">
            {turns.map((turn, index) => <Turn key={turn.id} characterName={characterName} turn={turn} last={index === turns.length - 1} pendingId={pendingId} voice={voice} retry={send} />)}
          </div>
        )}
      </div>
      <form className="composer" onSubmit={submit}>
        <div className="input-wrap">
          <textarea ref={field} aria-label={`给${recipient}的消息`} placeholder={`给${recipient}写条消息…`} rows={2} maxLength={inputLimit} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={handleKeyDown} />
          {pendingId !== null ? (
            <button type="button" className="send-btn" aria-label="取消回复" title="取消回复" onClick={chat.cancel}><Square size={15} fill="currentColor" /></button>
          ) : (
            <button type="submit" className="send-btn" aria-label="发送消息" title="发送消息" disabled={!draft.trim()}><ArrowUp size={21} strokeWidth={2.2} /></button>
          )}
        </div>
        <div className="input-hint"><span><CornerDownLeft size={12} />发送 <i>·</i> Shift + Enter 换行</span>{draft.length >= inputLimit - 200 && <span>{draft.length} / {inputLimit}</span>}</div>
      </form>
    </section>
  )
}
