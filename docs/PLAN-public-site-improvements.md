# Plan: public site — SEO, prayer times, and UI fixes

Status: **proposal, nothing implemented yet.** Grounded in the code as of `8e025d9`.

## What the code does today (findings that shape the plan)

- `src/app/(themed)/page.tsx` is one `'use client'` component. It switches sections from
  `window.location.hash`, and `src/app/(themed)/layout.tsx` is also `'use client'`. As a result
  the server sends an empty shell, and per-page `metadata` can't be exported from either file.
- Prayer times come only from the browser (`usePrayerTimesFromFirebase` → Firestore client SDK).
  `firestore.rules` allows public reads, so a server component can read the same documents
  without new credentials.
- The root `src/app/layout.tsx` is a server file. It sets the description to "Kiosk display & admin for Al-Judi Masjid".
- **Jumu'ah:** the only Jumu'ah time is hard-coded as `12:45` in the kiosk slide
  (`src/app/display/Components/Rotator/Specials/Welcome.tsx:154`). No data field exists for it.
- **Hijri date:** `src/lib/islamicDate.ts` and the display already format it with
  `Intl` `en-u-ca-islamic` in the masjid's time zone, so this can be reused.
- **Timetable download:** `PrayerTimeTable.tsx` uses `activeTimetable.imageData` (a base64 data URL
  stored in Firestore by `timetableStorage.ts`) in three places: the preview `<img>`, the
  `href` of up to two links, and `TimetableDownload`. That's where the ~300 KB string in the
  page comes from. **Note:** `public/Timetables/12-2026.jpg` does not exist. Only `03-2026.jpeg`,
  `10-2025.jpg` and `R-2026.jpg` are there, so linking to the static path alone would 404 this month.
- **Theme:** `ThemeProvider` already uses `next-themes` with `defaultTheme="system"`. The gap is that
  the toggle only goes light ↔ dark. After one tap the choice is saved in localStorage for good and
  there's no way back to "follow device". A visitor who once tapped it never sees system theme again.
- **Countdown font:** `TimeUntil.tsx` puts `font-mono` on the clock.
- **Donate button:** it's disabled with `disabled:opacity-60` over an amber `--accent-color` background. On
  the dark brown page that still reads as a solid, ready-to-press button.
- **Dark palette** (`src/app/public-theme.css` `html.dark .public-theme`): page `#34261e` → `#201a16`,
  surface `#2d241e`, surface-raised `#392c23`, all within a couple of steps of each other.
- The production domain appears once: `https://www.aljudi-masjid.co.uk` (display slide).
- Stripe returns to `/?donation=success` and `/?donation=cancelled#donate`
  (`src/app/api/stripe/checkout-session/route.ts:121-122`).

---

## Phase 1 — Real URLs + pre-rendering (biggest change, do first)

**Routes** (each a server `page.tsx` inside `src/app/(themed)/`):

| Path | Content | Replaces |
|---|---|---|
| `/` | Hero, today's prayer times, verse, donate teaser, feedback strip | `#home` |
| `/prayer-times` | Full table + timeline + timetable download | `#prayer-timetable` |
| `/donate` | `DonationOptions variant="full"` | `#donate` |
| `/contact` | Contact cards | `#contact` |
| `/resources` | Useful links | `#useful-links` |

**Steps**
1. Make `(themed)/layout.tsx` a server component. Move `PrayerTimesProvider` + `ThemeProvider` into a
   small `'use client'` `Providers.tsx`.
2. Split `page.tsx`. Move the shared chrome (NavBar, EidSalahNotice, Footer, thank-you dialog) into a client
   `SiteShell`, and turn each section function (`HomeSection`, `ContactSection` …) into its own route file.
   Remove `activeSection` state, `hashchange`/`popstate` listeners and `renderSection`.
3. `NavBar`: replace hash anchors + `onSectionChange` with `next/link` to real paths. Use `usePathname()`
   for `aria-current`. Update `Welcome.tsx` "Support the masjid" → `/donate`.
