// Makes the key the update feed is signed with, and checks the public keys the builds carry. Run by the maintainer, on the Mac that publishes.
//
//   node scripts/feed-key.mjs            makes the key pair, once: the private key in the keychain, the public key printed
//   node scripts/feed-key.mjs --next     makes the pair that takes over, for a change of key (docs/community/release-process.md)
//   node scripts/feed-key.mjs --import   keeps in the keychain the keys left in files of the folder below (no file is deleted)
//   node scripts/feed-key.mjs --show     prints the public key of each private key of the keychain (nothing is made)
//   node scripts/feed-key.mjs --check    checks the public keys of src/main/update-feed-keys.ts, and prints them: no private key is read.
//                                        scripts/build-drm-release.sh runs it before a build that will be handed out
//
// The private keys are kept in the login keychain of the Mac that publishes (service lucium-update-feed-key), never in a plain file: the
// publication refuses while one is left in ~/Library/Application Support/lucium-secrets/ (or the folder the environment variable
// LUCIUM_FEED_KEY_DIR names). A private key is NEVER printed, and a key that is there is never replaced: the script stops instead.
//
// The public key is printed with where it goes: the list UPDATE_FEED_PUBLIC_KEYS of src/main/update-feed-keys.ts. It is not a secret.
// Keep a copy of the private key somewhere safe and offline before the first publication (release-process.md, "Backing it up"): a lost key
// means that no installed copy believes a feed any more.
//
// Exit code: 0 done, 1 refused (a key is there already, a public key is wrong: it says which), 2 the arguments are wrong.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

process.removeAllListeners('warning')
process.on('warning', (warning) => {
  if (/** @type {NodeJS.ErrnoException} */ (warning).code !== 'MODULE_TYPELESS_PACKAGE_JSON') console.error(`${warning.name}: ${warning.message}`)
})
const { FEED_KEY_FILE, FEED_KEY_FOLDER, NEXT_FEED_KEY_FILE, PREVIOUS_FEED_KEY_FILE, importFeedKeys, keychainKeyStore, makeFeedKey, publicKeyProblems, shownFeedKeys } = await import('../src/main/update-feed-signature.ts')
const { UPDATE_FEED_PUBLIC_KEYS } = await import('../src/main/update-feed-keys.ts')

const usage = () => console.error(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'))
const args = process.argv.slice(2)
const MODES = ['--next', '--import', '--show', '--check']
if (args.includes('--help') || args.includes('-h')) {
  usage()
  process.exit(0)
}
if (args.length > 1 || (args.length === 1 && !MODES.includes(args[0]))) {
  console.error(`Error: one option at most, among ${MODES.join(', ')}`)
  usage()
  process.exit(2)
}
const mode = args[0] ?? '--make'
const KEYS_FILE = 'src/main/update-feed-keys.ts'

if (mode === '--check') {
  const problems = publicKeyProblems(UPDATE_FEED_PUBLIC_KEYS)
  if (problems.length > 0) {
    for (const problem of problems) console.error(`❌ ${problem}`)
    process.exit(1)
  }
  for (const key of UPDATE_FEED_PUBLIC_KEYS) console.log(key)
  process.exit(0)
}

const dir = process.env.LUCIUM_FEED_KEY_DIR?.trim() || join(homedir(), ...FEED_KEY_FOLDER)
const store = keychainKeyStore()
const file = mode === '--next' ? NEXT_FEED_KEY_FILE : FEED_KEY_FILE
const answer = mode === '--import' ? importFeedKeys(dir, store) : mode === '--show' ? shownFeedKeys(store) : makeFeedKey(dir, store, file)
if (!answer.ok) {
  console.error(`❌ ${answer.problem}`)
  process.exit(1)
}
const listed = (publicKey) => (UPDATE_FEED_PUBLIC_KEYS.includes(publicKey) ? `in ${KEYS_FILE}` : `NOT in ${KEYS_FILE}`)

if (mode === '--show' || mode === '--import') {
  for (const key of answer.keys) console.log(`${key.file.replace(/\.pem$/, '')}: public key ${key.publicKey} (${listed(key.publicKey)})`)
  const left = [FEED_KEY_FILE, NEXT_FEED_KEY_FILE, PREVIOUS_FEED_KEY_FILE].map((name) => join(dir, name)).filter((path) => existsSync(path))
  if (left.length > 0) {
    console.log('')
    console.log('Still in plain files, and the publication refuses while they are there. Check your offline backup, then delete them yourself:')
    for (const path of left) console.log(`  ${path}`)
  }
  process.exit(0)
}

console.log(`✅ The private key is in the login keychain (service lucium-update-feed-key). It is not shown, here or anywhere.`)
console.log('')
console.log(`The public key, to put in the list UPDATE_FEED_PUBLIC_KEYS of ${KEYS_FILE}:`)
console.log('')
console.log(`  '${answer.keys[0].publicKey}'`)
console.log('')
if (mode === '--next') {
  console.log('Add it AFTER the key that is there (two keys during the change), build and publish a version, and follow')
  console.log('docs/community/release-process.md, "The key of the update feed", for the rest of the change.')
} else {
  console.log(`Commit ${KEYS_FILE}, then check: node scripts/feed-key.mjs --check`)
}
console.log('Back the private key up, to a place that is not this Mac, before the first publication (release-process.md, "Backing it up").')
