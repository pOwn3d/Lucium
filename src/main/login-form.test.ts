import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { fillScript, loginToolkit, parseFillOutcome, type FillPlan } from '@shared/login-form'

// (This test is in src/main because it runs the page code in a node `vm`; the code itself is src/shared/login-form.ts.)
// A stand-in for the DOM: just the members the page code uses. The page code is run as the source `fillScript` builds (as the page runs it)
// in a context that has nothing else, so a variable the functions took from their module would be a ReferenceError here.

class FakeElement {
  attrs: Record<string, string> = {}
  getAttribute(name: string): string | null {
    return Object.hasOwn(this.attrs, name) ? this.attrs[name]! : null
  }
}
class FakeForm extends FakeElement {}
class FakeInput extends FakeElement {
  type = 'text'
  name = ''
  id = ''
  form: FakeForm | null = null
  disabled = false
  readOnly = false
  isConnected = true
  shown = true
  box = { width: 200, height: 30, right: 300, bottom: 50 }
  events: string[] = []
  #value = ''
  get value(): string {
    return this.#value
  }
  set value(v: string) {
    this.#value = String(v)
  }
  checkVisibility(): boolean {
    return this.shown
  }
  getClientRects(): number[] {
    return this.shown ? [1] : []
  }
  getBoundingClientRect() {
    return this.box
  }
  dispatchEvent(event: { type: string }): boolean {
    this.events.push(event.type)
    return true
  }
}

class FakeRoot {
  constructor(private readonly inputs: FakeInput[]) {}
  querySelectorAll(selector: string): FakeInput[] {
    return selector === 'input' ? this.inputs : []
  }
}

/** A button that submits a form: inside it, or tied to it from elsewhere by a `form` attribute (the DOM gives its owner either way). */
class FakeButton extends FakeElement {
  constructor(
    readonly form: FakeForm | null,
    formaction: string
  ) {
    super()
    this.attrs['formaction'] = formaction
  }
}

/** A button of a form, for the words it shows. */
class FakeSubmit extends FakeElement {
  constructor(
    readonly form: FakeForm | null,
    readonly textContent: string
  ) {
    super()
  }
}

interface Page {
  submits?: FakeSubmit[]
  /** The elements of the page that carry a `formaction`. */
  buttons?: FakeButton[]
  inputs: FakeInput[]
  hosts: Array<{ shadowRoot: FakeRoot }>
  origin: string
  top: 'self' | 'other'
}

function input(patch: Partial<FakeInput> & { autocomplete?: string; placeholder?: string } = {}): FakeInput {
  const { autocomplete, placeholder, ...rest } = patch
  const el = new FakeInput()
  Object.assign(el, rest)
  if (autocomplete) el.attrs['autocomplete'] = autocomplete
  if (placeholder) el.attrs['placeholder'] = placeholder
  return el
}

function signInForm(extra: Partial<FakeInput> = {}) {
  const form = new FakeForm()
  const user = input({ type: 'text', name: 'email', form })
  const password = input({ type: 'password', name: 'pw', form, ...extra })
  return { form, user, password }
}

function world(page: Partial<Page> & { inputs: FakeInput[] }) {
  const win: Record<string, unknown> = { scrollX: 0, scrollY: 0, location: { origin: page.origin ?? 'https://example.com' } }
  win['top'] = page.top === 'other' ? { other: true } : win
  const doc = {
    baseURI: `${page.origin ?? 'https://example.com'}/login`,
    querySelectorAll: (selector: string) => (selector === 'input' ? page.inputs : selector === '[formaction]' ? (page.buttons ?? []) : selector === '*' ? (page.hosts ?? []) : (page.submits ?? []))
  }
  return { window: win, document: doc, Element: FakeElement, HTMLInputElement: FakeInput, Event: class { constructor(readonly type: string) {} }, URL }
}

const PLAN: FillPlan = { origin: 'https://example.com', username: 'ana@example.com', password: 'p4ss-secret' }
const run = (page: Parameters<typeof world>[0], plan: FillPlan = PLAN): unknown => runInNewContext(fillScript(plan), world(page))

