# Plan: public site — SEO, prayer times, and UI fixes

Status: **All four phases done** (see their notes below). Grounded in the code as of `8e025d9`.
Revision 2: adds the masjid's decisions and review fixes, and changes the order to Phase 4 → 2 → 1 → 3.

## Decisions from the masjid

- **Hijri date: calculated, not sighted.** No moon-sighting offset and no admin adjustment. Format with
  `Intl.DateTimeFormat('en-GB-u-ca-islamic-umalqura', { timeZone: 'Europe/London', day: 'numeric', month: 'long', year: 'numeric' })`.
  - **Why `islamic-umalqura`, not plain `islamic`:**
    - Umm al-Qura is a published, rule-based calendar (the official Saudi one), so every engine that
      supports it gives the same day.
    - Plain `islamic` is an unspecified "astronomical" approximation. Its result depends on the
      engine's ICU build and can differ by a day between Node (the server) and a visitor's browser.
      That would show two different dates and cause hydration mismatches once pages are pre-rendered.
    - `islamic-civil` is a fixed arithmetic scheme. It's already a day behind Umm al-Qura for December 2026
      (it gives 10 Rajab, see below).
  - The existing display formatters (`DateTimeWeather.tsx:95`, `PostPrayerTableOverlay.tsx:74`) and
    `src/lib/islamicDate.ts` (Ramadan/Eid detection) switch to `islamic-umalqura` too, so the kiosk and the
    website never disagree.
  - **Worked example (checked with Node 22's ICU):** for **Sunday 20 December 2026** the formatter returns
    **"11 Rajab 1448 AH"**. The heading shows "Sunday 20 December 2026 · 11 Rajab 1448". The previous plan's
    "29 Jumada al-Akhirah 1448" was wrong.
  - The Hijri day changes at midnight in Europe/London, not at Maghrib. This is accepted as part of using a
    calculated civil calendar.
- **Jumu'ah: 12:45 in winter (GMT) and 13:30 in summer (BST).**
  - Store both in a Firestore settings doc next to `donationSettings`: `jumuahTimes: { winter: "12:45", summer: "13:30" }`.
    Admins can edit both in the dashboard, and the defaults are used if the doc is missing.
  - Choose the time automatically for **that Friday**. `isBritishSummerTime(date)` in `src/lib/mosqueClock.ts`
    reads the Europe/London offset at 12:00 on that date (`Intl` `timeZoneName: 'shortOffset'`: `GMT+1` means BST).
    `getJumuahTime(date, jumuahTimes)` returns `summer` or `winter`.
  - The kiosk slide (`src/app/display/Components/Rotator/Specials/Welcome.tsx:154`, hard-coded `12:45`
    today) and the public site both use the same helper and settings doc.
  - Tests: last Friday of March and of October (the clocks change on the Sunday after), plus a mid-winter and a
    mid-summer Friday.

## What the code does today (findings that shape the plan)

- `src/app/(themed)/page.tsx` is one `'use client'` component that switches sections from
  `window.location.hash`. `src/app/(themed)/layout.tsx` is also `'use client'`, so the server sends an empty
  shell and neither file can export per-page `metadata`.
- Prayer times come only from the browser (`usePrayerTimesFromFirebase` → Firestore client SDK).
  `firestore.rules` allows public reads, so a server component can read the same documents without new credentials.
- Dates are already worked out in Europe/London in places: `mosqueDateKey`/`getTodayDateString` in
  `src/lib/mosqueClock.ts`. But `TimeUntil.tsx` builds prayer `Date`s with local `setHours`, which is wrong for
  any visitor whose device isn't on UK time.
- The root `src/app/layout.tsx` is a server file with the description "Kiosk display & admin for Al-Judi Masjid".
- Admin writes use the Firestore client SDK. The rules allow any signed-in user to write, and
  `src/lib/firebaseAdmin.ts` (Admin SDK) exists but isn't used yet.
- **Timetable:** `timetableStorage.ts` saves uploads as base64 data URLs inside Firestore docs. `PrayerTimeTable.tsx`
  puts that string into the preview `<img>`, two link `href`s and `TimetableDownload`, which is where the ~300 KB in
  the page comes from. `public/Timetables/12-2026.jpg` does not exist.
- **Theme:** `next-themes` already defaults to `system`, but the toggle only switches light ↔ dark. After
  one tap, the device setting is ignored for good.
- **Footer** (`Footer.tsx:84`) has a "Site access" block linking to `/display/` and `/admin/`.
- Production domain in the code: `https://www.aljudi-masjid.co.uk` (display slide).
- Stripe returns to `/?donation=success` and `/?donation=cancelled#donate`
  (`src/app/api/stripe/checkout-session/route.ts:121-122`).

## Time zone rule (applies to every phase)

"Today", "tomorrow", "next prayer", "is it Friday / BST" and the `initialDate === today` comparison are
**always worked out in Europe/London** with `mosqueClock.ts` helpers, never with the machine's local time. This applies on
both the server (Vercel runs in UTC) and the client (visitors may be anywhere).

- Replace local `new Date().setHours(...)` in `TimeUntil.tsx` (and the new next-prayer helper) with `mosqueTimeOnDate`.
- **Required test: 00:30 BST** (for example `2026-06-14T23:30:00Z`, which is 00:30 on 15 June in London). Server and client must both
  say today is 15/06/2026. Pre-rendered `initialDate` 14/06 must be **rejected** by the client, and 15/06 accepted.
  Add the matching GMT case (00:30 GMT = 00:30Z) and a day where the clocks change.

---

## Phase 4 — Layout and visual fixes (ship first)

Doesn't depend on anything else. Changes made in `page.tsx` carry over when Phase 1 splits it into route files.

1. **Section order** (`HomeSection`): Hero → Prayer times (+ timeline) → Verse → Donate → Feedback.
   Split `QuranAndDonation` into its two halves. Restyle `Feedback` as a compact one-row strip at the end
   (short line + button, no illustration on mobile).
2. **Countdown font** (`TimeUntil.tsx`): remove `font-mono` and add `tabular-nums`. Nothing else; Poppins is
   already inherited.
3. **Countdown digit reel clipping on mobile:** the rolling `DigitColumn` uses `h-[1em]` + `leading-[1em]` +
   `overflow-hidden`, which cuts off Poppins' ascenders and descenders, so half-digits show. Give each cell an explicit
   line-height (for example `1.15em`), set the column height and `translateY` step to the same value, and check at 360 px.
4. **Mobile hero** (`home.css` ≤599px):
   - Hide `.aero-moon` below 600px. The dome's own crescent is enough, and repositioning it is fragile.
   - "day." orphan: wrap "every day." in `white-space: nowrap`, and add `text-wrap: balance` to `.welcome-description`.
   - Smooth the hard edge where the hero's green wave meets the next section. Fade the hills' bottom into
     `--background-end` with a gradient or mask, or extend the front hill's fill below the fold.
5. **Focus outline on `<main>`:** `main` gets programmatic focus after section changes, which draws a black box.
   Add `main:focus { outline: none }` and keep a visible ring only for `:focus-visible` on interactive elements.
6. **Half-empty layouts:**
   - On desktop the timeline card sits next to the much taller prayer table. Use `align-items: start`, give the
     timeline its own natural height, and move the countdown into the timeline card to balance the two.
   - The verse card stretches to the donate form's height: `align-self: start` (or stack them, since Phase 4.1
     separates them anyway).
