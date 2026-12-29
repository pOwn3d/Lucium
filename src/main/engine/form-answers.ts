// Which pages on show are the answer to a form that was sent. Chromium does not send such a form again on a reload without asking, and Electron has no
// question of its own: « Recharger » and « Réessayer » did nothing there, without a word. The method of a document's request is known when its headers are sent
// (electron-engine-network.ts), and which document is on show when it commits (electron-page.ts).

export class FormAnswers {
  /** The method of the last request made for the document of each web contents, until a document commits. */
  private readonly asked = new Map<number, string>()
  private readonly answers = new Set<number>()

  /** A request for the document itself, redirects included: a form answered by a redirect ends on a GET, which reloads as any page. */
  requested(contentsId: number | undefined, method: string): void {
    if (contentsId !== undefined) this.asked.set(contentsId, method)
  }

  /** A document is on show, or its load failed. One that made no request (the cache, a worker of the site) is taken for a page that reloads. */
  settled(contentsId: number): void {
    if (this.asked.get(contentsId) === 'POST') this.answers.add(contentsId)
    else this.answers.delete(contentsId)
    this.asked.delete(contentsId)
  }

  /** The page gave itself another address without a load (`pushState`): that entry holds no form. */
  movedInPage(contentsId: number): void {
    this.answers.delete(contentsId)
  }

  has(contentsId: number): boolean {
    return this.answers.has(contentsId)
  }

  forget(contentsId: number): void {
    this.asked.delete(contentsId)
    this.answers.delete(contentsId)
  }
}

export const formAnswers = new FormAnswers()