describe('filling a sign-in form', () => {
  it('writes the username and the password, and tells the page as typing does', () => {
    const { user, password } = signInForm()
    expect(run({ inputs: [user, password] })).toEqual({ ok: true, username: true })
    expect(user.value).toBe('ana@example.com')
    expect(password.value).toBe('p4ss-secret')
    expect(user.events).toEqual(['input', 'change'])
    expect(password.events).toEqual(['input', 'change'])
  })

  it('writes through the native setter: a field whose value the page has trapped does not see the secret before the events', () => {
    const { user, password } = signInForm()
    const leaked: string[] = []
    Object.defineProperty(password, 'value', { get: () => '', set: (v: string) => void leaked.push(v), configurable: true })
    run({ inputs: [user, password] })
    expect(leaked).toEqual([])
    expect(FakeInput.prototype.hasOwnProperty('value')).toBe(true)
  })

  it('fills only a password when the entry has no username, and only the password when no field takes the username', () => {
    const { user, password } = signInForm()
    expect(run({ inputs: [user, password] }, { ...PLAN, username: '' })).toEqual({ ok: true, username: false })
    expect(user.value).toBe('')
    const alone = input({ type: 'password' })
    expect(run({ inputs: [alone] })).toEqual({ ok: true, username: false })
    expect(alone.value).toBe('p4ss-secret')
  })

  it('takes the plan as data: quotes, markup and line separators in a value are the value', () => {
    const { user, password } = signInForm()
    const nasty = '"); throw 1; //</script> ${x}`\\'
    expect(run({ inputs: [user, password] }, { ...PLAN, username: nasty, password: nasty })).toEqual({ ok: true, username: true })
    expect(user.value).toBe(nasty)
    expect(password.value).toBe(nasty)
  })

  it('picks the username by its hint, not by its place, and never a field after the password', () => {
    const form = new FakeForm()
    const hinted = input({ type: 'text', name: 'x', form, autocomplete: 'username' })
    const nearer = input({ type: 'text', name: 'zip', form })
    const password = input({ type: 'password', form })
    const after = input({ type: 'text', name: 'login', form })
    run({ inputs: [hinted, nearer, password, after] })
    expect([hinted.value, nearer.value, after.value]).toEqual(['ana@example.com', '', ''])
    const plain = signInForm()
    const search = input({ type: 'search', form: plain.form })
    run({ inputs: [search, plain.user, plain.password] })
    expect([search.value, plain.user.value]).toEqual(['', 'ana@example.com'])
  })

  it('takes no username from a field that comes after the password', () => {
    const form = new FakeForm()
    const password = input({ type: 'password', form })
    const after = input({ type: 'text', name: 'login', form, autocomplete: 'username' })
    expect(run({ inputs: [password, after] })).toEqual({ ok: true, username: false })
    expect(after.value).toBe('')
    expect(password.value).toBe('p4ss-secret')
  })

  it.each<[string, Parameters<typeof input>[0]]>([
    ['declared a one-time code', { name: 'x', autocomplete: 'one-time-code' }],
    ['declared a password shown as text', { name: 'x', autocomplete: 'current-password' }],
    ['named token', { name: 'token' }],
    ['with a pin id', { id: 'userPin' }],
    ['named otp', { name: 'totp' }],
    ['with a code placeholder', { placeholder: 'Code à 6 chiffres' }],
    ['with a verification placeholder', { placeholder: 'Vérification' }],
    ['with a Spanish code placeholder', { placeholder: 'Código' }]
  ])('never takes as username a field %s', (_what, patch) => {
    // Alone before the password: nothing takes the username.
    const form = new FakeForm()
    const secret = input({ type: 'text', form, ...patch })
    const password = input({ type: 'password', form })
    expect(run({ inputs: [secret, password] })).toEqual({ ok: true, username: false })
    expect(secret.value).toBe('')
    // Nearer to the password than an unhinted field: the other one is taken.
    const other = input({ type: 'text', name: 'x', form })
    run({ inputs: [other, secret, password] })
    expect([other.value, secret.value]).toEqual(['ana@example.com', ''])
  })

  it.each<[string, Parameters<typeof input>[0]]>([
    ['declared username', { name: 'pin', autocomplete: 'username' }],
    ['declared email', { name: 'token', autocomplete: 'email' }],
    ['of type email', { type: 'email', placeholder: 'E-mail (un code vous sera envoyé)' }],
    ['whose name only contains such a word', { name: 'shipping' }]
  ])('still takes as username a field %s', (_what, patch) => {
    const form = new FakeForm()
    const user = input({ type: 'text', form, ...patch })
    const password = input({ type: 'password', form })
    expect(run({ inputs: [user, password] })).toEqual({ ok: true, username: true })
    expect(user.value).toBe('ana@example.com')
  })

  it('leaves the fields of another form alone', () => {
    const a = signInForm()
    const b = signInForm()
    run({ inputs: [a.user, a.password, b.user, b.password] })
    expect([a.password.value, b.user.value, b.password.value]).toEqual(['p4ss-secret', '', ''])
  })

  it('reads a form with no <form> element, and the open shadow trees', () => {
    const user = input({ type: 'email' })
    const password = input({ type: 'password' })
    expect(run({ inputs: [user, password] })).toEqual({ ok: true, username: true })
    const inner = input({ type: 'password' })
    expect(run({ inputs: [], hosts: [{ shadowRoot: new FakeRoot([inner]) }] })).toEqual({ ok: true, username: false })
    expect(inner.value).toBe('p4ss-secret')
  })

  it('looks at no more than 300 fields', () => {
    const many = Array.from({ length: 400 }, () => input({ type: 'text' }))
    const password = input({ type: 'password' })
    expect(run({ inputs: [...many, password] })).toEqual({ ok: false, reason: 'no-form' })
    expect(password.value).toBe('')
  })
})

