import { describe, expect, it } from 'vitest'
import { parseScriptletCall } from './scriptlets'
import { YOUTUBE_COSMETIC_CSS, YOUTUBE_SCRIPTLETS, isYouTubeAdRequest, isYouTubePage } from './youtube-rules'

describe('the YouTube rules apply to youtube.com and nothing else', () => {
  it('recognises the pages of youtube.com and its subdomains only', () => {
    expect(isYouTubePage('https://www.youtube.com/watch?v=abc')).toBe(true)
    expect(isYouTubePage('https://m.youtube.com/')).toBe(true)
    expect(isYouTubePage('https://youtube.com/')).toBe(true)
    expect(isYouTubePage('https://notyoutube.com/')).toBe(false)
    expect(isYouTubePage('https://youtube.com.example.test/')).toBe(false)
    expect(isYouTubePage('https://news.test/youtube.com')).toBe(false)
    expect(isYouTubePage(null)).toBe(false)
    expect(isYouTubePage('file:///Users/x/youtube.com.html')).toBe(false)
  })

  it('recognises the advertising paths of youtube.com, not the video or the quality statistics', () => {
    expect(isYouTubeAdRequest('https://www.youtube.com/pagead/viewthroughconversion/1')).toBe(true)
    expect(isYouTubeAdRequest('https://www.youtube.com/api/stats/ads?ver=2')).toBe(true)
    expect(isYouTubeAdRequest('https://www.youtube.com/api/stats/qoe?cpn=x')).toBe(false)
    expect(isYouTubeAdRequest('https://www.youtube.com/youtubei/v1/player')).toBe(false)
    expect(isYouTubeAdRequest('https://rr1.googlevideo.com/videoplayback?pagead=1')).toBe(false)
    expect(isYouTubeAdRequest('https://news.test/pagead/x')).toBe(false)
  })

  it('writes every scriptlet call in the grammar of the library, so the blocker accepts it', () => {
    for (const call of YOUTUBE_SCRIPTLETS) expect(parseScriptletCall(call.id, call.args).ok).toBe(true)
  })

  it('cleans the answers that carry the player data, `get_watch` of the next video included, and no other address', () => {
    const address = YOUTUBE_SCRIPTLETS.find((call) => call.id === 'prune-response')!.args[0]!
    const rule = new RegExp(address.slice(1, -1))
    for (const url of [
      'https://www.youtube.com/youtubei/v1/get_watch?prettyPrint=false',
      'https://m.youtube.com/youtubei/v1/get_watch',
      'https://www.youtube.com/youtubei/v1/player?key=k',
      'https://music.youtube.com/youtubei/v1/next',
      'https://www.youtube.com/watch?v=abc&pbj=1'
    ]) expect(rule.test(url), url).toBe(true)
    for (const url of [
      'https://www.youtube.com/youtubei/v1/browse',
      'https://www.youtube.com/youtubei/v1/get_watch_later',
      'https://rr1.googlevideo.com/youtubei/v1/get_watch',
      'https://youtube.com.evil.test/youtubei/v1/get_watch'
    ]) expect(rule.test(url), url).toBe(false)
  })

  it('hides the advertising blocks with display none, and only that', () => {
    expect(YOUTUBE_COSMETIC_CSS).toContain('ytd-ad-slot-renderer')
    expect(YOUTUBE_COSMETIC_CSS).toMatch(/\{ display: none !important; \}$/)
  })

  it('hides no block by its id alone: YouTube adds an empty `#player-ads` to the page and stops the playback when it is hidden', () => {
    const selectors = YOUTUBE_COSMETIC_CSS.replace(/\{.*$/s, '').split(',').map((one) => one.trim())
    expect(selectors.length).toBeGreaterThan(5)
    expect(selectors.filter((one) => one.startsWith('#'))).toEqual([])
    expect(YOUTUBE_COSMETIC_CSS).not.toContain('player-ads')
  })
})
