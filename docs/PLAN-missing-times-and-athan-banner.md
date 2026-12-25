# Plan: missing prayer times, error handling, and the athan countdown

Status: **phases 1 to 4 are built.** Phase 0 (uploading January 2027) is a data task
for the masjid. "What happens today" below describes the code before phase 1. Based on the code at `d5bc19a` and a read of the live
`prayerTimes` collection on 25 December 2026 (396 days, 1 Dec 2025 to 31 Dec 2026).

## Do this first: January 2027 is not in Firebase

`prayerTimes/2027/01` and `/02` are empty; the last day stored is **31 December 2026**. At midnight on
1 January the display will replace the whole screen with "Prayer Times Unavailable", and the website will
show "Failed to load prayer times". Uploading January fixes this without any code. Once phase 1 is built, a missing month no longer blanks the display, but there would
still be no prayer times to show.

## What happens today

| Situation | Display | Website |
| --- | --- | --- |
| One time is blank (this happened: Asr jama'at, 31 July 2026) | The whole day is rejected. Full-screen error unless the full day was already cached | "Failed to load prayer times" |
| No document for the day | Full-screen error | Same |
| A refresh fails but today's times are already loaded | The timeline is replaced by "Prayer Times Unavailable", although the times are known | The table is replaced by the error, although the times are known |
| A component crashes | Contained by `DisplayBoundary`, retries | No `error.tsx`, `global-error.tsx` or `not-found.tsx` anywhere |

Causes:

- `usePrayerTimesFromFirebase` and `isValidTimetable` require all ten fields, or reject the day.
- `isConnectionFailed` in `PrayerTimesContext` is true after any failure, and `display/page.tsx` passes it
  to `PrayerTimeline`, which then hides the times. `PrayerTimeTable` and the site's `PrayerTimeline` do the
  same with `error`.

## Part 1: missing prayer times

### Rule

**If a time is missing or invalid, skip it. Everything else loads and works as normal.** This is automatic, with no
admin switch. Times are never filled in from another day.

| Missing | What is skipped | What still works |
| --- | --- | --- |
| Start time | That prayer's athan countdown and message | Its jama'at time and countdown |
| Jama'at time | That prayer's jama'at countdown, full-screen overlay and post-prayer table | Its start time and athan (Isha athan is skipped too, as its gap can't be checked) |
| Both, or Maghrib | That prayer completely | Every other prayer |
| Sunrise | Sunrise on the timeline | Every prayer |
| The whole day | All prayers: the prayer areas say "No prayer times for today" | Clock, messages, weather, slideshow |

The main countdown moves on to the next prayer that has a time.

**Mistyped Isha:** in October 2026 Isha start was entered as `7:15` instead of `19:15` all month. If Isha start is
before noon and adding 12 hours puts it between Maghrib and the jama'at, use the corrected value. Otherwise the
athan countdown could announce Isha at 7:15 in the morning.

**Jama'at before start:** as on 15 March 2026, when Asr start was entered as 16:55 with jama'at at 16:30. We can't tell
which is wrong, so both are shown as entered, the athan is skipped, and the editor marks them.

### Code

- New `src/lib/normalizePrayerTimes.ts`: a pure function that takes the stored record and returns each field as a
  valid time or `null`, with the Isha correction applied.
- `usePrayerTimesFromFirebase` (browser) and `lib/server/prayerTimes.ts` (website pre-render) both use it, so
  they always agree.
- `timetableCache` accepts days with some times missing. The existing rule stays: **yesterday's times are never
  shown as today's**.
- Fields become `string | null`, so TypeScript flags every place that assumes a time exists. Known places:
  `prayerTimeUtils`, both `PrayerTimeline`s, both prayer tables, `PrayerOverlay`, `PostPrayerTableOverlay`,
  `DowntimeDisplay`, `Rotator` and `Conditions`, `ThemeProvider`, and the fetch blackout windows.

### What people see

