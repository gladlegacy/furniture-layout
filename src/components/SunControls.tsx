import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  formatSunClock,
  formatSunDate,
  minutesOfDay,
  parseSunClock,
  parseSunDate,
  sunAtMinutes,
  sunBearingParts,
  type SunTime,
} from '../layout/sunlight.ts'

const DAY = 24 * 60

export function SunControls({ sun, onChange }: { sun: SunTime; onChange: (sun: SunTime) => void }) {
  const trackRef = useRef<HTMLSpanElement>(null)
  const sunRef = useRef(sun)
  const onChangeRef = useRef(onChange)
  const [clockDraft, setClockDraft] = useState<string | null>(null)
  sunRef.current = sun
  onChangeRef.current = onChange
  const minutes = minutesOfDay(sun)
  const bearing = sunBearingParts(sun)

  useEffect(() => {
    const node = trackRef.current
    if (!node) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const step = event.deltaY > 0 ? -5 : 5
      onChangeRef.current(sunAtMinutes(sunRef.current, minutesOfDay(sunRef.current) + step))
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [])

  const setFromClientX = (clientX: number) => {
    const node = trackRef.current
    if (!node) return
    const box = node.getBoundingClientRect()
    const t = (clientX - box.left) / Math.max(box.width, 1)
    onChange(sunAtMinutes(sun, Math.round(Math.min(1, Math.max(0, t)) * (DAY - 1))))
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0 && event.button !== 2) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setFromClientX(event.clientX)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    setFromClientX(event.clientX)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLSpanElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault()
      onChange(sunAtMinutes(sun, minutes - 5))
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault()
      onChange(sunAtMinutes(sun, minutes + 5))
    }
  }

  return (
    <span className="sun-dir" role="group" aria-label="채광 시각">
      <span className="sun-dir-label">채광</span>
      <span className="sun-dir-when">
      <label className="sun-field">
        날짜
        <input
          type="date"
          value={formatSunDate(sun)}
          onChange={(event) => onChange(parseSunDate(event.target.value, sun))}
        />
      </label>
      <span
        ref={trackRef}
        className="sun-scrub"
        role="slider"
        tabIndex={0}
        aria-label="하루 시각"
        aria-valuemin={0}
        aria-valuemax={DAY - 1}
        aria-valuenow={minutes}
        aria-valuetext={formatSunClock(sun)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={onKeyDown}
      >
        <span className="sun-scrub-track">
          <span className="sun-scrub-fill" style={{ width: `${(minutes / (DAY - 1)) * 100}%` }} />
          <span className="sun-scrub-thumb" style={{ left: `${(minutes / (DAY - 1)) * 100}%` }} />
        </span>
      </span>
      </span>
      <input
        className="sun-clock"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        maxLength={5}
        aria-label="시각"
        title="시:분을 입력합니다"
        placeholder="12:00"
        value={clockDraft ?? formatSunClock(sun)}
        onFocus={(event) => {
          setClockDraft(formatSunClock(sun))
          event.currentTarget.select()
        }}
        onChange={(event) => {
          const next = event.target.value
          setClockDraft(next)
          if (/^\d{1,2}:\d{2}$/.test(next.trim())) onChange(parseSunClock(next, sun))
        }}
        onBlur={() => {
          if (clockDraft != null) onChange(parseSunClock(clockDraft, sun))
          setClockDraft(null)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            event.preventDefault()
            setClockDraft(null)
          }
        }}
      />
      <em className="sun-bearing">
        <span className="sun-bearing-dir">{bearing.dir}</span>
        <span className="sun-bearing-alt">{bearing.altitude}</span>
      </em>
    </span>
  )
}
