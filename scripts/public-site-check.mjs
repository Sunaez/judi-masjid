// Screenshots the public home page at phone and desktop widths, light and dark, plus a
// prefers-reduced-motion pass that fails if anything still animates or stays hidden.
//
//   npm run dev                     # in another terminal
//   npm exec --yes --package=playwright -- node scripts/public-site-check.mjs [outDir] [baseUrl]
//
// Prayer times are seeded through the app's own localStorage cache and Firebase requests are
// held open, so the page renders the same fixed day without a real Firestore project.
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

// Playwright isn't a project dependency: find it next to a PATH entry (npm exec --package puts
// it there), as scripts/display-browser-check.cjs does, or fall back to a global install.
function loadPlaywright() {
  const require = createRequire(import.meta.url)
  for (const directory of (process.env.PATH ?? '').split(path.delimiter)) {
    try { return require(require.resolve('playwright', { paths: [path.dirname(directory)] })) } catch {}
  }
  try { return require('playwright') } catch {}
  throw new Error('Run through: npm exec --yes --package=playwright -- node scripts/public-site-check.mjs')
}
const { chromium } = loadPlaywright()

const outDir = process.argv[2] ?? 'public-site-shots'
const baseUrl = process.argv[3] ?? 'http://localhost:3000/'
const now = new Date('2026-12-20T14:10:00Z') // 14:10 in London: Asr jama'at is next
const dateKey = '20/12/2026'
const times = {
  fajrStart: '06:20', fajrJamaat: '07:00', sunrise: '08:16', dhuhrStart: '12:10', dhuhrJamaat: '12:45',
  asrStart: '13:45', asrJamaat: '14:15', maghrib: '15:56', ishaStart: '17:40', ishaJamaat: '19:30',
}

const cases = []
for (const theme of ['light', 'dark']) for (const width of [360, 390, 430, 1280]) cases.push({ theme, width, reduced: false })
cases.push({ theme: 'dark', width: 390, reduced: true }, { theme: 'light', width: 1280, reduced: true })

mkdirSync(outDir, { recursive: true })
const browser = await chromium.launch()
let failures = 0

for (const { theme, width, reduced } of cases) {
  const name = `${theme}-${width}${reduced ? '-reduced-motion' : ''}`
  const context = await browser.newContext({
    viewport: { width, height: width < 600 ? 844 : 900 },
    colorScheme: theme,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  })
  const page = await context.newPage()
  await page.clock.setFixedTime(now)
  await page.route(/googleapis\.com|firebase|vercel-scripts/, () => {}) // never answered
  await page.addInitScript(([key, value]) => {
    localStorage.setItem('judi.display.timetables.v1', JSON.stringify({ [key]: { times: value, savedAt: Date.now() } }))
  }, [dateKey, times])

  await page.goto(baseUrl, { waitUntil: 'load' })
  await page.waitForTimeout(1500)
  const height = await page.evaluate(() => document.body.scrollHeight)
  for (let y = 0; y < height + 1000; y += 500) {
    await page.evaluate(top => window.scrollTo(0, top), y)
    await page.waitForTimeout(120)
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(800)

  if (reduced) {
    const problems = await page.evaluate(() => [
      ...document.getAnimations().filter(a => a.playState === 'running').map(a => `animating: ${a.animationName ?? a.constructor.name}`),
      ...[...document.querySelectorAll('[data-reveal="pending"]')].map(() => 'section left hidden by reveal'),
    ])
    if (problems.length) {
      failures++
      console.error(`FAIL ${name}:`, problems.join(', '))
    }
  }

  await page.screenshot({ path: `${outDir}/${name}.png`, fullPage: true })
  console.log(`ok ${name}`)
  await context.close()
}

await browser.close()
process.exit(failures ? 1 : 0)
