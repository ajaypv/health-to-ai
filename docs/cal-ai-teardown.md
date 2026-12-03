# Cal AI 26.45.1, static teardown

Study of how the app is built and how its features and screens work, to decide what to adapt for Health to AI. Static only: nothing was run, no screenshots were rendered, and nothing was decompiled (see "Limits"). No code or assets were copied.

## Target and method

- File: `Cal-AI-Food-Calorie-Tracker_26.45.1_apkcube.apks` (a split APK bundle: `base.apk`, one ABI split, 3 screen-density splits, about 30 language splits).
- `base.apk` SHA-256 `31f12f6326fffd690565a0f5b6d0fc6374adcb2891e97ed7c9d08496532ed34e`, 2,620 files.
- REA 7.0.0 `inspect-artifact` on `base.apk`: complete ZIP inventory, 7,701 entries examined, 0 integrity contradictions. Evidence `ev_375f0c5a68573295ecadc4021898589bcd96bd1ed07c9076273226282f393cbe` (summary view `ev_3e2066c90d0678cb675116405daeeb581a0568d5081d645fa41d66f41eb56b09`).
- Then plain string extraction from the shipped manifest, DEX string tables, `resources.arsc` and bundled JSON. Each claim below names its source. "Observed" means the string or file is in the package. "Inferred" means it follows from observed names. Neither proves runtime behaviour.

## Limits (what this does not show)

- The first pass had no decompiler. After you approved it, I downloaded the JADX headless JAR (v0.8.0, SHA-256 checked against the published value, saved at `C:\Users\ajpv\dev\rea-tools`) and used REA's class and method tools. See "Confirmed by decompilation" below. apktool is still missing, so no decoded layout XML.
- Release code is shrunk (R8). The feature packages keep real names, but many classes (view models, Compose screens, repositories) are single letters, so UI composition and the scoring formulas stay unread. Only the shapes (fields) of the data classes are certain.
- Everything about visual design below is inferred from resource names, strings and the bundled animation files. To see the real screens you would run the app on a phone or emulator, which I have not done.

## Confirmed by decompilation (REA + JADX 0.8.0, 25,870 classes loaded)

Module layout, from class names under `com.calai`: `feature_food_database` (scan, fix, my foods, my meals, saved meals, ingredient editing), `feature_health_score`, `feature_onboarding` (including a scan preview), `feature_badges` (with a confetti view), `feature_exercise`, `feature_progress_photo` (its own Room database), `feature_reminder`, `feature_widget`, `feature_groups` (the largest, about 170 classes), `feature_familyplan`, `feature_payments`, `core.*`, and `screens.main.pages.settings` (with `SummaryExportViewModel` for the PDF report and a `FeatureRequestViewModel`). Pattern: clean-architecture feature modules, each with `data`, `domain` and `presentation` and a ViewModel per screen.

Data shapes (fields read from the classes):
- `Ingredient`: name, qty, servingTypeId, a list of `servingTypes`, calories, protein, carbs, fats, and optional fiber, sugar and sodium, plus an `isAdded` flag (user added it). Confirms the editable-ingredient design.
- `FoodDataForFix`: name, servings, calories, protein, carbs, fats, ethanol and ingredients. `FixFoodRequest` = that data + the original `imageData` + a free-text `issue`. So "Fix Results" re-sends the photo, the current result and the user's complaint.
- `ImageRequest` holds one base64 string. `ScanPreviewRequest` = `imageDataBase64`, `foodId`, `needAttributes`.
- Streaming scan: `ScanPreviewSseClient.scan()` returns a stream of `ScanEvent` = `Progress(value)`, `Complete` or `Failed`. The decompiled parser reads server-sent events, ends on the `[DONE]` sentinel, and takes progress from `progress.range.end`, or `progress.end`, or `progress × 100`. So the "Analyzing, Separating ingredients, Breaking down macros" wait is a progress bar driven by the server.
- Health score: `FactorData` (name, description, icon), `ProcessedScoreInfo` (title, description), `HealthScoreNutrient`, `RatingDescription`. The numbers come from the server; the app only explains them.
- Badges: `BadgeModel` has id, name, subtitle, category, a `rarity` number, `completed`, `isSeen`, `unlockDate` and `achievementComment`; badges can be shown by a criteria (all, metric, imperial, losing weight). A rarity number implies "x% of users have this".
- Reminders: `MealType` = breakfast, lunch, dinner, snack, end of day, each with a default hour and minute, a stored on/off key, a stored time key and a list of rotating notification messages. This is the copy rotation behind the friendly nudges.
- Photos: progress photos are stored in an on-device Room database (`ProgressPhotoDatabase`).

