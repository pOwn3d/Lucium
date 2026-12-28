// A page asked for a protected playback this copy cannot give (Windows and Linux: no Widevine module). Read by the preload (preload/chrome-app.ts) and the
// engine. No runtime import: the preload is built with everything this file reaches.

/** Sent once per document, with no content: the main process knows which page sent it. */
export const PROTECTED_PLAYBACK_CHANNEL = 'lucium:protected-playback-refused'
