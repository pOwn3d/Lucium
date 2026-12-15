// The pure part of the probe of the time zone and the language at the level of the engine (smoke-tz-locale.ts): the pages and scripts it serves, and
// how a reading is told apart from the real value. Electron-free, so that a unit test reads it.
//
// The question (card LUC-588): can the strict mode give the pages UTC and en-US through the commands of the protocol session of the page
// (`Emulation.setTimezoneOverride`, `Emulation.setLocaleOverride`, `Emulation.setUserAgentOverride` with `acceptLanguage`), instead of rewriting
// the functions in the page (LUC-582)? Every surface reads the same function, so a reading is comparable from one to the next.

/** What every document and worker reads. */
export interface Reading {
  tz: string
  locale: string
  calendar: string
  numberingSystem: string
  numLocale: string
  offsetNow: number
  offsetJan: number
  offsetJul: number
  /** A fixed instant formatted with `toLocaleString()`: shows the locale and the zone together. */
  sample: string
  dateStr: string
  lang: string
  langs: string
  ua: string
}

/** The text of the function every surface runs (a page, a frame, a worker, a service worker): no value of the machine is written in it. */
export const READ_SOURCE = `function __read() {
  var o = Intl.DateTimeFormat().resolvedOptions();
  var at = Date.UTC(2026, 6, 15, 13, 30);
  return {
    tz: o.timeZone, locale: o.locale, calendar: o.calendar, numberingSystem: o.numberingSystem,
    numLocale: Intl.NumberFormat().resolvedOptions().locale,
    offsetNow: new Date().getTimezoneOffset(), offsetJan: new Date(2026, 0, 15, 12).getTimezoneOffset(), offsetJul: new Date(2026, 6, 15, 12).getTimezoneOffset(),
    sample: new Date(at).toLocaleString(), dateStr: new Date(at).toString(),
    lang: navigator.language, langs: navigator.languages.join(','), ua: navigator.userAgent
  };
}`

/** The page: one frame of the same site, one of another site (the other host of this machine), one `srcdoc`, a worker kept from the load and a new one on demand. */
export function pagePage(otherOrigin: string): string {
  return `<!doctype html><meta charset="utf-8"><title>tz-locale</title>
<script>${READ_SOURCE}
window.__first = __read();
window.__early = new Worker('/worker.js');
window.__earlyQueue = [];
window.__early.onmessage = function (e) { var r = window.__earlyQueue.shift(); if (r) r(e.data); };
</script>
<iframe id="same" src="/frame?src=same"></iframe>
<iframe id="cross" src="${otherOrigin}/frame?src=cross"></iframe>
<iframe id="srcdoc" srcdoc="<p>srcdoc</p>"></iframe>
<script>
window.__json = function () { return JSON.stringify(__read()); };
window.__srcdoc = function () {
  var w = document.getElementById('srcdoc').contentWindow;
  var o = w.Intl.DateTimeFormat().resolvedOptions();
  return JSON.stringify({ tz: o.timeZone, locale: o.locale, offsetNow: new w.Date().getTimezoneOffset(), lang: w.navigator.language, langs: w.navigator.languages.join(',') });
};
window.__worker = function () {
  return new Promise(function (resolve, reject) {
    var w = new Worker('/worker.js');
    var timer = setTimeout(function () { w.terminate(); reject(new Error('the worker did not answer in 8 s')); }, 8000);
    w.onmessage = function (e) { clearTimeout(timer); w.terminate(); resolve(e.data); };
    w.onerror = function () { clearTimeout(timer); reject(new Error('the worker failed')); };
    w.postMessage('read');
  });
};
window.__earlyRead = function () {
  return new Promise(function (resolve, reject) {
    var timer = setTimeout(function () { reject(new Error('the early worker did not answer in 8 s')); }, 8000);
    window.__earlyQueue.push(function (v) { clearTimeout(timer); resolve(v); });
    window.__early.postMessage('read');
  });
};
window.__probe = function (src) { return fetch('/probe?src=' + src).then(function () { return true; }); };
</script>`
}

/** A frame: it reads for itself and keeps what its first script read. */
export const FRAME_PAGE = `<!doctype html><meta charset="utf-8"><title>frame</title>
<script>${READ_SOURCE}
window.__first = __read();
window.__json = function () { return JSON.stringify(__read()); };
window.__probe = function (src) { return fetch('/probe?src=' + src).then(function () { return true; }); };
</script>`

/** A bare page for the navigations: only what its first script read. */
export const NAV_PAGE = `<!doctype html><meta charset="utf-8"><title>nav</title>
<script>${READ_SOURCE}
window.__first = __read();
window.__json = function () { return JSON.stringify(__read()); };
</script>`

