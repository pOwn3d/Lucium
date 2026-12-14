// The icons of the new interface (design handoff § 3): one family on a 16 x 16 grid, 1.5 px stroke, drawn in the colour of the text.
// The files are in ./icons. They are bundled only by what imports this module.
//
//   <Icon name="archive" />          16 px
//   <Icon name="lock" size={24} />

const files = import.meta.glob('./icons/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

/** 16 everywhere, 20 in the headers of an empty state and of a dialog, 24 on the lock screen. */
export type IconSize = 16 | 20 | 24

const SHAPE = /<(path|circle|rect)\s([^>]*?)\/>/g
const ATTRIBUTE = /([a-z-]+)="([^"]*)"/g
/** `stroke-dasharray` is `strokeDasharray` for React. */
const property = (attribute: string): string => attribute.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())

/**
 * The shapes of one icon, read from its file, or a throw for a name that has no file. Only the shapes are taken: not the `<title>` of the file, which is
 * in French and which the browser would show as a tooltip of its own.
 */
export function iconShapes(name: string): { tag: string; props: Record<string, string> }[] {
  const source = files[`./icons/lucium-${name}.svg`]
  if (!source) throw new Error(`no icon named ${name}`)
  return [...source.matchAll(SHAPE)].map(([, tag, attributes]) => ({ tag: tag!, props: Object.fromEntries([...attributes!.matchAll(ATTRIBUTE)].map(([, key, value]) => [property(key!), value!])) }))
}

/** The control that holds the icon carries the name: the drawing is hidden from screen readers. */
export function Icon({ name, size = 16 }: { name: string; size?: IconSize }) {
  return (
    <span className="lu-icon" data-size={size}>
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {iconShapes(name).map(({ tag: Shape, props }, index) => (
          <Shape key={index} {...props} />
        ))}
      </svg>
    </span>
  )
}
