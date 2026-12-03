# UI redesign plan: a Samsung Health style home

Status: plan only, nothing built. Written 2026-12-03. Reference: the Samsung Health home screenshot you shared.

## 1. What the reference does well

Reading the screenshot, the things that make it feel finished:

1. **One glanceable home.** Big rounded cards in a two-column grid, each one number or one gauge: Daily activity (rings),
   Sleep score (arc, "64 Fair"), Food ("0 / 550 kcal" with quick-add buttons). No long text on the home.
2. **Category pill bar at the top.** Six icon-only pills, the selected one filled. It filters the home instead of
   changing the page.
3. **A tinted glow behind the header** that follows the selected category (amber here). It gives each area its colour
   without painting every card.
4. **Floating bottom nav.** A pill-shaped bar with four items, not a full-width bar, plus a separate round action button
   (scan) on the right.
5. **Dark surfaces with depth.** Near-black cards on a soft gradient, 28 px corners, generous padding, big numerals,
   small muted labels, one accent per card.
6. **Cards that teach** (the blue "Energy score" card) and a carousel of offers. We only need the first idea.

## 2. Where our app differs today

- Six full-width bottom tabs (Today, Heart, Sleep, Activity, Body, More). Too many, and each tab is a long scroll.
- Home (Today) is a list of text-heavy cards. Few gauges, little hierarchy.
- The Body screen is a long page: the 3D model scrolls away when you read the detail.
- Charts are small SVG sparklines only. No scrubbing, no range switch inside a detail view.
- Heart and Sleep are tabs, not detail pages you drill into.
- Strong base to keep: tokens already exist (light and dark, `--r-lg` 28 px), Manrope font, lucide icons, view
  transitions, `<dialog>` sheets, reduced-motion handling, a working 3D body.

## 3. Library research: what to use

