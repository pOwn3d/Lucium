// Lets the bench read the sources of the application as they are: the "@shared/" alias and the imports written without an extension.
// The types are stripped by Node itself (child processes get --experimental-transform-types).
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url))

registerHooks({
  resolve(specifier, context, nextResolve) {
    const found = (path) => {
      for (const candidate of [path, `${path}.ts`, `${path}/index.ts`]) {
        if (/\.[cm]?[tj]s$/.test(candidate) && existsSync(candidate)) return { url: pathToFileURL(candidate).href, shortCircuit: true }
      }
      return null
    }
    if (specifier.startsWith('@shared/')) {
      const hit = found(`${ROOT}src/shared/${specifier.slice('@shared/'.length)}`)
      if (hit) return hit
    }
    if (specifier.startsWith('.') && context.parentURL?.startsWith('file:') && context.parentURL.includes('/src/')) {
      const hit = found(fileURLToPath(new URL(specifier, context.parentURL)))
      if (hit) return hit
    }
    return nextResolve(specifier, context)
  }
})
