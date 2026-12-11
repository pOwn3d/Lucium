// Every capture of a screen goes through the list of Lucium. The permission handler cannot tell from a request where its yes will lead, but it can
// see where it led: for a capture that goes through the list, Electron calls the display media handler before the answer returns. A yes that did not
// reach it is taken back the only way left: the processes of the frames of that site are ended at once, before a picture can reach them.

/** What of a web contents is needed to end the frames of a site. */
export interface CapturingContents {
  isDestroyed(): boolean
  mainFrame: { framesInSubtree: ReadonlyArray<{ origin: string; osProcessId: number }> }
}

export class DisplayGrants {
  private asked = 0

  /** The display media handler was called: the capture is answered by the list. */
  reachedList(): void {
    this.asked += 1
  }

  /** Gives a yes (`answer`) and says whether it reached the list. */
  give(answer: () => void): boolean {
    const before = this.asked
    answer()
    return this.asked !== before
  }
}

/** One for the application: the answer and the call it leads to happen in one turn of the main process, whatever the session. */
export const displayGrants = new DisplayGrants()

/**
 * Ends the process of every frame of `contents` that runs under `origin` (the frame that asked is one of them; a frame of another site embedded in
 * the page has a process of its own). Answers how many processes were ended: none when no frame of that origin is there. A process that cannot be
 * ended does not spare the others; the first failure is thrown once all were tried.
 */
export function endFramesOf(contents: CapturingContents, origin: string, kill: (pid: number) => void, ownPid: number): number {
  if (contents.isDestroyed()) return 0
  const pids = new Set<number>()
  for (const frame of contents.mainFrame.framesInSubtree) {
    // Never the main process (its pid), never a group of processes (0 and below).
    if (frame.origin === origin && frame.osProcessId > 0 && frame.osProcessId !== ownPid) pids.add(frame.osProcessId)
  }
  const failures: unknown[] = []
  for (const pid of pids) {
    try {
      kill(pid)
    } catch (error) {
      failures.push(error)
    }
  }
  if (failures.length > 0) throw failures[0]
  return pids.size
}
