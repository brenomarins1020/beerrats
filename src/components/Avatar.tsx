type Props = { url: string | null | undefined; name: string; size?: number; ring?: boolean; className?: string }

const COLORS = ['#E9A92B', '#C9773B', '#8B5E3C', '#D96846', '#B8923A', '#6F8F55']

export function Avatar({ url, name, size = 40, ring, className = '' }: Props) {
  const color = COLORS[(name.charCodeAt(0) + name.length) % COLORS.length]
  return (
    <div
      className={`avatar ${ring ? 'avatar--ring' : ''} ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.42, background: url ? undefined : color }}
    >
      {url ? <img src={url} alt={name} loading="lazy" draggable={false} /> : <span>{name.slice(0, 1).toUpperCase()}</span>}
    </div>
  )
}
