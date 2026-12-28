// The day this copy was built, written into the main bundle by electron.vite.config.ts; '' from the sources.
declare const __LUCIUM_BUILD_DATE__: string | undefined

export const buildDate = (): string => (typeof __LUCIUM_BUILD_DATE__ === 'string' ? __LUCIUM_BUILD_DATE__ : '')
