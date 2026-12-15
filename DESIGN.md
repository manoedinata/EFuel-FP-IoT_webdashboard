# EFuel dashboard design

The dashboard follows the look of an IoT monitoring shot on Dribbble
(<https://dribbble.com/shots/27659419-IoT-Monitoring-Dashboard>, by Hatypo Studio),
mapped onto real EFuel data. This file is the guideline for every page: read it before
you add a page or restyle one.

The interface text is Indonesian. Code, comments and this file are English.

## Principles

1. **Soft industrial.** Warm off-white ground, white rounded panels with a soft wide
   shadow, one orange accent. The machine is the hero: on the Dashboard and the Pompa
   page the drawn rig takes most of the width.
2. **Orange is the only accent.** It marks primary actions, live values, the gauge, the
   rig and focus rings. Headings and backgrounds stay neutral.
3. **Numbers are big and light.** A value is large at weight 300. Size makes it the
   headline, so it needs no extra weight.
4. **Real data only.** Every number, bar and gauge shows something the board or the
   recorder knows. A progress bar appears only where there is a real target, for example
   the phase seconds. Never add "+2.1% from last week" decoration.
5. **Status colour never stands alone.** Every dot or tint sits beside a label.

## Tokens

All tokens live in `src/styles/scss/abstracts/_variables.scss`. Use the CSS custom
properties in components, not raw hex values.

### Surfaces and ink

| Token | Light | Dark | Use |
|---|---|---|---|
| `--surface-app` | `#f3f1ee` | Zinc 950 | Page ground |
| `--surface-panel` | `#fcfbfa` | Zinc 900 | Cards, callouts, active tab |
| `--surface-sunken` | Zinc 100 | Zinc 950 | Icon tiles, chart plots, log box, segmented track inside a card |
| `--ink-primary` / `--ink-secondary` / `--ink-muted` | Zinc 900 / 600 / 500 | Zinc 100 / 400 / 500 | Text |

In the light theme a peach glow rises from the bottom of the page
(`layout/_main.scss`).

### Accent

| Token | Value | Use |
|---|---|---|
| `$primary` / `--bs-primary` | `#c2410c` (Orange 700) | Buttons and links: text on it needs 4.5:1, and Orange 600 holds only 3.6 |
| `--accent-vivid` | `#f97316` light, `#fb923c` dark | Marks, not text: gauge ticks, rig body, meter fill, hover of `.card-go` |

### Sensor series

Always in this order, the same everywhere (Dashboard chart, Data sensor page, recording
charts). These are the dataviz skill's validated categorical slots 1 to 5:

| Sensor | Token | Light | Dark |
|---|---|---|---|
| MQ2 | `--series-1` | `#257de0` | `#338ced` |
| MQ3 | `--series-2` | `#f47230` | `#e76624` |
| MQ5 | `--series-3` | `#00b894` | `#00a888` |
| MQ6 | `--series-4` | `#f2a600` | `#d28e05` |
| MQ135 | `--series-5` | `#ee7fac` | `#e24d8b` |

Status colours (success, warning, danger, info) are Bootstrap's and mean a state, never a
series.

### Shape, depth, type

- Radius: cards 16px (`--border-radius-xl`), callouts 12px, inputs and notices 10px.
  Buttons, badges, tabs and segmented controls are pills.
- Depth: cards have `--card-shadow` and a 1px white border. The dark theme drops the
  shadow and uses a 1px `--bs-border-color` border. Shadows bigger than that
  (`--box-shadow-lg`) are only for things that float: callouts, tooltips, dropdowns.
- Type: Inter. Body 14px. Card titles 15px weight 500. Page title 36px weight 300.
  Metrics 32px weight 300, with a small muted unit. Numbers use tabular figures.

## Layout

- **Header** (`layout/_header.scss`): brand on the left, page tabs in the middle,
  connection and actions on the right. It is sticky. Below `lg` the tabs move to a
  second row and scroll sideways.
- **Tabs** (`components/_navigation.scss`): plain text. The active page is a white pill
  that lifts off the ground. The tab list is the router's route table: a new page only
  needs a route with `meta.title` and `meta.description`.
- **Page title** (`components/PageTitle.vue`): a breadcrumb with a folder icon, a big
  light title and the description. `App.vue` shows it above every page, except when
  the route sets `meta.ownTitle`. Then the page places it itself, as the Dashboard
  does beside its run panel.
- **Grids**: a 1rem gap everywhere. `row g-3` for Bootstrap rows.
  - `.page-split`: a wide area on the left (2fr) and a side panel (1fr) from `lg` up.
    Used by Pompa.
  - The Dashboard uses named areas: `hero hero hero side` over
    `metrics metrics chart events`.
  - `.one-screen`: the page fills the window on a desktop, as on Data sensor.

## Components

The shared parts are in `src/styles/scss/components/_panels.scss`. Pages compose them;
they do not restyle them.

| Class | What it is |
|---|---|
| `.card` + `.card-body.p-3` | A panel |
| `.card-head` with `h2` and `.card-go` | A panel title, and on the right a 28px square that opens the full page (`bi-arrow-up-right` or `bi-arrows-angle-expand`) or runs a small action (`bi-arrow-clockwise`) |
| `.card-header` | Bootstrap's header, restyled to match `.card-head`: no rule under it, weight 500 |
| `.metric` + `<small>` unit | The big light number |
| `.metric-foot` | Muted line under a metric: context on the left, target on the right |
| `.meter` > `span` | Hatched track with an orange gradient fill. Only with a real target |
| `.segmented` | A pill track; the chosen pill is dark. Use `<li>` with `.active` / `.done` for a read-only indicator (run phases), and `<button aria-pressed>` for a choice (pump on/off, WiFi range) |
| `.facts` > `li` + `.fact-icon` | Label rows with an icon tile on the left and the value on the right |
| `.status-dot` + `bg-*` | A status colour beside its label |
| `.notices` > `.notice.tone-*` | Tinted rows with a square dot: `danger`, `warning`, `success`, `info`, `accent` (the run going on) |
| `.alert` | Bootstrap alerts, with the notice radius and size |
| `.btn` | Pills. One `btn-primary` per panel at most |

### Rig drawing

`components/RigDiagram.vue` draws the rig: inlet, pump, sensor chamber, five sensors and
outlet. The SVG is 800 × 460 and its box keeps that ratio, so a callout placed at
`x / 8 %`, `y / 4.6 %` sits on the end of its leader line. When you move a part, move
its callout with the same numbers. Leader lines bend at two heights so that none cross.
Callouts hide when the drawing is narrower than 640px; the chart below still gives the
values.

### Charts

Follow the dataviz skill:

- One y-axis from 0 for the five sensors, since all are volts.
- A legend with swatches above the plot.
- A crosshair and a tooltip on hover.
- 2px lines on a `--surface-sunken` plot.
- An empty state that says what to do, for example "Hubungkan board…".

Never use a dual axis or a colour outside the series order.

### Gauge

`components/RunGauge.vue` is a 200° ring of 30 ticks. The lit ticks are the recorder's
`progressOf(run, now)`; the unlit ones are the accent at 16% opacity. With no run it
shows "—" and "Tidak merekam".

## Motion

Only to show something real, or to show where you went:

- The pump's impeller turns and the pipe flow runs while the pump is on.
- On a page change (the `page` transition in `layout/_main.scss`):
  - The old page shrinks and blurs away in 180ms.
  - The new page is revealed top to bottom behind an orange scan line, over a faint
    grid that fades.
  - Its cards arrive one after another, each with a short orange glow.
  - The whole change takes under a second.

All of it stops under `prefers-reduced-motion`. No hover lifts on cards or buttons.

## Accessibility

- Text stays in the ink tokens, never in a series or accent colour.
- Icon-only buttons and `.card-go` links carry an `aria-label`.
- A segmented choice uses `aria-pressed`. A phase indicator uses `aria-current="step"`.
- Charts and the gauge have `role="img"` with an `aria-label` that states the value.
- Focus shows a 2px `--bs-primary` outline.

## Icons

Icons come from a Bootstrap Icons subset
(`components/_bootstrap-icons-subset.scss`). A class outside the subset renders as
nothing. To add one, copy its line from
`node_modules/bootstrap-icons/font/bootstrap-icons.scss` into the subset.