/** The dedicated worker: reads on request, and asks the server for a file so that the server sees the header it carries. */
export const WORKER_SOURCE = `${READ_SOURCE}
self.onmessage = function () {
  fetch('/probe?src=worker').then(function () {}, function () {}).then(function () { self.postMessage(JSON.stringify(__read())); });
};`

/** The service worker: it says what it reads at each start (its first line), and again when it is asked. */
export const SW_SOURCE = `${READ_SOURCE}
function __tell(src) {
  return fetch('/probe?src=' + src + '&v=' + encodeURIComponent(JSON.stringify(__read()))).then(function () {}, function () {});
}
__tell('sw-start');
// A fetch handler (that answers nothing) is what makes Chromium start the worker for a navigation: without one it skips it.
self.addEventListener('fetch', function () {});
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('message', function (e) {
  e.waitUntil(__tell('sw-message').then(function () { e.source.postMessage(JSON.stringify(__read())); }));
});`

/** The page of the scope of the service worker: registers it, waits for it to control the page, and asks it to read. */
export const SW_PAGE = `<!doctype html><meta charset="utf-8"><title>sw</title>
<script>${READ_SOURCE}
window.__first = __read();
window.__json = function () { return JSON.stringify(__read()); };
window.__sw = function () {
  return navigator.serviceWorker.register('/sw/sw.js', { scope: '/sw/' }).then(function () { return navigator.serviceWorker.ready; }).then(function (registration) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error('the service worker did not answer in 8 s')); }, 8000);
      navigator.serviceWorker.addEventListener('message', function (e) { clearTimeout(timer); resolve(e.data); });
      registration.active.postMessage('read');
    });
  });
};
</script>`

/** What the commands ask for, in the order they are sent. */
export const WANTED = { tz: 'UTC', locale: 'en-US', acceptLanguage: 'en-US,en' } as const

export type Verdict = 'override' | 'real' | 'mixed' | 'unread'

/**
 * Which of the two a reading is: what the commands ask for (UTC, en-US), what the machine really has (read before any command, same surface kind), or a
 * mix of both. A reading made of only the fields that exist on the surface (the `srcdoc` one reads five).
 */
export function classify(reading: Partial<Reading> | null | undefined, real: Partial<Reading> | null | undefined): Verdict {
  if (!reading || typeof reading.tz !== 'string') return 'unread'
  const zone = reading.tz === WANTED.tz && (reading.offsetNow === undefined || reading.offsetNow === 0)
  const locale = reading.locale === WANTED.locale && (reading.lang === undefined || reading.lang === WANTED.locale)
  if (zone && locale) return 'override'
  const stillReal = real?.tz !== undefined && reading.tz === real.tz && reading.locale === real.locale && reading.lang === real.lang
  if (stillReal) return 'real'
  return 'mixed'
}

/** One line for the table of the report: what a reading says, short. */
export function short(reading: Partial<Reading> | null | undefined): string {
  if (!reading || typeof reading.tz !== 'string') return 'unread'
  return `${reading.tz} ${reading.offsetNow ?? '?'} ${reading.locale ?? '?'} ${reading.lang ?? '?'}`
}

/** The header of a request as the server saw it, for the line of the report. */
export interface SeenRequest {
  phase: string
  path: string
  src: string
  host: string
  dest: string
  acceptLanguage: string | null
  /** What a service worker said it read (its `v` parameter), parsed. */
  said: Partial<Reading> | null
}

/** The `Accept-Language` the server saw, by phase and by kind of request (the path, and the `src` a surface tells for itself): one line each, the distinct values joined. */
export function headerRows(seen: readonly SeenRequest[]): string[] {
  const groups = new Map<string, Set<string>>()
  for (const request of seen) {
    if (request.path === '/probe' && request.src.startsWith('sw-')) continue
    const key = `${request.phase} | ${request.path}${request.src ? ` [${request.src}]` : ''} | ${request.host.split(':')[0]} | ${request.dest || '-'}`
    const values = groups.get(key) ?? new Set<string>()
    values.add(request.acceptLanguage ?? '(no header)')
    groups.set(key, values)
  }
  return [...groups].map(([key, values]) => `${key} => ${[...values].join(' ; ')}`)
}

/** What a service worker said it read at a start, with the header its own request carried. */
export function swRows(seen: readonly SeenRequest[]): string[] {
  return seen.filter((request) => request.path === '/probe' && request.src.startsWith('sw-')).map((request) => `${request.phase} | ${request.src} | ${short(request.said)} | Accept-Language ${request.acceptLanguage ?? '(no header)'}`)
}
