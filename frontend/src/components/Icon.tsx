export type IconName = 'pin' | 'calendar' | 'users' | 'arrow' | 'check' | 'shield' | 'route' | 'menu' | 'close' | 'spark'

export const iconPaths: Record<IconName, string[]> = {
  pin: ['M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z', 'M12 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z'],
  calendar: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z'],
  users: ['M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M20 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  arrow: ['M5 12h14', 'm12 5 7 7-7 7'],
  check: ['m5 12 4 4L19 6'],
  shield: ['M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z', 'm9 12 2 2 4-4'],
  route: ['M4 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', 'M20 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', 'M6 17h2a4 4 0 0 0 4-4V9a4 4 0 0 1 4-4h2'],
  menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
  close: ['m18 6-12 12', 'm6 6 12 12'],
  spark: ['m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z', 'm19 14 1.3 2.7L23 18l-2.7 1.3L19 22l-1.3-2.7L15 18l2.7-1.3L19 14Z'],
}

export function Icon({ name, className = '', style }: { name: IconName; className?: string; style?: React.CSSProperties }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      style={style}
      viewBox="0 0 24 24"
    >
      {iconPaths[name].map((path) => <path d={path} key={path} />)}
    </svg>
  )
}
