// The keys of the tests that publish, withdraw or read a feed: a pair made when the file is loaded, its private half in memory. Never the
// maintainer's key, which no test reads, and never the keychain of the machine.
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FEED_KEY_FILE, feedKeysIn, newFeedKeyPair, signFeedText, type FeedKeyStore, type FeedKeys } from './update-feed-signature'

export const TEST_FEED_PAIR = newFeedKeyPair()

/** A keychain of the test: `held` names each key as its file was named. */
export const memoryKeyStore = (held: Record<string, string>): FeedKeyStore => ({
  read: (name) => held[name] ?? null,
  add: (name, pem) => {
    if (name in held) throw new Error(`${name} was not kept: it is there already`)
    held[name] = pem
  }
})

/** A folder that does not exist: no plain key file is left in it. */
export const NO_KEY_FOLDER = join(tmpdir(), 'lucium-test-no-feed-key-folder')

/** The keys a publication of the tests signs with, read from a keychain as the real ones are. */
export const TEST_FEED_KEYS: FeedKeys = feedKeysIn(NO_KEY_FOLDER, [TEST_FEED_PAIR.publicKey], memoryKeyStore({ [FEED_KEY_FILE]: TEST_FEED_PAIR.privatePem }))

/** A feed as scripts/make-update-feed.mjs prints it: two spaces, a closing brace on its own line. */
export const writtenFeed = (feed: unknown): string => `${JSON.stringify(feed, null, 2)}\n`

/** `unsigned` (a feed as `writtenFeed` gives it) signed with the key of the tests: what the server holds after a publication. */
export const signedFeed = (unsigned: string): string => signFeedText(unsigned, [TEST_FEED_PAIR.privatePem])
