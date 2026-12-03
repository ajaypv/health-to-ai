# Product and architecture plan: a gap-driven, real-data health companion

Status: plan only, nothing built. Written 2026-12-03. Builds on the UI plan (`2026-12-03-ui-redesign-plan.md`).
Where this plan and the UI plan disagree, this one wins.

## 1. The idea in one paragraph

The body on Home is not decoration. It is a map of **what the app knows and what it does not**. Parts with enough data
glow with their real state (nutrition support, activity load, recovery, injuries, medicines). Parts with too little data
stay a faint outline with a soft beacon, and the first-open animation walks the user to the most useful thing to add:
"Log breakfast", "Connect Health Connect", "Add your medicines". A chat box can log anything, including photos of food and
documents. Reminders bring the user back. All of it is built on real data, kept on the phone.

## 2. Principles

1. **Real data only.** No mock data in the shipped app (see section 10).
2. **Gaps drive the interface.** The screen always says what is missing and what adding it unlocks.
3. **Local first, private by default.** Health data lives in an encrypted database on the phone. Anything that leaves the
   phone is chosen by the user, per use, and named.
4. **The AI proposes, the user confirms.** The model never writes a record on its own. It drafts a card, the user checks it.
5. **Informs, never directs.** Sourced explanations, never "stop taking", "take more", or a diagnosis.
6. **Estimates are labelled** as estimates, with how they were made.

## 3. Gap-driven Home (replaces the animation brief)

### The data-completeness model
Each domain has a signal level from 0 to 3, computed from real records:

| Domain | Level 0 (missing) | Level 3 (enough to show) |
|---|---|---|
| Food | no meals in 7 days | meals logged on 5 of the last 7 days, 2 or more a day |
| Activity | Health Connect not connected | steps and workouts for the last 7 days |
| Sleep | no sleep sessions | 5 of the last 7 nights |
| Weight | none | one reading in the last 14 days |
| Medicines and supplements | none added | added, with a schedule |
| Health notes (injury, conditions) | none | added or imported |

A **gap score** ranks the next best action by how much it would light up: connecting Health Connect unlocks activity,
sleep and weight at once, so it ranks first for a new user. Logging a meal ranks first for someone already connected.

### First-open states
1. **Day 0, nothing connected.** The body appears as a faint outline. The scan line sweeps once. Three beacons rise at the
   head (medicines and notes), chest (activity), and gut (food), with one primary button: **Connect Health Connect**.
2. **Connected, little logged.** Activity and sleep regions are alive. Food and medicine regions stay outlines with beacons.
   The card says "2 meals would light up your digestive tract and bones". Button: **Log a meal**.
3. **Established.** The animation becomes the intro we designed: regions light from their real state, focus areas pulse.
   If a domain slips (no food logged for two days), its beacon returns.

