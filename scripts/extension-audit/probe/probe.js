// The probe extension of scripts/extension-audit: it says, from inside an engine, what `chrome.*` holds there and what answers.
// Run by run.mjs, which writes the manifest (every permission) and config.js (the address of its local server) around this file.
// The same file runs in Chrome (the reference) and in Lucium; what differs between the two reports is the audit.
/* global chrome, PROBE */

const short = (value) => {
  if (value === undefined) return 'undefined'
  if (value === null) return 'null'
  try {
    if (Array.isArray(value)) return `array(${value.length}) ${JSON.stringify(value[0] ?? null).slice(0, 160)}`
    return JSON.stringify(value).slice(0, 200)
  } catch (error) {
    return `unserializable: ${error.message}`
  }
}

// The text of a function tells who provides it: Chrome and Electron say [native code], a shim or a stub shows its own body.
const sourceOf = (fn) => String(fn).replace(/\s+/g, ' ').slice(0, 300)

function namesOf(object) {
  const names = new Set([...Object.keys(object), ...Object.getOwnPropertyNames(object)])
  for (let proto = Object.getPrototypeOf(object); proto && proto !== Object.prototype && proto !== Function.prototype; proto = Object.getPrototypeOf(proto))
    for (const name of Object.getOwnPropertyNames(proto)) names.add(name)
  names.delete('constructor')
  return [...names].sort()
}

function walk(object, path, depth, out) {
  for (const name of namesOf(object)) {
    const here = path ? `${path}.${name}` : name
    let value
    try {
      value = object[name]
    } catch (error) {
      out[here] = { type: 'throws', source: String(error.message) }
      continue
    }
    if (typeof value === 'function') out[here] = { type: 'function', source: sourceOf(value) }
    else if (value && typeof value === 'object' && typeof value.addListener === 'function')
      out[here] = { type: 'event', source: sourceOf(value.addListener), has: ['removeListener', 'hasListener', 'hasListeners', 'addRules'].filter((k) => typeof value[k] === 'function') }
    else if (value && typeof value === 'object' && !Array.isArray(value) && depth < 3) {
      out[here] = { type: 'object' }
      walk(value, here, depth + 1, out)
    } else out[here] = { type: value === undefined ? 'undefined' : typeof value }
  }
  return out
}

const surface = () => (typeof chrome === 'object' ? walk(chrome, '', 0, {}) : {})

async function send(context, data) {
  const answer = await fetch(PROBE.report, { method: 'POST', body: JSON.stringify({ context, mv: PROBE.mv, data }) })
  if (!answer.ok) console.error(`probe: the report of ${context} was refused (${answer.status})`)
}

const pathOf = (path) => {
  const parts = path.split('.')
  const name = parts.pop()
  let target = chrome
  for (const part of parts) target = target?.[part]
  return { target, name }
}

/** One call: absent, answered, error, throws, or silent (neither a callback nor a promise in time: a stand-in that never answers). */
function call(path, args, timeout = 3000) {
  const { target, name } = pathOf(path)
  const fn = target?.[name]
  if (typeof fn !== 'function') return Promise.resolve({ state: 'absent' })
  return new Promise((resolve) => {
    let over = false
    const done = (result) => {
      if (over) return
      over = true
      clearTimeout(timer)
      resolve(result)
    }
    const timer = setTimeout(() => done({ state: 'silent' }), timeout)
    const callback = (value) => {
      const failure = chrome.runtime.lastError
      done(failure ? { state: 'error', message: String(failure.message) } : { state: 'answered', value: short(value) })
    }
    const follow = (returned) => {
      if (returned && typeof returned.then === 'function')
        returned.then(
          (value) => done({ state: 'answered', value: short(value) }),
          (error) => done({ state: 'error', message: String(error?.message ?? error) })
        )
      else if (returned !== undefined) done({ state: 'answered', value: short(returned), sync: true })
    }
    try {
      follow(fn.apply(target, [...args, callback]))
    } catch (first) {
      // A method with no callback refuses the extra argument: asked again without it.
      try {
        const returned = fn.apply(target, args)
        if (returned === undefined) done({ state: 'answered', value: 'undefined', sync: true })
        else follow(returned)
      } catch (second) {
        done({ state: 'throws', message: `${first.message} / ${second.message}`.slice(0, 300) })
      }
    }
  })
}

