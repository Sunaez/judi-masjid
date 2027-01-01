# Plan: a faster, easier admin area

Status: **all five steps are built** (bug fixes, timetables that switch themselves, the prayer times editor, messages, and the new layout).
"What is wrong today" describes the code before step 1. Based on the code at `a31324b`, a read of the live data on
31 December 2026, and running the current admin pages against a local copy of that data.

## What is wrong today

### Bugs (tested)

| Bug | What happens |
| --- | --- |
| Custom messages save blank | Typing "Community iftar this Saturday at 6pm" under **Other** saves empty text. The form never passes the lines to the save (`AddMessage/index.tsx`, `otherLines`). |
| Pasting a block fails | Copying 2 columns from a spreadsheet puts both times in one box: `6:01⇥6:31`. |
| Pasting a column with a gap moves times to the wrong day | Blank cells are dropped, so everything below moves up one day. The 17th's time was saved on the 16th. |

### Bugs (found in the code)

| Bug | What happens |
| --- | --- |
| **Delete Selected** doesn't delete | Rows leave the screen, but nothing is removed from the database. They return on the next load. |
| Changing a date copies the day | The new date is saved and the old one stays. |
| Saving rewrites the whole year | One edit rewrites every day shown, which can undo a change made elsewhere since the page loaded. |
| A new message can briefly ignore its rules | The message is saved before its conditions, so the display can show it at the wrong time. |

### Slow to use

- **Prayer times:** arrow keys and Enter do nothing (Tab works). An empty year has no rows, so a new January means
  pressing **+ Add Row** 31 times. 333 past days have been archived by hand to keep the page short.
  Typing itself is fast (about 20 ms a key), so the work needed is on keys, pasting and filling, not raw speed.
- **Timetables:** a person must remember to switch the image each month, and type the label.
- **Messages:** they can't be edited, only deleted and re-created. 19 messages make the dashboard about 8,150 px
  tall (roughly nine screens). Titles are codes such as "Message #A8Mp2x", and animated ones replay every 5 seconds.

## 1. Layout

Replace the long dashboard and its pop-ups with five pages, each with its own address:

```
┌──────────────┬──────────────────────────────────────────────────┐
│ Today        │  JANUARY 2027                        [ Save (3) ] │
│ Prayer times │  ‹ Dec ✓ │ Jan ✓ │ Feb – │ Mar – │ Apr – ›        │
│ Timetables   │                                                  │
│ Messages     │  (the page's own tools)                          │
│ Settings     │                                                  │
└──────────────┴──────────────────────────────────────────────────┘
```

- **Today** (home): today's times, which timetable is live, what the display is showing, and shortcuts.
- **Settings:** Jumu'ah, slideshow and donations.
- Plain and compact: small headings, white background, no landing-page effects. On a phone the menu moves to the bottom.
- Month tabs show ✓ (complete), the number of days still to fill in, or – (empty). Past months only ever show ✓. The missing-times warning you had removed
  from the dashboard does **not** come back.

## 2. Timetables that switch themselves

### How it works

Each timetable gets a **first day** and a **last day**. The website shows the one that covers today in London, so
nobody presses "Set active" and no scheduled job can fail.

1. If a Ramadan timetable covers today, show it. The normal month stays available as a second, smaller link.
2. Otherwise show this month's.
3. If there is none, hide the buttons. **Never show another month's.**

Switching happens at midnight in London:

- The page receives this timetable and the next one with their dates, and the browser picks by London time. A page left
  open, or a cached copy, still changes on time.
- `/timetable?v=<id>` must serve that exact image. Today it ignores `v` and returns whichever is active, cached
  for 10 minutes. Without `v`, the cache must end at midnight.

### Autofill on upload

Drop in an image and the form fills itself. The first rule that fits wins:

| Rule | Example | Filled in as |
| --- | --- | --- |
| 1. The file name says | `R-2027.jpg`, `Ramadan.png`, `02-2027.jpg`, `Feb 2027.jpg` | That period |
| 2. Day 1 to 15 | Uploaded 4 January | January 2027 |
| 3. Day 16 onwards | Uploaded 28 January | February 2027 |

If rule 2 or 3 picks a month that already has a timetable and the other month has none, it picks the empty one. One
click changes the guess:

