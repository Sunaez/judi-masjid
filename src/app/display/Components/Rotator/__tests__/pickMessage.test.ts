import { NO_TURNS, pickMessage } from '../pickMessage'

const message = (id: string) => ({ id, sourceType: id.startsWith('a') ? 'other' as const : 'quran' as const })
function play(ids: string[], count: number, start = NO_TURNS) {
  let turns = start
  const shown = Array.from({ length: count }, () => {
    const next = pickMessage(ids.map(message), turns)
    turns = next.turns
    return next.choice.id
  })
  return { shown, turns }
}

it('gives announcements every other turn, each in order', () => {
  const { shown } = play(['v1', 'a1', 'v2', 'v3', 'a2', 'a3'], 12)
  expect(shown.filter((_, turn) => turn % 2 === 0)).toEqual(['a1', 'a2', 'a3', 'a1', 'a2', 'a3'])
  expect(shown.filter((_, turn) => turn % 2 === 1).every(id => id.startsWith('v'))).toBe(true)
})

it('uses every turn for whichever sort there is', () => {
  expect(play(['a1', 'a2'], 4).shown).toEqual(['a1', 'a2', 'a1', 'a2'])
  expect(play(['v1'], 3).shown).toEqual(['v1', 'v1', 'v1'])
})

it('shows a new announcement at the next announcement turn', () => {
  const { turns } = play(['v1', 'a1', 'a2'], 4)
  expect(play(['v1', 'a1', 'a2', 'a3'], 3, turns).shown).toEqual(['a3', 'v1', 'a1'])
})