const EVENTS = [
  'tabs.onCreated', 'tabs.onUpdated', 'tabs.onActivated', 'tabs.onHighlighted', 'tabs.onMoved', 'tabs.onRemoved', 'tabs.onZoomChange', 'tabs.onAttached', 'tabs.onDetached', 'tabs.onReplaced',
  'windows.onCreated', 'windows.onFocusChanged', 'windows.onRemoved', 'windows.onBoundsChanged',
  'webNavigation.onBeforeNavigate', 'webNavigation.onCommitted', 'webNavigation.onDOMContentLoaded', 'webNavigation.onCompleted', 'webNavigation.onCreatedNavigationTarget',
  'webNavigation.onReferenceFragmentUpdated', 'webNavigation.onHistoryStateUpdated', 'webNavigation.onErrorOccurred', 'webNavigation.onTabReplaced',
  'webRequest.onBeforeRequest', 'webRequest.onCompleted',
  'cookies.onChanged', 'storage.onChanged', 'storage.local.onChanged', 'storage.session.onChanged', 'alarms.onAlarm', 'idle.onStateChanged',
  'bookmarks.onCreated', 'bookmarks.onChanged', 'bookmarks.onRemoved', 'history.onVisited', 'history.onVisitRemoved', 'downloads.onCreated', 'downloads.onChanged',
  'tabGroups.onCreated', 'tabGroups.onUpdated', 'readingList.onEntryAdded', 'permissions.onAdded', 'notifications.onClosed', 'runtime.onInstalled', 'runtime.onStartup',
  'runtime.onMessage', 'runtime.onConnect', 'sessions.onChanged', 'declarativeNetRequest.onRuleMatchedDebug', 'proxy.onProxyError', 'management.onEnabled', 'runtime.onUpdateAvailable'
]

const WEB_REQUEST = new Set(['webRequest.onBeforeRequest', 'webRequest.onCompleted'])
const fired = {}

