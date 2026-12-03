# Health to AI

Copy your Android **Health Connect** data and paste it into any AI agent (ChatGPT, Claude, Gemini, anything
that takes text). Steps, sleep, heart rate, HRV, workouts, weight, nutrition and more, in one tap.

No account, no server, no cloud. The data goes from Health Connect to your clipboard and stays on your phone
until you paste it somewhere.

## How it works

1. Open the app, tap **Connect Health Connect** and allow the data you want.
2. Use the bottom tabs: **Today** (summary), **Heart** (heart rate, resting HR, HRV, SpO2, breathing, VO2 max),
   **Sleep**, **Activity** (steps, energy, body, nutrition, workouts) and **More** (Places, Food, settings).
   Pick **Today**, **7 days** or **30 days** at the top.
3. Tap **Copy for AI**, then choose:
   - **Readable summary**: short text that is cheap for a chat to read (recommended).
   - **Full JSON**: every reading, for tools and scripts.
   - Optionally start with a ready-made question ("act as a careful health coach..."). The text is editable.
4. Tap **Copy** and paste into your AI app, or tap **Share** to send it straight to an installed AI app.

## Body stress (estimated)

The **Heart** tab, and a card on **Today**, show an estimate of body stress from 0 to 100 (Relaxed, Normal, Raised, High).
It is worked out on the phone: your heart rate in each hour compared with your resting heart rate, counting only hours
when you were awake and mostly still (under 250 steps). Hours asleep or moving about are left out. It is included in
**Copy for AI**, labelled as an estimate.

It is **not** the stress score from Samsung Health, Fitbit or Garmin. Those apps keep that score to themselves:
Health Connect has no stress type and Samsung's developer SDK does not offer it either, so no other app can read it.

## Sleep score, workouts, recovery and trends

All worked out on the phone from Health Connect data. They are estimates by this app, not scores from your watch.

- **Sleep tab, Sleep score**: time asleep (against 7h 30m), deep and REM share, time awake in bed and bedtime regularity,
  plus the last 7 nights, sleep debt, usual bedtime and your heart rate while asleep.
- **Activity tab, Workouts**: tap a workout for average and max heart rate and time in five heart-rate zones. Zones are
  shares of an estimated maximum (the highest rate seen in your workouts, at least 170 bpm).
- **Today tab, Recovery**: sleep, resting heart rate against your usual, and the stress estimate combined into one number.
- **Today tab, 30-day trends**: resting heart rate, time asleep and weight, as small charts.
- **Home body**: a 3D body at the top of Home. Coloured parts have data behind them (meals, steps and workouts, sleep, health notes); faint outlines have none, and a blue beacon shows where the best next step would add something. Layers for Overview, Nutrition, Activity, Recovery and Notes, and a full-size view with the reasons. Vitamins and minerals are estimated from meal names using a small built-in food table (rough values), so treat it as educational, not medical advice. 3D anatomy: BodyParts3D (CC BY 4.0), see `public/models/ATTRIBUTION.md`.
- **Medicines, notes and reminders**: track medicines and supplements with dose reminders (Taken, Snooze, Skip), injuries and conditions that mark the body, and optional meal nudges. Android local notifications; nothing leaves the phone.
- **Log or ask**: a chat that turns text, a photo or a PDF into meals, medicines, doses and notes you check before saving. Uses your own Gemini key; on the free tier Google may use what you send, and every document upload asks first. No medical advice.
- **Walking charts**: steps by hour for today and by day for 7 or 30 days against an editable goal, with average, best day, days on goal and streak. Charts by Chart.js and animation by Motion, both loaded on demand.
- **Notion-style design**: flat white and black (dark mode: near-black), thin borders, no blur or ambient animation, so tab switches stay fast on older phones.
- **Add menu and camera**: the + button opens four choices: photo of a meal (camera), prescription or report, type or ask, and AI summary. Photos are shrunk on the phone to 768 px first (one 258-token tile for Gemini).
- **AI summary of the day**: one tap reads today's steps, food, sleep, heart, blood oxygen, stress and medicines together and returns a headline, three things to do next, what to watch, and body parts to look at, which glow on the 3D body. Kept for the day so it only costs tokens when asked.
- **Calories and macro rings, editable meal photo**: Home shows calories left and protein, carbs and fat against targets from an editable calorie goal. A meal photo comes back as ingredients with amounts you can change (¼ to 3x); totals update before you save. Inspired by a teardown of a similar app, in our own style: docs/cal-ai-teardown.md.
- All of it is included in **Copy for AI**.

## Blood oxygen (SpO2)

The **Heart** tab shows your latest reading, the average and lowest, the lowest reading while you slept, and a chart
(lowest reading in each hour today, or each day for 7 and 30 days). It is in **Copy for AI** too. Readings come from
your watch through Health Connect and can be off if the watch was loose. This is not a medical measure.

