import { gsap } from 'gsap'
import { animateText } from '../animateText'

jest.mock('gsap', () => ({ gsap: { fromTo: jest.fn() } }))
const config = { enabled: true, animation: 'word-appear' as const, duration: 1000 }
const targets = () => (jest.mocked(gsap.fromTo).mock.calls.at(-1)![0] as unknown as HTMLElement[])

it('keeps the letters of a word together, so a line cannot break inside it', () => {
  const element = document.createElement('div')
  animateText(element, 'Community iftar\n6pm', config, false, 0)
  expect(element.textContent).toBe('Community iftar\n6pm')
  expect([...element.children].map(word => word.textContent)).toEqual(['Community', 'iftar', '6pm'])
  expect(targets()).toHaveLength(17)
})

it('keeps a Qur’anic pause mark with the word before it, and the words in line', () => {
  const element = document.createElement('div')
  const text = 'ٱلْقَيُّومُ ۚ لَا تَأْخُذُهُۥ'
  animateText(element, text, config, true, 0)
  expect(element.textContent).toBe(text)
  expect(targets().map(word => word.textContent)).toEqual(['ٱلْقَيُّومُ ۚ', 'لَا', 'تَأْخُذُهُۥ'])
  expect(targets().every(word => word.style.display === 'inline')).toBe(true)
})
