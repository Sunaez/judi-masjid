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

Admin access is controlled by Firebase Authentication. Any user account you
manually create in Firebase Console can sign in to the admin page and perform
admin writes.

There is no `ADMIN_EMAILS` environment allowlist and no custom admin claim is
required. Keep account creation restricted to Firebase Console, disable any
users who should no longer have access, and do not add public sign-up to the
app unless you also add a stricter role system.

The checked-in `firestore.rules` file allows public reads. Every create, update
and delete, including nested collections, requires a signed-in Firebase
Authentication session. Donation settings use `settings/donation` and require
no custom role or email allowlist. The weather endpoint does not write to Firestore.

Website deployment does **not** publish Firestore rules. If login works but
saving donation settings reports insufficient permissions, deploy these rules
to the same project as `NEXT_PUBLIC_FIREBASE_PROJECT_ID`:

```bash
npx firebase login
npm run deploy:rules -- --project YOUR_FIREBASE_PROJECT_ID
```

Alternatively, paste `firestore.rules` into Firebase Console > Firestore Database
> Rules and publish. Test the rules locally with `npm run test:rules` (Java 21+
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

## Fridays and Eid

On Fridays the Jumu'ah time from Admin > Settings replaces Dhuhr's jama'at on the website and display,
including for messages with a rule about Dhuhr. The Eid prayer's day, time and place are set in
Admin > Settings > "Eid prayer" (`settings/eidPrayer`) once confirmed, never worked out from the calendar.

## Deploying

Vercel builds and publishes the site. Set the variables from `.env.example` in the Vercel project.
