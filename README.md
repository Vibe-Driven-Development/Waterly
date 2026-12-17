# Waterly

An Electron, Vite and TypeScript desktop app that compares estimated Codex inference water consumption with five rotatable Three.js models.

## Run locally

Use Bun for dependencies and Node.js 22.15+ for the build tools. The packaged app includes its own runtime.

```sh
bun install --frozen-lockfile
bun run dev
```

- `bun run start` builds the app and launches Electron.
- `bun run artwork` renders the Three.js models to `Waterly-models.png` and generates the desktop icons from the live duck mesh.
- `bun run package:mac` builds an ad hoc signed app for the current Mac architecture under `release/`. It also creates a versioned ZIP and SHA-256 checksum. This local build is not notarized for distribution.

## Data and assumptions

The main process scans `sessions/` and `archived_sessions/` under `CODEX_HOME`, defaulting to `~/.codex`. It reads JSONL and Zstandard-compressed JSONL, skips files last changed before the earliest period, and caches counts and event identifiers in memory. No credentials or network connection are needed to read usage. Only a click on a source link opens an external website.

Counts approximate one query per top-level user turn. Waterly deduplicates task start IDs, ignores subagent and review sessions, and falls back to user message events in older logs without task starts. Canceled tasks may be included and missing logs or activity on other devices will be absent. Token totals sum recorded increments in main sessions, including cached input. Periods use the local calendar. Weeks start on Monday, months on the first, and **This year** on January 1. Choose **Range** to type two dates or select them on the calendars. Both dates count. You can also choose the last 7, 30 or 365 days, or the previous calendar year. Apply updates the chart, estimate, comparisons and lagoon together. Older logs load on demand.

The yearly chart groups prompts by month. Custom ranges use hours for a single day, then days, weeks, months or years as the selection grows. Hover over a bar for its dates, prompts and estimated liters. It refreshes every five minutes while visible or on demand.

[OpenAI's study of July 2026 inference, Table 1](https://cdn.openai.com/pdf/inference-energy-and-water-use.pdf#page=11) gives pooled ChatGPT and Codex means. Waterly multiplies prompt counts by 0.00097 L onsite plus 0.011 L for U.S. electricity generation by default. Under **How it works**, choose 0.0057 L for electricity excluding hydropower, or exclude electricity entirely. This is a population-based approximation. It cannot account for a particular request's actual token workload, hardware, grid, cooling or location. Training and hardware production are excluded.

## Exploring the water

Choose a time period and a comparison. The 3D view shows full vessels followed by a partially filled vessel when there is a remainder. The waterline takes the vessel's changing cross section into account. The initial view fits every vessel in one grid. Use the mouse wheel over the models to zoom. All controls stay visible while the models expand across the window. Drag to rotate, right-drag or Shift-drag to pan, and double-click to restore the original camera. Use View → Enter Full Screen for a larger workspace. A single empty vessel represents zero use.

A cup holds 0.25 L, a bottle 0.5 L, a jug 2 L, and a bathtub 150 L by convention here. The pool is 50 × 25 × 2 m. Very small fills can be invisible at screen scale. The camera fits a full rotation once and keeps the same scale throughout. Drag horizontally to spin or vertically to tilt.

## The lagoon

The duck orb at the bottom left opens the Start menu. Hover over any of the five taskbar icons to see the current estimate in that container. Use the arrows under the models to cycle through them. Click Pip on the water for a remark about the lagoon.

Click the clock to open the calendar. Hover over the narrow strip at the far right to peek at the lagoon or click to keep the readings hidden. Press Escape to restore them. The moon and sun in the tray switch between day and night. Waterly initially follows the system theme and remembers a manual choice. Manual refresh floods the window, releases bubbles and reveals the new totals. Automatic updates stay quiet. System reduced motion pauses the ambient animation and shortens refresh to a dissolve.

Pip is a live Three.js mallard duckling. The same mesh appears in the bathtub and supplies the app icon. Clownfish, powder-blue surgeonfish and copperband butterflyfish travel in small groups beneath two Pacific white-sided dolphins. They slow down as the lagoon darkens.

The lagoon stays clear through 5 L per calendar month and reaches full storm strength at 50 L per month. **This week**, **This month** and **This year** prorate both thresholds through today, counting today as a full day. Each day contributes an equal share of its own month. A custom range covering the same dates gives the same weather. For example, April 1–15 counts as half a month, so the lagoon starts clouding over above 2.5 L and reaches full storm strength at 25 L. The weather illustrates estimated use and does not measure pollution.

### Debug menu

Press **Shift + Command + D** on macOS or **Shift + Ctrl + D** elsewhere. You can also click the duck in the taskbar and select **Debug menu**. Drag the window by its title bar. Set an exact number of liters, try the 5½-cup preset or compare the Clear, Hazy and Storm presets for the selected period, switch the lighting, adjust murkiness independently or replay the refresh effect. Closing the menu keeps overrides active for the current session. Click **Preview** to reopen it and **Restore live data** to clear overrides. The graph, prompts, token counts and calculation in Help continue to show real usage. No debug controls modify Codex files.

The interface takes inspiration from Windows Vista and 7, [Helvetica Aqua Aero](https://frutiger-aero.org/helvetica-aqua-aero) and [Frutiger Aero](https://cari.institute/aesthetics/frutiger-aero). The app bundles the generated day and night scenery, a modeled mallard duckling and procedural Three.js models.
