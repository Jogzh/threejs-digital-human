import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronDown, Crosshair, Dice5, Fish, Hand, LibraryBig, MessageCircle, Moon, Pause, Play, Sun, Waves } from 'lucide-react'
import PetMovie, { previewUrl } from './PetMovie'
import groups from './actions.json'

const idle = '待机呼吸休闲'
const drag = '被鼠标拖拽悬空反馈'
const [fallAsleep, asleep, wakeUp] = groups['睡觉']
const everyday = ['小动作', '玩耍', '吃什么', '时节'].flatMap(group => groups[group])
const actionCount = Object.values(groups).flat().length
const center = { x: 0, y: 0 }

function pick(pool, previous) {
  const choices = pool.filter(name => name !== previous)
  return choices[Math.floor(Math.random() * choices.length)]
}

function ActionLibrary({ current, onPlay }) {
  const [group, setGroup] = useState('玩耍')
  return (
    <aside className="pet-library" aria-labelledby="library-title">
      <div className="library-heading">
        <LibraryBig size={23} /><h2 id="library-title">动作库</h2><span>{actionCount} 个动作</span>
      </div>
      <div className="group-select">
        <label htmlFor="action-group">动作分类</label>
        <select id="action-group" value={group} onChange={event => setGroup(event.target.value)}>
          {Object.entries(groups).map(([label, names]) => <option key={label} value={label}>{label}（{names.length}）</option>)}
        </select>
        <ChevronDown size={15} aria-hidden="true" />
      </div>
      <div className="pet-action-list" key={group}>
        {groups[group].map(name => (
          <button type="button" key={name} aria-pressed={name === current} onClick={() => onPlay(name)}>
            <img src={previewUrl(name)} alt="" loading="lazy" draggable="false" />
            <span>{name}</span><Play size={13} aria-hidden="true" />
          </button>
        ))}
      </div>
    </aside>
  )
}

export default function PetPage() {
  const [clip, setClip] = useState({ name: idle, sequence: 0 })
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [failed, setFailed] = useState(false)
  const [position, setPosition] = useState(center)
  const stageRef = useRef(null)
  const gesture = useRef(null)
  const sleeping = clip.name === fallAsleep || clip.name === asleep
  const mediaFailed = useCallback(() => setFailed(true), [])
  const play = useCallback(name => {
    setFailed(false)
    setClip(previous => ({ name, sequence: previous.sequence + 1 }))
  }, [])

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    const update = event => setPaused(event.matches)
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  function finishClip() {
    if (clip.name === fallAsleep) play(asleep)
    else if (clip.name === idle) play(pick(everyday, idle))
    else play(idle)
  }

  function touchPet() {
    play(sleeping ? wakeUp : pick(groups['点击回应'], clip.name))
  }

  function startDrag(event) {
    if (event.button !== 0 || !event.isPrimary) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const stage = stageRef.current.getBoundingClientRect()
    const actor = event.currentTarget.getBoundingClientRect()
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, position,
      width: stage.width, height: stage.height, actorWidth: actor.width, actorHeight: actor.height, moved: false }
  }

  function movePet(event) {
    const start = gesture.current
    if (!start || event.pointerId !== start.id) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!start.moved) {
      if (Math.hypot(dx, dy) < 5) return
      start.moved = true
      play(drag)
    }
    // Store stage-relative offsets so the pet stays reachable after a resize or rotation.
    const limitX = Math.max(0, 0.5 - start.actorWidth / (2 * start.width))
    const limitY = Math.max(0, 0.5 - start.actorHeight / (2 * start.height))
    setPosition({ x: Math.max(-limitX, Math.min(limitX, start.position.x + dx / start.width)),
      y: Math.max(-limitY, Math.min(limitY, start.position.y + dy / start.height)) })
  }

  function releasePet(event) {
    const start = gesture.current
    if (!start || start.id !== event.pointerId) return
    gesture.current = null
    if (start.moved) play(idle)
    else if (event.type === 'pointerup') touchPet()
  }

  return (
    <>
      <header className="pet-topbar"><div className="pet-wrap">
        <div className="pet-brand"><span><Waves size={24} /></span>DSH Pet</div>
        <a href="/"><ArrowLeft size={15} /> Luma Studio</a>
      </div></header>
      <main className="pet-wrap pet-main">
        <div className="pet-heading">
          <div><h1>蓝色大肥鱼</h1><p>点一下和鲸鱼娘打招呼，拖动它换个位置。</p></div>
          <a className="pet-chat-link" href="/?character=whale"><MessageCircle size={17} aria-hidden="true" />和鲸鱼娘对话</a>
        </div>
        <div className="pet-layout">
          <section className="pet-room" aria-label="宠物互动区">
            <div className="pet-stage" ref={stageRef}>
              <div className="sea-floor" aria-hidden="true" /><div className="sea-ripple" aria-hidden="true" />
              <div className="stage-controls">
                <span className="now-playing"><i />{clip.name}</span>
                <button type="button" aria-label={paused ? '播放动画' : '暂停动画'} title={paused ? '播放动画' : '暂停动画'} onClick={() => setPaused(value => !value)}>
                  {paused ? <Play size={17} /> : <Pause size={17} />}
                </button>
              </div>
              <button type="button" className="pet-actor" aria-label={sleeping ? '叫醒大肥鱼' : '摸摸大肥鱼'}
                style={{ left: `${50 + position.x * 100}%`, top: `${50 + position.y * 100}%` }}
                onPointerDown={startDrag} onPointerMove={movePet} onPointerUp={releasePet}
                onPointerCancel={releasePet} onLostPointerCapture={releasePet}
                onClick={event => { if (event.detail === 0) touchPet() }}>
                <PetMovie sequence={clip.sequence} name={clip.name} loop={clip.name === asleep || (clip.name === drag && gesture.current?.moved)}
                  paused={paused || failed} onEnded={finishClip} onError={mediaFailed} />
              </button>
              {failed && <button type="button" className="pet-retry" onClick={() => play(clip.name)}>动画加载失败，点击重试</button>}
            </div>
            <div className="pet-tools">
              <button type="button" className="primary" onClick={() => play(pick(everyday, clip.name))}><Dice5 size={17} />随机动作</button>
              <button type="button" onClick={touchPet}><Hand size={16} />摸摸</button>
              <button type="button" onClick={() => play(sleeping ? wakeUp : fallAsleep)}>{sleeping ? <Sun size={16} /> : <Moon size={16} />}{sleeping ? '叫醒' : '睡觉'}</button>
              <button type="button" className="home-position" title="回到中央" aria-label="回到中央" onClick={() => setPosition(center)}><Crosshair size={17} /></button>
            </div>
          </section>
          <ActionLibrary current={clip.name} onPlay={play} />
        </div>
        <footer className="pet-credit">
          <Fish size={16} /><span>
            动画来自 <a href="https://github.com/PC2005-cloud/dsh-pet">PC2005-cloud/dsh-pet</a>
            {' · 原型 '}<a href="https://space.bilibili.com/4456176">上善无形</a>
            {' · 鲸鱼娘设计 '}<a href="https://space.bilibili.com/4168597">ZipZipPipe</a>
            {' · '}<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans">CC BY-NC-SA 4.0</a>
          </span>
        </footer>
      </main>
    </>
  )
}
