import { useEffect, useRef, useState } from 'react'

export function previewUrl(name) {
  return `/dsh-pet-media/previews/${encodeURIComponent(name)}.webp`
}

export default function PetMovie({ name, sequence, loop, paused, onEnded, onError }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const [lastSequence, setLastSequence] = useState(null)
  const showPreview = lastSequence === null || (paused && lastSequence !== sequence)

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (paused) return
    const buffer = document.createElement('canvas')
    const source = buffer.getContext('2d', { willReadFrequently: true })
    const output = canvas.getContext('2d')
    if (!source || !output) {
      onError()
      return
    }
    let active = true
    let callback
    let lastTime = -1
    function draw() {
      if (!active) return
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && lastTime !== video.currentTime) {
        const width = video.videoWidth
        const height = video.videoHeight / 2
        if (buffer.width !== width || buffer.height !== height * 2) {
          buffer.width = canvas.width = width
          buffer.height = height * 2
          canvas.height = height
        }
        // The lower half of each video frame contains the original transparency mask.
        source.drawImage(video, 0, 0)
        const image = source.getImageData(0, 0, width, height * 2)
        const pixels = image.data
        const maskOffset = width * height * 4
        for (let i = 0; i < maskOffset; i += 4) {
          const alpha = pixels[maskOffset + i]
          pixels[i + 3] = alpha < 5 ? 0 : alpha
        }
        output.putImageData(image, 0, 0, 0, 0, width, height)
        if (lastTime < 0) setLastSequence(sequence)
        lastTime = video.currentTime
      }
      if (video.requestVideoFrameCallback) callback = video.requestVideoFrameCallback(draw)
      else callback = requestAnimationFrame(draw)
    }

    draw()
    video.play().catch(error => {
      if (active && error.name !== 'AbortError') onError()
    })
    return () => {
      active = false
      video.pause()
      if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(callback)
      else cancelAnimationFrame(callback)
      if (!video.isConnected) {
        video.removeAttribute('src')
        video.load()
      }
    }
  }, [sequence, paused, onError])

  return (
    <>
      {showPreview && <img className="pet-frame" src={previewUrl(name)} alt="" draggable="false" />}
      <video key={sequence} ref={videoRef} className="pet-source" src={`/dsh-pet-media/clips/${encodeURIComponent(name)}.mp4`}
        muted playsInline loop={loop} preload={paused ? 'none' : 'auto'} aria-hidden="true" onEnded={onEnded} onError={onError} />
      <canvas ref={canvasRef} className="pet-frame" aria-hidden="true" hidden={showPreview} />
    </>
  )
}
