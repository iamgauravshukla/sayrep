# SayRep

**Say it. Logged.**

Offline-first workout logger — log sets with your voice. Hold the mic after a
set and say *"bench press 60 kilos 10 reps"*; SayRep transcribes it on-device,
parses it into a structured set, shows a confirmation card, and saves on one
tap. **No internet required after the model download; audio never leaves the
phone.**

## Stack

- **React Native (Expo SDK 58, expo-router, TypeScript)**
- **Speech-to-text:** [whisper.rn](https://github.com/mybigday/whisper.rn)
  (whisper.cpp) with quantized Whisper English models, chosen for accent
  robustness. Models are **not bundled** — they download in-app from a
  configurable open download link (Models tab), with resume/cancel/delete.
- **Parsing:** deterministic layered parser (no LLM) — see below.
- **Storage:** SQLite (expo-sqlite), CSV/JSON export from the History tab.
- **State:** zustand.

## Architecture

```
speech (mic PCM → whisper.cpp → transcript)      src/lib/speech/
   ↓
parser (transcript → structured set + confidence) src/lib/parser/
   ↓
confirmation card (inline edit, never auto-save)  src/components/gym/
   ↓
SQLite (sessions / set_entries / exercises)       src/lib/db/
```

### Parser pipeline (`src/lib/parser/`)

1. `normalize.ts` — number words → digits ("fifteen" → 15), unit aliases
   (kilos/kgs → kg), filler stripping, `3x10` → `3 by 10`.
2. `grammar.ts` — ordered rules over the token stream: `N by N at N`,
   `N reps`, `N sets`, `N kg`, `for 5, 5, 4` per-set lists, bare-number
   inference. Each field carries how it was derived (explicit / pattern /
   inferred) → confidence.
3. `exerciseMatcher.ts` — fuzzy match against the exercise library
   (Levenshtein + token overlap + recent-exercise boost); handles
   "db curl" → Dumbbell Curl and STT noise like "dumble curl".
4. `index.ts` — context resolution: current exercise for "3 by 10 at 60",
   "same again" repeats the last set, preferred unit fills missing units.
   Uncertain fields land in `missing` and the UI highlights them instead of
   guessing. **Nothing is ever saved silently.**

Phrases covered by unit tests (`npm test`):

- "12 reps of 15kg dumbbell curl three sets"
- "bench press 60 kilos 10 reps"
- "3 by 10 at 60" (current exercise)
- "squats 100 for 5, 5, 4" (per-set reps)
- "pull ups 8 7 6" (bodyweight)
- "same again"
- mixed number words/digits, lbs, decimals, 3x10 notation, filler speech

### Speech engine (`src/lib/speech/speechEngine.ts`)

Push-to-talk: 16 kHz mono 16-bit PCM from
`@fugood/react-native-audio-pcm-stream`, fed to
`WhisperContext.transcribeData` every ~1.5 s for the live transcript and once
more on release for the final text. Utterances cap at 10 s. Audio exists only
in memory and is discarded right after transcription.

### Models (`src/lib/models/modelManager.ts`)

| Tier (in-app name) | File | Download |
|---|---|---|
| Standard (default) | `ggml-base.en-q5_1.bin` | ~57 MB |
| Pro | `ggml-small.en-q5_1.bin` | ~181 MB |

The Voice tab shows only the generic pack names — no file names or source
URLs. The download base URL still lives in settings
(`model.downloadBaseUrl`, default: the public whisper.cpp model mirror) and
can be repointed at your own CDN; files are fetched from
`<base-url>/<file-name>`. Downloads are resumable; the first completed model
auto-activates.

## Development

```bash
npm install
npm test            # parser contract tests
npx tsc --noEmit    # typecheck
```

whisper.rn and the PCM stream are native modules, so the app needs a
development build (not Expo Go):

```bash
npx expo run:android   # or: npx expo run:ios
```

### First-time Android setup (macOS)

If this machine has no Android toolchain yet:

```bash
brew install --cask temurin@17 android-commandlinetools
```

```bash
sdkmanager --licenses   # review & accept Google's SDK licenses
```

```bash
sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0" "emulator" "system-images;android-35;google_apis;arm64-v8a"
```

```bash
avdmanager create avd -n sayrep -k "system-images;android-35;google_apis;arm64-v8a"
```

Add to your shell profile: `export ANDROID_HOME=~/Library/Android/sdk` (or the
Homebrew SDK root printed by `sdkmanager --version`'s install path) and put
`$ANDROID_HOME/platform-tools` on `PATH`. Then `emulator -avd sayrep` and
`npx expo run:android`. A physical phone with USB debugging enabled also works
(only `platform-tools` is needed then).

### Profile & gamification (`src/lib/fitness/`, `src/app/profile.tsx`)

The **You** tab adds, all stored in the same on-device SQLite:

- **Body profile & BMI** — name, height, age, sex; BMI from height + latest
  logged weight, with WHO bands and a color gauge.
- **Daily weight log** — one entry per day (upsert), mini bar chart of the
  last 14 entries, week-over-week delta, kg/lb aware.
- **Daily gym check-in** — one per day; earns points (10 base, +2 per
  consecutive streak day, capped at 20) and tracks the 🔥 streak.
- **Weekly progress tracker** — a 7-day window that starts on the weekday
  the user first opened the app (the join date, recorded once); dots show
  check-ins and weight logs.
- **PDF progress report** (`src/lib/export/pdfReport.ts`) — points, streak,
  BMI, weight log and recent workouts rendered to a PDF via `expo-print`
  and handed to the iOS/Android share sheet (save to Files, print, share).
  Generated entirely on-device.

### UI & motion

`react-native-reanimated` drives the animation layer: the mic button
breathes while idle, pulses expanding rings while listening
(`expo-linear-gradient` for its gradient), the confirmation card springs in,
list rows stagger-fade, and the live-transcript box shows bouncing dots
until words arrive. History groups each day by exercise with set chips,
per-day volume totals ("3 sets · 1,800 kg lifted") and long-press-to-delete.

### Offline feature pack

All on-device, no network:

- **History calendar** (`src/components/gym/WorkoutCalendar.tsx`) — month
  grid in the History tab; days before the install date (and future days)
  are disabled, workout days get a green dot, tapping a day filters History
  to it.
- **PR detection** — on save, the new set is compared against every prior
  set of that exercise (kg-normalized); beating the heaviest weight or the
  best estimated 1RM pops a gold "🏆 New PR!" banner on the Log screen.
- **Exercise trends** (`src/components/gym/ExerciseTrendModal.tsx`) — tap
  any exercise card in History: best set, Epley est. 1RM, lifetime sets and
  volume, and a top-set-per-day bar chart.
- **Rest-over notification** (`src/lib/notifications.ts`) — a local
  notification fires when the rest timer ends, even with the screen locked
  (asks permission on first save; silently skipped if declined).
- **Plate calculator** — 🏋️ button on the Log screen; greedy per-side
  breakdown for kg or lb plate sets with a visual bar and closest-achievable
  fallback.
- **Tiers & achievements** (`src/lib/fitness/strength.ts`,
  `src/components/gym/AchievementsModal.tsx`) — check-in points map to
  Bronze → Silver → Gold → Platinum → Diamond → Elite. Tapping the level
  row on the You tab opens an animated achievements screen (medal pop,
  count-up, staggered tier ladder) with a shareable branded tier card.
- **Backup & restore** — the whole SQLite database as one JSON file via the
  share sheet; restore (with a destructive-action confirm) replaces all data
  from a picked backup file.
- **Progress tab** (`src/app/progress.tsx`) — all-time charts via
  `react-native-gifted-charts` (on `react-native-svg`): per-exercise
  est.-1RM line (exercise chips), weekly volume bars, a training-split
  donut (share of sets per exercise, last 30 days), sets per week, and a
  body-weight line.
- **Grouped Log + manual editing** — Today's sets render as one card per
  exercise (repeat voice mentions merge into the same card via the alias
  matcher); tap a set to edit or delete it, "＋ Add set" repeats the last
  set of that exercise, and the ＋ header button adds a set fully manually
  (`src/components/gym/SetEditorModal.tsx`).

- **Appearance toggle** (`src/store/themeStore.ts`) — Voice tab →
  Preferences → Appearance: Auto (follow system) / Light / Dark, persisted
  in settings; every screen reads it through `useNeu()`/`useAppScheme()`.
- **Apple Health** (`src/lib/health/appleHealth.ts`, `healthSync.ts`,
  `@kingstinct/react-native-healthkit`) — today's steps, active energy and
  exercise minutes (Apple Watch data included) as pills on the Log screen,
  and each day's session written back as one strength-training HKWorkout
  (replaced in place on later saves, so no duplicates; "Health sync" toggle
  in Voice → Preferences). iOS only — every entry point no-ops on Android,
  so nothing Apple-related shows there. Hidden if permission is declined.
  Needs the dev build (HealthKit entitlement + usage strings in
  `ios/SayRep/`).
- **Routines** (`src/store/routineStore.ts`) — "Save today as routine"
  under the Log list stores today's exercises as a named template (settings
  JSON, in backups); when a day is empty, routine chips pre-load those
  exercises as planned cards. Long-press a chip to delete it.
- **Haptics** (`expo-haptics`) — light tap on every save, success
  notification buzz on a PR.
- **Weekly recap** (`src/lib/notifications.ts`) — local notification every
  Sunday 18:00 with that week's workouts, sets and volume; rescheduled with
  fresh numbers on each save, skipped on empty weeks.
- **Collapsible History calendar** — the month grid starts collapsed behind
  a "Calendar" row (shows the active day filter); tap to expand.
- **In-app dialogs** (`src/components/ui/AppDialog.tsx`) — every confirm and
  notice uses a soft-UI dialog instead of the OS alert. The global host lives
  in `_layout.tsx`; a screen that already has a Modal open renders the
  exported `DialogCard` inline (RN can't stack a second Modal over one that
  is showing).
- **Records 🏆** (`computeRecords` in `src/lib/fitness/strength.ts`) — an
  all-time personal-bests card in Progress: heaviest set, Epley est. 1RM and
  date per exercise; bodyweight exercises rank by rep record.
- **Share card** (`src/components/gym/ShareCardModal.tsx`) — "Share today's
  workout" on Log renders a story-style brand card (react-native-view-shot)
  and opens the share sheet as a PNG.
- **Smart review prompt** (`src/lib/reviewPrompt.ts`) — `expo-store-review`
  right after a PR, from the 2nd PR on, at most every 60 days.
- **Daily reminder** — Voice → Preferences → Reminder (Off/6/7/8 pm):
  one-shot nudge if nothing is logged by that hour; logging a set pushes it
  to tomorrow.
- **Hinglish logging** — the normalizer understands Hindi number words and
  keywords: "bench press saath kilo das baar" → 60 kg × 10, "saade bais" →
  22.5. See `HINDI` in `src/lib/parser/numberWords.ts`.
- **Onboarding** (`src/components/Onboarding.tsx`) — three swipeable
  first-launch screens (voice, confirm card, privacy); `onboarding.done`
  in settings.
- **Multi-set voice logging (Pro)** (`src/lib/parser/multiSet.ts`,
  `src/components/gym/MultiSetCard.tsx`) — one utterance logs a whole
  exercise: "dumbbell curl 10 kg 20 reps, 12 kg 18 reps, 15 kg 10 reps".
  Ordinal labels ("first set", "doosra set") are stripped; segments inherit
  exercise, unit and weight. Free tier parses set 1 and shows the paywall.
- **SayRep Pro & tip jar** (`src/lib/iap.ts`, `src/store/proStore.ts`,
  `src/components/gym/PaywallModal.tsx`) — store-compliant payments via
  `expo-iap` (StoreKit / Play Billing), no external payment links. One-time
  non-consumable `sayrep_pro_lifetime` unlocks the Pro voice pack, PDF
  reports and unlimited routines (free tier: 2); consumable `sayrep_coffee`
  is the "buy me a coffee" tip, both on the paywall screen with Restore
  purchases. A floating gold "Pro+" badge shows on every tab until
  unlocked (`src/components/ui/ProBadge.tsx`); `pro.unlocked` in settings.
  Create both products in App Store Connect / Play Console with exactly
  those IDs before release — until then (and on simulators) the store is
  unreachable and `__DEV__` builds offer a simulated purchase instead.
- **Branding** — the "waveform dumbbell" logo lives as SVG masters in
  `assets/branding/` (rasterized with macOS `qlmanage` into app icon,
  splash, Android adaptive icons and favicon) and as the `LogoMark`
  react-native-svg component (`src/components/ui/Logo.tsx`) used on
  onboarding and the share cards. Tagline: *Say it. Logged.*

Deferred for later: home-screen widget and watch app (need native targets
beyond Expo's managed workflow today).

## V1 scope shipped

- [x] Mic capture + on-device transcription module
- [x] Parser module with unit tests (23 tests)
- [x] Log screen (mic, live transcript, confirmation card, rest timer),
      History with export, Models/Settings
- [x] Exercise library (~100 exercises with aliases) seeded on first launch
- [x] In-app model downloader with configurable source

## Later ideas

- V2 on-device LLM fallback when the rule parser fails
- RPE, supersets, time-based exercises (plank), cardio entries
- Taglish/multilingual models (swap in multilingual Whisper tiers)
- Coach integration / programs