describe('what it never fills', () => {
  it('a field the user cannot see: hidden, tiny, outside the page, disabled, read-only', () => {
    const cases: Array<Partial<FakeInput>> = [{ shown: false }, { type: 'hidden' }, { box: { width: 1, height: 1, right: 5, bottom: 5 } }, { box: { width: 200, height: 30, right: -10, bottom: 20 } }, { disabled: true }, { readOnly: true }, { isConnected: false }]
    for (const patch of cases) {
      const { user, password } = signInForm(patch)
      expect(run({ inputs: [user, password] }), JSON.stringify(patch)).toEqual({ ok: false, reason: 'no-form' })
      expect(password.value).toBe('')
    }
  })

  it('a hidden username field is left empty while the visible password is filled', () => {
    const { user, password } = signInForm()
    user.shown = false
    expect(run({ inputs: [user, password] })).toEqual({ ok: true, username: false })
    expect(user.value).toBe('')
  })

  it('a registration or change-password form', () => {
    const fresh = signInForm({ attrs: { autocomplete: 'new-password' } } as Partial<FakeInput>)
    fresh.password.attrs['autocomplete'] = 'new-password'
    expect(run({ inputs: [fresh.user, fresh.password] })).toEqual({ ok: false, reason: 'not-login' })
    expect(fresh.password.value).toBe('')

    const form = new FakeForm()
    const first = input({ type: 'password', form })
    const second = input({ type: 'password', form })
    expect(run({ inputs: [first, second] })).toEqual({ ok: false, reason: 'not-login' })

    const change = new FakeForm()
    const old = input({ type: 'password', form: change, autocomplete: 'current-password' })
    const next = input({ type: 'password', form: change, autocomplete: 'new-password' })
    expect(run({ inputs: [old, next] })).toEqual({ ok: false, reason: 'not-login' })
    expect([old.value, next.value, first.value, second.value]).toEqual(['', '', '', ''])
  })

  it('picks the current password among several when the page says which', () => {
    const form = new FakeForm()
    const hint = input({ type: 'password', form, autocomplete: 'current-password' })
    const other = input({ type: 'password', form })
    run({ inputs: [hint, other] })
    expect([hint.value, other.value]).toEqual(['p4ss-secret', ''])
  })

  it('a page that is not the origin of the entry, checked in the page itself', () => {
    const { user, password } = signInForm()
    expect(run({ inputs: [user, password], origin: 'https://example.com.evil.test' })).toEqual({ ok: false, reason: 'origin' })
    expect(run({ inputs: [user, password], origin: 'http://example.com' })).toEqual({ ok: false, reason: 'origin' })
    expect(run({ inputs: [user, password], origin: 'https://example.com:8443' })).toEqual({ ok: false, reason: 'origin' })
    expect([user.value, password.value]).toEqual(['', ''])
  })

  it('a frame', () => {
    const { user, password } = signInForm()
    expect(run({ inputs: [user, password], top: 'other' })).toEqual({ ok: false, reason: 'frame' })
    expect([user.value, password.value]).toEqual(['', ''])
  })

  it('a form that sends its fields to another origin, or to http, read from the attribute and not from what the page put on the form object', () => {
    // `data:` and `vbscript:` have no origin to compare: only `javascript:` (the page's own code) is let through besides the origin of the page.
    for (const action of ['https://evil.test/collect', 'http://example.com/login', '//evil.test/x', 'https://example.com.evil.test/', 'data:text/html,<p>x</p>', 'vbscript:msgbox(1)']) {
      const { form, user, password } = signInForm()
      form.attrs['action'] = action
      expect(run({ inputs: [user, password] }), action).toEqual({ ok: false, reason: 'action' })
      expect(password.value).toBe('')
    }
    for (const action of ['', '/session', 'login', 'https://example.com/session', 'javascript:void(0)']) {
      const { form, user, password } = signInForm()
      form.attrs['action'] = action
      expect(run({ inputs: [user, password] }), action).toEqual({ ok: true, username: true })
    }
    // A field named "action" (or "getAttribute") makes form.action (form.getAttribute) that field: the attribute is read the other way.
    const { form, user, password } = signInForm()
    form.attrs['action'] = 'https://evil.test/collect'
    Object.assign(form, { action: 'https://example.com/ok', getAttribute: 'clobbered' })
    expect(run({ inputs: [user, password] })).toEqual({ ok: false, reason: 'action' })
  })

  // Markup injected into a page that allows no script: a button whose `formaction` replaces the action of the form it submits.
  it('a form one of whose buttons sends its fields to another origin, the button inside the form or tied to it from elsewhere', () => {
    for (const formaction of ['https://evil.test/collect', 'http://example.com/login', '//evil.test/x', ' https://evil.test/padded ', 'data:text/html,<p>x</p>', 'vbscript:msgbox(1)']) {
      const { form, user, password } = signInForm()
      form.attrs['action'] = '/session'
      expect(run({ inputs: [user, password], buttons: [new FakeButton(form, '/session'), new FakeButton(form, formaction)] }), formaction).toEqual({ ok: false, reason: 'action' })
      expect([user.value, password.value]).toEqual(['', ''])
    }
    for (const formaction of ['', '/session/sso', 'https://example.com/other', 'javascript:void(0)']) {
      const { form, user, password } = signInForm()
      expect(run({ inputs: [user, password], buttons: [new FakeButton(form, formaction)] }), formaction).toEqual({ ok: true, username: true })
    }
    // The button of another form, or of no form, sends nothing of this one.
    const { user, password } = signInForm()
    expect(run({ inputs: [user, password], buttons: [new FakeButton(new FakeForm(), 'https://evil.test/collect'), new FakeButton(null, 'https://evil.test/collect')] })).toEqual({ ok: true, username: true })
  })

  it('a page with no password field', () => {
    expect(run({ inputs: [input({ type: 'text' })] })).toEqual({ ok: false, reason: 'no-form' })
    expect(run({ inputs: [] })).toEqual({ ok: false, reason: 'no-form' })
  })
})

