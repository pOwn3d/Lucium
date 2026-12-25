// The systems a synchronisation device can be (docs/synchronisation.md §3, §8.1): the `platform` a `hello` and a `pair.accept` carry. A computer that LISTENS is a
// Mac or, since the PC is paired to the iPhone too, a Windows machine; the one that connects is an iPhone. Any other value (`linux` included) is refused by the
// readers of the messages. The Swift contract (ios/LuciumKit/Sources/LuciumKit/Sync/SyncMessage.swift)
// has the same list plus `linux`, read ahead: a computer may send it only once the iPhone application that reads it is out.
//
// Nothing here reads the real system: the caller hands the platform in, so a test plays Windows on a Mac.

import type { PlatformId } from './platform'

export type DevicePlatform = 'mac' | 'ios' | 'windows'
export type HostPlatform = 'mac' | 'windows'

export const isDevicePlatform = (value: unknown): value is DevicePlatform => value === 'mac' || value === 'ios' || value === 'windows'

/** What a computer says it is. Linux keeps saying `mac` (the role of the listening side, as before): it has no value of its own in the contract. */
export const hostPlatformOf = (platform: PlatformId): HostPlatform => (platform === 'win32' ? 'windows' : 'mac')

/**
 * What the person may have to do so that the iPhone can reach this computer. Lucium never adds a rule to a firewall itself (AGENTS.md §5, docs/synchronisation.md): on
 * Windows the system asks, the first time a program listens, whether to allow it on private networks; that question is the person's, and it needs no administrator
 * right when the person answers it for their own account. A network set as « public » is refused by the firewall whatever the answer: the person is told to set it private.
 */
export type FirewallAdvice = 'none' | 'windows-prompt'
export const firewallAdviceOf = (platform: PlatformId): FirewallAdvice => (platform === 'win32' ? 'windows-prompt' : 'none')