| Option | What the search found | Verdict |
|---|---|---|
| **Ionic Framework** | [Capacitor's own docs recommend it](https://capacitorjs.com/docs/getting-started/ui). Web components, so it can run without React. Adaptive iOS and Material styling. | **Maybe, for plumbing only**: page stack, swipe-back, bottom-sheet modals, pull to refresh. Its look is generic iOS/Material, not One UI, so we would restyle every part of it. |
| **Framework7** | Mobile-focused, has a no-framework mode and a router. | Skip. Its own iOS/Material look and routing would replace our app shell. |
| **Konsta UI** | Tailwind kit for React, Vue, Svelte only. | Skip. No vanilla version. |
| **Material Web / M3 Expressive** | The official `@material/web` status in 2026 is unconfirmed. `@m3e/web` is a community build with about 100 stars. | Skip. Risky dependency, and not the One UI look. |
| **Charts**: uPlot (about 45 kB minified), Chart.js (about 45 to 60 kB gzip), ECharts (about 157 to 177 kB gzip) | Sizes come from different measurement methods, so treat them as rough. | **uPlot** for scrubbable trend charts. Rings, arc gauges and sparklines stay hand-drawn SVG, which is what the reference shows. |

**Recommendation: no UI framework.** The look you want is a custom design language (big gauges, pills, glow, floating
nav). A framework would give widgets we then fight. Instead:

- Keep vanilla TypeScript and the existing token system. Extend it into a small in-house component kit.
- Add **uPlot** for the detail-page charts, loaded only when a detail page opens.
- Use the **View Transitions API** (already used) for card-to-detail transitions, and the Web Animations API for gauges.
- Keep **lucide** icons and native `<dialog>` for sheets.
- If the swipe-back and draggable-sheet gestures turn out fiddly, add Ionic for those pieces only (decision point in
  phase 3). Not up front.

## 4. Target design

### Shell
- **Top bar:** title (large, left), actions right (refresh, copy for AI, profile or settings).
- **Category pills** under the bar on Home only: All, Activity, Sleep, Heart, Food, Body. Selecting one filters the
  card grid and changes the header glow colour.
- **Floating bottom nav**, three items: **Home, Fitness, More**. A **round action button** beside it to add
  food (camera or text), replacing the scan button in the reference.
- Heart and Sleep stop being tabs. They become **detail pages** opened from their cards.

### Home (the main work)
Two-column grid with mixed tile sizes:

| Tile | Content |
|---|---|
| Daily activity | Three concentric rings (steps, active energy, active minutes), centre number |
| Sleep score | Arc gauge, score and label ("Fair"), last night's duration |
| Food | kcal against target, protein, two quick-add buttons |
| Heart | Resting heart rate and a 24-hour sparkline |
| Recovery | Small gauge and one line of advice |
| Weight | Latest value and 30-day trend |
| Insight card | One educational card at a time, dismissible (the "Energy score" idea) |

Rules: one number per tile, one accent colour per domain, nothing longer than two lines on the home.

### Home hero: the live 3D body (added after review)

The body sits at the top of Home, under the pills, as a wide card about 300 px tall, so it is the first thing you see.

**First-open intro (about 3 seconds, once per app launch):**
1. The silhouette turns in from the side, as if stepping onto a stage.
2. A scan line sweeps head to toe, and each region lights as the line passes it.
3. Regions settle into their colours. Focus areas start to breathe (the pulse already built).
4. The weight chip and the focus-areas chip slide in over the card.
After that the body idles with a very slow turn. Dragging sideways turns it, and a vertical swipe still scrolls the page
(already how the viewer works).

**Expand for a full preview:** a button in the card corner (and a tap on the body) grows the card into a full-height view.
The same 3D canvas is reused, so nothing reloads. A bottom sheet shows the selected part, its nutrients and the focus
areas (this replaces the long Body tab scroll). The system back button or the collapse button returns to Home.
Implementation: View Transitions API for the grow, one shared WebGL viewer moved between the card and the full view.

**Cost and safeguards:**
- Home must stay light: render at 30 fps in the card, pause when scrolled out of view or the app is in the background
  (the visibility gate already exists), and stop animating after the intro settles unless a pulse is showing.
- Reduced motion: skip the intro, show the final state still, no pulse, no idle turn.
- Load three.js and the 3.5 MB model after the first Home paint, with a flat silhouette placeholder until ready, so launch is
  not slower. If WebGL fails, the card shows the placeholder with the focus chips.
- Battery check on a real phone before keeping the idle turn.
- The Body tab disappears from the nav; the expanded view is the Body experience.

### Detail pages (Sleep, Heart, Activity, Food, Weight)
Large header with the big number, a Day / Week / Month switch, a scrubbable uPlot chart, stat chips, an insight
paragraph, then the history list. Same layout for every domain so it is learned once.

### Body tab
Full-height 3D view as the page, region chips floating over it, and a **draggable bottom sheet** with three heights
(peek, half, full) holding the selected part, its nutrients and the focus areas. The model stays visible while you read.

### Visual system
- **Surfaces:** dark first. OLED-friendly background, three elevation levels, a soft radial glow behind the header
  tinted by the active category. Light theme keeps parity.
- **Shape:** 28 px cards, 20 px inner tiles, fully round pills.
- **Type:** keep Manrope. Scale: display 44, title 24, number 32 to 40 with tabular figures, label 13, caption 12.
- **Colour:** one hue per domain (activity, sleep, heart, food, body), each with a dim and a bright step. Status
  colours for good, fair, low stay separate from domain colours.
- **Motion:** gauges animate on first show, cards press in 0.97, pills slide, page transitions via view transitions.
  All of it off under reduced motion.
- **Touch and access:** 48 px targets, text up to 200% without breaking the grid, contrast 4.5:1, every gauge has a
  text equivalent, haptics on tab and pill changes.

## 5. Phases

Each phase ends with something you can see and a check it must pass.

**Phase 1: Design system (small).** Tokens (surfaces, radii, domain colours, type scale, motion), and the building
blocks: Card, Tile, Pill bar, Ring, Arc gauge, Sparkline, Stat chip, Sheet.
- Done when: a `?design` page shows every block in light and dark, at 320, 375 and 430 px wide.

**Phase 2: Shell and Home (medium).** Floating nav, round add-food button, top bar, category pills with the header
glow, and the Home tile grid on real data.
- Done when: Home shows the tiles above with demo data, pills filter the grid, nav works with one hand, no tile has
  more than two lines of text.

**Phase 3: Detail pages (medium).** Sleep, Heart, Activity, Food, Weight with uPlot and Day/Week/Month.
Card-to-page view transitions and swipe-back. **Decision point:** if swipe-back or sheet dragging is poor by hand,
add Ionic for those gestures only.
- Done when: every Home tile opens its detail page and back works with the system back button and a swipe.

**Phase 4: Home body hero (medium).** Hero card on Home, intro animation, expand to the full view with the draggable
sheet, shared viewer, lazy-loaded three.js (the main bundle is about 683 kB today because it is included up front).
- Done when: the intro plays once, expand and collapse keep the model on screen, Home scrolls smoothly at 30 fps or better
  on a mid-range phone, and the main bundle drops below about 300 kB.

**Phase 5: Food screen (medium).** Timeline of today's meals, macro rings, add food from the round button.
- Done when: a meal can be added in two taps from Home.

**Phase 6: Polish and release (small).** Empty and error states, skeletons, accessibility pass, performance check on
a real phone, APK release.

## 6. Risks

| Risk | Handling |
|---|---|
| Copying One UI too closely | Take the structure (pills, floating nav, gauges, glow), not the artwork. Own icons, own gauge shapes, own colours. |
| Big rewrite of working screens | Build the design system first, move screen by screen, keep the old tabs until each replacement works. |
| Performance on mid-range phones | Test on a real phone in phase 2. Glow is a CSS gradient, not a blur filter. Lazy-load charts and three.js. |
| Gesture quality (swipe back, sheet) | Phase 3 decision point for Ionic. |
| Charts library size | uPlot loaded only on detail pages. Measure after phase 3. |

## 7. Decisions needed

1. **No UI framework, custom kit?** My pick: yes. Alternative: Ionic as the shell.
2. **Navigation:** Home, Fitness, More with Body on Home and Heart and Sleep as detail pages? Or keep more tabs?
3. **Dark first?** My pick: dark default, light kept.
4. **Add food button:** round button beside the nav, opening camera or text.
5. **Scope of the first pass:** phases 1 and 2 only (design system and Home) to judge the look before the rest?

## Sources

- Capacitor, building your UI: https://capacitorjs.com/docs/getting-started/ui
- Konsta UI (React, Vue, Svelte only): https://tailkits.com/components/konsta-ui/
- `@m3e/web`, community Material 3 Expressive web components: https://cdn.jsdelivr.net/npm/@m3e/web@2.5.12/README.md
- Chart library comparison: https://tanstack.com/charts/latest/docs/comparison and https://leeoniya.github.io/uPlot
- Design reference: the Samsung Health home screenshot supplied by you.