The beacon animation is the same pulse used for focus areas, in a different colour (blue for "add data", amber for "needs
attention"), so one visual language covers both.

### Layers
A pill row over the body switches what the colours mean: **Nutrition, Activity, Recovery, Health notes**. A default
**Overview** blends them. The same regions, four questions.

## 4. How activity, food, sleep, injuries and medicines combine

Each region gets a small state made from several parameters, shown as separate layers and as one overview colour.

| Parameter | Source | What it says about a region |
|---|---|---|
| Nutrition support | meals, nutrient table (built) | Are its nutrients covered? |
| Activity load | steps, workouts, heart rate from Health Connect | How much it was used |
| Recovery | sleep duration and quality, resting heart rate | Can it recover? |
| Health notes | injuries, conditions, from chat or documents | Is something affecting it? |
| Medicines and supplements | what the user adds | What is generally known about each, with sources |

**Activity to region map.** A small curated table, like the nutrient one: walking loads calves, thighs, hips, bones and
heart; running adds joints and lungs; swimming adds shoulders, back and lungs; strength training adds the muscles worked.
Load is minutes times intensity (from heart-rate zones already computed), compared with the user's own last 4 weeks, not
with a population norm.

**Cross-links the app can state honestly (examples, each with a source):**
- A week of long walks while protein is low: "Your legs worked a lot. Protein was under your reference on 4 of 7 days."
- An injury at the left knee: the knee outlines in a distinct colour, activity load there is flagged "you noted an injury
  here", and the user's own recovery notes sit on the timeline. The app does not say what to do.

Anything beyond "this is what the nutrient or medicine is generally known for" needs sourced content or a clinician, so
phase 1 stays there.

## 5. Data architecture (local first)

```
Health Connect ─┐                      ┌─► Body (regions, layers, gaps)
Other apps ─────┤                      │
Chat / photos ──┼─► Local store ───────┼─► Timeline, trends, insights
Documents ──────┤   (encrypted)        │
Manual entry ───┘                      └─► Reminders, notifications
```

- **Store:** SQLite through `@capacitor-community/sqlite` with encryption (SQLCipher), the key held in the Android
  Keystore. Documents and photos as files in app-private storage. (Today the app uses `localStorage`, which is not
  encrypted and not suited to this data. Migrating the food log is the first step.)
- **Entities:** Profile, Observation (a Health Connect reading, with source app and time), Meal and MealItem (grams,
  nutrients, how estimated, who confirmed), Medication and Supplement (name, normalised id, dose, schedule, dates, source),
  Intake (taken, skipped, snoozed), Condition or Injury (region, date, status, notes), Document (file, extracted fields,
  verification state), Reminder, TimelineEvent.
- **Provenance everywhere:** every record says where it came from (Health Connect app, user, AI-from-photo, document) and
  whether the user confirmed it.
- **Export and delete all** from Settings, from day one.
- **Optional sync later**, end-to-end encrypted. Not in this plan.

## 6. Real data and connecting other apps

| Source | What we get | How | Notes |
|---|---|---|---|
| Health Connect | steps, heart rate, sleep, weight, workouts, nutrition, more | already integrated | Samsung Health, Fitbit and others feed it, so one connection covers many apps |
| Health Connect medical records | medications, labs, conditions, allergies, immunisations (FHIR) | custom native plugin | [Experimental](https://developer.android.com/health-and-fitness/health-connect/medical-records): beta Jetpack library, Android 16 SDK, annotated experimental, no final Play policy. Spike first. |
| Open Food Facts, USDA FoodData Central | packaged food, general food nutrients | public APIs | replaces the rough name table |
| Strava and others | activities | OAuth through a small stateless backend | later, only if users ask |
| Document and photo upload | prescriptions, discharge summaries, lab reports | chat or Files | see section 7 |

Samsung Health data reaches us only through Health Connect (what we can read there). Direct Samsung integration is out of
scope.

## 7. AI chat as the logging surface

A bottom-sheet chat opened from one persistent button ("Log or ask"). It accepts text, voice, photos and documents.

**It works through typed actions, not free text.** The model returns a proposed action, the app shows a confirmation card
with editable fields, and only a tap on **Save** writes it:

`log_meal`, `log_snack`, `add_medication`, `mark_dose_taken`, `add_supplement`, `add_injury`, `set_reminder`,
`attach_document`, `ask_question`.

Example: "I hurt my left knee on Sunday, running" produces an injury card (region: left knee, date, cause, free note).
"Took my metformin" produces a dose-taken card.

**Documents.** Upload photo or PDF, then extract, then show a **field-by-field verification screen** (drug names, doses,
frequency, dates, diagnoses), then save. The original file stays attached to every extracted record so the user can see
the source.

### The important change: privacy of medical documents
The free Gemini tier **uses what is sent to improve Google's products and humans may read it**. That is acceptable for a
lunch photo that you choose to send. It is **not acceptable for medical documents or medicine lists.** So:

1. **Food photos and chat logging:** the free tier is fine for personal use, with the notice already in the app.
2. **Documents and medicines:** use either (a) **on-device text recognition** (ML Kit, free, nothing leaves the phone) and
   a local parser with user verification, or (b) a **paid API tier where the provider does not train on data**, behind a
   small stateless proxy that holds the key, stores nothing and logs nothing. Each upload asks for explicit consent that
   names where the file is going.
3. A visible label on every AI result: "Read by AI, check before saving".

Proxy: a Cloudflare Worker (stateless) in front of the paid API. It also keeps keys out of the APK and rate-limits.

## 8. Medicines and supplements: what we can say

What the research found:
- The NLM RxNav drug-interaction API was [switched off on 2 January 2024](https://dev.to/ben_feeney_f0074083491ec6/the-nlm-drug-interaction-api-is-gone-heres-what-to-use-instead-2ac7). RxNorm name normalisation still works,
  which is enough to **identify** a medicine consistently.
- DrugBank, which fed the old API, is commercially licensed. DDInter 2.0 is a candidate open source; its licence terms were
  not verified.
- FDA reissued its clinical decision support and general wellness guidance in [January 2026](https://www.dlapiper.com/en-am/insights/publications/2026/01/fda-updates-its-clinical-decision-support-and-general-wellness-guidances-key-points).
  Patient-facing tools remain under the older digital-health policies, and a medication-interaction feature relates to
  treatment, so it likely falls **outside** "general wellness". Context of use decides.

**So the plan is staged:**
1. **Tracker and explainer (build first):** the user's list, schedule, adherence history, and for each item a short sourced
   note ("what this is generally used for", with links such as NIH ODS for supplements). No interaction warnings.
2. **Nutrient angle:** where a supplement or medicine is documented to affect a nutrient the app tracks (for example
   iron and calcium supplements), say so with the source.
3. **Interaction checks:** only after legal review for the markets you serve, with a licensed data source, and wording
   reviewed by a clinician. Until then the app says "Ask a pharmacist about combining medicines" and nothing more specific.

The app never recommends starting, stopping or changing a dose.

## 9. Reminders and notifications

- **Local scheduled notifications** (`@capacitor/local-notifications`) for medicines and food prompts. They work offline,
  are private, and need no server. Server push (FCM) is not needed until something is triggered from a backend, so it is
  out of the first releases.
- **Android specifics** the research flagged:
  - Android 13 and later need the notification permission, asked at the moment the first reminder is created.
  - Exact timing needs `SCHEDULE_EXACT_ALARM`, which the user can revoke. Check `canScheduleExactAlarms()` on launch and
    fall back to inexact with a clear warning. `USE_EXACT_ALARM` fixed Doze timing for some developers but is meant for
    alarm and calendar apps, and whether Play accepts a medicine reminder under it is [unclear](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms),
    so confirm in Play Console before relying on it.
  - Reminders can arrive late in Doze. Say so in the setup screen and offer the battery-optimisation exemption.
  - Reschedule after reboot and after app update. Verify the plugin does this on a real device.
- **Actions on the notification:** Taken, Snooze 15 minutes, Skip. A missed-dose state after a window the user sets. No
  advice about what to do about a missed dose.
- **Food reminders:** based on the user's own usual meal times from their log, a nudge only when nothing is logged by a
  window after that time, **maximum three a day**, quiet hours, and one tap to turn each type off.
- **A visible "Today" strip** on Home: next dose, what is missing to log, so notifications are never the only path.

## 10. Removing mock data

- `seedDemoFood()`, `demoHealth` and `?demo` are removed from the production build. First-run states (section 3) replace
  them, so an empty app is a designed screen, not a blank one.
- A clearly labelled **Sample data** switch can stay in debug builds only, for screenshots and UI work.
- Tests use fixtures inside the test code, never in the app bundle.
- Everything is checked against **real Health Connect data on a real phone**. Right now the 3D body and the Body tab have
  only been run against demo data in a browser.

## 11. Phases

Each ends with something visible and a check it must pass.

**Phase 0: Foundations (medium).** Encrypted SQLite store, migrate the food log into it, provenance fields, export and
delete all, privacy screen, remove mock data from production, first-run shell.
- Done when: the app starts empty on a fresh install with designed empty states, data survives restart, export works.

**Phase 1: Gap-driven Home (medium).** Completeness model, gap score, first-open animation states, the hero body, layers
row, Today strip, with the UI plan's design system.
- Done when: a fresh install shows the connect beacon, connecting Health Connect lights activity and sleep, and the next
  best action changes as data arrives.

**Phase 2: Food logging and reminders (medium).** Chat-style logging with confirmation cards, USDA and Open Food Facts
lookup, snack logging, meal reminders, notification permission flow.
- Done when: a meal can be logged in two taps from Home, and a reminder fires on a real phone with the screen off.

**Phase 3: Activity to body (medium).** Activity-to-region table, load against the user's own baseline, Activity and
Recovery layers.
- Done when: a real walk or workout visibly changes the layer within one sync, and each region says why.

**Phase 4: Chat, injuries and documents (large).** Typed actions, injury and condition timeline, document upload with
verification, on-device OCR path, consent screen, stateless proxy for the paid path.
- Done when: a prescription photo becomes verified medicine entries, and nothing is saved without a confirmation tap.

**Phase 5: Medicines and supplements (medium).** List, schedules, dose reminders with actions, adherence history, sourced
notes. No interaction checks.
- Done when: a dose reminder fires with actions, taken doses appear on the timeline, each item shows its source.

**Phase 6: Integrations (medium to large).** Spike on Health Connect medical records (native plugin), then optional OAuth
sources.
- Done when: the spike shows whether medication records can be read on a real Android 16 phone, and the result decides
  whether to build it.

**Phase 7: Hardening (medium).** Accessibility, battery and performance on a real phone, Play Console health declarations,
legal review of copy and of any interaction feature.

## 12. Risks

| Risk | Handling |
|---|---|
| Sensitive health data | Encrypted local store, no accounts, no backend that stores anything, per-use consent for any upload, export and delete all |
| Legal and regulatory scope | Legal review before launch and before any interaction feature. The FDA and Play points above are from search summaries, not legal advice. India's data-protection law and any local medical-device rules were **not** researched here and need checking. |
| AI misreading a document | Verification screen for every field, source file attached, "read by AI" label, nothing saved unconfirmed |
| Free-tier AI used on medical content | Not allowed in this plan. On-device OCR or a paid no-training tier only. |
| Reminder reliability | Exact-alarm permission flow, Doze guidance, in-app Today strip as a second path, real-device tests |
| Health Connect medical records are experimental | Spike in phase 6, not a dependency of earlier phases |
| Scope | Seven phases, each shippable. Phases 0 to 2 already change the product. |
| Estimates mistaken for facts | Provenance and "estimate" labels, ranges where honest, no scores presented as medical results |

## 13. Decisions needed

1. **Document privacy path:** on-device OCR first (private, less accurate), or paid no-training API through a proxy (more
   accurate, small cost, needs the proxy)? My pick: on-device first, paid as an opt-in.
2. **Markets:** which countries will this ship to? It decides the legal review and the medicine database.
3. **Interaction checks:** keep them out until legal review? My pick: yes.
4. **Start with phases 0 and 1,** the foundation and the gap-driven Home?
5. **Health Connect medical records:** run the phase 6 spike early, since it could change how medicines get in?

## Sources

- Health Connect medical records: https://developer.android.com/health-and-fitness/health-connect/medical-records
- Android 14 exact alarm changes: https://developer.android.com/about/versions/14/changes/schedule-exact-alarms
- Capacitor local notifications: https://capacitorjs.com/docs/apis/local-notifications
- NLM interaction API shutdown and alternatives: https://dev.to/ben_feeney_f0074083491ec6/the-nlm-drug-interaction-api-is-gone-heres-what-to-use-instead-2ac7
- FDA CDS and general wellness guidance update (DLA Piper summary): https://www.dlapiper.com/en-am/insights/publications/2026/01/fda-updates-its-clinical-decision-support-and-general-wellness-guidances-key-points

## Implementation status (2026-12-03, branch `gap-home`)

Built, per the decision to skip the legal review for now and keep one Gemini free-tier key for chat and documents:

- Home hero: the 3D body with layers (Overview, Nutrition, Activity, Recovery, Notes), a first-open scan intro, faint outlines and blue beacons for missing data, one next-best-step button, and a full-size view with the reasons behind each part. The Body tab is gone.
- Real data only: demo data is reachable only with `?demo` in the dev server (`?demo&empty` previews a connected phone with nothing logged). Production builds contain none of it.
- Records: medicines and supplements with times, adherence over 7 days, injuries and conditions that mark the body, and documents kept as files. Home shows the next dose with Taken and Skip.
- Reminders (Android): local notifications with Taken, Snooze 15 min and Skip, and up to three meal nudges a day that skip a slot with a meal already logged. Exact alarms are checked and the user is told when reminders may be late.
- Chat ("Log or ask"): Gemini turns text, a photo or a PDF into typed actions (meal, medicine, dose taken, injury or condition). Each is an editable card and nothing is saved until Save. Every document upload shows a notice that the free tier may use it to improve Google products and needs a tap to send. No advice, no dosing, no interaction checks.
- three.js now loads when the body is first drawn: the first bundle fell from 715 kB to 162 kB.

Not done, on purpose or for later: legal review, encryption of records at rest (localStorage and IndexedDB are not encrypted), interaction checks, connecting other apps, a paid or private AI path for documents.
