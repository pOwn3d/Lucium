import { describe, expect, it, vi } from 'vitest'
import { addShowRules, isCompoundSelector, readKeptShowRules, removeShowRules, rulesShow, SHOW_RULES_MAX, showSelectors, type ShowRule } from './declarative-content'

const matcher = (pageUrl?: object, over: object = {}) => ({ instanceType: 'declarativeContent.PageStateMatcher', ...(pageUrl ? { pageUrl } : {}), ...over })
const show = (conditions: object[], over: object = {}) => ({ conditions, actions: [{ instanceType: 'declarativeContent.ShowAction' }], ...over })
const rules = (pageUrl: object): ShowRule[] => addShowRules([], [show([matcher(pageUrl)])]).rules

describe('the rules that show the button', () => {
  it.each([
    [{ hostEquals: 'example.com' }, 'https://example.com/a', 'https://www.example.com/a'],
    [{ hostSuffix: '.example.com' }, 'https://example.com/', 'https://notexample.com/'],
    [{ hostContains: '.shop' }, 'https://shop.example/', 'https://bigshop.example/'],
    [{ pathPrefix: '/docs/' }, 'https://a.example/docs/x', 'https://a.example/x/docs/'],
    [{ queryContains: 'id=1' }, 'https://a.example/?id=1', 'https://a.example/id=1'],
    [{ urlSuffix: '.pdf', schemes: ['https'] }, 'https://a.example/f.pdf#p', 'http://a.example/f.pdf'],
    [{ ports: [8080, [9000, 9001]] }, 'http://a.example:9001/', 'http://a.example/'],
    [{ urlMatches: '^https://[a-z]+\\.example/' }, 'https://ab.example/', 'https://ab.test/']
  ])('judges %o', (pageUrl, yes, no) => {
    expect(rulesShow(rules(pageUrl), yes)).toBe(true)
    expect(rulesShow(rules(pageUrl), no)).toBe(false)
  })

  it('holds a css condition only where the address matches and every selector was found', () => {
    const css = addShowRules([], [show([matcher({ hostEquals: 'a.example' }, { css: ['video', 'input[type="password"]'] })])]).rules
    const found = new Set(['video', 'input[type="password"]'])
    expect(rulesShow(css, 'https://a.example/', found)).toBe(true)
    expect(rulesShow(css, 'https://a.example/', new Set(['video']))).toBe(false)
    expect(rulesShow(css, 'https://a.example/')).toBe(false)
    expect(rulesShow(css, 'https://b.example/', found)).toBe(false)
    expect(rulesShow(css, undefined, found)).toBe(false)
    expect(rulesShow([], 'https://a.example/', found)).toBe(false)
  })

  it('judges a condition with isBookmarked by the rest of it', () => {
    const bookmarked = addShowRules([], [show([matcher({ hostEquals: 'a.example' }, { isBookmarked: true })])]).rules
    expect(rulesShow(bookmarked, 'https://a.example/')).toBe(true)
  })

  it('asks for the selectors of the conditions the address of a page of the web matches, each once', () => {
    const css = addShowRules([], [show([matcher({ hostEquals: 'a.example' }, { css: ['video', 'img'] }), matcher(undefined, { css: ['img', 'audio'] }), matcher({ hostEquals: 'b.example' }, { css: ['form'] })])]).rules
    expect(showSelectors(css, 'https://a.example/')).toEqual(['video', 'img', 'audio'])
    expect(showSelectors(css, 'file:///Users/me/page.html')).toEqual([])
    expect(showSelectors(css, 'chrome-extension://abc/page.html')).toEqual([])
    expect(showSelectors(css, undefined)).toEqual([])
  })

  it.each(['video', ' a.b#c ', 'input[type="password"]', 'a[title="x > y, z"]', 'div:not(.a, .b)', '#a\\ b', '.a\\31 23'])('takes the compound selector %s', (selector) => {
    expect(isCompoundSelector(selector)).toBe(true)
  })

  it.each(['div p', 'div > p', 'a + b', 'a ~ b', 'a, b', '', '  ', 'a[href', 'a[title="x]'])('refuses %j, which is not one, when an extension adds it', (selector) => {
    expect(isCompoundSelector(selector)).toBe(false)
    expect(() => addShowRules([], [show([matcher(undefined, { css: [selector] })])])).toThrow('compound')
  })

  it('reads back a kept rule with another kind of selector, and the other rules with it', () => {
    const warn = vi.fn()
    const kept = [show([matcher(undefined, { css: ['div p'] })], { id: 'old' }), show([matcher({ hostEquals: 'a.example' })], { id: 'plain' })]
    expect(readKeptShowRules(JSON.stringify(kept), warn).map((rule) => rule.id)).toEqual(['old', 'plain'])
    expect(warn).not.toHaveBeenCalled()
  })

  it('refuses what it does not run, and then takes none of the rules', () => {
    const bad: unknown[] = [
      'no list',
      [{ conditions: [], actions: [{ instanceType: 'declarativeContent.RequestContentScript' }] }],
      [show([{ instanceType: 'other' }])],
      [show([matcher({ hostEquals: 3 })])],
      [show([matcher({ nothing: 'x' })])],
      [show([matcher({ urlMatches: '(a+)+$' })])],
      [show([matcher({ ports: ['80'] })])],
      [show(Array.from({ length: 101 }, () => matcher()))],
      Array.from({ length: SHOW_RULES_MAX + 1 }, () => show([]))
    ]
    for (const added of bad) expect(() => addShowRules([], added), JSON.stringify(added).slice(0, 80)).toThrow()
  })

  it('replaces a rule of the same id, numbers the others apart, and removes by id or all', () => {
    const first = addShowRules([], [show([], { id: 'a' }), show([])]).rules
    expect(first.map((rule) => rule.id)).toEqual(['a', '_1_'])
    const second = addShowRules(first, [show([], { id: 'a', priority: 3 }), show([])]).rules
    expect(second.map((rule) => [rule.id, rule.priority])).toEqual([['_1_', 100], ['a', 3], ['_2_', 100]])
    expect(removeShowRules(second, ['a']).map((rule) => rule.id)).toEqual(['_1_', '_2_'])
    expect(removeShowRules(second, undefined)).toEqual([])
  })

  it('reads back what was kept, and says so of a text it cannot read', () => {
    const warn = vi.fn()
    expect(readKeptShowRules(JSON.stringify(rules({ hostEquals: 'a.example' })), warn)).toEqual(rules({ hostEquals: 'a.example' }))
    expect(warn).not.toHaveBeenCalled()
    expect(readKeptShowRules('{', warn)).toEqual([])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be read'))
  })
})