4. **Server data for pre-render:** add `src/lib/server/getPrayerTimes.ts`, which reads today's (and
   tomorrow's) Firestore doc on the server. Pages use `export const revalidate = 600` (ISR, 10 min) so
   the HTML always holds real times and a date.
   - Pass `initialTimes` + `initialDate` into `PrayerTimesProvider`. The hook seeds its state only when
     `initialDate === getTodayDateString()`, so a stale cached page can never show yesterday's times as today.
   - The visible date heading (Phase 2) makes any staleness obvious anyway.
   - Optional: call `revalidatePath` from the admin "Sync prayer times" action so edits show at once.
5. **Old links keep working:** a tiny client effect on `/` maps `#donate`, `#contact`,
   `#prayer-timetable`, `#useful-links` → `router.replace('/donate')` etc. (hashes never reach the server).
6. Stripe: `success_url` → `/donate?donation=success&session_id=…`, `cancel_url` → `/donate?donation=cancelled`.
   Keep the thank-you dialog working on both `/` and `/donate` during the switch.
7. Add `src/app/sitemap.ts` (5 public routes) and `src/app/robots.ts` (disallow `/admin`, `/display`,
   `/test-prayer-transition`).
8. Section transitions: `AnimatePresence` keyed on section goes away. Keep `SectionReveal`, and optionally add a
   `template.tsx` fade.

**Check:** `curl` each route on a production build. The HTML must contain the prayer times
table, the Jumu'ah time and the donate copy. Update `__tests__` that drive hash navigation.

## Phase 2 — Metadata, Open Graph, schema

1. Root `layout.tsx`: set `metadataBase: new URL('https://www.aljudi-masjid.co.uk')`, a title template
   `'%s · Al-Judi Masjid'`, and a default description:
   "Al-Judi Masjid, 298 Dudley Road, Birmingham. Daily prayer and Jumu'ah times, donations and contact."
2. Per-page `metadata` with `alternates.canonical`. For example, `/prayer-times` gets the title
   "Prayer times — Dudley Road, Birmingham" and a description that names Jumu'ah.
3. Open Graph + Twitter: `og:title`, `og:description`, `og:type=website`, `og:locale=en_GB`, `og:image`.
   Image: `src/app/opengraph-image.tsx` (next/og, 1200×630) using the masjid mark from `AeroLandscape`
   and the address, in the light palette. A static `public/og.jpg` also works if a photo is preferred.
   WhatsApp needs an absolute image URL under ~300 KB, which `metadataBase` takes care of.
4. JSON-LD in the root layout (server-rendered `<script type="application/ld+json">`):
   `@type: "Mosque"`, `name`, `url`, `address` (PostalAddress: 298 Dudley Road, Birmingham, B18 4HL, GB),
   `telephone`, `email`, `geo`, `hasMap`. Optionally add a weekly `Event`/`openingHoursSpecification` for
   Jumu'ah later.

**Check:** view-source shows the tags; test with a WhatsApp share, the Facebook Sharing Debugger and the
Google Rich Results test after deploy.

## Phase 3 — Prayer times content

1. **Jumu'ah time.** Add `jumuahTimes` (one or two khutbah/jama'at times) to a Firestore settings doc next to
   `donationSettings`, with an admin field in the dashboard and a default of `12:45`. Show a Jumu'ah row/card in the
   table (highlighted on Fridays) and on `/prayer-times`. Point the kiosk slide's hard-coded `12:45` at the same value.
