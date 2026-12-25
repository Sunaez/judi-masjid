# Plan: missing prayer times, error handling, and the athan countdown

Status: **planned, nothing built yet.** Based on the code at `d5bc19a` and a read of the live
`prayerTimes` collection on 25 December 2026 (396 days, 1 Dec 2025 to 31 Dec 2026).

## Do this first: January 2027 is not in Firebase

`prayerTimes/2027/01` and `/02` are empty; the last day stored is **31 December 2026**. At midnight on
1 January the display will replace the whole screen with "Prayer Times Unavailable", and the website will
show "Failed to load prayer times". Uploading January fixes this without any code.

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

### How good is yesterday's time?

Compared with the previous day across the stored data (clock-change days excluded):

| Field | Days more than 3 min out | Worst genuine case |
| --- | --- | --- |
| Start times, sunrise, Maghrib | Almost none, apart from typos and a few timetable steps | usually 1–3 min |
| Fajr jama'at | 28 of 391 | 60 min (27 Oct 2026) |
| Asr jama'at | 18 of 391 | 45 min (19 Feb 2026) |
| Dhuhr jama'at, Friday/Saturday | Every week last winter | 45 min (Friday 13:30, other days 12:45) |

So yesterday's time is a good stand-in for start times, and usually but not always right for jama'at times.
It must always be labelled, and skipped where we know it would be wrong.

### Rule, applied to each field separately

This is fully automatic, with no admin switch, so the other prayers keep working whatever is wrong.

1. **Today's value**, if it is a valid time.
2. **Yesterday's value**, labelled "Yesterday's time".
3. **Skip that prayer time** and show "—". Everything else keeps working.

Step 2 is not used, and we go straight to step 3, when:

- **the clocks changed overnight** (last Sunday of March and October): it would be an hour out;
- **it is Ramadan and the field is Fajr start or Maghrib**: people start and end the fast on these. When days
  are lengthening, as in Ramadan 2027, yesterday's Maghrib is early and yesterday's Fajr start is late;
- **the result would be out of order**, such as a jama'at before today's start time.

**Dhuhr jama'at** follows the day: on Friday use the Jumu'ah setting, on Saturday use Thursday's value.

**Whole day missing:** apply the same rule to every field, looking back at most **3 days**. The note then names
the day ("Times from Thursday 31 December"). After 3 days, show the error in the prayer areas only; the clock,
messages and slideshow carry on.

**Mistyped Isha:** in October 2026 Isha start was entered as `7:15` instead of `19:15` all month. If Isha start is
before noon and adding 12 hours puts it between Maghrib and the jama'at, use the corrected value. The athan
countdown needs this too, or it could announce Isha at 7:15 in the morning.

### Code

- New `src/lib/resolvePrayerTimes.ts`: a pure function taking today's record, earlier records, the date and the
  Jumu'ah settings. For each field it returns the time or `null`, and its source: `today`, `carried` (with its
  date), `corrected` or `missing`.
- `usePrayerTimesFromFirebase` (browser) and `lib/server/prayerTimes.ts` (website pre-render) both use it, so
  they always agree. Earlier days are read only when something is missing.
- `timetableCache` must store partial days and which date each value belongs to, under a new cache key.
  This keeps the existing rule that **yesterday's times are never relabelled as today's**.
- Fields become `string | null`, so TypeScript flags every place that assumes a time exists. Known places:
  `prayerTimeUtils`, both `PrayerTimeline`s, both prayer tables, `PrayerOverlay`, `PostPrayerTableOverlay`,
  `DowntimeDisplay`, `Rotator` and `Conditions`, `ThemeProvider`, and the fetch blackout windows.

### What people see

- **Display timeline and tables:** a carried time gets a small "Yesterday's time" under it. A skipped prayer
  shows "—" in tables and is left off the timeline and the countdown.
