// « Carte graphique » (Settings.gpuChoice): which card Lucium asks the engine for on a machine that has two. The two switches are those of
// Electron's documentation (main/engine/software-drawing.ts). Chromium 156 reads them when it picks the adapter, on Windows and macOS only, and
// only with more than one card (gpu/ipc/service/gpu_init.cc, `SetupGLDisplayManagerEGL`).

export const GPU_CHOICES = ['auto', 'low-power', 'high-performance'] as const

export type GpuChoice = (typeof GPU_CHOICES)[number]

/** Anything a state file or a patch may hold that is not a choice is « Automatique ». */
export const cleanGpuChoice = (value: unknown): GpuChoice => GPU_CHOICES.find((choice) => choice === value) ?? 'auto'

/** Whether the row is worth showing: a Mac with Apple silicon has one card. Linux is left out by settings-platform.ts. */
export const gpuChoiceOffered = (platform: string, arch: string | undefined): boolean => !(platform === 'darwin' && arch === 'arm64')
