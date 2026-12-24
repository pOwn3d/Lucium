// The answer to getDisplayMedia on a system that has no picker of its own: the sources are listed, the user picks one in the picker of Lucium
// (a sheet with pictures and a search, shell/share-picker.ts; a menu where the system keeps its own box), and the page gets that one. Everything that touches the system (the list of sources, the menu, the macOS authorization) is handed in, so the
// order of the checks is tested without capturing anything. Called by Electron for every share: the system's picker (`useSystemPicker`) is not asked for.

import type { ShareAnswer } from './port-page-events'
import { SHARE_KINDS, canShareAudio, nothingToShareNotice, screenAccessNotice, shareChoices, shareFailedNotice, shareRefusal, shareStreams, type ShareChoice, type ShareContext, type ShareKind, type ShareSource, type ShareStreams } from '@shared/display-media'

/** The part of Electron's request this needs. `frame` is null once the page has navigated away or is gone. */
export interface DisplayMediaRequest {
  frame: { url: string } | null
  userGesture: boolean
  videoRequested: boolean
  audioRequested: boolean
}

export type { ShareAnswer }

/** What the picker is given besides the choices. */
export interface ShareAsk {
  /** The source picked last in this session, null before any. Kept in memory only: nothing is written down. */
  lastId: string | null
  /** The kinds the sound can go with (`canShareAudio`): the box is shown for those. */
  audioKinds: ShareKind[]
  /** The name of the space of the tabs offered. */
  space?: string
  /** macOS does not let the application record the screen: only the tabs are offered. */
  screenBlocked?: true
  /** The pictures of the sources, as `data:` addresses of small JPEGs, for the ids given (the first ones). Resolves with the ones the system could draw. */
  thumbnails(ids: string[]): Promise<Record<string, string>>
}

/** `Frame`: what the engine captures a tab by (Electron's `WebFrameMain`): this file does not know it. */
export interface DisplayMediaDeps<Frame = unknown> {
  platform: string
  /** The user's answer to the system question about recording the screen ('granted' where the system asks none). */
  screenAccess(): 'granted' | 'denied' | 'restricted' | 'not-determined' | 'unknown'
  /** What the system can share. Rejects when it cannot say. */
  listSources(): Promise<ShareSource[]>
  /** The names of the displays, the windows never offered (the private windows of Lucium) and the window of the page that asks. */
  context?(request: DisplayMediaRequest): ShareContext
  /** The frame of the page of a tab, to capture it; null when the tab is gone or asleep. */
  tabFrame?(tabId: string): Frame | null
  /** The pictures of some sources, drawn when the picker asks for them (after the list is shown). Rejects when the system cannot draw. */
  thumbnails(ids: string[]): Promise<Record<string, string>>
  /** Shows the choices to the user for the page that asked; resolves with the answer, or null when they gave up. */
  choose(request: DisplayMediaRequest, choices: ShareChoice[], ask: ShareAsk): Promise<ShareAnswer | null>
  /** Sharing did not start: tells the user, in the window of the page that asked (`openSettings`: the cause is the screen permission). */
  blocked(request: DisplayMediaRequest, notice: string, openSettings?: boolean): void
  warn(message: string, detail?: unknown): void
}

/** A tab is given as the frame of its page: Electron captures the whole tab, and keeps playing its sound here (`enableLocalEcho`). */
export type ShareAnswerStreams<Frame = unknown> = ShareStreams | { video: Frame; audio?: Frame; enableLocalEcho?: true }

/** Electron's `setDisplayMediaRequestHandler` callback: the streams to give the page, or null to refuse. */
type Answer<Frame> = (streams: ShareAnswerStreams<Frame> | null) => void

/** The origin of an address for a log line: never the path or the query, which can carry what the user is reading. */
const originForLog = (url: string): string => (URL.canParse(url) ? new URL(url).origin : 'unknown address')

