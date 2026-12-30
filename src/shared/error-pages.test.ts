import { describe, expect, it } from 'vitest'
import {
  CertificateExceptions,
  canBypassCertificateError,
  describeCertificateError,
  describeCrash,
  describeLoadError,
  isLocalNetworkFailure,
  isLocalNetworkHost,
  isOwnNetworkUrl,
  LOCAL_NETWORK_SETTINGS_URL,
  displaySite,
  errorActionUrl,
  errorName,
  ERROR_PAGE_POLICY,
  errorPageDocument,
  exceptionHost,
  isCertificateError,
  isCrash,
  isReportableFailure,
  parseErrorAction,
  renderErrorPage,
  type CertificateFacts,
  type ErrorPageModel
} from './error-pages'
import { setLanguage, t } from './i18n'
import { frenchSpaces } from './french-typography'

const facts: CertificateFacts = { fingerprint: 'sha256/AAAA', subject: 'localhost', issuer: 'Autorité <test>', validFrom: 1_700_000_000, validUntil: 1_800_000_000 }

describe('which failures get a page', () => {
  it('reports a failed main frame', () => {
    expect(isReportableFailure({ code: -105, isMainFrame: true, url: 'https://nope.invalid/' })).toBe(true)
  })

  it('ignores a failing subframe: the page around it is fine', () => {
    expect(isReportableFailure({ code: -105, isMainFrame: false, url: 'https://ads.invalid/frame' })).toBe(false)
  })

  it('ignores a cancelled navigation (ERR_ABORTED): a newer one replaced it, or it became a download', () => {
    expect(isReportableFailure({ code: -3, isMainFrame: true, url: 'https://example.com/file.zip' })).toBe(false)
  })

  it('ignores Chromium’s own error document', () => {
    expect(isReportableFailure({ code: -2, isMainFrame: true, url: 'chrome-error://chromewebdata/' })).toBe(false)
  })

  it('names an error from its description first, with or without the net:: prefix', () => {
    expect(errorName(-105, 'ERR_NAME_NOT_RESOLVED')).toBe('ERR_NAME_NOT_RESOLVED')
    expect(errorName(-102, 'net::ERR_CONNECTION_REFUSED')).toBe('ERR_CONNECTION_REFUSED')
    expect(errorName(-9999, '')).toBe('ERR_UNKNOWN_9999')
  })

  it('tells certificate errors from the others', () => {
    expect(isCertificateError('ERR_CERT_AUTHORITY_INVALID')).toBe(true)
    expect(isCertificateError('ERR_SSL_PINNED_KEY_NOT_IN_CERT_CHAIN')).toBe(true)
    expect(isCertificateError('ERR_CONNECTION_REFUSED')).toBe(false)
    expect(isCertificateError('ERR_SSL_PROTOCOL_ERROR')).toBe(false)
  })
})

describe('what the failure pages say', () => {
  it.each([
    ['ERR_NAME_NOT_RESOLVED', /introuvable/],
    ['ERR_CONNECTION_REFUSED', /refusé la connexion/],
    ['ERR_INTERNET_DISCONNECTED', /semble hors ligne/],
    ['ERR_CONNECTION_TIMED_OUT', /trop de temps/]
  ])('explains %s in French, naming the site', (name, pattern) => {
    const { reason } = describeLoadError(name, 'exemple.fr')
    expect(reason).toMatch(pattern)
    expect(reason).toContain('exemple.fr')
  })

  it('has a sentence for an error it does not know', () => {
    expect(describeLoadError('ERR_SOMETHING_NEW', 'exemple.fr').reason).toBe('exemple.fr n’a pas pu être chargé.')
  })

  it('gives each certificate error a reason, and a default one', () => {
    expect(describeCertificateError('ERR_CERT_AUTHORITY_INVALID')).toMatch(/autorité/)
    expect(describeCertificateError('ERR_CERT_DATE_INVALID')).toMatch(/expiré/)
    expect(describeCertificateError('ERR_CERT_COMMON_NAME_INVALID')).toMatch(/autre nom de domaine/)
    expect(describeCertificateError('ERR_CERT_SOMETHING_NEW')).toMatch(/n’est pas valide/)
  })

  it('names the shown site by host and port, and a file by its path', () => {
    expect(displaySite('https://exemple.fr:8443/a?b=1')).toBe('exemple.fr:8443')
    expect(displaySite('file:///Users/moi/mon%20fichier.html')).toBe('/Users/moi/mon fichier.html')
    expect(displaySite('pas une adresse')).toBe('pas une adresse')
  })

  it('does not throw on a file path with a malformed escape, which would fail the error page itself', () => {
    expect(() => displaySite('file:///a/%E0%A4%A')).not.toThrow()
    expect(displaySite('file:///a/%E0%A4%A')).toBe('/a/%E0%A4%A')
    const page = renderErrorPage({ kind: 'load', url: 'file:///a/%E0%A4%A', name: 'ERR_FILE_NOT_FOUND', nonce: 'n' })
    expect(page.title).toBe('/a/%E0%A4%A')
  })
})

