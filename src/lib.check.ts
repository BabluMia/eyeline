// Run with: npm run check
import assert from 'node:assert/strict'
import { matchWords, mmss, tokenize } from './lib.ts'

const { lines, words } = tokenize('Hello world, this is [smile] my first take.\nThe end.')
assert.deepEqual(words, ['hello', 'world', 'this', 'is', 'my', 'first', 'take', 'the', 'end'])
assert.equal(lines.length, 2)
assert.ok(lines[0].some((t) => t.note && t.t === 'smile'))

assert.equal(matchWords(words, ['this', 'is'], 0), 4)
assert.equal(matchWords(words, ['first', 'take'], 4), 7)
assert.equal(matchWords(words, ['nonsense'], 0), -1)
assert.equal(matchWords(words, ['end'], 0), -1) // one word too far ahead is ignored

assert.deepEqual(tokenize('আমি বাংলায় কথা বলি।').words, ['আমি', 'বাংলায়', 'কথা', 'বলি'])
assert.equal(mmss(59.6), '1:00')

console.log('lib ok')
