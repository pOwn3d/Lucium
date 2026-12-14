// A driver for the engine test (`smokeMv3Auth`, src/main/smoke-mv2-blocking.ts). The credentials are made up: the server of the test is the only one
// that takes them.
chrome.webRequest.onAuthRequired.addListener(
  (_details, callback) => callback({ authCredentials: { username: 'probe', password: 'made-up' } }),
  { urls: ['http://127.0.0.1/mv3auth/*'] },
  ['asyncBlocking']
)