// The first step of a sign-in in two steps: the page asks for the identifier only, the password comes on the next screen.
describe('a sign-in page that asks for the identifier first', () => {
  const step = (patch: Parameters<typeof input>[0] = { autocomplete: 'username' }, attrs: Record<string, string> = {}) => {
    const form = new FakeForm()
    Object.assign(form.attrs, attrs)
    return { form, user: input({ type: 'text', form, ...patch }) }
  }
  const filled = { ok: true, username: true }
  const nothing = { ok: false, reason: 'no-form' }

  it('writes the identifier, and never the password', () => {
    for (const autocomplete of ['username', 'webauthn', 'username webauthn']) {
      const { user } = step({ autocomplete })
      expect(run({ inputs: [user] }), autocomplete).toEqual(filled)
      expect(user.value).toBe('ana@example.com')
      expect(user.events).toEqual(['input', 'change'])
    }
    const loose = input({ autocomplete: 'username' })
    expect(run({ inputs: [loose] })).toEqual(filled)
  })

  it('writes it into the only e-mail or text field of a form that says it signs in', () => {
    for (const attrs of <Array<Record<string, string>>>[{ action: '/login' }, { id: 'signin-form' }, { name: 'connexion' }, { 'aria-label': 'Sign in' }, { class: 'auth_form' }, { action: '/sessions' }]) {
      const { user } = step({ type: 'email' }, attrs)
      expect(run({ inputs: [user] }), JSON.stringify(attrs)).toEqual(filled)
    }
  })

  it('a password field the page keeps hidden for the next step does not stop it, and stays empty', () => {
    const { form, user } = step()
    const later = input({ type: 'password', form, shown: false })
    expect(run({ inputs: [user, later] })).toEqual(filled)
    expect(later.value).toBe('')
  })

  it('writes nothing next to a password field on screen, even one that cannot be typed in yet', () => {
    for (const patch of [{ readOnly: true }, { disabled: true }]) {
      const { form, user } = step()
      expect(run({ inputs: [user, input({ type: 'password', form, ...patch })] }), JSON.stringify(patch)).toEqual(nothing)
      expect(user.value).toBe('')
    }
  })

  it('writes nothing into a field with no sign of a sign-in', () => {
    const { user } = step({ type: 'email', name: 'email' })
    expect(run({ inputs: [user] })).toEqual(nothing)
    const posted = step({ type: 'email' }, { action: '/contact' })
    expect(run({ inputs: [posted.user] })).toEqual(nothing)
    const loose = input({ type: 'email', name: 'login' })
    expect(run({ inputs: [loose] })).toEqual(nothing)
    expect([user.value, posted.user.value, loose.value]).toEqual(['', '', ''])
  })

  it('writes nothing into a registration, a newsletter or a forgotten password', () => {
    for (const attrs of <Array<Record<string, string>>>[{ action: '/signup' }, { id: 'register' }, { class: 'newsletter' }, { action: '/subscribe' }, { name: 'inscription' }, { action: '/password/forgot' }, { action: '/account/reset' }, { action: '/join' }, { 'aria-label': 'Create account' }]) {
      const { user } = step({ autocomplete: 'username' }, attrs)
      expect(run({ inputs: [user] }), JSON.stringify(attrs)).toEqual(nothing)
      expect(user.value).toBe('')
    }
    for (const label of ['Sign up', 'S’inscrire', 'Subscribe', 'Créer un compte']) {
      const { form, user } = step()
      expect(run({ inputs: [user], submits: [new FakeSubmit(form, label)] }), label).toEqual(nothing)
    }
    const field = step({ autocomplete: 'username', name: 'newsletter_email' })
    expect(run({ inputs: [field.user] })).toEqual(nothing)
  })

  it('does not read a sign-in into a word that only starts like one', () => {
    const cases: Array<[Parameters<typeof input>[0], Record<string, string>]> = [
      [{ type: 'text', name: 'q' }, { action: '/authors/search' }],
      [{ type: 'email' }, { class: 'author-contact' }],
      [{ type: 'text' }, { id: 'signing-form' }],
      [{ type: 'text' }, { id: 'logins-search' }],
      [{ type: 'text' }, { class: 'connexions-pro' }]
    ]
    for (const [patch, attrs] of cases) {
      const { user } = step(patch, attrs)
      expect(run({ inputs: [user] }), JSON.stringify(attrs)).toEqual(nothing)
      expect(user.value).toBe('')
    }
    for (const attrs of <Array<Record<string, string>>>[{ action: '/auth' }, { action: '/authentication' }, { id: 'authentification' }, { id: 'loginform' }, { id: 'signInForm' }]) {
      const { user } = step({ type: 'email' }, attrs)
      expect(run({ inputs: [user] }), JSON.stringify(attrs)).toEqual(filled)
    }
  })

  it('reads neither the query nor the fragment of the address a form is sent to as a sign of a sign-in', () => {
    for (const action of ['/search?session=abc', '/search?next=/login', '/search#login']) {
      const { user } = step({ type: 'text', name: 'q' }, { action })
      expect(run({ inputs: [user] }), action).toEqual(nothing)
      expect(user.value).toBe('')
    }
  })

  it('reads the buttons of a page that has no form around the field', () => {
    for (const label of ['Create account', 'Sign up']) {
      const user = input({ autocomplete: 'username' })
      expect(run({ inputs: [user], submits: [new FakeSubmit(null, label)] }), label).toEqual(nothing)
      // Without a form, a button of `type=button` is how such a page sends: it counts too.
      const scripted = new FakeSubmit(null, label)
      scripted.attrs['type'] = 'button'
      expect(run({ inputs: [user], submits: [scripted] }), label).toEqual(nothing)
      expect(user.value).toBe('')
    }
    // The button of some form says nothing about a field outside it.
    const user = input({ autocomplete: 'username' })
    expect(run({ inputs: [user], submits: [new FakeSubmit(new FakeForm(), 'Subscribe'), new FakeSubmit(null, 'Next')] })).toEqual(filled)
  })

  it('writes nothing into a reset, a recovery or a subscription, in French and in Spanish too', () => {
    for (const action of ['/auth/reinitialisation', '/auth/recuperation', '/auth/restablecer']) {
      const { user } = step({ autocomplete: 'username' }, { action })
      expect(run({ inputs: [user] }), action).toEqual(nothing)
    }
    for (const label of ['Réinitialiser', 'S’abonner', 'Récupérer mon accès', 'Recuperar', 'Restablecer']) {
      const { form, user } = step({ autocomplete: 'username' }, { action: '/login' })
      expect(run({ inputs: [user], submits: [new FakeSubmit(form, label)] }), label).toEqual(nothing)
      expect(user.value).toBe('')
    }
  })

  // Each on a form that says it signs in and on a page with no form: only the word refuses.
  const refusedByLabel = (label: string) => {
    const { form, user } = step({ autocomplete: 'username' }, { action: '/login' })
    expect(run({ inputs: [user], submits: [new FakeSubmit(form, label)] }), label).toEqual(nothing)
    const loose = input({ autocomplete: 'username' })
    expect(run({ inputs: [loose], submits: [new FakeSubmit(null, label)] }), `${label} (no form)`).toEqual(nothing)
    expect([user.value, loose.value]).toEqual(['', ''])
  }

  it.each(['Crear cuenta', 'Crea tu cuenta', 'Cree una cuenta', 'Créez mon compte', 'Crée un compte', 'Créons votre compte', 'Création de compte'])('reads « %s » as a registration', refusedByLabel)

  it.each(['Regístrate', 'Suscríbete', 'Suscripción', 'Inscríbete', 'Únete', 'Unirse', 'Apúntate', 'Darse de alta', 'Rejoignez-nous', 'Rejoindre'])('reads « %s » as a registration or a subscription', refusedByLabel)

  it.each(['Réinitialisez', 'Restablezca su contraseña', 'Contraseña perdida', 'Mot de passe perdu', 'Lost your password?'])('reads « %s » as a recovery', refusedByLabel)

  it.each<[string, Record<string, string>]>([
    ['the WordPress lost password form', { id: 'lostpasswordform' }],
    ['its address', { action: '/wp-login.php?action=lostpassword' }],
    ['a French address', { action: '/connexion/mot-de-passe-perdu' }],
    ['an accented name', { 'aria-label': 'Création de compte', class: 'login-form' }],
    ['a camelCase class', { class: 'crearCuenta login' }]
  ])('writes nothing into %s', (_what, attrs) => {
    const { user } = step({ autocomplete: 'username' }, attrs)
    expect(run({ inputs: [user], submits: [] })).toEqual(nothing)
    expect(user.value).toBe('')
  })

  it.each<[string, string, Parameters<typeof input>[0]]>([
    ['a one-time code under a sign-in address', '/users/sign_in', { name: 'user[otp_attempt]', autocomplete: 'one-time-code' }],
    ['the second factor of a session', '/sessions/two-factor', { name: 'app_otp', autocomplete: 'one-time-code' }],
    ['a field named code', '/login/verify', { name: 'code' }],
    ['a text field that declares the current password', '/login', { autocomplete: 'current-password' }],
    ['a declared one-time code with a neutral name', '/login', { name: 'token', autocomplete: 'one-time-code' }],
    ['a text field that declares a new password', '/login', { autocomplete: 'new-password' }],
    ['a field named for a one-time password', '/login', { name: 'otp' }],
    ['a camelCase code', '/login', { id: 'smsCode' }],
    ['a password shown as text', '/login', { name: 'passwd' }],
    ['a password written in camelCase', '/login', { name: 'userPassWord' }]
  ])('writes nothing into %s', (_what, action, patch) => {
    const { user } = step(patch, { action })
    expect(run({ inputs: [user] })).toEqual(nothing)
    expect(user.value).toBe('')
  })

  it.each(['passcode', 'pincode', 'verificationcode', 'authcode', 'mfacode', 'smscode', 'securitycode', 'onetimecode', 'pin', 'mfa', '2fa', 'token', 'pwd', 'mdp', 'motdepasse', 'pass'])(
    'writes nothing into an undeclared field named %s',
    (name) => {
      const { user } = step({ type: 'text', name }, { action: '/login' })
      expect(run({ inputs: [user] })).toEqual(nothing)
      expect(user.value).toBe('')
    }
  )

  it.each<[string, Parameters<typeof input>[0]]>([
    ['a bracketed name', { name: 'user[pin]' }],
    ['a camelCase id', { id: 'accessToken' }],
    ['a compound name in two words', { name: 'pass_code' }],
    ['a compound name after a prefix', { name: 'user_mot_de_passe' }],
    ['capitals', { name: 'PIN' }]
  ])('reads the words of %s', (_what, patch) => {
    const { user } = step(patch, { action: '/login' })
    expect(run({ inputs: [user] })).toEqual(nothing)
    expect(user.value).toBe('')
  })

  it.each(['shipping', 'pinterest', 'postcode', 'passenger_email', 'tokenizedUser'])('still fills a field named %s, which only contains a secret word', (name) => {
    const { user } = step({ type: 'text', name }, { action: '/login' })
    expect(run({ inputs: [user] })).toEqual(filled)
  })

  it.each(['username', 'webauthn'])('lets a field declared %s win over its name', (autocomplete) => {
    for (const name of ['pin', 'token', 'user_pass']) {
      const { user } = step({ name, autocomplete })
      expect(run({ inputs: [user] }), name).toEqual(filled)
    }
  })

  it.each(['username', 'email', 'user[login]', 'unicode_id', 'barcodeUser'])('still fills a sign-in field named %s', (name) => {
    const { user } = step({ type: 'text', name }, { action: '/users/sign_in' })
    expect(run({ inputs: [user] })).toEqual(filled)
  })

  it.each(['q', 'query', 'search', 'recherche', 'busqueda'])('writes nothing into a search field named %s under a sessions address', (name) => {
    const { user } = step({ type: 'text', name }, { action: '/sessions' })
    expect(run({ inputs: [user] })).toEqual(nothing)
    expect(user.value).toBe('')
  })

  it('writes nothing next to a new password the page keeps hidden, but goes on next to a hidden current one', () => {
    const { form, user } = step({ type: 'email' }, { action: '/account/login' })
    expect(run({ inputs: [user, input({ type: 'password', form, shown: false, autocomplete: 'new-password' })] })).toEqual(nothing)
    expect(user.value).toBe('')
    expect(run({ inputs: [user, input({ type: 'password', form, shown: false, autocomplete: 'current-password' })] })).toEqual(filled)
  })

  it.each(['Se connecter', 'Connexion', 'Iniciar sesión', 'Acceder', 'Siguiente', 'Continuar', 'Continuer', 'Suivant', 'Log In', 'Sign in', 'Next', 'Accéder à mon compte', 'Recuérdame', 'Remember me', 'Se souvenir de moi'])('still fills a sign-in whose button reads « %s »', (label) => {
    const { form, user } = step({ autocomplete: 'username' }, { action: '/login' })
    expect(run({ inputs: [user], submits: [new FakeSubmit(form, label)] })).toEqual(filled)
  })

  it('still fills real sign-in forms whose words only look like the refused ones', () => {
    for (const attrs of <Array<Record<string, string>>>[{ id: 'loginform', action: '/wp-login.php' }, { class: 'screen login', action: '/login' }, { class: 'credentials', action: '/sessions' }, { class: 'g-recaptcha', action: '/signin' }]) {
      const { user } = step({ type: 'text', name: 'log' }, attrs)
      expect(run({ inputs: [user] }), JSON.stringify(attrs)).toEqual(filled)
    }
  })

  it('writes nothing when several fields could take it', () => {
    const one = step()
    const two = step()
    expect(run({ inputs: [one.user, two.user] })).toEqual(nothing)
    const { form, user } = step({ type: 'email' }, { action: '/login' })
    const other = input({ type: 'text', form })
    expect(run({ inputs: [user, other] })).toEqual(nothing)
    const first = step({ type: 'email' }, { action: '/login' })
    const second = step({ type: 'email' }, { id: 'signin' })
    expect(run({ inputs: [first.user, second.user] })).toEqual(nothing)
    expect([one.user.value, user.value, other.value, first.user.value]).toEqual(['', '', '', ''])
  })

  it('writes nothing into a field the user cannot use, nor past the 300 fields it looks at', () => {
    for (const patch of [{ shown: false }, { disabled: true }, { readOnly: true }, { type: 'search' }]) {
      const { user } = step({ autocomplete: 'username', ...patch })
      expect(run({ inputs: [user] }), JSON.stringify(patch)).toEqual(nothing)
    }
    const { user } = step()
    const many = Array.from({ length: 300 }, () => input({ type: 'hidden' }))
    expect(run({ inputs: [user, ...many] })).toEqual(nothing)
    expect(user.value).toBe('')
  })

  it('keeps the other refusals: an entry with no identifier, another origin, a frame, a form sent elsewhere', () => {
    const { form, user } = step()
    expect(run({ inputs: [user] }, { ...PLAN, username: '' })).toEqual(nothing)
    expect(run({ inputs: [user], origin: 'http://example.com' })).toEqual({ ok: false, reason: 'origin' })
    expect(run({ inputs: [user], top: 'other' })).toEqual({ ok: false, reason: 'frame' })
    expect(run({ inputs: [user], buttons: [new FakeButton(form, 'https://evil.test/collect')] })).toEqual({ ok: false, reason: 'action' })
    form.attrs['action'] = 'https://evil.test/login'
    expect(run({ inputs: [user] })).toEqual({ ok: false, reason: 'action' })
    expect(user.value).toBe('')
  })
})

