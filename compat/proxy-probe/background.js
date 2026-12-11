// A driver for the engine test (src/main/smoke-ext-proxy.ts). The login is made up: the fake proxy of the test is the only one that takes it.
chrome.webRequest.onAuthRequired.addListener(
  (details, callback) => {
    if (!details.isProxy || details.challenger.host !== '127.0.0.1') return callback({})
    chrome.storage.local.get('wrong', ({ wrong }) => callback({ authCredentials: { username: 'probe', password: wrong ? 'not-this-one' : 'made-up' } }))
  },
  { urls: ['<all_urls>'] },
  ['asyncBlocking']
)

const errors = []
chrome.proxy.onProxyError?.addListener((details) => errors.push(details.error))

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message.fetch) fetch(message.fetch, { cache: 'no-store' }).then((r) => reply(`HTTP ${r.status}`), (e) => reply(`failed ${e.message}`))
  else reply(errors)
  return true
})