export function createDisplayMediaHandler<Frame = unknown>(deps: DisplayMediaDeps<Frame>): (request: DisplayMediaRequest, callback: Answer<Frame>) => void {
  let lastId: string | null = null
  // The tab is looked at again when the answer comes: it may have been closed, put to sleep or moved to another space while the sheet was open.
  const tabStreams = (request: DisplayMediaRequest, choiceId: string, audioWanted: boolean): ShareAnswerStreams<Frame> | null => {
    const tabId = choiceId.slice('tab:'.length)
    const frame = deps.context?.(request).tabs?.some((tab) => tab.id === tabId) ? (deps.tabFrame?.(tabId) ?? null) : null
    if (!frame) {
      deps.warn('[display-media] the tab picked can no longer be shared')
      deps.blocked(request, shareFailedNotice())
      return null
    }
    return audioWanted && request.audioRequested ? { video: frame, audio: frame, enableLocalEcho: true } : { video: frame }
  }
  return (request, callback) => {
    // A callback that throws (Electron does when the frame is gone) is told in the log, not lost.
    const answer: Answer<Frame> = (streams) => {
      try {
        callback(streams)
      } catch (error) {
        deps.warn(`[display-media] the answer could not be delivered to ${originForLog(request.frame?.url ?? '')}:`, error)
      }
    }

    const refusal = shareRefusal({ url: request.frame?.url ?? '', userGesture: request.userGesture, videoRequested: request.videoRequested })
    if (refusal) {
      deps.warn(`[display-media] refused (${refusal}) for ${originForLog(request.frame?.url ?? '')}`)
      return answer(null)
    }

    // The system question is the user's: when they said no, the list would hold displays with no windows named; say why instead.
    const refuseForAccess = (access: string): null => {
      deps.warn(`[display-media] the system does not let the application record the screen (${access})`)
      deps.blocked(request, screenAccessNotice(), true)
      return null
    }
    // A tab is captured by the application itself: macOS has nothing to say about it, and it is offered whatever the screen permission is.
    const context = deps.context?.(request) ?? {}
    const hasTabs = (context.tabs?.length ?? 0) > 0
    const access = deps.screenAccess()
    let screenBlocked = false
    const withoutScreen = (access: string): ShareSource[] => {
      deps.warn(`[display-media] the system does not let the application record the screen (${access})`)
      screenBlocked = true
      return []
    }
    if (access === 'restricted' && !hasTabs) return answer(refuseForAccess(access))

    // macOS answers "denied" both when the user refused and when nobody ever asked: listing the sources is what makes the system ask (and put
    // the app in Réglages Système › Enregistrement de l'écran), so the list is asked for, and the answer read again after it.
    const listed =
      access === 'restricted'
        ? Promise.resolve(withoutScreen(access))
        : deps.listSources().then(
            (sources) => {
              if (access !== 'denied' || deps.screenAccess() === 'granted') return sources
              return hasTabs ? withoutScreen(access) : null
            },
            (error: unknown) => {
              if (!hasTabs) throw error
              deps.warn('[display-media] the screens and windows could not be listed:', error)
              return []
            }
          )
    listed
      .then((sources) => {
        if (sources === null) return refuseForAccess('denied')
        const choices = shareChoices(sources, context)
        if (choices.length === 0) {
          deps.warn('[display-media] nothing to share was listed')
          // The page only learns that the request was refused: the user is told why, in the window of the page.
          deps.blocked(request, nothingToShareNotice())
          return null
        }
        const ask: ShareAsk = {
          lastId,
          audioKinds: SHARE_KINDS.filter((kind) => canShareAudio(kind, request.audioRequested, deps.platform)),
          ...(context.space !== undefined ? { space: context.space } : {}),
          ...(screenBlocked ? { screenBlocked: true as const } : {}),
          thumbnails: (ids) => deps.thumbnails(ids)
        }
        // What comes back is checked again against what was offered: a source that is not in the list is never answered, whoever says so.
        return deps.choose(request, choices, ask).then((picked) => {
          const choice = picked ? choices.find((c) => c.id === picked.id) : undefined
          if (!choice || !picked) {
            // Given up while the screen is closed to us: the notice with the way to the settings.
            if (screenBlocked) deps.blocked(request, screenAccessNotice(), true)
            return null
          }
          lastId = choice.id
          return choice.kind === 'tab' ? tabStreams(request, choice.id, picked.audio === true) : shareStreams(choice, request.audioRequested, deps.platform, picked.audio === true)
        })
      })
      .then((streams) => answer(streams))
      .catch((error: unknown) => {
        deps.warn(`[display-media] sharing could not start for ${originForLog(request.frame?.url ?? '')}:`, error)
        deps.blocked(request, shareFailedNotice())
        answer(null)
      })
  }
}