describe('the failure page', () => {
  it('shows the title, the reason, the technical name and a retry link carrying its nonce', () => {
    const page = renderErrorPage({ kind: 'load', url: 'https://exemple.fr/chemin', name: 'ERR_NAME_NOT_RESOLVED', nonce: 'n0nce' })
    expect(page.title).toBe('exemple.fr')
    expect(page.body).toContain('Ce site est introuvable')
    expect(page.body).toContain('<strong>exemple.fr</strong>')
    expect(page.body).toContain('ERR_NAME_NOT_RESOLVED')
    expect(page.body).toContain(`href="${errorActionUrl('retry', 'n0nce')}"`)
    expect(page.body).toContain('Réessayer')
  })

  it('gives each family its colour, icon and title, shows the address in monospace, and folds the name of the error under "Détails techniques"', () => {
    const body = (name: string) => renderErrorPage({ kind: 'load', url: 'https://exemple.fr/chemin?q=1', name, nonce: 'n' }).body
    // Only a block is tinted: a site that cannot be found, that refuses or that does not answer is not an alarm (design handoff § 10).
    expect(body('ERR_CONNECTION_REFUSED')).toMatch(/ep-pill neutral.*Ce site refuse la connexion/)
    expect(body('ERR_CONNECTION_TIMED_OUT')).toMatch(/ep-pill neutral.*Ce site ne répond pas/)
    expect(body('ERR_NAME_NOT_RESOLVED')).toMatch(/ep-pill neutral.*Ce site est introuvable/)
    expect(body('ERR_INTERNET_DISCONNECTED')).toMatch(/ep-pill neutral.*Hors connexion.*Pas de connexion à Internet/)
    expect(body('ERR_BLOCKED_BY_CLIENT')).toMatch(/ep-pill warn.*Bloqué par Lucium/)
    expect(body('ERR_BLOCKED_BY_RESPONSE')).toMatch(/ep-pill neutral.*Page bloquée/)
    expect(body('ERR_SSL_PROTOCOL_ERROR')).toContain('Impossible d’accéder à ce site')
    const page = body('ERR_CONNECTION_REFUSED')
    expect(page).toContain('<span>https://exemple.fr/chemin?q=1</span></p>')
    // The name of the error is not in the page's text any more: it sits in the folded details, last, after the buttons and « Plus d'options ».
    expect(page).toMatch(/<\/details><details><summary>.{0,400}<span>Détails techniques<\/span><\/summary><div><p class="code">ERR_CONNECTION_REFUSED<\/p><\/div><\/details><\/div><\/main>$/)
    expect(page.indexOf('class="actions"')).toBeLessThan(page.indexOf('<details'))
  })

  // The icon is the one of the family of the interface, 12 px in the pill, with its French `<title>` left out (the browser would show it as a tooltip).
  it('says in the pill that the blocker stopped the page, and keeps « Bloqué » for the other blocks (mock-up W05)', () => {
    const body = renderErrorPage({ kind: 'load', url: 'https://ads.example/x', name: 'ERR_BLOCKED_BY_CLIENT', nonce: 'n' }).body
    expect(body).toContain('<span>Bloqué par le bloqueur</span>')
  })

  it('draws the icon of the interface family in the pill, beside its words, without the title of its file', () => {
    const body = renderErrorPage({ kind: 'load', url: 'https://exemple.fr/', name: 'ERR_NAME_NOT_RESOLVED', nonce: 'n' }).body
    expect(body).toMatch(/<div class="ep-pill neutral"><svg viewBox="0 0 16 16" width="12" height="12"[^>]*stroke-width="1.5"[^>]*>.*?<\/svg><span>Adresse introuvable<\/span><\/div>/)
    expect(body).not.toContain('<title>')
  })

  it('offers one main button, one secondary, and the mini-window under « Plus d’options », for a site that cannot be found or refuses', () => {
    for (const name of ['ERR_NAME_NOT_RESOLVED', 'ERR_CONNECTION_REFUSED']) {
      const page = renderErrorPage({ kind: 'load', url: 'https://exemple.fr/', name, nonce: 'n' }).body
      const actions = page.slice(page.indexOf('class="actions"'), page.indexOf('</div>', page.indexOf('class="actions"')))
      expect(actions, name).toContain(`<a class="button" href="${errorActionUrl('retry', 'n')}" autofocus>Réessayer</a>`)
      expect(actions, name).toContain(`<a class="quiet" href="${errorActionUrl('copy-address', 'n')}">Copier l’adresse</a>`)
      expect(actions, name).not.toContain('open-mini-window')
      expect(page, name).toMatch(/<details class="more"><summary>.{0,400}<span>Plus d’options<\/span><\/summary><div><a class="link" href="[^"]*open-mini-window[^"]*">/)
      expect(page, name).not.toContain('toggle-blocker')
    }
  })

  it('offers « Désactiver le bloqueur pour ce site » on the page of a blocked address, as its main button, and nowhere else', () => {
    const blocked = renderErrorPage({ kind: 'load', url: 'https://ads.example/x', name: 'ERR_BLOCKED_BY_CLIENT', nonce: 'n', canGoBack: true }).body
    expect(blocked).toContain(`<a class="button" href="${errorActionUrl('toggle-blocker', 'n')}">Désactiver le bloqueur pour ce site</a>`)
    expect(blocked).toContain(`<a class="quiet" href="${errorActionUrl('back', 'n')}">Retour</a>`)
    expect(blocked).toContain('Le bloqueur a arrêté cette adresse.')
    // With nothing to go back to, the secondary button tries again.
    expect(renderErrorPage({ kind: 'load', url: 'https://ads.example/x', name: 'ERR_BLOCKED_BY_CLIENT', nonce: 'n' }).body).toContain(`<a class="quiet" href="${errorActionUrl('retry', 'n')}">`)
    for (const name of ['ERR_NAME_NOT_RESOLVED', 'ERR_CONNECTION_REFUSED', 'ERR_INTERNET_DISCONNECTED', 'ERR_BLOCKED_BY_RESPONSE', 'ERR_FAILED']) {
      expect(renderErrorPage({ kind: 'load', url: 'https://exemple.fr/', name, nonce: 'n' }).body, name).not.toContain('toggle-blocker')
    }
    expect(renderErrorPage({ kind: 'status', url: 'https://exemple.fr/', status: 404, nonce: 'n', canGoBack: false, at: 0 }).body).not.toContain('toggle-blocker')
  })

  it('says the computer is offline, what to check and that the page reloads by itself, with « Réessayer » alone and focused (mockup T04b)', () => {
    const page = renderErrorPage({ kind: 'load', url: 'https://exemple.fr/', name: 'ERR_INTERNET_DISCONNECTED', nonce: 'n' }).body
    expect(page).toContain(`<a class="button" href="${errorActionUrl('retry', 'n')}" autofocus>Réessayer</a>`)
    expect(page).not.toContain('copy-address')
    expect(page).not.toContain('open-mini-window')
    expect(page).not.toContain('Plus d’options')
    expect(page).toContain('Si vous utilisez un VPN ou un proxy')
    expect(page).toContain('La page s’actualisera seule quand la connexion reviendra.')
    // A network that changed is not « no network »: nothing reloads by itself there, and the page does not say it does.
    expect(renderErrorPage({ kind: 'load', url: 'https://exemple.fr/', name: 'ERR_NETWORK_CHANGED', nonce: 'n' }).body).not.toContain('actualisera seule')
  })

  it('escapes what comes from the address: a hostile address cannot inject markup', () => {
    const page = renderErrorPage({ kind: 'load', url: 'http://<img src=x onerror=alert(1)>/', name: 'ERR_CONNECTION_REFUSED', nonce: 'n' })
    expect(page.body).not.toContain('<img')
    expect(page.body).toContain('&lt;img')
    expect(page.head).not.toContain('<img')
    expect(page.head).toContain('&lt;img')
  })

  // Every value of the markup is escaped; should one ever not be, the page still runs and loads nothing.
  it('gives every page a policy that allows its own style and nothing else, before the style', () => {
    const models: ErrorPageModel[] = [
      { kind: 'load', url: 'https://exemple.fr/', name: 'ERR_CONNECTION_REFUSED', nonce: 'n' },
      { kind: 'certificate', url: 'https://exemple.fr/', name: 'ERR_CERT_DATE_INVALID', nonce: 'n', canGoBack: false, certificate: null },
      { kind: 'crash', url: 'https://exemple.fr/', reason: 'crashed', nonce: 'n' }
    ]
    for (const model of models) {
      const { head, body } = renderErrorPage(model)
      const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(head)?.[1]
      expect(policy, model.kind).toBe("default-src 'none'; style-src 'unsafe-inline'")
      expect(head.indexOf('Content-Security-Policy')).toBeLessThan(head.indexOf('<style>'))
      // Nothing of the page needs more: no script, no picture loaded, no handler in an attribute.
      expect(`${head}${body}`).not.toMatch(/<script|<img|<iframe|<link|\son[a-z]+=|url\(/i)
    }
    expect(errorPageDocument(models[2]!)).toContain(ERROR_PAGE_POLICY)
  })

  it('follows the system appearance, light and dark', () => {
    const { head } = renderErrorPage({ kind: 'load', url: 'https://exemple.fr/', name: 'ERR_FAILED', nonce: 'n' })
    expect(head).toContain('color-scheme')
    // Both appearances come from the design tokens: `light-dark()` reads the colour scheme the page declares (light and dark).
    expect(head).toContain('color-scheme: light dark')
    expect(head).toContain('light-dark(')
  })
})

describe('the certificate page', () => {
  const base = { kind: 'certificate' as const, url: 'https://auto-signe.test/', name: 'ERR_CERT_AUTHORITY_INVALID', nonce: 'c3rt', canGoBack: true, certificate: facts }

  /** What is folded under « Avancé » (the end of the page), and what is read without unfolding anything. */
  const parts = (body: string): { open: string; advanced: string } => {
    const at = body.indexOf('<details class="advanced">')
    expect(at).toBeGreaterThan(0)
    return { open: body.slice(0, at), advanced: body.slice(at) }
  }

  it('says in plain words that the site did not prove its identity, and leads with « Revenir en lieu sûr », then « Réessayer » (planche erreur-certificat)', () => {
    const { open } = parts(renderErrorPage(base).body)
    expect(open).toContain('<h1>Ce site n’a pas pu prouver son identité</h1>')
    expect(open).toContain('La connexion avec <strong>auto-signe.test</strong> pourrait être lue ou modifiée en chemin.')
    expect(open).toContain('Vérifiez l’adresse si vous l’avez tapée')
    expect(open).toMatch(new RegExp(`<a class="button" href="lucium-error:back\\?n=c3rt" autofocus>Revenir en lieu sûr</a><a class="quiet" href="lucium-error:retry\\?n=c3rt">Réessayer</a>`))
    expect(open).toContain('class="ep-tile danger"')
    // No technical word before « Avancé ».
    expect(open).not.toMatch(/certificat|ERR_/i)
  })

  it('keeps the way on, the certificate, the technical name and the reason under « Avancé », folded', () => {
    const { open, advanced } = parts(renderErrorPage(base).body)
    expect(advanced).toContain('<span>Avancé</span>')
    expect(advanced).toContain(`<a class="proceed" href="${errorActionUrl('proceed', 'c3rt')}">Continuer vers auto-signe.test (non sécurisé)</a>`)
    expect(open).not.toContain(errorActionUrl('proceed', 'c3rt'))
    expect(advanced).toMatch(/autorité reconnue.*<span>Détails du certificat<\/span>.*sha256\/AAAA.*<span>Détails techniques<\/span>.*ERR_CERT_AUTHORITY_INVALID/s)
    expect(advanced).toContain('Autorité &lt;test&gt;')
  })

  it('puts the http address, when HTTPS was tried first, under « Avancé » too', () => {
    const { open, advanced } = parts(renderErrorPage({ ...base, name: 'ERR_CERT_REVOKED', http: 'http://auto-signe.test/' }).body)
    expect(advanced).toContain(errorActionUrl('http', 'c3rt'))
    expect(open).not.toContain(errorActionUrl('http', 'c3rt'))
    expect(renderErrorPage({ ...base, name: 'ERR_CERT_REVOKED' }).body).not.toContain(errorActionUrl('http', 'c3rt'))
  })

  it('offers no way on when the error cannot be bypassed', () => {
    for (const name of ['ERR_CERT_REVOKED', 'ERR_SSL_PINNED_KEY_NOT_IN_CERT_CHAIN', 'ERR_CERTIFICATE_TRANSPARENCY_REQUIRED']) {
      expect(canBypassCertificateError(name)).toBe(false)
      expect(renderErrorPage({ ...base, name }).body).not.toContain('lucium-error:proceed')
    }
    expect(canBypassCertificateError('ERR_CERT_AUTHORITY_INVALID')).toBe(true)
    expect(canBypassCertificateError('ERR_CONNECTION_REFUSED')).toBe(false)
  })

  it('offers no way on when the certificate was not seen: there is nothing to trust', () => {
    expect(renderErrorPage({ ...base, certificate: null }).body).not.toContain('lucium-error:proceed')
  })

  // The developer who opens a preproduction on .local, localhost or a private address learns how to open it without this page; a site of the internet
  // never gets the hint (nothing of the local network is trusted by its name alone).
  it('names Developer Mode on the page of a site of this machine or of the local network, and only there', () => {
    // No key in the sentence: the shortcut of the mode can be changed, and the page does not know the shortcuts.
    const hint = frenchSpaces('Le mode développeur, dans « Infos et réglages du site », l’ouvre sans cette page')
    for (const url of ['https://app.local:8443/', 'https://localhost:5173/', 'https://127.0.0.1:8443/', 'https://192.168.1.20/', 'https://[::1]:8443/']) {
      expect(isOwnNetworkUrl(url), url).toBe(true)
      expect(renderErrorPage({ ...base, url }).body, url).toContain(hint)
    }
    for (const url of ['https://auto-signe.test/', 'https://banque.example/', 'https://10.exemple.com/']) {
      expect(isOwnNetworkUrl(url), url).toBe(false)
      expect(renderErrorPage({ ...base, url }).body, url).not.toContain(hint)
    }
    // Nothing to open for an error nobody may click through.
    expect(renderErrorPage({ ...base, url: 'https://app.local/', name: 'ERR_CERT_REVOKED' }).body).not.toContain(hint)
  })

  it('offers the safe way and « Réessayer » even with no page to go back to: the safe way then leads to an empty page', () => {
    const alone = renderErrorPage({ ...base, canGoBack: false }).body
    expect(alone).toContain(errorActionUrl('back', 'c3rt'))
    expect(alone).toContain(errorActionUrl('retry', 'c3rt'))
  })
})

describe('the crash page', () => {
  const model = { kind: 'crash', url: 'https://exemple.fr/', reason: 'oom', nonce: 'cr4sh' } as const

  it('offers « Signaler un problème… » under the details where the window has that sheet, and nowhere else', () => {
    const offered = renderErrorPage({ ...model, canReport: true }).body
    expect(offered).toMatch(/Détails techniques.*Cela se répète\s\?.*<a class="link" href="lucium-error:report\?n=cr4sh">Signaler un problème…<\/a>/s)
    expect(parseErrorAction('lucium-error:report?n=cr4sh')).toEqual({ action: 'report', nonce: 'cr4sh' })
    expect(renderErrorPage(model).body).not.toContain('lucium-error:report')
    expect(renderErrorPage(model).body).not.toContain('Cela se répète')
  })

  it('offers « Ouvrir le gestionnaire de tâches » beside « Actualiser la page » where the window has one', () => {
    expect(renderErrorPage({ ...model, canOpenTasks: true }).body).toMatch(/href="lucium-error:reload\?n=cr4sh"[^>]*>Actualiser la page<\/a><a class="quiet" href="lucium-error:tasks\?n=cr4sh">Ouvrir le gestionnaire de tâches</)
    expect(renderErrorPage(model).body).not.toContain('lucium-error:tasks')
    expect(parseErrorAction('lucium-error:tasks?n=cr4sh')).toEqual({ action: 'tasks', nonce: 'cr4sh' })
  })

  it('says the tab stopped, what it costs in a banner, and offers to reload it', () => {
    const page = renderErrorPage(model)
    expect(page.body).toContain('Cette page s’est arrêtée')
    expect(page.body).toContain('manqué de mémoire')
    expect(page.body).toContain('Les onglets des autres sites ne sont pas touchés.')
    expect(page.body).toContain('<div class="ep-note">')
    expect(page.body).toContain('Ce qui était saisi et non envoyé dans un formulaire est perdu.')
    // The word of the engine is only under « Détails techniques ».
    expect(page.body).toMatch(/Détails techniques<\/span><\/summary><div><p class="code">oom<\/p>/)
    expect(page.body.match(/>oom</g)).toHaveLength(1)
    expect(page.body).toContain(`href="${errorActionUrl('reload', 'cr4sh')}"`)
  })

  // « killed » says the process was ended from outside: often the system short of memory, never for certain.
  it('names the likely cause of a process ended from outside, without saying it for certain', () => {
    const body = renderErrorPage({ ...model, reason: 'killed' }).body
    expect(body).toContain('L’onglet de <strong>exemple.fr</strong> a été arrêté de l’extérieur, souvent par ')
    expect(body).toContain('quand la mémoire manque.')
    expect(body.match(/>killed</g)).toHaveLength(1)
  })

  it('does not call a clean exit a crash', () => {
    expect(isCrash('clean-exit')).toBe(false)
    for (const reason of ['crashed', 'oom', 'killed', 'launch-failed', 'integrity-failure', 'abnormal-exit']) expect(isCrash(reason)).toBe(true)
    expect(describeCrash('something-new')).toMatch(/s’est arrêté/)
  })

  it('makes a complete document for the view that covers a dead page', () => {
    const html = errorPageDocument({ kind: 'crash', url: 'https://exemple.fr/', reason: 'crashed', nonce: 'n' })
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('<body><main>')
  })
})

describe('the page of a tab that does not answer', () => {
  const hung = { kind: 'hung', url: 'https://exemple.fr/lourd', nonce: 'h4ng' } as const

  it('says the page does not answer, names the site, and offers to reload it or to wait', () => {
    const page = renderErrorPage(hung)
    expect(page.body).toContain('Cette page ne répond plus')
    expect(page.body).toContain('<strong>exemple.fr</strong> ne répond plus')
    expect(page.body).toContain('ce message disparaît de lui-même')
    expect(page.body).toContain('Actualiser la page fait perdre')
    expect(page.body).toContain(`href="${errorActionUrl('reload', 'h4ng')}"`)
    expect(page.body).toContain(`href="${errorActionUrl('wait', 'h4ng')}"`)
    expect(page.title).toBe('exemple.fr')
  })

  // § 10: the frame of every error page: the address in monospace under the title, the main button first, the technical details folded and last.
  it('follows the frame of the other error pages: the address, « Recharger » then « Attendre », the details folded at the end', () => {
    const body = renderErrorPage(hung).body
    expect(body).toContain('<span>https://exemple.fr/lourd</span></p>')
    expect(body.indexOf('class="ep-addr"')).toBeLessThan(body.indexOf('<ul>'))
    // ↵ must not reload a page that only stopped answering: what was typed in it would be lost.
    expect(body).not.toContain('autofocus')
    expect(body.indexOf(errorActionUrl('reload', 'h4ng'))).toBeLessThan(body.indexOf(errorActionUrl('wait', 'h4ng')))
    expect(body).toMatch(/<\/div><div class="folds"><details><summary>.{0,400}<span>Détails techniques<\/span><\/summary><div><p class="code">unresponsive<\/p><\/div><\/details><\/div><\/main>$/)
    // The text is escaped: an address cannot bring markup into the page.
    expect(renderErrorPage({ ...hung, url: 'https://exemple.fr/<b>x</b>' }).body).not.toContain('<b>x</b>')
  })

  it('is written in English too, with the same buttons', () => {
    setLanguage('en')
    try {
      const page = renderErrorPage(hung)
      expect(page.body).toContain('Technical details')
      expect(page.body).toContain('This page is not responding')
      expect(page.body).toContain('<strong>exemple.fr</strong> is not responding')
      expect(page.body).toContain('Wait')
      expect(page.body).not.toContain('ne répond')
      expect(page.body).toContain(errorActionUrl('reload', 'h4ng'))
      expect(page.body).toContain(errorActionUrl('wait', 'h4ng'))
    } finally {
      setLanguage('fr')
    }
  })

  it('makes a complete document for the view that covers the page', () => {
    expect(errorPageDocument(hung).startsWith('<!doctype html>')).toBe(true)
  })
})

describe('the buttons', () => {
  it('round-trips an action and its nonce', () => {
    expect(parseErrorAction(errorActionUrl('proceed', 'abc123'))).toEqual({ action: 'proceed', nonce: 'abc123' })
    expect(parseErrorAction(errorActionUrl('wait', 'abc123'))).toEqual({ action: 'wait', nonce: 'abc123' })
  })

  it('refuses anything that is not one of ours', () => {
    expect(parseErrorAction('https://exemple.fr/retry?n=abc')).toBeNull()
    expect(parseErrorAction('lucium-error:explode?n=abc')).toBeNull()
    expect(parseErrorAction('lucium-error:retry')).toBeNull()
    expect(parseErrorAction('lucium-error:retry?n=')).toBeNull()
  })
})

describe('certificate exceptions', () => {
  const session = {}

  it('trusts a certificate for the host it was accepted on, in the session it was accepted in', () => {
    const exceptions = new CertificateExceptions()
    expect(exceptions.isAllowed(session, 'auto-signe.test', 'sha256/AAAA')).toBe(false)
    exceptions.allow(session, 'auto-signe.test', 'sha256/AAAA')
    expect(exceptions.isAllowed(session, 'auto-signe.test', 'sha256/AAAA')).toBe(true)
    expect(exceptions.isAllowed(session, 'AUTO-SIGNE.test', 'sha256/AAAA')).toBe(true)
  })

  it('does not extend to another host, a subdomain or another certificate', () => {
    const exceptions = new CertificateExceptions()
    exceptions.allow(session, 'auto-signe.test', 'sha256/AAAA')
    expect(exceptions.isAllowed(session, 'autre.test', 'sha256/AAAA')).toBe(false)
    expect(exceptions.isAllowed(session, 'www.auto-signe.test', 'sha256/AAAA')).toBe(false)
    expect(exceptions.isAllowed(session, 'auto-signe.test', 'sha256/BBBB')).toBe(false)
  })

  it('does not reach another session: a private window starts without exceptions', () => {
    const exceptions = new CertificateExceptions()
    exceptions.allow(session, 'auto-signe.test', 'sha256/AAAA')
    expect(exceptions.isAllowed({}, 'auto-signe.test', 'sha256/AAAA')).toBe(false)
  })

  it('ignores an empty host or fingerprint instead of trusting everything', () => {
    const exceptions = new CertificateExceptions()
    exceptions.allow(session, '', 'sha256/AAAA')
    exceptions.allow(session, 'auto-signe.test', '')
    expect(exceptions.isAllowed(session, '', 'sha256/AAAA')).toBe(false)
    expect(exceptions.isAllowed(session, 'auto-signe.test', '')).toBe(false)
  })

  it('remembers the hosts whose page came over a certificate let through, per session and whatever the case', () => {
    const exceptions = new CertificateExceptions()
    expect(exceptions.isUntrusted(session, 'app.local')).toBe(false)
    exceptions.markUntrusted(session, 'App.Local')
    expect(exceptions.isUntrusted(session, 'app.local')).toBe(true)
    expect(exceptions.isUntrusted(session, 'api.app.local')).toBe(false)
    expect(exceptions.isUntrusted({}, 'app.local')).toBe(false)
    exceptions.markUntrusted(session, '')
    expect(exceptions.isUntrusted(session, '')).toBe(false)
  })

  it('keys by the host name without the port', () => {
    expect(exceptionHost('https://Auto-Signe.test:8443/x')).toBe('auto-signe.test')
    expect(exceptionHost('pas une adresse')).toBe('')
  })
})

describe('the local network', () => {
  it('knows the names and the addresses of the local network, and not the machine itself', () => {
    for (const host of ['homeassistant.local', 'NAS.LAN', 'box.home.arpa', '192.168.1.80', '10.0.0.5', '172.16.0.1', '172.31.255.1', '169.254.3.4', 'fe80::1', 'fd1f:6101:4d68::1', '[fd00::2]']) expect(isLocalNetworkHost(host), host).toBe(true)
    for (const host of ['example.com', 'localhost', '127.0.0.1', '::1', '172.32.0.1', '172.15.0.1', '8.8.8.8', 'locally.example', 'local.example.com']) expect(isLocalNetworkHost(host), host).toBe(false)
  })

  it('names the permission of macOS when a device of the local network cannot be reached, and only then', () => {
    expect(describeLoadError('ERR_ADDRESS_UNREACHABLE', 'x', true).hints[0]).toMatch(/Réseau local/)
    expect(describeLoadError('ERR_ADDRESS_UNREACHABLE', 'x', false).hints.join(' ')).not.toMatch(/Réseau local/)
    expect(describeLoadError('ERR_NAME_NOT_RESOLVED', 'x', true).hints.join(' ')).not.toMatch(/Réseau local/)
  })

  it('puts it in the page of a device of the local network, not in the page of a site of the Internet', () => {
    const page = (url: string) => renderErrorPage({ kind: 'load', url, name: 'ERR_ADDRESS_UNREACHABLE', nonce: 'n' }).body
    expect(page('https://homeassistant.local:8123/dashboard')).toMatch(/Réseau local/)
    expect(page('https://example.com/')).not.toMatch(/Réseau local/)
  })
})

describe('the button of the local network', () => {
  it('is an action the engine knows, and the address it opens is a constant', () => {
    expect(parseErrorAction(errorActionUrl('network-settings', 'n1'))).toEqual({ action: 'network-settings', nonce: 'n1' })
    expect(LOCAL_NETWORK_SETTINGS_URL).toBe('x-apple.systempreferences:com.apple.preference.security?Privacy_LocalNetwork')
  })

  it('is offered only for a device of the local network that macOS refuses', () => {
    expect(isLocalNetworkFailure('ERR_ADDRESS_UNREACHABLE', 'https://homeassistant.local:8123/x')).toBe(true)
    expect(isLocalNetworkFailure('ERR_ADDRESS_UNREACHABLE', 'https://example.com/')).toBe(false)
    expect(isLocalNetworkFailure('ERR_NAME_NOT_RESOLVED', 'https://homeassistant.local/')).toBe(false)
    const local = renderErrorPage({ kind: 'load', url: 'https://192.168.1.80:8123/', name: 'ERR_ADDRESS_UNREACHABLE', nonce: 'abc' }).body
    expect(local).toContain(`href="${errorActionUrl('network-settings', 'abc')}"`)
    expect(local).toContain(frenchSpaces('Ouvrir les réglages « Réseau local »'))
    const web = renderErrorPage({ kind: 'load', url: 'https://example.com/', name: 'ERR_ADDRESS_UNREACHABLE', nonce: 'abc' }).body
    expect(web).not.toContain('network-settings')
  })
})

describe('a proxy that does not answer while an extension drives it', () => {
  it.each(['ERR_PROXY_CONNECTION_FAILED', 'ERR_TUNNEL_CONNECTION_FAILED'])('names the extension instead of the settings of the system (%s)', (name) => {
    const hints = describeLoadError(name, 'exemple.fr', false, 'Mon VPN').hints.join(' ')
    expect(hints).toContain('Mon VPN')
    expect(hints).not.toContain('réglages du proxy de votre système')
    expect(describeLoadError(name, 'exemple.fr').hints.join(' ')).toContain('réglages du proxy de votre système')
  })

  it('says nothing of the extension for a failure that is not the proxy’s', () => {
    expect(describeLoadError('ERR_NAME_NOT_RESOLVED', 'x', false, 'Mon VPN')).toEqual(describeLoadError('ERR_NAME_NOT_RESOLVED', 'x'))
  })
})

describe('the page of a proxy an extension drives', () => {
  it.each(['fr', 'en', 'es'] as const)('names the button the page has in its advice, not an icon the sidebar no longer draws (%s)', (language) => {
    setLanguage(language)
    try {
      const advice = describeLoadError('ERR_PROXY_CONNECTION_FAILED', 'example.com', false, 'VPN').hints.join(' ')
      expect(advice).toContain(t('errpage.arreter-le-proxy'))
      expect(advice).not.toMatch(/bouclier|shield|escudo/i)
    } finally {
      setLanguage('fr')
    }
  })

  const model = { kind: 'load', url: 'https://x.example/', name: 'ERR_PROXY_CONNECTION_FAILED', nonce: 'n1' } as const

  it('offers to stop it, and only there', () => {
    const href = `href="${errorActionUrl('stop-proxy', 'n1')}"`
    expect(renderErrorPage({ ...model, proxyExtension: 'VPN' }).body).toContain(href)
    expect(renderErrorPage(model).body).not.toContain(href)
    expect(renderErrorPage({ ...model, name: 'ERR_NAME_NOT_RESOLVED', proxyExtension: 'VPN' }).body).not.toContain(href)
    expect(parseErrorAction(errorActionUrl('stop-proxy', 'n1'))).toEqual({ action: 'stop-proxy', nonce: 'n1' })
  })
})
