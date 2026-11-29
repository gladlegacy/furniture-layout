import { SUN_WAYS, type SunWay } from '../layout/sunlight.ts'

export function SunControls({ way, onChange }: { way: SunWay; onChange: (way: SunWay) => void }) {
  return (
    <span className="sun-dir" role="group" aria-label="채광 방향">
      <span className="sun-dir-label">채광</span>
      <span className="seg">
        {SUN_WAYS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === way ? 'on' : undefined}
            aria-pressed={item.id === way}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </span>
    </span>
  )
}
