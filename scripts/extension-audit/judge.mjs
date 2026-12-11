// What a member of `chrome.*` is worth in the engine under audit, against the reference. Pure: read by compare.mjs and its test.

// An empty body: `() => {}`, `function () {}`, a method shorthand `get() {}`, or one that only names its arguments.
const EMPTY = /^(?:(?:async )?function ?[\w$]* ?\([^)]*\) ?\{ ?\}|(?:async )?(?:\([^)]*\)|[\w$]+) ?=> ?(?:\{ ?\}|void 0|undefined)|[\w$]+\([^)]*\) ?\{ ?\})$/

// Namespaces of the dev channel: stable Chrome does not give them, so their absence is no gap.
export const NOT_STABLE = ['processes', 'dns', 'csi', 'loadTimes']

// What a Manifest V2 extension does not get in Chrome either: its absence in an MV2 run is no gap.
const MV3_ONLY = ['action.', 'scripting.', 'offscreen.', 'sidePanel.', 'userScripts.', 'storage.session.', 'runtime.getContexts', 'runtime.onUserScript', 'permissions.addHostAccessRequest', 'permissions.removeHostAccessRequest']

export const compared = (path, mv) => !NOT_STABLE.includes(path.split('.')[0]) && !(mv === 'mv2' && MV3_ONLY.some((prefix) => path.startsWith(prefix)))

function own(path, member, referenceBehaviour, behaviour) {
  if (!member) return 'absent'
  if (EMPTY.test(member.source)) return 'stand-in'
  if (member.type === 'event') return referenceBehaviour?.fired?.[path] === 'fired' && behaviour?.fired?.[path] === 'silent' ? 'silent' : 'ok'
  const result = behaviour?.results?.[path]
  const expected = referenceBehaviour?.results?.[path]
  if (result?.state === 'silent' && expected?.state !== 'silent') return 'silent'
  if (result && ['error', 'throws'].includes(result.state) && expected?.state === 'answered') return 'fails'
  // Nothing where the reference gives a value.
  if (result?.state === 'answered' && result.value === 'undefined' && expected?.state === 'answered' && expected.value !== 'undefined') return 'empty'
  return 'ok'
}

/**
 * `ok`, `absent`, `stand-in` (an empty body), `silent` (neither an answer nor an event), `fails` (an error where the reference answers) or
 * `empty` (answers nothing where the reference gives a value). The `set` and `clear` of a setting whose `get` is not there are not there
 * either: a call to them answers like a success and changes nothing.
 */
export function judge(path, member, referenceBehaviour, behaviour) {
  const state = own(path, member, referenceBehaviour, behaviour)
  const setting = /^(privacy\.\w+\.\w+|proxy\.settings)\.(set|clear)$/.exec(path)
  if (state !== 'ok' || !setting) return state
  const get = behaviour?.results?.[`${setting[1]}.get`]
  if (get?.state === 'silent') return 'silent'
  return get?.state === 'answered' && get.value === 'undefined' ? 'empty' : 'ok'
}
