// `node --test scripts/designer-export/coverage.test.mjs`
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coverage, textsSeen } from './coverage.mjs'

const items = [{ id: 'panel:find' }, { id: 'panel:auth' }, { id: 'state:x' }]

test('a failed or missing scene is never counted as captured, and keeps its reason', () => {
  const got = coverage(items, [{ file: 'a.png', covers: ['panel:find'] }, { covers: ['panel:auth'], error: 'timeout' }])
  assert.deepEqual(got.map((item) => item.captured), [true, false, false])
  assert.equal(got[1].reason, 'le scénario a échoué : timeout')
  assert.equal(got[2].reason, '')
})

test('a text is seen only when a picture showed all of its parts, in order', () => {
  const strings = { a: 'Fermer l’onglet', b: '{count} onglets fermés', c: 'Jamais montré' }
  assert.deepEqual(textsSeen(strings, ['Fermer\u00a0l’onglet', '3 onglets fermés']).map((t) => t.seen), [true, true, false])
})
