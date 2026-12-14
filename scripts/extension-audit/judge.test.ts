import { describe, expect, it } from 'vitest'
// @ts-expect-error -- a plain script of Node, without declarations
import * as script from './judge.mjs'

type Result = { state: string; value?: string }
type Behaviour = { results?: Record<string, Result>; fired?: Record<string, string> }
const judge = script.judge as (path: string, member: { type: string; source: string } | undefined, reference: Behaviour, behaviour: Behaviour) => string
const compared = script.compared as (path: string, mv: string) => boolean

const native = { type: 'function', source: 'function () { [native code] }' }
const answered = (value: string): Result => ({ state: 'answered', value })
const of = (path: string, mine: Result, reference: Result = answered('1')) => judge(path, native, { results: { [path]: reference } }, { results: { [path]: mine } })

describe('judge: the state of a chrome.* member against Chrome', () => {
  it('is absent without a member, and a stand-in with an empty body', () => {
    expect(judge('a.b', undefined, {}, {})).toBe('absent')
    for (const source of ['() => { }', 'get() { }', 'function () {}']) expect(judge('a.b', { type: 'function', source }, {}, {})).toBe('stand-in')
  })

  it('tells a silence, a failure and an empty answer from what works', () => {
    expect(of('a.get', { state: 'silent' })).toBe('silent')
    expect(of('a.get', { state: 'error' })).toBe('fails')
    expect(of('a.get', answered('undefined'))).toBe('empty')
    expect(of('a.get', answered('1'))).toBe('ok')
  })

  it('does not blame the engine for what Chrome does too', () => {
    expect(of('a.get', { state: 'silent' }, { state: 'silent' })).toBe('ok')
    expect(of('a.get', { state: 'error' }, { state: 'error' })).toBe('ok')
    expect(of('a.set', answered('undefined'), answered('undefined'))).toBe('ok')
  })

  it('says an event is silent only when Chrome fired it', () => {
    const event = { type: 'event', source: 'function () { [native code] }' }
    expect(judge('a.on', event, { fired: { 'a.on': 'fired' } }, { fired: { 'a.on': 'silent' } })).toBe('silent')
    expect(judge('a.on', event, { fired: { 'a.on': 'silent' } }, { fired: { 'a.on': 'silent' } })).toBe('ok')
  })

  it('carries the state of a setting from its get to its set and clear', () => {
    const behaviour = { results: { 'proxy.settings.get': answered('undefined') } }
    expect(judge('proxy.settings.clear', native, {}, behaviour)).toBe('empty')
    expect(judge('privacy.network.x.set', native, {}, { results: { 'privacy.network.x.get': { state: 'silent' } } })).toBe('silent')
  })

  it('leaves out what stable Chrome, or Manifest V2, does not give', () => {
    expect(compared('processes.terminate', 'mv3')).toBe(false)
    expect(compared('scripting.executeScript', 'mv2')).toBe(false)
    expect(compared('scripting.executeScript', 'mv3')).toBe(true)
  })
})