2. **Date header.** Above the table, show "Sunday 20 December 2026 · 29 Jumada al-Akhirah 1448". Use
   `timesDate` from the hook and a new `formatIslamicDate()` in `islamicDate.ts` (reuse the display's formatter).
3. **Sunrise row.** Add it between Fajr and Dhuhr, with "Begins" only, an em dash for Jama'at and muted styling
   (it isn't a prayer). Drop the `Omit<…,'sunrise'>` type.
4. **Next prayer + after Isha.** Extract the "next event" logic from `TimeUntil.tsx` into
   `getNextPrayer(times, now)` in `src/lib/prayerTimeUtils.ts`, used by both the countdown and the table.
   - The table highlights the next prayer's row (`aria-current="time"`, accent left border and background tint).
   - After Isha jama'at: fetch tomorrow (`getTomorrowDateString`, already exists) and switch the
     table heading to "Tomorrow — Monday 21 December". The countdown then reads "Fajr tomorrow" against tomorrow's
     Fajr, not today's. The hook gains `tomorrowTimes`, fetched lazily after Isha.
5. **Timetable download without the data URL.**
   - Add a route handler `src/app/timetable/[file]/route.ts` (for example `/timetable/december-2026.jpg`). It reads the active
     timetable from Firestore on the server, decodes the base64 and returns `image/jpeg` with
     `Content-Disposition: attachment; filename="Al-Judi-Timetable-December-2026.jpg"` and cache headers. It
     falls back to `public/Timetables/MM-YYYY.jpg` when nothing is uploaded.
   - In `PrayerTimeTable` / `TimetableDownload`, use that URL for the link (`download` attribute set), the
     preview `<img>` and the Ramadan block. `getActiveTimetable()` is then only needed for the label. Better still,
     add a light `getActiveTimetableMeta()` that doesn't pull `imageData` (Firestore can't project fields with
     the web SDK, so store the label/name on a small separate doc on upload).
   - Remove the duplicate download button (the dialog has one and the card has one).

## Phase 4 — Layout and visual fixes

1. **Section order** (`HomeSection`): Hero → Prayer times (+ timeline) → Verse → Donate → Feedback.
   Split `QuranAndDonation` into its two halves (or reorder its grid). Restyle `Feedback` as a compact one-row
   strip at the end: a short line, a button, no illustration on mobile.
2. **Countdown font** (`TimeUntil.tsx`): drop `font-mono`, add `font-[family-name:var(--font-poppins)]`
   (inherits anyway) plus `tabular-nums` (`font-variant-numeric: tabular-nums`). Load Poppins 600 if the
   digits need weight.
3. **Mobile hero** (`home.css` ≤599px):
   - Moon: move `.aero-moon` to the top left of the sky / smaller (`left: 8%; right: auto; width: 64px`) so it clears the
     dome's finial crescent (or hide the moon below 600px).
   - "day." orphan: wrap "every day." in a `white-space: nowrap` span, add `text-wrap: balance` on
     `.welcome-description`, and drop the `<br>` on small screens (it's already `hidden sm:block`).
   - Check at 360, 390 and 430 px widths in both themes.
4. **Donate button:** keep it enabled. When the amount is below the minimum, tapping it focuses the amount input and
   shows inline "Enter an amount (minimum £X)" (`aria-describedby`, `role="alert"`). While disabled for
   `redirecting`, use a clearly muted style: `disabled:bg-[var(--surface-soft)] disabled:text-[var(--text-muted)]
   disabled:shadow-none disabled:translate-y-0`, never opacity on amber.
5. **Dark palette** (`public-theme.css`): page `--background-end` ≈ `#1a1512`, `--background-start` ≈ `#241b16`.
   Lift `--surface` to ≈ `#2e251f` and `--surface-raised` to ≈ `#3a2e25`, and raise `--border-color` contrast so card edges show.
   Fix the same edge issue in light mode (`--surface` `#f9fcfa` on `#f4faf7`) with a slightly stronger border and shadow.
   Check text contrast ≥ 4.5:1 for `--text-muted` on the new surfaces.
6. **Theme:** a three-state control (System / Light / Dark), or a toggle with a "Use device setting" reset. It defaults
   to system, and `next-themes` already remembers the choice. Add `disableTransitionOnChange` and make sure
   `color-scheme` is set for both themes. The admin NavBar toggle gets the same treatment.

## Order, size and testing

| Phase | Effort | Risk |
|---|---|---|
| 1 Routes + pre-render | Large | Medium: touches navigation, Stripe return URLs, tests |
| 2 Metadata/OG/schema | Small | Low |
| 3 Prayer content | Medium | Low–medium (tomorrow fetch, new admin field) |
| 4 Visual fixes | Small–medium | Low |

Phases 2 and 4 don't depend on Phase 1 and could ship first as quick wins (only the per-page
metadata waits for real routes). Run `npm test`, `npm run lint` and `next build`, then `curl` the
pre-rendered HTML and take Playwright screenshots (mobile + desktop, light + dark) before and after each phase.

## Open questions for the masjid

1. **Jumu'ah:** is it one time or two? Is 12:45 fixed all year, or does it change with BST/GMT?
2. **Phone in the schema:** is 07734 155 096 (listed as "Sharia inquiries") right as the main masjid number?
3. **Domain:** confirm `https://www.aljudi-masjid.co.uk` is the canonical production URL.
4. **OG image:** generated branded card, or a real photo of the masjid?