function listen() {
  for (const path of EVENTS) {
    const { target, name } = pathOf(path)
    const event = target?.[name]
    if (!event?.addListener) {
      fired[path] = 'absent'
      continue
    }
    fired[path] = 'silent'
    try {
      const heard = () => {
        fired[path] = 'fired'
      }
      if (WEB_REQUEST.has(path)) event.addListener(heard, { urls: ['<all_urls>'] })
      else event.addListener(heard)
    } catch (error) {
      fired[path] = `addListener throws: ${error.message}`
    }
  }
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Whether the extension can answer a server that asks for a login (MV3 with webRequestAuthProvider, MV2 with webRequestBlocking). */
async function signIn() {
  const url = PROBE.page.replace('/page', '/basic')
  try {
    chrome.webRequest.onAuthRequired.addListener((details, answer) => answer({ authCredentials: { username: 'probe', password: 'probe' } }), { urls: [`${new URL(url).origin}/*`] }, ['asyncBlocking'])
    const answer = await Promise.race([fetch(url, { cache: 'no-store' }).then((r) => `HTTP ${r.status}`), pause(8000).then(() => 'no answer in 8 s')])
    return answer
  } catch (error) {
    return `error: ${error.message}`
  }
}

async function behaviour() {
  const results = {}
  const shapes = {}
  const run = async (path, ...args) => {
    const key = results[path] ? `${path}#2` : path
    results[key] = await call(path, args)
    return results[key]
  }
  const value = (path, args) =>
    new Promise((resolve) => {
      const { target, name } = pathOf(path)
      if (typeof target?.[name] !== 'function') return resolve(undefined)
      const timer = setTimeout(() => resolve(undefined), 3000)
      const done = (result) => {
        clearTimeout(timer)
        if (chrome.runtime.lastError) console.warn(`probe: ${path}: ${chrome.runtime.lastError.message}`)
        resolve(result)
      }
      try {
        const returned = target[name](...args, done)
        if (returned?.then)
          returned.then(done, (error) => {
            console.warn(`probe: ${path}: ${error.message}`)
            done(undefined)
          })
      } catch (error) {
        console.warn(`probe: ${path}: ${error.message}`)
        done(undefined)
      }
    })

  const page = PROBE.page
  const created = await value('tabs.create', [{ url: `${page}?first` }])
  await pause(1500)
  const tabs = await value('tabs.query', [{}])
  const tab = tabs?.find((t) => (t.url ?? '').startsWith(page)) ?? created
  const tabId = tab?.id
  shapes.tab = tab ? Object.keys(tab).sort() : null
  const windowNow = await value('windows.getCurrent', [])
  shapes.window = windowNow ? Object.keys(windowNow).sort() : null
  const rule = { id: 1, priority: 1, action: { type: 'block' }, condition: { urlFilter: '||blocked.invalid', resourceTypes: ['xmlhttprequest'] } }

  const calls = [
    ['tabs.query', {}], ['tabs.get', tabId], ['tabs.getCurrent'], ['tabs.getZoom', tabId], ['tabs.setZoom', tabId, 1.25], ['tabs.getZoomSettings', tabId], ['tabs.setZoomSettings', tabId, { scope: 'per-tab' }],
    ['tabs.detectLanguage', tabId], ['tabs.captureVisibleTab'], ['tabs.sendMessage', tabId, { probe: 1 }], ['tabs.update', tabId, { muted: true }], ['tabs.update', tabId, { pinned: true }],
    ['tabs.duplicate', tabId], ['tabs.move', tabId, { index: 0 }], ['tabs.highlight', { tabs: [0] }], ['tabs.group', { tabIds: tabId }], ['tabs.ungroup', tabId], ['tabs.reload', tabId], ['tabs.goBack', tabId], ['tabs.goForward', tabId],
    ['tabs.discard', 999999], ['tabs.executeScript', tabId, { code: '1' }], ['tabs.insertCSS', tabId, { code: 'a{}' }], ['tabs.getAllInWindow'], ['tabs.getSelected'],
    ['windows.getAll', {}], ['windows.getCurrent'], ['windows.getLastFocused'], ['windows.get', windowNow?.id], ['windows.update', windowNow?.id, { focused: true }],
    ['webNavigation.getFrame', { tabId, frameId: 0 }], ['webNavigation.getAllFrames', { tabId }],
    ['webRequest.handlerBehaviorChanged'],
    ['action.getTitle', {}], ['action.getBadgeText', {}], ['action.getBadgeBackgroundColor', {}], ['action.getBadgeTextColor', {}], ['action.setBadgeTextColor', { color: '#000000' }], ['action.getPopup', {}], ['action.isEnabled'], ['action.getUserSettings'],
    ['action.setTitle', { title: 'probe' }], ['action.setBadgeText', { text: '1' }], ['action.setBadgeBackgroundColor', { color: '#000000' }], ['action.disable'], ['action.enable'], ['action.openPopup'],
    ['browserAction.getTitle', {}], ['browserAction.setBadgeText', { text: '1' }], ['pageAction.show', tabId],
    ['alarms.create', 'probe', { when: Date.now() + 1500 }], ['alarms.get', 'probe'], ['alarms.getAll'],
    ['cookies.set', { url: page, name: 'probe', value: '1' }], ['cookies.get', { url: page, name: 'probe' }], ['cookies.getAll', {}], ['cookies.getAllCookieStores'], ['cookies.getPartitionKey', { tabId, frameId: 0 }], ['cookies.remove', { url: page, name: 'probe' }],
    ['storage.local.set', { probe: 1 }], ['storage.local.get', null], ['storage.local.getBytesInUse', null], ['storage.local.getKeys'], ['storage.sync.set', { probe: 1 }], ['storage.sync.get', null], ['storage.session.set', { probe: 1 }], ['storage.session.get', null], ['storage.managed.get', null], ['storage.local.setAccessLevel', { accessLevel: 'TRUSTED_CONTEXTS' }],
    ['bookmarks.getTree'], ['bookmarks.getRecent', 5], ['bookmarks.search', 'a'], ['bookmarks.getChildren', '0'], ['bookmarks.create', { title: 'probe', url: `${page}?bookmark` }],
    ['history.addUrl', { url: `${page}?history` }], ['history.search', { text: '' }], ['history.getVisits', { url: page }], ['history.deleteUrl', { url: `${page}?history` }],
    ['browsingData.settings'], ['browsingData.removeCookies', { origins: [new URL(page).origin] }], ['browsingData.removeCache', { since: Date.now() }],
    ['downloads.search', {}], ['downloads.download', { url: page.replace('/page', '/file') }], ['downloads.setUiOptions', { enabled: true }], ['downloads.erase', { id: 424242 }],
    ['contextMenus.create', { id: 'probe', title: 'probe', contexts: ['all'] }], ['contextMenus.update', 'probe', { title: 'probe 2' }], ['contextMenus.remove', 'probe'], ['contextMenus.removeAll'],
    ['notifications.create', 'probe', { type: 'basic', iconUrl: 'icon.png', title: 'probe', message: 'probe' }], ['notifications.getAll'], ['notifications.getPermissionLevel'], ['notifications.update', 'probe', { title: 'probe 2' }], ['notifications.clear', 'probe'],
    ['commands.getAll'],
    ['permissions.getAll'], ['permissions.contains', { permissions: ['tabs'] }], ['permissions.request', { permissions: ['topSites'] }], ['permissions.remove', { permissions: ['topSites'] }],
    ['declarativeNetRequest.updateSessionRules', { addRules: [rule] }], ['declarativeNetRequest.getSessionRules'], ['declarativeNetRequest.updateDynamicRules', { addRules: [rule] }], ['declarativeNetRequest.getDynamicRules'], ['declarativeNetRequest.getEnabledRulesets'], ['declarativeNetRequest.updateEnabledRulesets', {}], ['declarativeNetRequest.getAvailableStaticRuleCount'],
    ['declarativeNetRequest.getDisabledRuleIds', { rulesetId: 'x' }], ['declarativeNetRequest.updateStaticRules', { rulesetId: 'x' }], ['declarativeNetRequest.isRegexSupported', { regex: 'a+' }], ['declarativeNetRequest.getMatchedRules', {}], ['declarativeNetRequest.setExtensionActionOptions', { displayActionCountAsBadgeText: true }], ['declarativeNetRequest.testMatchOutcome', { url: 'https://blocked.invalid/', type: 'xmlhttprequest' }],
    ['scripting.executeScript', { target: { tabId }, func: () => document.title }], ['scripting.executeScript', { target: { tabId }, world: 'MAIN', func: () => document.title }], ['scripting.insertCSS', { target: { tabId }, css: 'a{}' }], ['scripting.removeCSS', { target: { tabId }, css: 'a{}' }],
    ['scripting.registerContentScripts', [{ id: 'dynamic', js: ['dynamic.js'], matches: ['http://127.0.0.1/*'] }]], ['scripting.getRegisteredContentScripts'], ['scripting.updateContentScripts', [{ id: 'dynamic', runAt: 'document_end' }]],
    ['userScripts.getScripts'], ['userScripts.configureWorld', { messaging: true }], ['userScripts.register', [{ id: 'u', matches: ['http://127.0.0.1/*'], js: [{ code: '1' }] }]], ['userScripts.execute', { target: { tabId }, js: [{ code: '1' }] }],
    ['management.getSelf'], ['management.getAll'], ['management.get', chrome.runtime.id], ['management.getPermissionWarningsById', chrome.runtime.id], ['management.getPermissionWarningsByManifest', '{"name":"a","version":"1","manifest_version":3}'], ['management.setEnabled', 'a'.repeat(32), false],
    ['privacy.network.webRTCIPHandlingPolicy.get', {}], ['privacy.network.webRTCIPHandlingPolicy.set', { value: 'default' }], ['privacy.network.networkPredictionEnabled.get', {}], ['privacy.services.passwordSavingEnabled.get', {}], ['privacy.services.autofillAddressEnabled.get', {}], ['privacy.services.autofillCreditCardEnabled.get', {}], ['privacy.websites.thirdPartyCookiesAllowed.get', {}], ['privacy.websites.doNotTrackEnabled.get', {}],
    ['proxy.settings.get', {}], ['proxy.settings.set', { value: { mode: 'system' }, scope: 'regular' }], ['proxy.settings.clear', { scope: 'regular' }],
    ['contentSettings.javascript.get', { primaryUrl: page }], ['contentSettings.cookies.get', { primaryUrl: page }], ['contentSettings.popups.set', { primaryPattern: '<all_urls>', setting: 'block' }],
    ['fontSettings.getFontList'], ['fontSettings.getDefaultFontSize', {}],
    ['identity.getRedirectURL'], ['identity.getProfileUserInfo'], ['identity.getAccounts'], ['identity.getAuthToken', { interactive: false }], ['identity.clearAllCachedAuthTokens'], ['identity.removeCachedAuthToken', { token: 'x' }], ['identity.launchWebAuthFlow', { url: `${page}?auth`, interactive: false }],
    ['i18n.getUILanguage'], ['i18n.getAcceptLanguages'], ['i18n.getMessage', '@@extension_id'], ['i18n.detectLanguage', 'ceci est un texte écrit en français'],
    ['idle.queryState', 60], ['idle.getAutoLockDelay'], ['idle.setDetectionInterval', 60],
    ['offscreen.hasDocument'], ['offscreen.createDocument', { url: 'offscreen.html', reasons: ['DOM_PARSER'], justification: 'probe' }],
    ['omnibox.setDefaultSuggestion', { description: 'probe' }],
    ['pageCapture.saveAsMHTML', { tabId }],
    ['power.requestKeepAwake', 'display'], ['power.releaseKeepAwake'], ['power.reportActivity'],
    ['readingList.query', {}], ['readingList.addEntry', { url: `${page}?later`, title: 'probe', hasBeenRead: false }],
    ['runtime.getPlatformInfo'], ['runtime.getVersion'], ['runtime.getContexts', {}], ['runtime.getPackageDirectoryEntry'], ['runtime.setUninstallURL', 'http://127.0.0.1/bye'], ['runtime.requestUpdateCheck'], ['runtime.sendNativeMessage', 'org.lucium.probe', {}], ['runtime.getBackgroundPage'],
    ['extension.getViews', {}], ['extension.getBackgroundPage'], ['extension.isAllowedIncognitoAccess'], ['extension.isAllowedFileSchemeAccess'], ['extension.getURL', 'a'],
    ['search.query', { text: 'probe', disposition: 'NEW_TAB' }],
    ['sessions.getRecentlyClosed'], ['sessions.getDevices'],
    ['sidePanel.getOptions', {}], ['sidePanel.setOptions', { enabled: true }], ['sidePanel.getPanelBehavior'], ['sidePanel.setPanelBehavior', { openPanelOnActionClick: false }], ['sidePanel.open', { tabId }], ['sidePanel.getLayout'],
    ['system.cpu.getInfo'], ['system.memory.getInfo'], ['system.display.getInfo'], ['system.storage.getInfo'],
    ['tabCapture.getCapturedTabs'], ['tabCapture.getMediaStreamId', { targetTabId: tabId }],
    ['tabGroups.query', {}],
    ['topSites.get'],
    ['tts.getVoices'], ['tts.isSpeaking'], ['tts.speak', ''], ['tts.stop'],
    ['dom.openOrClosedShadowRoot', null],
    ['debugger.getTargets'], ['debugger.attach', { tabId }, '1.3'], ['debugger.sendCommand', { tabId }, 'Runtime.evaluate', { expression: '1' }], ['debugger.detach', { tabId }],
    ['declarativeContent.onPageChanged.getRules'], ['declarativeContent.onPageChanged.addRules', [{ conditions: [], actions: [] }]],
    ['types.ChromeSetting'], ['gcm.send', {}], ['instanceID.getID'], ['webAuthenticationProxy.attach']
  ]
  for (const [path, ...args] of calls) {
    await run(path, ...args)
  }

  // What the calls above did not trigger: navigations, a hash and a history change, a failed load, a message to itself, a new window.
  await value('tabs.update', [tabId, { url: `${page}?second`, active: true }])
  await pause(1500)
  await value('scripting.executeScript', [{ target: { tabId }, func: () => (location.hash = 'h') }])
  await value('tabs.executeScript', [tabId, { code: 'location.hash = "h2"' }])
  await value('scripting.executeScript', [{ target: { tabId }, world: 'MAIN', func: () => history.pushState({}, '', '?pushed') }])
  await value('scripting.executeScript', [{ target: { tabId }, world: 'MAIN', func: () => window.open('/page?popup', '_blank') }])
  await value('tabs.update', [tabId, { url: 'http://127.0.0.1:1/refused' }])
  await pause(1500)
  const win = await value('windows.create', [{ url: `${page}?window`, width: 500, height: 400 }])
  results['windows.create'] = win ? { state: 'answered', value: short(win.id) } : await call('windows.create', [{ url: `${page}?window2` }])
  await pause(1000)
  if (win?.id) {
    await value('windows.update', [win.id, { width: 600 }])
    results['windows.remove'] = await call('windows.remove', [win.id])
  }
  results['tabs.remove'] = await call('tabs.remove', [tabId])
  await pause(4000)
  return { results, fired, shapes, auth: await signIn() }
}

// Contexts: the worker (or the background page of MV2) drives; a page of the extension and an offscreen document only say what they see.
if (typeof document === 'undefined' || PROBE.background) {
  listen()
  const main = async () => {
    await pause(1500)
    await send('background', { surface: surface(), userAgent: navigator.userAgent })
    const outcome = await behaviour()
    await send('behaviour', outcome)
    chrome.tabs?.create?.({ url: chrome.runtime.getURL('page.html') })
    await pause(2500)
    await send('done', {})
  }
  main().catch((error) => send('failure', { message: String(error.stack ?? error) }))
} else {
  send(PROBE.context ?? document.documentElement.dataset.context, { surface: surface() }).catch((error) => console.error(`probe: ${error.message}`))
}