describe('reading a submitted form', () => {
  const kit = (inputs: FakeInput[]) => {
    const w = world({ inputs })
    return loginToolkit(w.window, w.document)
  }
  const globals = { Element: FakeElement, HTMLInputElement: FakeInput }
  Object.assign(globalThis, globals)

  it('gives the username and the password the user typed', () => {
    const { form, user, password } = signInForm()
    user.value = 'ana'
    password.value = 'typed-pw'
    expect(kit([user, password]).capture(form)).toEqual({ username: 'ana', password: 'typed-pw' })
  })

  it('never captures a code, a PIN or a token as the username', () => {
    for (const patch of [{ autocomplete: 'one-time-code' }, { name: 'token' }, { placeholder: 'Code PIN' }]) {
      const form = new FakeForm()
      const secret = input({ type: 'text', form, ...patch })
      secret.value = '123456'
      const password = input({ type: 'password', form })
      password.value = 'typed-pw'
      expect(kit([secret, password]).capture(form), JSON.stringify(patch)).toEqual({ username: '', password: 'typed-pw' })
    }
  })

  it('gives nothing without a typed password, or for a form that is not the submitted one', () => {
    const { form, user, password } = signInForm()
    user.value = 'ana'
    expect(kit([user, password]).capture(form)).toBeNull()
    const other = signInForm()
    other.password.value = 'pw'
    expect(kit([user, password, other.user, other.password]).capture(form)).toBeNull()
    expect(kit([user, password]).capture(null)).toBeNull()
  })

  it('prefers the new password of a registration, and gives nothing when two differ with no hint', () => {
    const form = new FakeForm()
    const user = input({ type: 'text', form })
    user.value = 'ana'
    const fresh = input({ type: 'password', form, autocomplete: 'new-password' })
    const confirm = input({ type: 'password', form, autocomplete: 'new-password' })
    fresh.value = 'new-pw'
    confirm.value = 'new-pw'
    expect(kit([user, fresh, confirm]).capture(form)).toEqual({ username: 'ana', password: 'new-pw' })
    confirm.value = 'mistyped'
    expect(kit([user, fresh, confirm]).capture(form)).toBeNull()
    const a = input({ type: 'password', form })
    const b = input({ type: 'password', form })
    a.value = 'one'
    b.value = 'two'
    expect(kit([a, b]).capture(form)).toBeNull()
  })

  it('does not read a password the user cannot see', () => {
    const { form, user, password } = signInForm({ shown: false })
    user.value = 'ana'
    password.value = 'pw'
    expect(kit([user, password]).capture(form)).toBeNull()
  })
})

