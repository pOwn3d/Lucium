// Watches whether the engine still draws with the graphics card. Nothing is polled and nothing leaves the machine: the engine says when what it knows
// of the card changed (`gpu-info-update`) or when a process of it ends (`child-process-gone`), and the state is read a moment later.

import type { App } from 'electron'
import { graphicsStateOf, type GraphicsState } from '@shared/rendering'

/**
 * How long after the engine's news the state is read. Before the graphics process has answered, Chromium reports every feature as disabled, and some
 * news come before that answer: read at once, an accelerated Mac would be told it draws in software.
 */
export const GRAPHICS_SETTLE_MS = 10_000

export interface RenderingWatchDeps {
  app: Pick<App, 'on' | 'getGPUFeatureStatus'>
  /** A line of the journal (Settings › État de Lucium): `console.error`, the one it keeps. */
  log: (line: string) => void
}

export class RenderingWatch {
  private current: GraphicsState = 'unknown'
  private pending: ReturnType<typeof setTimeout> | null = null
  private readonly listeners: Array<() => void> = []

  constructor(private readonly deps: RenderingWatchDeps) {}

  /** Listens to the engine; called once, before the application is ready, so that no news is missed. */
  start(): this {
    this.deps.app.on('gpu-info-update', () => this.readSoon())
    this.deps.app.on('child-process-gone', (_event, details) => {
      if (details.type !== 'GPU') return
      this.deps.log(`[gpu] the graphics process ended: ${details.reason}, exit code ${details.exitCode}`)
      this.readSoon()
    })
    return this
  }

  state(): GraphicsState {
    return this.current
  }

  /** Calls `listener` when the engine is found drawing in software; at once when it already was. */
  onSoftware(listener: () => void): void {
    this.listeners.push(listener)
    if (this.current === 'software') listener()
  }

  /** One reading is armed at a time, and the news that follow do not push it back. */
  private readSoon(): void {
    if (this.pending !== null) return
    this.pending = setTimeout(() => {
      this.pending = null
      this.read()
    }, GRAPHICS_SETTLE_MS)
    this.pending.unref?.()
  }

  private read(): void {
    let compositing: string
    try {
      compositing = this.deps.app.getGPUFeatureStatus().gpu_compositing
    } catch (error) {
      this.deps.log(`[gpu] the state of the graphics acceleration could not be read: ${error instanceof Error ? error.message : String(error)}`)
      return
    }
    const next = graphicsStateOf(compositing)
    if (next === 'unknown' || next === this.current) return
    this.current = next
    if (next !== 'software') return
    this.deps.log(`[gpu] graphics acceleration is off, Lucium draws in software (gpu_compositing=${compositing})`)
    for (const listener of this.listeners) listener()
  }
}

let shared: RenderingWatch | null = null

/** The watch of this run, for Settings › État de Lucium; null where it is not watched (away from macOS). */
export const graphicsState = (): GraphicsState | null => shared?.state() ?? null

export function setRenderingWatch(watch: RenderingWatch | null): void {
  shared = watch
}
