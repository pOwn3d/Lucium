import { describe, expect, it, vi } from 'vitest'
import { addShowRules, readKeptShowRules, removeShowRules, rulesShow, SHOW_RULES_MAX, type ShowRule } from './declarative-content'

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

  it('judges a condition with css or isBookmarked by its address alone, and shows nothing without a page or a rule', () => {
    const css = addShowRules([], [show([matcher({ hostEquals: 'a.example' }, { css: ['video'] })])]).rules
    expect(rulesShow(css, 'https://a.example/')).toBe(true)
    expect(rulesShow(css, 'https://b.example/')).toBe(false)
    expect(rulesShow(css, undefined)).toBe(false)
    expect(rulesShow([], 'https://a.example/')).toBe(false)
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
