import type { ConditionData } from '../types'
import { NO_TURNS, pickMessage } from '../pickMessage'

// Capitals have a condition.
const message = (id: string) => ({ id, conditions: (/[A-Z]/.test(id) ? [{ type: 'day', entries: ['Friday'] }] : []) as ConditionData[] })
function play(ids: string, count: number, start = NO_TURNS) {
  let turns = start
  const shown = Array.from({ length: count }, () => {
    const next = pickMessage([...ids].map(message), turns)
    turns = next.turns
    return next.choice?.id
  })
  return { shown: shown.join(''), turns }
}

it('shows the normal messages one after the other, then starts again', () => {
  expect(play('123', 7).shown).toBe('1231231')
})

it('follows one conditional message with a random normal one', () => {
  expect(play('1A23', 20).shown).toMatch(/^(A[123]){10}$/)
})

it('shows every conditional message once, then one random normal one', () => {
  expect(play('A1B2C3', 40).shown).toMatch(/^(ABC[123]){10}$/)
})

it('picks every normal message sometimes, and never the same one twice in a row', () => {
  const normal = play('A123', 400).shown.replaceAll('A', '')
  expect(new Set(normal).size).toBe(3)
  expect(normal).not.toMatch(/(.)\1/)
})

it('repeats the only normal message, and the conditional ones when there is no normal one', () => {
  expect(play('A1', 4).shown).toBe('A1A1')
  expect(play('AB', 5).shown).toBe('ABABA')
})

it('adds a message whose condition becomes true to the round, and drops one whose condition ends', () => {
  const { turns } = play('AB12', 1)
  expect(play('ABC12', 3, turns).shown).toMatch(/^BC[12]$/)
  expect(play('A12', 2, turns).shown).toMatch(/^[12]A$/)
})

it('carries on with the normal order after the conditions end', () => {
  const before = play('1234', 2)
  const during = play('A1234', 6, before.turns)
  expect(play('1234', 4, during.turns).shown).toBe('3412')
})

it('starts a new round after a time with nothing to show', () => {
  const gap = play('', 1, play('A', 1).turns)
  expect(play('A1', 2, gap.turns).shown).toBe('A1')
})

it('keeps the order when messages are added or removed', () => {
  const { turns } = play('123', 2)
  expect(play('134', 4, turns).shown).toBe('3413')
})