7. **Donate button:** keep it enabled. Below the minimum, tapping it focuses the amount input and shows
   "Enter an amount (minimum £X)" inline (`aria-describedby`, `role="alert"`). While `redirecting`, use a clearly
   muted style (`--surface-soft` background, `--text-muted` text, no shadow or lift), never opacity on amber.
8. **Dark palette** (`public-theme.css`):
   - Page `--background-end` ≈ `#1a1512` and `--background-start` ≈ `#241b16`.
   - Lift `--surface` to ≈ `#2e251f` and `--surface-raised` to ≈ `#3a2e25`, and strengthen `--border-color`.
   - Light mode has the same card-edge problem; fix it with a slightly stronger border and shadow.
9. **Dark mode: less amber.** Keep gold only for primary actions ("Support the masjid", "Donate") and the
   next-prayer highlight. Make secondary buttons (`.aero-button-secondary`, the timetable view and download buttons)
   outlined, with a transparent fill and gold border/text. Tone down the theme toggle's glow ring.
10. **Contrast, both themes:** small grey text ("Minimum donation", table headers, the Jama'at note, eyebrows) must
    reach **4.5:1** against its actual background in light and dark. Darken `--text-muted` in light mode and check
    each pairing with a contrast script.
11. **Mobile timeline:** replace the sideways-scrolling timeline (`PrayerTimeline.tsx` `scrollRef`) and its visible
    scrollbar below 600px with a vertical list, or a single "Next: Fajr 07:00" line plus the list.
12. **Verse copy:**
    - The badge shows `29:69`, from `formatVerseReference(surah, …)` with the surah number. Map the number to its name
      using the surah list in `AddMessage/QuranData.tsx` (moved to `src/lib/quranSurahs.ts`) to show "Al-'Ankabut 29:69".
    - Fix the double full stop "good..": collapse repeated trailing punctuation on render and correct the stored
      message text in Firestore.
13. **Theme:** a three-state control (System / Light / Dark), or the toggle plus a "Use device setting" reset.
    `next-themes` already defaults to system and remembers the choice. The admin NavBar toggle gets the same change.

**Check:** Playwright screenshots at 360, 390, 430 and 1280 px in light and dark, plus a
**`prefers-reduced-motion: reduce` pass** (`page.emulateMedia({ reducedMotion: 'reduce' })`). In that pass,
the welcome letter animations, section reveals, digit reel and `SectionTransition` must not animate and
must still show their final content. Also run the contrast script, `npm test` and `npm run lint`.

**Done — notes from the implementation:**
- Screenshots and the reduced-motion check are now repeatable with `scripts/public-site-check.mjs` (seeds prayer
  times, holds Firebase requests open, and fails if anything animates or stays hidden under reduced motion).
- Measured contrast: the small grey text already passed 4.5:1 (5.5–9:1). The one real failure was the faded
  Donate button (3.4–3.7:1). Light `--text-muted` was still darkened to `#3d5a5f`, because it only just passed
  (4.52:1) on the deepest sky blue.
- The dark palette variables are shared with `/display` and `/admin`, so their dark backgrounds are a step darker too.
- "good..": the verse is tidied when shown. The stored message text in Firestore still needs correcting by an admin.
- The "Site access" footer block stays until Phase 1, as planned.
- The prayer-time countdown and timeline now use the masjid clock (`mosqueTimeOnDate`), as the time zone rule requires.

## Phase 2 — Metadata, Open Graph, schema

Works on the current single-URL site because the root layout is already a server file. Per-page titles and
canonicals wait for Phase 1.

1. Root `layout.tsx`: set `metadataBase: new URL('https://www.aljudi-masjid.co.uk')` (pending confirmation), a title template
   `'%s · Al-Judi Masjid'`, and the default description
   "Al-Judi Masjid, 298 Dudley Road, Birmingham. Daily prayer and Jumu'ah times, donations and contact."
2. Open Graph: `og:title`, `og:description`, `og:type=website`, `og:locale=en_GB` and `og:image` (absolute,
   1200×630, under ~300 KB for WhatsApp). Twitter: **`twitter:card = summary_large_image`** plus title,
   description and image. The image source is an open question: a generated `opengraph-image.tsx` card, or a photo.
3. JSON-LD in the root layout (server-rendered `<script type="application/ld+json">`):
   - `@type: "Mosque"`, `name`, `url`, `email`, `hasMap`, and `address` (PostalAddress: 298 Dudley Road,
     Birmingham, B18 4HL, GB).
   - **No `telephone` until the main number is confirmed.**
   - `geo` (GeoCoordinates) **for the actual entrance**, not the postcode centre. Take it from the building's
     pin in Google Maps or OS data and have the masjid confirm it. Leave `geo` out rather than guess.

**Check:** view-source shows the tags; after deploy, test a WhatsApp share, the Facebook Sharing Debugger and the
Google Rich Results test.

**Done — notes from the implementation:**
- `src/lib/site.ts` holds the URL, name, description, address and `mosqueJsonLd()`. The canonical origin can be
  overridden with `NEXT_PUBLIC_SITE_URL` (for example on a staging deploy).
- The share image is generated at build time by `src/app/opengraph-image.tsx` (1200×630, about 87 KB), with
  `twitter-image.tsx` reusing it. It uses bundled Poppins (`src/assets/fonts`, OFL licence). To use a photo instead, add
  `src/app/opengraph-image.jpg` and delete the `.tsx` file.
- `<html lang>` is now `en-GB`, and the display page's title reads "Display · Al-Judi Masjid" under the new template.
- The description and the card mention Jumu'ah times, which only appear on the site in Phase 3.
- Not done here (needs the live site): WhatsApp share test, Facebook Sharing Debugger, Google Rich Results test.

## Phase 1 — Real URLs + pre-rendering

**Routes** (each a server `page.tsx` inside `src/app/(themed)/`):

| Path | Content | Replaces |
|---|---|---|
| `/` | Hero, today's prayer times, verse, donate, feedback strip | `#home` |
| `/prayer-times` | Full table + timeline + timetable download | `#prayer-timetable` |
| `/donate` | `DonationOptions variant="full"` | `#donate` |
| `/contact` | Contact cards | `#contact` |
| `/resources` | Useful links | `#useful-links` |

**Steps**
1. Make `(themed)/layout.tsx` a server component. Move `PrayerTimesProvider` + `ThemeProvider` into a
   `'use client'` `Providers.tsx`. **Keep `suppressHydrationWarning` on `<html>`** in the root layout:
   `next-themes` still sets the class before hydration.
2. Split `page.tsx`. Shared chrome (NavBar, EidSalahNotice, Footer, thank-you dialog) goes into a client
   `SiteShell` rendered from the layout, and each section becomes its own route file. Remove the `activeSection`
   state, the `hashchange`/`popstate` listeners and `renderSection`.
   - If a `template.tsx` is added for page fades, it must sit **below** `Providers` and `SiteShell`, so that
     `PrayerTimesProvider` (and its Firestore polling) and the countdown don't remount on every navigation.
     The order is layout → Providers → SiteShell (NavBar, countdown) → template → page.
3. `NavBar`: `next/link` to real paths, with `usePathname()` for `aria-current`. Point the "Support the
   masjid" button in `Welcome.tsx` at `/donate`.
4. **Server data for pre-render:**
   - Add `src/lib/server/getPrayerTimes.ts`. It reads the London-today doc (`getTodayDateString()` → `mosqueDateKey`,
     already London-based) on the server.
   - Pages use `export const revalidate = 600`.
   - Pass `initialTimes` + `initialDate` into `PrayerTimesProvider`. The client accepts them only if
     `initialDate === getTodayDateString()` (London). Otherwise it shows the skeleton and fetches. See the time zone rule
     and its 00:30 BST test.
5. **On-demand revalidation:** the admin uses the client SDK, so it can't call `revalidatePath` directly.
   - Add an authenticated `POST /api/revalidate`. The admin sends its Firebase ID token
     (`auth.currentUser.getIdToken()`), and the route verifies it with `firebaseAdmin` `getAuth().verifyIdToken()`
     before it calls `revalidatePath` for the affected routes.
   - Call it after a prayer-time sync, a Jumu'ah settings save and a timetable upload.
   - This needs the Admin SDK env vars on Vercel. Without them, pages still refresh every 10 minutes.
6. **Old links keep working:** a small client effect on `/` maps `#donate`, `#contact`, `#prayer-timetable` and
   `#useful-links` → `router.replace('/donate')` etc. (hashes never reach the server).
7. Stripe: `success_url` → `/donate?donation=success&session_id=…`, `cancel_url` → `/donate?donation=cancelled`.
   Keep the thank-you dialog working on `/` as well during the switch.
8. **Search engines and private pages:**
   - `src/app/sitemap.ts` lists the 5 public routes.
   - `src/app/robots.ts` disallows `/admin`, `/display` and `/test-prayer-transition`.
   - **Also** export `metadata = { robots: { index: false, follow: false } }` from the `/admin` and `/display` layouts
     (`display/layout.tsx` and `(themed)/admin/layout.tsx`). A disallowed URL can still be indexed from
     external links, so the rule alone isn't enough.
   - Remove the "Site access: Display / Admin" block from the public `Footer.tsx`.
9. Per-page `metadata` with `alternates.canonical`, for example `/prayer-times` → "Prayer times — Dudley Road, Birmingham".

**Check:** on a production build, `curl` each route. The HTML must contain today's date, the prayer times
table and the donate copy. Jumu'ah isn't checked here because it arrives in Phase 3. Update the `__tests__` that
drive hash navigation, and add the 00:30 BST provider test.

**Done — notes from the implementation:**
- Routes live in `src/app/(themed)/(site)/`. Its server layout reads today's times (`src/lib/server/prayerTimes.ts`, Firestore
  REST with Next's fetch cache) and wraps the pages in `PrayerTimesProvider` + `SiteShell`. `(themed)/layout.tsx` now
  only holds the theme, and `test-prayer-transition` has its own provider layout.
- No `template.tsx` was added. The layout keeps the provider, nav and countdown mounted across navigations, and
  `SiteShell` moves focus to `<main>` after each client-side navigation.
- Anything that depends on the clock (the timeline and countdown) renders only after mounting, so the cached server HTML and the
  first browser render agree. The timetable month label is formatted in English for London time for the same reason.
- If the device has a cached copy of today's times, that copy wins over the server's.
- Checked end to end against the Firestore emulator:
  - a plain fetch of `/` and `/prayer-times` contains the seeded times, and `/donate`, `/contact` and `/resources` contain their content;
  - a page cached on 20 Dec opened at 00:30 on 21 Dec doesn't show the 20th's times, with no console errors;
  - old `#donate`-style links and the old Stripe cancel URL redirect.
- `/api/revalidate` needs the Admin SDK variables on Vercel (`FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, see `.env.example`).
  It returns 503 without them, and pages then refresh every 10 minutes. It hasn't been run against a real Firebase project.
- The `/prayer-times` description doesn't mention Jumu'ah yet; add it in Phase 3.
- The header's "Display ↗" link is still there (only the footer block was in scope).

## Phase 3 — Prayer times content

1. **Jumu'ah:** add the `jumuahTimes` settings doc, the admin field, and `isBritishSummerTime`/`getJumuahTime` (see
   Decisions). Show a Jumu'ah row/card in the table (highlighted on Fridays) and on `/prayer-times`, pre-rendered from the
   server. Point the kiosk `Welcome.tsx:154` at the same helper.
2. **Date header:** "Sunday 20 December 2026 · 11 Rajab 1448", from `timesDate` + a new `formatIslamicDate()`
   in `islamicDate.ts` using `islamic-umalqura` in Europe/London. Rendered on the server and on the client from
   the same London date, so they match on hydration.
3. **Sunrise row:** between Fajr and Dhuhr, with "Begins" only, an em dash for Jama'at and muted styling. Drop the
   `Omit<…,'sunrise'>` type.
4. **Next prayer:** move the "next event" logic from `TimeUntil.tsx` into `getNextPrayer(times, now)` in
   `src/lib/prayerTimeUtils.ts`, London-based. The table highlights the next prayer's row (`aria-current="time"`,
   gold left border and tint).
5. **After Isha:**
   - The **table stays on today until midnight (Europe/London)**. It then rolls over to the new day, as the hook's
     midnight rollover already does.
   - Optionally add a small **Today / Tomorrow** toggle above the table, which lets people check tomorrow's Fajr in the evening.
   - The **countdown** can point to **tomorrow's Fajr** straight after Isha ("Fajr tomorrow in 07:12:30"). The hook
     gains `tomorrowTimes`, fetched lazily after Isha with `getTomorrowDateString` (London).
6. **Timetable: move uploads to Firebase Storage** (preferred).
   - Upload to `timetables/{yyyy}-{mm}.jpg`, or `ramadan-{yyyy}.jpg`, in the existing bucket. Firestore keeps only
     `{ url, label, month, year, active }`. No base64 in Firestore, and no separate metadata doc.
   - Add `storage.rules`: public read on `timetables/**`, writes only for signed-in users (matching Firestore),
     and register it in `firebase.json`.
   - Set `contentDisposition: 'attachment; filename="Al-Judi-Timetable-December-2026.jpg"'` in the upload metadata.
     The `download` attribute is ignored for cross-origin URLs, so this header is what gives the sensible file name.
   - Add a one-off migration script that moves existing base64 docs into Storage and rewrites them.
   - In `PrayerTimeTable` / `TimetableDownload`, use the Storage URL for the preview `<img>` and the link, with the
     static `public/Timetables/MM-YYYY.jpg` as the fallback when nothing is uploaded.
   - **Keep the download button on the card and remove the one inside the preview dialog.** Also collapse the duplicate
     Ramadan download/full-view links into that single card button + preview.
   - If a route handler is used instead (`/timetable/[file]`), a request for a month with no timetable **returns
     404**, never the active timetable.

**Check:** the pre-rendered `/` and `/prayer-times` HTML contain the Jumu'ah time and the Hijri date. Unit tests
for `getJumuahTime` across both clock changes, `formatIslamicDate` (20 Dec 2026 → 11 Rajab 1448) and
`getNextPrayer` (before Fajr, between prayers, after Isha → tomorrow's Fajr). Page weight drops by about
300 KB with no `data:image` in the HTML or the JS payload.

**Done — notes from the implementation:**
- **Hijri date:** `ISLAMIC_CALENDAR_LOCALE` (`islamic-umalqura`) in `src/lib/islamicDate.ts` is now used by the site and the
  kiosk (`DateTimeWeather`, `PostPrayerTableOverlay`). `formatIslamicDateForKey('20/12/2026')` → "11 Rajab 1448". The
  existing Ramadan/Eid tests still pass.
- **Jumu'ah:** pure helpers in `src/lib/jumuah.ts` (`isBritishSummerTime`, `upcomingFriday`, `getJumuahTime`, defaults
  12:45 / 13:30). Stored at `settings/jumuah` (`src/lib/firebase/jumuahSettings.ts`); a "Jumu'ah Times" card sits in the
  admin settings grid and saving refreshes the public pages. The site reads it on the server (`src/lib/server/jumuahTimes.ts`,
  tag `site-settings`); the kiosk uses `useJumuahTimes` (one shared live listener, cached in localStorage).
  On days other than Friday the row shows the coming Friday's time ("Fridays"); on Fridays it says "Today" and Jumu'ah
  takes Dhuhr's place for the next-prayer highlight and the timeline.
- **Table:** date header, muted Sunrise row, Jumu'ah row, and the next row marked `aria-current="time"` with a "Next"
  badge after mount. No Today/Tomorrow toggle (left out; the countdown covers the evening case).
- **After Isha:** the table stays on today; the countdown fetches tomorrow's Fajr (device cache first) and shows
  "Fajr tomorrow at …". This lives in `PrayerTimeline` rather than the shared hook, so the kiosk is unchanged.
- **Timetables:** uploads go to Storage at `timetables/{docId}.jpg|png` (the `{yyyy}-{mm}` naming was dropped: a
  re-upload for the same month would overwrite the live file). The site links to a same-origin route,
  `src/app/timetable/route.ts`, which serves the active timetable from Storage **or** decodes an older base64 upload, so
  old uploads keep working before the migration. `?download=1` sends it under **the name of the file uploaded in admin** (`originalName`, or the label if a record has
  none), so every new timetable downloads under its own name; 404 when
  nothing is active, 502 when Firebase is unreachable; CDN-cached for 10 minutes. Links carry `?v=<docId>`, so a newly
  activated timetable gets a fresh URL. Pages learn only the label and id (field-mask query in
  `src/lib/server/activeTimetable.ts`), so base64 never reaches the HTML.
  - The card has **View timetable** (preview dialog with "Open full size", loaded on first click) and **Download**.
    Both still show when today's times fail to load. The dialog's own download button and the duplicate Ramadan links
    are gone.
  - If nothing is published, the bundled `/Timetables/MM-YYYY.jpg` is used if a HEAD check finds it; otherwise
    the buttons are hidden.
  - `storage.rules` was added (public read, signed-in writes, images up to 5 MB) and `npm run deploy:rules` deploys it.
    Migration (optional now): `npm run migrate:timetables -- --dry-run`, then without the flag.
  - *Fix after review:* the first version ignored old uploads and removed the preview dialog, so the live site lost
    both buttons.
- **Storage plan:** new projects' default buckets need the Blaze plan. Check the project has a bucket before deploying
  the storage rules. Until it does, admin uploads are saved as base64 in Firestore (shrunk to fit if needed), which
  `/timetable` serves the same way; once a bucket exists, new uploads go there and the migration script moves the rest.

## Order, size and testing

| Order | Phase | Effort | Risk |
|---|---|---|---|
| 1st | 4 Visual fixes | Medium | Low |
| 2nd | 2 Metadata/OG/schema | Small | Low |
| 3rd | 1 Routes + pre-render | Large | Medium: navigation, Stripe URLs, tests, time zone |
| 4th | 3 Prayer content | Medium | Low–medium: Storage migration, tomorrow fetch, settings doc |

For every phase, run `npm test`, `npm run lint` and `next build`. Take Playwright screenshots (mobile and desktop, light,
dark and reduced motion) before and after. From Phase 1 on, also `curl` the pre-rendered HTML.

## Open questions for the masjid

1. Is **07734 155 096** the right main masjid number for the schema? (It's left out until confirmed.)
2. Confirm **https://www.aljudi-masjid.co.uk** as the canonical URL.
3. **OG image:** a generated branded card, or a real photo of the masjid?
