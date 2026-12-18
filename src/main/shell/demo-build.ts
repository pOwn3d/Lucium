// Whether this bundle was built for the captures (LUCIUM_DEMO_BUILD=1, electron.vite.config.ts). False in every other build, and in the tests that run the sources.
declare const __LUCIUM_DEMO_BUILD__: boolean | undefined

export const isDemoBuild = (): boolean => typeof __LUCIUM_DEMO_BUILD__ === 'boolean' && __LUCIUM_DEMO_BUILD__