- **Full-screen jama'at overlay:** runs on a carried jama'at time, and not for a skipped one.
- **Day/night theme and off-peak mode:** may use the previous value silently, since no time is shown.
- **Website:** the same note in the table, plus one line pointing to the monthly timetable download.

## Part 2: error handling elsewhere

1. **Keep good times on screen.** Only show an error when there are no usable times. A failed refresh keeps the
   existing small "Timetable refresh delayed" note.
2. **Website error pages:** `not-found.tsx`, `error.tsx` for the public site and admin, and `global-error.tsx`,
   each with a retry and a way home.
3. **Prevent it at the source, in admin:**
   - a dashboard warning such as "January 2027 has no prayer times" or "31 July: Asr jama'at is missing",
     covering the next 14 days;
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
| Athan time, for 2 minutes | **"It is now time for Asr athan"** and "Jama'at at 14:30" |
| After that | Back to the normal jama'at countdown |

- The timer is the existing sliding one: each second the new digit slides in and the old one slides away.
- On Fridays the Dhuhr message gives the Jumu'ah time.
- It uses the accent colour, so the change is noticeable from across the hall.
- Based on the clock, so a reload part-way through carries on from the right point.
- **Only for today's real times.** A time carried over from yesterday can be a few minutes out, so it does not
  announce the athan. The jama'at countdown still runs (decision 1 below).
- Not shown over the slideshow, which already covers the jama'at overlay as well.
- Text only, no sound.

### Code

- `getAthanPhase(times, now)` in `prayerTimeUtils.ts` returns `countdown`, `athan` or nothing, with the prayer
  and jama'at time. It is pure and easy to test.
- New `Components/AthanOverlay.tsx`, reusing `Components/TimeUntil.tsx` for the timer rather than copying it.
- It is placed in `display/page.tsx` **above both the normal and off-peak screens**, not inside `PrayerTimeline`.
  Off-peak has no countdown strip and ends an hour before Fajr jama'at, but on 25 and 26 October 2026 Fajr began
  100 and 98 minutes before jama'at. On those days the strip appears along the bottom of the off-peak screen.
- The full-screen jama'at overlay stays on top if the two ever meet.
- `data-display-busy="athan"` stops a new version reloading the page while it shows.
- Key **8** previews both stages (10 seconds of countdown, then the athan message), like key 3 does for jama'at,
  and is listed in the `H` help.
- Reduced motion: the overlay appears without sliding in.

## Order of work

| Phase | Contents | Why here |
| --- | --- | --- |
| 0 | Upload January 2027 | Deadline is 31 December; no code |
| 1 | Keep good times on screen; resolver, cache and labels on display and website | Removes the full-screen failures |
| 2 | Athan countdown | Uses the resolver's sources and Isha correction |
| 3 | Admin warnings, editor checks, sync report | Stops gaps being created |
| 4 | Website error pages | Independent and small |

## Tests

- **Resolver:** each field blank; whole day missing for 1, 3 and 4 days; both clock changes; Friday and Saturday
  Dhuhr; Ramadan Fajr and Maghrib; and the real cases of 31 July, 15 March and 2 October 2026.
- **Screens:** one blank field leaves the other prayers, countdown and overlays working; a failed refresh keeps
  the times visible.
- **Athan countdown:** 61, 60 and 1 seconds before; athan time; 119 and 120 seconds after; Isha gaps of 0, 2, 3 and
  5 minutes; Maghrib never; Fajr during off-peak; Friday wording; carried times; reload part-way through.
- **Browser check** at 1920 × 1080 in both themes, for the athan countdown and the "Yesterday's time" label.

## Decisions

Confirmed by the masjid:

- The athan is called at the start times in the table.
- Skipping a missing prayer time is automatic, with no admin switch.
- The athan message covers the countdown strip: one minute of countdown, then 2 minutes at the athan.

Still open:

1. **If a start time is missing and yesterday's is used, should the athan countdown still run?** The plan says no,
   because it could announce the athan 1 to 3 minutes early or late.