## What the app is

A native Android app (Kotlin, Jetpack Compose, Hilt, Room), package `com.viraldevelopment.calai`, version 26.45.1. Code lives under `com.calai` with feature modules (observed in manifest: `feature_food_database`, `feature_widget`, `core.notification`, `services`). Observed `vms` ViewModels: `MainVM`, `IntroVM`, `SplashVM`, `EditGoalsVM`, plus three under `subscription`.

Evidence of the stack (manifest and `META-INF/*.version`): `compose.material3`, `navigation-compose`, `hilt-navigation-compose`, `room`, `datastore-preferences`, `work-runtime` (background jobs), `camera-camera2/view/video` (CameraX), `glance-appwidget` (home-screen widgets), `health.connect:connect-client`, `credentials` (Google sign-in), `biometric`. Third parties found in DEX/manifest: Superwall (paywalls), Google Play Billing, Firebase (Auth, Messaging, Remote Config, Crashlytics, Analytics), AppsFlyer (attribution), Customer.io (push and messaging), Didomi (consent), Lottie, MPAndroidChart, an ML Kit barcode scanner, and Google Play license protection (PairIP). Native libraries: `libuniffi_cel` and `libquickjs` (rules/expression engine, most likely Superwall's paywall rules), `libnative-imagetranscoder`, image-processing libraries.

## Features and how each works

| Feature | How it works | Evidence |
|---|---|---|
| Scan a meal photo | CameraX capture, uploaded to the server, which returns calories, macros, ingredients and a health rating. A newer version streams the result. | Endpoints `v5/scanImage`, `v6/scanImage/preview/stream`; `androidx.camera.*`; strings "Analyzing food...", "Separating ingredients...", "Breaking down macros" |
| Barcode scan | ML Kit barcode scanning, then a lookup on the server. | `v4/scanBarcode`, `com.google.mlkit.vision.barcode`, string "Barcode Scanner" |
| Food label scan | Photo of a nutrition label sent to the server. | `v4/scanLabel`, event `food_logged_label` |
| Describe a meal (text or voice) | Free text, with autocomplete from the server. | `v5/describeMeal`, `v5/describeMeal/autoComplete`, `add_food_voice`, string "Describe what you ate", icon `ic_voice_log` |
| Fix a wrong result | The user describes what is wrong and the server re-estimates. Results can also be reported and voted on. | `v5/fixFood`, "Describe what need to be fixed", "Fix Results", `food_reported`, `food_voted`, `v5/customer/report/vote` |
| Manual and database log | A food database of their own, custom foods and meals ("Create a Meal", "Add items to this meal"). | `feature_food_database` service `FoodAnalysisService`, events `food_logged_database`, `food_logged_manually` |
| Daily calories and macros | A goal that comes from onboarding answers and can be edited or auto-generated. | `EditGoalsVM`, strings "Edit Nutrition Goals", "Auto Generate Goals", "Calories left", "Calories over", "Protein goal", "Fiber goal", "Sodium goal" |
| Rollover calories | Up to 200 unused calories from yesterday can be added to today. | Strings "Rollover calories", "Add up to 200 left over calories from yesterday" |
| Add burned calories | Exercise calories can be added back to the goal. Steps and exercise come from Health Connect. | Permissions `health.READ_STEPS`, `READ_EXERCISE`, `READ_TOTAL_CALORIES_BURNED`; strings "Add burned calories to daily goal", "Connect Google Health to track your steps" |
| Exercise log | Describe or add a workout, custom exercises, history. | `v5/customExercise`, `describe_exercise`, `add_exercise`, "Exercise history" |
| Water | Log intake with bottle or glass sizes, plus badges. | Icons `ic_water_bottle/glass/large_bottle`, strings "Log Water", "Water Intake" |
| Weight and progress | Weight goal, speed per week, a trend chart, progress photos, "update your weight to match this photo?". | Strings "Weight Progress", "Weekly trend of recorded weight changes", "%1$s weight speed per week", `ic_progress_photos`, MPAndroidChart |
| Health score | A 0 to 10 score per meal and a weekly "life score". Factors are added sugar, fibre, net carbs, sodium and a "processed" score (dyes, nitrates, seed oils, sweeteners). Each factor has a quality (good or bad), a score and a value per 100 g, and the model writes an explanation and three tips. | `v4/health-score`, bundled `scan_preview_cache_*.json` (field names `healthRating.factors`, `tip1`..`tip3`), strings "processed score takes into account dyes, nitrates, seed oils..." |
| Streaks and badges | Daily streak, lost-streak screen, milestone badges (3, 50, 100, 365, 1000 days), "Badge Unlocked" celebration, optional. | Strings "10 day streak", "Streak lost", "Badge Unlocked", "Scale Tipper", `ic_laurel`; widget `StreakWidgetReceiver` |
| Home-screen widgets | Three: calorie, detailed calorie, streak. Built with Glance. | Manifest receivers `CalorieWidgetReceiver`, `DetailedCalorieWidgetReceiver`, `StreakWidgetReceiver` |
| Reminders | Meal reminders (before meals, end of day), weight reminders, streak alerts, via local alarms and push. | `NotificationAlarmReceiver`, `SCHEDULE_EXACT_ALARM`, `BootReceiver`, `ic_meal_reminder_*`, strings "Dinner time! Log your meal with a quick photo.", "Final check: did you capture all your meals today?" |
| Groups and social | Create or join groups, post meals, comment, react, chat, leaderboard, username profiles, notifications. | About 25 `v6/social/*` endpoints, strings "Create Private Group", "Discover Groups", "Be the first to share what you're eating with your group!" |
| Referrals | Share a code, earn $10 per signup, request a payout. | `v4/getReferralsData`, `v4/processReferral`, `v4/requestReferralPayout`, "Earn $10 per friend" |
| Family sharing | Add or remove members on a family plan. | `v4/family-sharing/add-member`, `remove-member` |
| PDF report | Pick a time range and get a PDF by email. | `v6/report/generate`, "Export PDF Summary Report", "Email sent to %1$s. The report may take a few minutes" |
| Subscription | Superwall paywalls, Google Play Billing, plus Stripe web subscriptions that can be linked or cancelled. | `SuperwallPaywallActivity`, `v6/stripe/*`, `v4/getSubscription` |
| Account | Email code or Google sign-in, birthday check (under-age accounts are deleted after 14 days), user deletion. | `v4/customer/sendCode`, `signIn`, `v6/user-deletion`, strings about date of birth |
| Consent and tracking | Consent dialog (IAB), attribution, analytics, a "view permission usage" activity. | Didomi assets and activities, AppsFlyer, `ViewPermissionUsageActivity` |

Server: `https://api.calai.app/`, versioned paths (`v4`, `v5`, `v6`). All food estimation is on their server, not on the phone. The phone sends the photo and gets structured JSON back.

## The scan result, in detail (the most reusable idea)

Bundled sample responses (`res/raw/scan_preview_cache_1..8.json`, used as placeholders while the first scan runs) show the response shape: `name`, `calories`, `protein`, `carbs`, `fats`, `fiber`, `sugar`, `sodium`, `servings`, `healthScore`, `healthRating` (rating, factors, tip1 to tip3), and `ingredients[]`. Each ingredient has an amount, mass, its own macros and a list of alternative serving types, so the user can change "1 cup" to "1 bowl" and the numbers recompute. The request notes the image is JPEG at quality 0.8. This is the pattern that makes the result editable per ingredient instead of one opaque number.

## UI design and patterns (inferred)

- **Navigation:** single activity, Compose Navigation, a bottom bar with the main areas (home, progress, settings, groups). Onboarding is a long question flow (about 20 screens), then a paywall.
- **Onboarding as data collection:** one question per screen with large option cards: goal (lose, maintain, gain), gender, birthday, height and weight (pickers), desired weight, speed per week, activity level and workouts per week, diet type (keto, vegan, Mediterranean and others, each with its own icon), allergies (an icon per allergen), meal timing, reminder time, "tried other apps?", and "where did you hear about us". It ends with "Finalizing results" and a plan screen ("At your pace, you'll reach your goal by %s").
- **Home:** a calories-left ring, three macro rings (protein, carbs, fat), a date strip, and the day's meals as cards with a photo. Swipe for micronutrients and the health score ("Swipe to view micronutrients and health score").
- **Capture:** the camera is the primary action. A bottom sheet offers scan, barcode, label, describe, voice and manual. While analysing, text steps change ("Analyzing food", "Separating ingredients", "Breaking down macros"), with a placeholder result from the cached sample.
- **Result screen:** the photo, the big calorie number, macro chips, a health score with factor bars and quality labels, an ingredients list with editable amounts, a "Fix Results" action, and a share action.
- **Delight:** Lottie animations (clap, finger heart, weight, mascot animals panther, rabbit, sloth), a "woosh" sound, badges and celebrations, a playful tone in copy ("Congratulations, you remembered water exists."). Dark and light variants exist for each animation. Fonts: a geometric sans (`relative` book, medium and bold) and Roboto Medium for numbers.
- **Habit loop:** streaks, badges, widgets, time-based reminders, and rollover calories reduce the cost of a missed day.
- **Monetisation pattern:** the paywall (Superwall) is remote-configured and rule-driven, and sits right after onboarding.

## What to adapt for Health to AI

Already in the app: meal photo with compression, AI day summary, reminders, medicines, walking charts, a flat Notion-style theme.

Worth adopting, in order of value for the money and effort:

1. **Editable ingredient breakdown.** Ask Gemini for ingredients with serving options and show a result screen where the amount is editable and the totals recompute. Our current meal card is four flat numbers.
2. **Per-meal health score with factors and three tips.** One extra prompt field set (sugar, fibre, sodium, processed). It fits the existing AI summary and the body tags.
3. **Staged "analysing" text and a placeholder.** Cheap, and makes a 3 to 8 second wait feel short.
4. **Barcode scan.** Use the ML Kit barcode plugin and a public food database (Open Food Facts) so it costs nothing per scan.
5. **"Fix this result" in one line.** Send the original photo again with the user's correction.
6. **Water, streak and badge loop.** A small streak counter and one widget (steps and calories left) give the daily-return habit; keep celebrations optional.
7. **Home rings.** Calories-left and macro rings on Home, in the flat style.
8. **Onboarding goal questions.** Only goal, height and weight, activity level and diet type, so targets are personal from day one.

Not worth copying now: groups and social, referrals and payouts, family sharing, Stripe web billing. They need a server, moderation and money handling, which does not fit a free, on-device app.

Privacy note for our version: Cal AI sends every photo to its own server and uses several ad and attribution SDKs. Health to AI sends photos only to the user's own Gemini key, after a consent card, and has no tracking SDKs. Keep that as a selling point.

## Open questions (need a decompiler or a running app)

- Exact screen layouts, colours, spacing and motion curves.
- The health-score formula and weights, and how calorie goals are calculated.
- How the streaming scan renders partial results.
- Which paywall and pricing is shown.

To answer these, run the app on a phone and send screenshots, or decode layouts with apktool (not installed). The scoring formulas are on the server and cannot be read from the app.
