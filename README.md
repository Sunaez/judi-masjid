# Al-Judi Masjid

The website, the masjid's TV display (`/display`) and the admin (`/admin`) in one Next.js app, with
prayer times, messages and settings in Firebase.

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

Open http://localhost:3000. Before committing, run `npm test`, `npm run lint` and `npm run build`.
GitHub runs the same checks, plus `npm run test:rules`, on every pull request.

## Prayer times

Each day is a Firestore document at `prayerTimes/{yyyy}/{mm}/{dd}`, such as `prayerTimes/2027/01/05`,
with a `date` (`05/01/2027`) and its times as `HH:mm`: `fajrStart`, `fajrJamaat`, `sunrise`,
`dhuhrStart`, `dhuhrJamaat`, `asrStart`, `asrJamaat`, `maghrib`, `ishaStart` and `ishaJamaat`. Admins
edit them in Admin > Prayer times, which can also compare them with the masjid's Google Sheet.

## Public appearance

The home page and desktop display share the scoped palette in
`src/app/public-theme.css`: sky blue and meadow green during the day, and
espresso, amber and cream at night. The `.public-theme` scope keeps the admin
palette unchanged. Home layout styles are in `src/app/(themed)/home.css`;
kiosk styles are in `src/app/display/display.css`.

The home page follows the device appearance by default and remembers the theme
chosen with its sun/moon button. The display changes automatically at sunrise
and Maghrib, and scales a 1920 × 1080 layout to the desktop screen. Its existing
`4` shortcut previews the other palette, `1` previews off-peak mode, `8` previews
the athan countdown, and `H` shows the display shortcuts. The home page supports mobile bottom navigation,
keyboard navigation, reduced motion and reduced transparency.

## Admin Access

The main admin account is named in `src/lib/adminUids.ts`, `firestore.rules` and
`storage.rules`. Any other admin needs two things, and no change to the code:

1. An account under Firebase Console > Authentication > Users.
2. A document in the Firestore collection `admins` whose ID is that account's
   **User UID** (shown in the same list). The document can hold anything, for
   example a `name` field to remember whose it is.

Having an account is not enough: without the document, the admin pages, the
database, the timetable images and the page refresh all refuse. Anyone who signs
in without it is shown their UID to pass on. The list can only be changed in
Firebase Console, never through the website.

To remove an admin, delete their `admins` document. That works straight away in
the database; also disable the account. To change the main admin, edit the three
files above and publish the rules.

Turn off public sign-up as well: Firebase Console > Authentication > Settings >
User actions, and untick **Enable create (sign-up)**.

`firestore.rules` and `storage.rules` allow public reads; only admins can write.
`npm run test:rules` checks them against the local emulators.

Website deployment does **not** publish the rules. After changing them, or if
login works but saving reports insufficient permissions, add any other admins'
documents first (so nobody is locked out), then deploy the rules to the same
project as `NEXT_PUBLIC_FIREBASE_PROJECT_ID`. Firebase asks once for permission
to let the storage rules read Firestore; say yes.

```bash
npx firebase login
npm run deploy:rules -- --project YOUR_FIREBASE_PROJECT_ID
```

Alternatively, paste `firestore.rules` into Firebase Console > Firestore Database
> Rules and `storage.rules` into Storage > Rules, and publish both. Test the rules locally with `npm run test:rules` (Java 21+
required); the tests use an isolated demo project and do not touch production.

## Weather refresh

The website, display rotator and downtime screen share one weather scheduler.
On opening, missing or expired browser weather is fetched immediately. Fresh
weather waits until its fetch timestamp plus a browser-specific random interval
between 4 and 6 minutes. The interval and weather survive reloads in local storage.
Focus, visibility and network recovery events check the same expiry time.

Requests share an in-flight promise; browsers supporting Web Locks also coordinate
across tabs. Failed refreshes retain the last weather and wait before retrying.
The server fetches current weather and forecast from OpenWeather for the configured
`OPENWEATHER_LAT` / `OPENWEATHER_LON`, using `OPENWEATHER_API_KEY`. Legacy
`NEXT_PUBLIC_OPENWEATHER_*` environment names remain supported.

Public weather refreshes use browser and server memory caches, without Firestore
writes or Firebase Admin credentials. Server request coalescing applies within
each running instance; independently started server instances can each fetch
weather. Random device intervals reduce simultaneous requests but are not a
distributed lock across devices or server instances.

## Slides on the display

Admin > Settings > "Slides on the display" decides which slides take turns on the display, their order
and how many of each. It is saved in `settings/slides` as an ordered list of `{ key, enabled }`, and the
display follows within seconds. A slide with nothing to show, such as Taraweh outside Ramadan, is passed
over; when no slide has anything to show, the Welcome slide is. To add a new kind of slide, add it to
`src/lib/displaySlides.ts` and to `renderSlide` in `src/app/display/Components/Rotator/index.tsx`.

A screen turned on its side (taller than it is wide) gets its own layout by itself: a clock, the slides,
and the day's times as a table. The feedback slide's QR code is `public/feedback-form-qr.svg`; if the
form's address in `src/lib/site.ts` changes, make a new code for it.

## Fridays and Eid

On Fridays the Jumu'ah time from Admin > Settings replaces Dhuhr's jama'at on the website and display,
including for messages with a rule about Dhuhr. The Eid prayer's day, time and place are set in
Admin > Settings > "Eid prayer" (`settings/eidPrayer`) once confirmed, never worked out from the calendar.

## Deploying

Vercel builds and publishes the site. Set the variables from `.env.example` in the Vercel project.