- **Tables:** "—" for the missing time (the display's "upcoming prayers" slide leaves the prayer out). The website adds a line pointing to the monthly
  timetable download.
- **Timeline:** a prayer with no jama'at time is left off.
- **After a fix in admin:** the missing time appears at the next refresh, normally within 5 minutes.
- **Day/night theme:** if sunrise or Maghrib is missing, keep switching at the last known times. No time is shown,
  so nobody can be misled.
- **Off-peak mode:** runs from 15 minutes after Isha jama'at (3 hours in Ramadan) until 10 minutes before Fajr athan.
  If Isha jama'at is missing, it starts an hour after Isha's start (still 3 hours in Ramadan); if Fajr's start is
  missing, it ends an hour before Fajr jama'at. If both times of either prayer are missing, stay on the normal screen.

## Part 2: error handling elsewhere

1. **Keep good times on screen.** Only show an error when there are no usable times. A failed refresh keeps the
   existing small "Timetable refresh delayed" note.
2. **Website error pages:** `not-found.tsx`, `error.tsx` for the public site and admin, and `global-error.tsx`,
   each with a way home, and a retry on the error pages. If the display itself fails completely, it checks the
   connection every 30 seconds and restarts by itself.
3. **Prevent it at the source, in admin:**
   - the editor highlights blank, invalid and out-of-order cells, and asks before saving them;
   - the Google Sheets sync reports which dates have problems. Today it counts any row with a valid date as a
     success, even with blank times.

## Part 3: athan countdown on the display

The athan is called at the start times in the table (confirmed by the masjid).

### Which prayers

| Prayer | Shown | Why |
| --- | --- | --- |
| Fajr, Dhuhr, Asr | Always | Start is always before jama'at (13 min or more in the data, once the 15 March Asr typo is set aside) |
| Maghrib | Never | Prayed at the athan |
| Isha | Only when jama'at is **3 minutes or more** after the start | See below |

Isha in the data: start and jama'at are **the same from January to October 2026** (October once the typo is
corrected), and **different in December 2025, November and December 2026** (5 to 36 minutes). So the
check runs daily; it can't be a fixed setting. Three minutes leaves room for the 2-minute athan message and
then the existing one-minute jama'at countdown.

### Behaviour

An overlay covers **only the "Time until ..." countdown strip** at the bottom of the screen, at the same position
and size. The timeline, messages and everything else stay visible.

| When | What the strip shows |
| --- | --- |
| Normally | "Time until Asr" and the timer to jama'at, as now |
| Last minute before the athan | **"Time until Asr athan"** and the timer, `00:00:59` down to zero |
| Athan time, for 2 minutes | **"Current Athan: Asr"** and "Jama'at at 14:30" |
| After that | Back to the normal jama'at countdown |

- The timer is the existing sliding one: each second the new digit slides in and the old one slides away.
- On Fridays the Dhuhr message gives the Jumu'ah time.
- It uses the accent colour, so the change is noticeable from across the hall.
- Based on the clock, so a reload part-way through carries on from the right point.
- **Skipped when that prayer's start time is missing.** Other athans are not affected.
- If only the jama'at time is missing, the message appears without the "Jama'at at" line.
- Not shown over the slideshow, which already covers the jama'at overlay as well.
- Text only, no sound.

### Code

- `getAthanPhase(times, now)` in `prayerTimeUtils.ts` returns `countdown`, `athan` or nothing, with the prayer
  and jama'at time. It is pure and easy to test.
- New `Components/AthanOverlay.tsx`, reusing `Components/TimeUntil.tsx` for the timer rather than copying it.
- It is placed in `display/page.tsx` **above both the normal and off-peak screens**, not inside `PrayerTimeline`.
  Off-peak has no countdown strip. It ends 10 minutes before Fajr athan, so the strip normally appears on the normal
  screen; it still shows over off-peak when that is switched on by hand.
- The message ends early if the full-screen jama'at countdown starts within the two minutes.
- `data-display-busy="athan"` stops a new version reloading the page while it shows.
- Key **8** previews both stages (10 seconds of countdown, then the athan message), like key 3 does for jama'at,
  and is listed in the `H` help.
- Reduced motion: the overlay appears without sliding in.

## Order of work

| Phase | Contents | Why here |
| --- | --- | --- |
| 0 | Upload January 2027 | Deadline is 31 December; no code |
| 1 | Keep good times on screen; skip missing times on display and website | Removes the full-screen failures |
| 2 | Athan countdown | Uses the cleaned times and Isha correction |
| 3 | Editor checks, sync report (no dashboard warning, by the masjid's choice) | Stops gaps being created |
| 4 | Website error pages | Independent and small |

## Tests

- **Cleaning times:** each field blank or invalid; the whole day missing; and the real cases of 31 July, 15 March and
  2 October 2026.
- **Screens:** one blank field leaves the other prayers, countdown and overlays working; a failed refresh keeps
  the times visible.
- **Athan countdown:** 61, 60 and 1 seconds before; athan time; 119 and 120 seconds after; Isha gaps of 0, 2, 3 and
  5 minutes; Maghrib never; Fajr during off-peak; Friday wording; missing start or jama'at; reload part-way through.
- **Browser check** at 1920 × 1080 in both themes, for the athan countdown and a day with a missing time.

## Decisions

Confirmed by the masjid:

- The athan is called at the start times in the table.
- A missing time is skipped automatically, for prayers and athans alike. It is never filled in from another day.
- The athan message covers the countdown strip: one minute of countdown, then 2 minutes at the athan.