```
┌───────────┐  For   [ January ] [● February ] [ Ramadan 2027 ] [ Other… ]
│  preview  │  Name  February 2027 timetable
│           │  Shows 1 Feb 2027 → 28 Feb 2027
└───────────┘  Switches on by itself at midnight on 1 February.   [ Upload ]
```

- Uploading a second image for the same period replaces the first, which moves to the archive.
- The **Ramadan** button appears from 45 days before Ramadan until it ends, with its dates filled in from the calendar the site
  already uses. For 2027 that is **8 February to 8 March**. Dates can be edited, as moon sighting may move them by a day.
- Expected in 2027: January until 7 February, Ramadan from 8 February to 8 March, then March from 9 March (Eid).

### The page

```
 Dec 2026  ✓ ended    Jan 2027  ● live now    Feb 2027  + add    Ramadan 2027  + add    Mar 2027  + add
```

A "What will visitors see on [date]?" box checks any day in advance.

### Existing data

The live December timetable has no dates. The same file-name rule reads "December 2026" from its label, so it stops
showing on 1 January with no manual step. Old records whose period can't be read are listed for you to date, and
are not shown to visitors.

## 3. Prayer times editor that works like a spreadsheet

### One month at a time

- Month tabs replace the year list. It opens on the month you most likely need, using the same day-15 rule.
- Every day of the month is already there, with its weekday. No **+ Add Row**, and dates can't be edited.
- Archiving goes away: old months are just earlier tabs. Nothing outside the editor uses the archive flag.
- Columns are grouped (Fajr: Begins, Jama'at) and the date and headings stay in view. Fridays are tinted, today is marked,
  and Hijri dates show during Ramadan.

### Keys

| Key | Action |
| --- | --- |
| Arrows | Move one cell |
| Tab / Shift+Tab | Next / previous cell, continuing on the next row |
| Enter / Shift+Enter | Down / up. After a run of Tabs, Enter returns to the column you started in |
| Type | Replace the cell. F2 or double-click edits what is there. Esc cancels |
| Shift+arrows, or drag | Select a block |
| Ctrl+arrows, Home, End | Jump to the edge |
| Ctrl+C / X / V, Delete | Copy, cut, paste, clear the whole block |
| Ctrl+Z / Ctrl+Y | Undo / redo, including pastes and fills |
| Ctrl+D, or drag the corner | Fill down |
| Ctrl+Enter | Put one value in every selected cell |
| Ctrl+S | Save |

Cmd works in place of Ctrl on a Mac. Esc then Tab leaves the grid, so keyboard and screen-reader users aren't trapped.

### Less typing

- **Quick times:** `630` becomes `6:30`. In Asr, Maghrib and Isha, `815` becomes `20:15`. This prevents the
  October 2026 problem, where Isha was entered as `8:17` instead of `20:17` all month.
- **Fill jama'at times:** they rarely change. In January 2027, Fajr, Dhuhr and Asr jama'at each have **one**
  value and Isha has **two**. So set "18:30 from the 1st, 19:00 from the 16th" and the column is done. In September and October, Isha
  jama'at changed daily, so there is also "same as start" and "start + N minutes".
- **Paste a whole month** from Sheets or Excel. Blank cells stay blank and headings are skipped. If a date column
  is included, rows are matched by date.
- **Import from Google Sheets** moves here, replacing the Sync pop-up. It lists what would change before saving, for
  the month you choose. Today it overwrites everything without showing you.

### Safe saving

- Only changed days are saved. If someone else changed one of those days since you opened it, you are asked first.
- The button counts changes: **Save (3 days)**. Changed cells are marked until saved.
- Unsaved work is kept in the browser, so a closed tab or lost connection doesn't lose a month of typing.
- Existing checks stay (missing, wrong order). New check: a start time that jumps more than 15 minutes from the day before (tested on the 2026 times: it finds four jumps),
  except when the clocks change.

### How to build it

Build it in the project instead of adding a spreadsheet library: a month is only 31 × 10 cells, and the checks and save
code already exist. Cells are plain text until edited, with one input for the active cell. Put moving, pasting,
filling, time parsing and undo in pure functions (`src/lib/timetableGrid.ts`) so each can be tested without a browser. On a phone,
show one day at a time with large time fields.

## 4. Messages

### List

```
 [ Search ]  [ All ] [ On screen now ] [ Scheduled ] [ Off ]                    [ + New message ]

 ●on   Qur'an 15:49     "Inform My servants that it is I who am…"   Always                 Edit  ⋯
 ●on   Hadith           "Whenever Allah's Messenger saw the rain…"  When it rains          Edit  ⋯
 ●on   Hadith           "Whoever recites Surah al-Kahf on Friday…"  Fridays                Edit  ⋯
 ○off  Announcement     "Community iftar this Saturday at 6pm"      Until 13 Feb           Edit  ⋯
```

- One line each, so all 19 fit on about one screen. Real titles in place of codes, and the rule in plain words.
- An on/off switch, so a seasonal message can rest without being deleted. ⋯ has Duplicate, Preview and Delete (with Undo).
- Animations play only in the preview.

### Add and edit

One page for both, with the form on the left and a **live preview of the TV screen** on the right, using the display's own
components so it can't look different.

1. **What:** Announcement, Qur'an or Hadith. Announcement comes first. Qur'an fills in the verse text from surah and ayah, and saves the last ayah, which is currently left out.
2. **When:** Always, Certain days, Certain times, Around a prayer, or In certain weather, plus optional **start and end dates** so
   event notices remove themselves. Several rules must **all** match; the form will say so in a sentence, such as
   "Shows on Fridays, 13:00 to 14:00".
3. **Look:** animation, in the same form instead of a separate pop-up.

### Data

- Store the conditions on the message itself and save both in one step. The display reads the old layout too until every message has been re-saved.
- Add `enabled`, `startDate` and `endDate`. Missing values mean on and always, so the current 19 carry on unchanged.
- The display must support these **before** the admin offers them, or a message switched off would still show.

### As built

- The list is at `/admin/dashboard/messages`, with the form at `/new` and `/<id>`. Duplicate opens a filled-in new form, so a copy never goes live by accident.
- Unsaved work on a message is kept in the browser, as in the prayer times editor.
- `src/lib/messageRules.ts` decides when a message shows and puts it in words. The display and the admin both use it.
- `Rotator/MessageView.tsx` draws a message for both the display and the preview.

Display faults found and fixed on the way:

- Long texts were cut off (Ayat al-Kursi lost over half of its English). Text now shrinks to fit, and the form warns if it still can't.
- "Letter by letter" could break a line in the middle of a word, and "Word by word" moved Qur'anic pause marks onto the next word.
- "Cloudy" and "Thunder" never matched, because the weather service says "Clouds" and "Thunderstorm".
- The verse or hadith reference was too small to read, and gave the surah's number instead of its name.
- A message could be swapped for another halfway through its turn, and with none to show the screen said "Loading…".

The display shows one message each time round its screens. Announcements, verses and hadith are all treated the same:

- With no day, time, prayer or weather rule matching, the messages without a rule go one after the other, then start again.
- While any message with a rule is due, every one of those shows once, then one random message without a rule, then the same again.

First and last days on their own don't count as a rule for this.

## Order

| Step | What | Size | Why here |
| --- | --- | --- | --- |
| 0 | Release the upload fix already on this branch, then upload January | Ready | December's image stays live until this is done |
| 1 | Fix the bugs in the first two tables | **Done** | Two can put wrong or blank information on screen |
| 2 | Timetable dates, autofill, automatic switching, Ramadan | **Done** | Needed before 1 February, and Ramadan on 8 February |
| 3 | Prayer times editor | **Done** | Your most frequent job |
| 4 | Messages: display support first, then the list and form | **Done** | Used less often |
| 5 | New layout and Today page | **Done** | Pages from 2 to 4 slot into it |

Each step is its own pull request and works without the later ones.

**Tests:** autofill on the 1st, 15th, 16th and 31st, and in December; switching at London midnight in winter and summer; Ramadan
starting and ending mid-month; every key in the table above; pastes with gaps, headings and dates; real browser runs for
the grid and for a page left open over midnight.

## Later, if useful

- **Make the timetable image from the saved prayer times.** The site already holds every time in it, so there would be nothing to
  upload and the image could never disagree with the website. It would need a design that matches your current one.

## Questions

1. **How do you enter a new month:** typing, pasting, or the Google Sheet? The plan covers all three; the answer decides which to polish first.
2. **Should visitors get the Ramadan timetable early?** The plan assumes no: it appears on the first day. The alternative is an extra
   "Ramadan timetable" link for the two weeks before, with the normal month still shown as the main one.
