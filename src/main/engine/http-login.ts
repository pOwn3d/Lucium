// Which HTTP authentication requests of a page may put the login panel in front of the user. The rule: the page itself (the navigation of its
// main frame under way, wherever it leads) and a proxy are asked for; a frame or a subresource only when it comes from the origin of the page. A
// frame of another site, a picture, a script or a fetch of another origin answering 401 would otherwise show a login panel in the tab, with a
// realm that origin writes as it likes (« Connexion à votre banque »).

export interface LoginRequest {
  /** The address that answered 401 or 407. */
  url: string
  isRequestForNavigation: boolean
  isProxy: boolean
}

const originOf = (url: string): string | null => (URL.canParse(url) ? new URL(url).origin : null)
const hostnameOf = (url: string): string | null => (URL.canParse(url) ? new URL(url).hostname.toLowerCase() : null)

/**
 * Whether the login panel may be shown for this request of the page at `pageUrl`; refused, the request fails as without an answer.
 * `mainNavigation` is the address the main frame is navigating to (after its redirects), null when it is not navigating: Electron says a request
 * is a navigation, not whose. A navigation to that host is the page's own (its scheme may have changed on the way: HTTPS first); any other one is
 * a frame's, judged as a subresource is.
 */
export function mayAskLogin(request: LoginRequest, pageUrl: string, mainNavigation: string | null = null): boolean {
  if (request.isProxy) return true
  if (request.isRequestForNavigation && mainNavigation !== null) {
    const host = hostnameOf(request.url)
    if (host !== null && host !== '' && host === hostnameOf(mainNavigation)) return true
  }
  const own = originOf(request.url)
  return own !== null && own !== 'null' && own === originOf(pageUrl)
}

const isExtensionPage = (url: string): boolean => url.startsWith('chrome-extension://')

/**
 * Whether the credentials an extension gave (`webRequest.onAuthRequired`) may answer a request without any panel being shown: the request of an
 * extension page (its server is another origin by nature), else the same rule as for the panel.
 */
export function mayTakeListenerLogin(request: LoginRequest, pageUrl: string): boolean {
  return isExtensionPage(pageUrl) || mayAskLogin(request, pageUrl)
}

/** The question of `app.on('login')`, as far as a server's login needs it. */
export interface ServerLogin<Session> {
  preventDefault(): void
  /** Absent for a request with no page (a worker): the browser does not say which session it comes from. */
  contents: { session: Session; listenerCount(event: string): number; getURL(): string } | null | undefined
  details: { url: string; firstAuthAttempt?: boolean; isRequestForNavigation?: boolean }
  info: { isProxy: boolean }
  callback: (username?: string, password?: string) => void
}

/**
 * The login a server asks from a window that is not a tab (the popup of a button, a side panel, an offscreen document): no panel is shown there, but
 * what the extensions of that very session answered is given. Nothing is done without a window to name the session: the answer of one profile must
 * never reach another. True when the question was answered here.
 */
export function answerServerLogin<Session>(login: ServerLogin<Session>, take: (session: Session, url: string) => { cancel: true } | { credentials: { username: string; password: string } } | null): boolean {
  const { contents, details, info, callback } = login
  if (info.isProxy || !contents || contents.listenerCount('login') > 0 || details.firstAuthAttempt === false) return false
  if (!mayTakeListenerLogin({ url: details.url, isRequestForNavigation: details.isRequestForNavigation === true, isProxy: false }, contents.getURL())) return false
  const answer = take(contents.session, details.url)
  // A cancel is what happens without an answer.
  if (answer === null || !('credentials' in answer)) return false
  login.preventDefault()
  // Once the event is over, as the other logins are (electron-page.ts).
  setImmediate(() => callback(answer.credentials.username, answer.credentials.password))
  return true
}

/** The address the main frame of a page is navigating to, from its navigation events: what `mayAskLogin` calls the page's own navigation. */
export class MainNavigation {
  private url: string | null = null

  /** A navigation of the main frame starts (`did-start-navigation`), or is redirected (`did-redirect-navigation`). */
  started(url: string): void {
    this.url = url
  }

  /** The main frame committed a document, or its load failed: it is not navigating any more. */
  ended(): void {
    this.url = null
  }

  current(): string | null {
    return this.url
  }
}
