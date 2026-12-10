// Pages of real prose for the index of the content of the pages: a real vocabulary, punctuation and characters outside Latin-1 (— … € « »),
// which change what V8 has to do (a string holding one of them takes two bytes a character).
//   prose : French Wikipedia articles and English novels in turn (fetch-data.mjs), one slice after the other, no page repeated
//   repo  : the documents of this repository (replayable offline), slices drawn at random
// 10 000 characters a page: 2000 pages reach the bound of the index, 20 million characters.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { address, random, readData } from './common.mjs'
import { ROOT } from './loader.mjs'

const LENGTH = 10_000

// The last three are short and rare: nothing narrows them down before the texts are read.
export const QUERIES = ['réservation', 'hotel', 'été facture', 'notes release', 'l’été', 'zzzzqx', 'securite navigateur donnees', 'notarisation', 'widevine', 'trousseau', 'onglet', 'the', 'koffi arm64', 'météo demain', 'gpu', 'zqx', 'wq']

function repositoryProse() {
  const files = []
  const walk = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name)
      if (entry.isDirectory()) walk(path)
      // The report of this study quotes the queries.
      else if (entry.name.endsWith('.md') && entry.name !== 'etude-rust.md') files.push(path)
    }
  }
  walk(join(ROOT, 'docs'))
  for (const name of ['README.md', 'README.fr.md', 'CHANGELOG.md', 'CHANGELOG.fr.md']) files.push(join(ROOT, name))
  return files
    .sort()
    .map((file) => readFileSync(file, 'utf8'))
    .join(' ')
    .replace(/\s+/g, ' ')
}

/** `count` pages as the application keeps them, newest first, their texts cleaned by `clean` (cleanIndexText). */
export function pages(kind, count, clean) {
  const rng = random(11)
  let slice
  if (kind === 'prose') {
    const corpus = [readData('texte-fr.txt'), readData('texte-en.txt')]
    slice = (i) => corpus[i % 2].slice(Math.floor(i / 2) * LENGTH, (Math.floor(i / 2) + 1) * LENGTH)
  } else {
    const all = repositoryProse()
    slice = () => {
      const at = Math.floor(rng() * (all.length - LENGTH))
      return all.slice(at, at + LENGTH)
    }
  }
  return Array.from({ length: count }, (_, i) => {
    const text = clean(slice(i))
    if (text.length < LENGTH / 2) throw new Error(`${kind}: the corpus is too short for ${count} pages`)
    return { url: address(rng, i), title: text.slice(0, 40), text, at: 1_700_000_000_000 + (count - i) * 1000 }
  })
}