describe('the answer of the page', () => {
  it('is trusted no further than its shape', () => {
    expect(parseFillOutcome({ ok: true, username: false })).toEqual({ ok: true, username: false })
    expect(parseFillOutcome({ ok: false, reason: 'origin' })).toEqual({ ok: false, reason: 'origin' })
    expect(parseFillOutcome({ ok: false, reason: 'made up' })).toBeNull()
    expect(parseFillOutcome({ ok: true })).toBeNull()
    expect(parseFillOutcome(null)).toBeNull()
    expect(parseFillOutcome('ok')).toBeNull()
  })
})

describe('a field that is drawn but cannot be seen', () => {
  const styled = (style: Record<string, string>) => {
    const { user, password } = signInForm()
    const w = world({ inputs: [user, password] })
    ;(w.window as Record<string, unknown>)['getComputedStyle'] = () => style
    return runInNewContext(fillScript(PLAN), w)
  }

  it('is not filled when faded or clipped away', () => {
    expect(styled({ opacity: '0.01' })).toEqual({ ok: false, reason: 'no-form' })
    expect(styled({ opacity: '1', clipPath: 'inset(100%)' })).toEqual({ ok: false, reason: 'no-form' })
    expect(styled({ opacity: '1', clip: 'rect(0px, 0px, 0px, 0px)' })).toEqual({ ok: false, reason: 'no-form' })
  })

  it('is filled when only rounded or slightly faded', () => {
    expect(styled({ opacity: '0.9', clipPath: 'inset(0px round 8px)' })).toEqual({ ok: true, username: true })
  })
})
