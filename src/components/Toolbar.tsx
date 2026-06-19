// 视图模式切换：浏览 / MPR / 3D。

export type ViewMode = 'stack' | 'mpr' | 'volume'

const MODES: { id: ViewMode; label: string }[] = [
  { id: 'stack', label: '浏览' },
  { id: 'mpr', label: 'MPR' },
  { id: 'volume', label: '3D' },
]

interface Props {
  mode: ViewMode
  onChange: (mode: ViewMode) => void
  disabled?: boolean
}

export function Toolbar({ mode, onChange, disabled }: Props) {
  return (
    <div className="toolbar">
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          className={`mode-btn${m.id === mode ? ' is-active' : ''}`}
          disabled={disabled}
          onClick={() => onChange(m.id)}
        >
          {m.label}
        </button>
      ))}
    </div>
  )
}