## Places (where you spend your time)

Find this under the **More** tab.

Optional. Tap **Turn on place tracking** in the Places section. The app records your location in the background
(Android shows a notification while it runs), groups it into **visits** of 5 minutes or more, and adds up the time
per place for Today, 7 days or 30 days.

- Everything is worked out on the phone. There is no address lookup and nothing is uploaded.
- Places start as "Unnamed spot". Tap one to name it (Home, Work, Gym...). Later visits nearby use the name.
- Accuracy: the start and end of a visit are within a few minutes. Fixes less precise than 60 m are ignored,
  one jumpy fix does not end a visit, and a brief hop away and back is merged into one visit.
- Keep the app in your recent apps. If you swipe it away or restart the phone, tracking stops until you open it again.
- In **Copy for AI**, tick **Include places** to add names and times. Coordinates are never copied.

## Food and calories (Gemini)

Optional. Under **More**, in the **Food** section tap **Add food**, then either:

- **Photo**: take or choose a picture of your meal (add a note like "2 rotis" if you like). Gemini identifies the food,
  guesses the portion and returns calories, protein, carbs and fat per item.
- **Search the web**: type what you ate ("2 dosa with sambar", a restaurant dish, a packaged food). Gemini searches
  Google and uses the figures it finds, and the sources are listed.

You can edit the numbers before adding the meal to your food log. The log shows today's total, the 7 and 30 day
view, and is included in **Copy for AI**.

Setup: create a free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and paste it when the app
asks. The key is saved only on the phone (never in this repo). The model is chosen automatically from what your key
can use; you can type a model name next to the key to override it.

- Photos and text you add are sent to Google. On the free tier Google may use them to improve its products,
  so check Google's terms, and do not photograph anything private.
- Estimates are approximate, especially portion size. They are not medical or dietary advice.

## Install

Download the APK from the [latest release](../../releases/latest) and open it on your phone
(allow "install unknown apps" for your browser or file manager). Android 8+ (API 26).

- Android 14+ has Health Connect built in. On Android 9 to 13 install "Health Connect" from the Play Store.
- Make sure a fitness app (Samsung Health, Fitbit, Google Fit, a watch app) writes data into Health Connect.
- The release APK is debug-signed, so it is for personal use, not for the Play Store.

## Build it yourself

Needs Node, JDK 21 and the Android SDK (set `sdk.dir` in `android/local.properties`).

```bash
npm install
npm run build            # type-check + bundle the web app into dist/
npx cap sync android     # copy dist/ and plugins into the Android project
cd android && gradlew.bat assembleDebug
```

APK: `android/app/build/outputs/apk/debug/app-debug.apk`.

## Preview on a computer

`npm run dev`, then open `http://localhost:5173/?demo` to see the screen with fake data (add `&fresh` for the
first-run Connect screen). Demo mode only works in a normal browser, never in the Android app.

## Code layout

`src/main.ts` is the shell (tabs, loading, resume refresh, back button). `src/screens/` has one file per tab,
`src/ui/` the shared components and Lucide icons, `src/data/` Health Connect reading and the other data modules,
`src/core/` small helpers (state, haptics, toasts). The app icon is drawn by `scripts/generate-icons.mjs`
(`node scripts/generate-icons.mjs` rewrites every launcher icon).

## Launch screen and icon

The app icon is a heart with a pulse line (cream on deep green, with an Android 13 themed layer). On launch the Android
splash shows it on a green circle, then the web overlay in `index.html` takes over with the same picture: the heart
beats while the app starts, a green bloom grows over the screen and it dissolves into the app. Warm starts and
"reduce animations" skip to a short fade. `node scripts/generate-icons.mjs` redraws every icon and the splash image.
Fonts: Manrope, SIL Open Font License (`src/assets/fonts/Manrope-OFL.txt`).

## Notes

- Uses the free, open-source (MPL-2.0) [`@capgo/capacitor-health`](https://github.com/Cap-go/capacitor-health) plugin.
- Health Connect has no stress-score type, so stress scores from Samsung Health, Fitbit or Garmin are not available to any
  app. The app estimates stress itself from heart rate (see Body stress above).
- By default Health Connect only returns the last 30 days. Older data needs `READ_HEALTH_DATA_HISTORY`.
- `public/privacypolicy.html` is shown when the permission rationale is opened. Replace it with a real policy
  and change `appId` in `capacitor.config.ts` before any Play Store release.
- Health data is sensitive. Pasting it into an AI service sends it to that service, so check its privacy terms.
  This is not medical advice.

## License

MIT, see [LICENSE](LICENSE).
