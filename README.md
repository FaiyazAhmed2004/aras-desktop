# ARAS Desktop

A Windows desktop application for visualizing and monitoring an existing
ARAS aquaponics system, with an accessible educational interface for
PPKI students.

The application is being developed **simulation-first**. Actual sensor
integration will be added only after the existing ARAS hardware and its
available data interface have been investigated.

For the complete requirements, architecture, physical layout,
development phases and acceptance criteria, see
[`PROJECT_SPEC.md`](./PROJECT_SPEC.md).

## Current development status

**Updated 8 December 2026:** Condition-driven animation tests (fish
low-oxygen surface gasping and filter-cleaning dirty-water warning) and
transparent multi-stage water piping are implemented and verified. See
`PROJECT_SPEC.md`, section “Implementation handoff”, for the current
files, completed features, layout coordinates, checks, known limitations,
and remaining work. Future models should read that section before making
changes. Live sensor/simulation services are not yet implemented.

Final layout correction: tank, rack, and filter-array centres are aligned
at world Z = -0.7. Earlier “left/front” descriptions below describe the
sketch perspective, not a remaining offset between the model centres.

The current app opens a first-pass interactive 3D fish tank built with
Three.js. It includes transparent tank walls, a separate water surface,
a removable protective grid, sand, plants, stones, and three animated
stylized red tilapia. Drag to orbit, scroll to zoom, and use the bottom
controls to hide the grid, pause motion, or reset the camera.

The reusable procedural models live in `aras-desktop/src/three/tank.ts`;
the renderer and animation lifecycle live in
`aras-desktop/src/components/TankScene.vue`. These are code-generated
meshes, not Blender or GLB assets. The earlier SVG components remain in
the project for reference. Rendering pauses when the document is hidden
and GPU resources are released when the view is unmounted. This is a
visual prototype, not live sensor data or a final anatomical fish model.

The model in `aras-desktop/src/three/azollaBeds.ts` contains three stacked
shallow trays with separate water surfaces and instanced floating Azolla
mats. **View beds** focuses the rack; **Reset view** restores the combined
tank and bed view. The air pump occupies the clearance beneath the rack.
Dimensions remain illustrative pending hardware measurements.

Confirmed assembly order: beds, filters, air pump, then piping. Physical
placement is tank → beds → filters, with the air pump underneath the beds.
Water circulation is separately tank → filters → beds → tank. Air hoses
run from the air pump to both tank and beds. Water piping connects the
tank, sequential filters, and three parallel bed branches using clear
acrylic tubes with flowing inner water cores (no external cone markers)
that visualize water quality across treatment stages: murky brown water
with suspended waste clumps and dissolved nitrogen (green diamond) and
phosphorus (violet sphere) ions leaving the tank, progressive solid
removal across the five sequential filters (Pre-Filter, 1st Biomass Filter,
2nd Biomass Filter, pH Filter, Return Filter), clear ion-rich water feeding
the Azolla beds, and smooth uniform translucent blue water with glossy
hollow bubbles (no current lines) returning to the tank. Air piping has its own
independent pump and four solid amber hoses, separate from the water pipes.

`aras-desktop/src/three/waterPipes.ts` adds overhead feed outlets and six
visible falling streams: three into the beds and three returning to the
tank. The rack is taller, with the lowest tray above the tank water level;
all bed return routes descend to outlets above the tank. Internal water
streaks, suspended particles, and landing ripples follow the existing
Pause control. The supply route from
the tank through filtration to the elevated beds is schematic: upstream
pressure/lift is not yet specified or simulated. This is not a pump-free
closed-loop hydraulic design, and the air pump is not used to lift water.

The wastewater route runs near the floor from a low tank outlet and rises
at the filter inlet. `aras-desktop/src/three/airSystem.ts` places the air
pump beneath the rack and connects one hose to the tank air stone and one
to each bed air stone. Bubbles originate at these diffusers; Pause also
pauses aeration animation. The pump indicator is illustrative, not a live
hardware status reading.

Five exterior-only cylindrical filter housings (Pre-Filter, 1st Biomass
Filter, 2nd Biomass Filter, pH Filter, and Return Filter) live in
`aras-desktop/src/three/filters.ts`, on a shared raised platform. **View
filters** inspects them. The tank, beds, and filter row have aligned
centres. The beds' short ends face forward and their length extends away.
The camera follows the bottom blue sketch with an elevated oblique view;
the filter row runs parallel along the far side of the beds.
Filter internals are deliberately omitted for this assembly pass.

**Starting milestone:** Desktop foundation and modular ARAS visual
reconstruction.

The first milestone is not expected to connect to real sensors. It
should produce a working Windows desktop application that displays a
modular ARAS illustration and can hide to the system tray.

## Preferred technology stack

-   Tauri 2 --- Windows desktop shell and native functionality
-   Rust --- native desktop functionality
-   Vue 3 --- frontend components
-   TypeScript --- application and animation logic
-   Vite --- frontend development and build tooling
-   Three.js --- active modular 3D models and animations; SVG is legacy reference

Use the current official Tauri documentation when setting up the
project. Exact scaffold prompts and configuration options can change
between releases.

## Prerequisites

On Windows, install:

1.  **Node.js LTS** and npm.
2.  **Rust** using the official Rust installation instructions.
3.  **Microsoft C++ Build Tools** with the C++ build tools workload
    required by Tauri.
4.  **WebView2 Runtime** if it is not already available.
5.  **Visual Studio Code** and Git.

See the official Tauri v2 Windows prerequisites:
https://v2.tauri.app/start/prerequisites/

## Project scaffold

This workspace contains the Tauri 2 + Vue 3 + TypeScript application in
`aras-desktop/`.

## Install dependencies

From the application directory:

``` bash
cd aras-desktop
npm install
```

## Run in development mode

From `aras-desktop/`:

``` bash
npm run tauri dev
```

This launches the desktop app with the Vue frontend and Tauri shell.

The scene fills the window and scales without stretching or cropping the
system. Simulation status appears in the window title. Clicking **X** hides
the window to the system tray. Left-click the tray icon to restore it, or
right-click for **Open ARAS Desktop** and **Exit ARAS Desktop**. Use Exit to
quit completely. Native tray changes require restarting the desktop app;
an already installed copy needs a new build.

## Build the Windows application

From `aras-desktop/`:

``` bash
npm run tauri build
```

The production build creates installers under `src-tauri/target/release/bundle/`
and the executable under `src-tauri/target/release/`.

## Windows build notes

On a Windows machine, the Tauri desktop build requires the Visual Studio
C++ Build Tools and the Rust toolchain. In a Developer Command Prompt:

``` bat
cd d:\Internship\ARAS-Desktop\aras-desktop
set PATH=%USERPROFILE%\.cargo\bin;%PATH%
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\Common7\Tools\VsDevCmd.bat" -arch=amd64 -host_arch=amd64
npm run tauri build
```

## Useful development commands

``` bash
cd aras-desktop
npm install
npm run dev
npm run tauri dev
npm run tauri build
```

## Continuing after the modelling handoff

Read the implementation handoff in `PROJECT_SPEC.md` first. The initial
model assembly and idle animations are implemented; no further modelling
is currently requested. Confirm the next requested feature before starting
the remaining roadmap (simulated readings, condition-driven behaviour,
monitoring, notifications, and educational workflows).

Validation commands, from `aras-desktop/` with Node 24:

``` bash
npm run build
node --experimental-strip-types --test tests/waterPipes.test.mjs tests/fishBehaviour.test.mjs tests/delayedCondition.test.mjs tests/notificationService.test.mjs tests/componentTutorial.test.mjs tests/speechService.test.mjs tests/aiService.test.mjs
```

Condition-driven animation, notification, tutorial & AI assistant passes:
- `aras-desktop/src/services/aiService.ts`,
  `aras-desktop/src/components/AssistantPanel.vue`, and
  `aras-desktop/cloudflare-worker/` provide the **Ask ARAS** dual-mode AI
  assistant (top-right launcher): supports **Auto** (prefers Cloud AI over
  Wi-Fi for 0% local CPU/RAM load on 6th/7th-gen i3 PCs & tablets, fails
  over to lightweight Local AI via Ollama such as `qwen2.5:1.5b` /
  `llama3.2:1b` on capable PCs, and always falls back to a context-aware
  built-in **Offline ARAS Guide**). Online Cloud mode includes one-click
  free-tier presets (**ARAS School Proxy via Cloudflare Worker**, **Groq
  Free Tier**, **Google Gemini Flash-Lite/Flash**, **OpenRouter `:free`**,
  and **Custom OpenAI-Compatible**), optional primary-to-backup automatic
  failover on HTTP `429`, in-memory response caching for identical
  questions in the same scene state, speech-ready plain-text formatting for
  Emma, a **Test Cloud AI** probe button, and build-time zero-config school
  deployment via `VITE_ARAS_AI_PROXY_URL` (see
  `aras-desktop/cloudflare-worker/README.md`).
  Planned AI roadmap: Online Cloud Mode → Offline Mode polish → Emma neural
  assistant voice → interactive Speech Bot.
- `aras-desktop/src/services/speechService.ts` plays pre-generated
  expressive neural voice clips (`en-US-EmmaNeural`, 3 lively variations
  per step stored in `aras-desktop/public/audio/tutorials/`, generated via
  `uv run --with edge-tts scripts/generate_tutorial_audio.py`) with
  non-repeating variation rotation and zero runtime AI CPU/RAM overhead
  for low-end PCs and tablets, falling back automatically to Web Speech
  (`window.speechSynthesis`) if a clip is unavailable. Synchronized with
  `componentTutorial.ts` so slides wait for narration completion, with a
  toolbar **Voice: On / Off** toggle, live **Speaking** cue, and instant
  cancellation on step skip, stop, exit, or hiding to the system tray.
- `aras-desktop/src/services/componentTutorial.ts` provides a reusable
  component tutorial engine for the **Circular Fish Tank**, **Azolla
  Growing Beds**, **Aeration Air Pump**, and **Five-Stage Filter Array**:
  double-click any of these components in the 3D view to smoothly pull it
  out in isolation, switching the bottom toolbar to **Play description**
  and **Back** (or `Esc`). The tank walkthrough demonstrates the protective
  grid, healthy tilapia, low-oxygen surface gasping, and dirty-filter murky
  water; the Azolla walkthrough explains what Azolla is, animates Nitrogen
  (green) and Phosphorus (violet) ion absorption into the floating fronds,
  highlights system benefits, and previews dirty upstream filter water; the
  3-step air pump walkthrough animates front intake airflow, four rear
  outlet air streams, and pulls back on Step 3 to show stopped air-stone
  bubbles and gasping fish across the dependent tank and beds; the filter
  array walkthrough spotlights all five stages left-to-right (Pre-Filter →
  1st Biomass → 2nd Biomass → pH Filter → Return Filter) and pulls back to
  show murky water circulating across the pipes, beds, and tank when
  cleaning is due—all without triggering real OS alert notifications.
- `aras-desktop/src/services/notificationService.ts` observes normalized
  system conditions (`oxygenLevel`, `filterCondition`, `source`) rather than
  UI test buttons, deduplicates unresolved alerts, tracks truthful delivery
  outcomes, and dispatches native Windows notifications through Tauri's
  `send_system_notification` command (`tauri-plugin-notification`). Restart
  `npm run tauri dev` after Rust plugin changes so the native plugin loads.
- `aras-desktop/src/services/delayedCondition.ts` provides a 5-second
  wall-clock countdown (`DEFAULT_TEST_TRIGGER_DELAY_MS = 5000`) for both
  toolbar test switches so you can hide the window to the system tray or
  switch apps before the condition triggers (click again while pending to
  cancel; turning off an active test is immediate).
- `aras-desktop/src/three/fishBehaviour.ts` and `tank.ts` render polished
  sculpted Red Tilapia (tapered body, iridescent scale-shimmer gradient
  texture, bevelled translucent fins, curved gill covers, and golden-iris
  catchlight eyes) with dynamic autonomous 3D wandering (tank-crossing
  curves, burst-and-glide speed, depth changes, turn banking, and fish/wall
  avoidance) plus smooth transitions into low-dissolved-oxygen surface
  gasping (rising beneath the surface, pitching nose-up, slowing drift,
  rhythmic mouth gulping, pectoral fin sculling, and 3D torus surface
  ripples). Use the toolbar **Low oxygen (test)** switch to preview the
  animation and simulated warning.
- `aras-desktop/src/three/waterPipes.ts` (with murkiness hooks in `tank.ts`,
  `azollaBeds.ts`, and `filters.ts`) supports a **Filter cleaning (test)**
  switch and simulated warning that smoothly turns all tank, bed, pipe,
  stream, and ripple waters murky brown, lets waste solids pass downstream,
  and highlights the filter collars until monitoring/sensor state is connected.

The committed tests cover negative startup timing, water-flow and
multi-stage water-quality transitions, dirty-filter murky-water transitions,
and low-oxygen fish surface-gasping transitions. Earlier air-model checks
were one-off construction checks, not a committed automated test suite.
Builds currently warn about a JavaScript chunk exceeding 500 kB; this does
not fail the build. No new Windows installer was built for these changes.

## Original implementation priorities (roadmap)

1.  Confirm the Tauri/Vue application builds and launches.
2.  Implement the main window and system-tray behaviour.
3.  Maintain the physical ARAS layout as modular Three.js models.
4.  Verify the water circulation path: **Fish Tank → Filter Array →
    Azolla Beds → Fish Tank.**
5.  Verify the separate air paths from the air pump to the fish tank and
    Azolla beds.
6.  Add continuous idle animations.
7.  Add simulated readings and condition-driven animations.

Do not start real sensor integration until the existing ARAS hardware,
available measurements and communication method are confirmed.

## Important physical-layout rules

-   Start with one circular fish tank.
-   Include three rectangular Azolla beds stacked vertically.
-   Place the sequential cylindrical filter array parallel alongside the
    far side of the Azolla beds, with all assembly centres aligned.
-   Place the air pump underneath the Azolla beds.
-   Water flows from the fish tank to the filters, then to the Azolla
    beds, and returns to the fish tank.
-   Air is supplied independently to the fish tank and Azolla beds.
-   The air pump does not pump water.
-   Keep water pipes and air lines visually distinct.
-   Use a slightly elevated, side-on view based on the hand-drawn
    reference.

## Development rules

-   Do not flatten the ARAS illustration into one image; major elements
    must be independently controllable.
-   Keep monitoring, simulation, animation and notification logic
    separate.
-   Clearly distinguish simulated data from real sensor data.
-   Do not invent sensor availability or operational thresholds.
-   The initial application is for monitoring and education, not
    automatic control of pumps, valves or feeders.
-   Keep the application responsive and avoid unnecessary rendering
    while hidden in the system tray.

## Repository workflow

Before implementing a new phase:

1.  Read `PROJECT_SPEC.md`.
2.  Inspect the current code and dependencies.
3.  Confirm the milestone being implemented.
4.  Make small, reviewable changes.
5.  Run relevant builds and checks.
6.  Document new setup steps or decisions in this README.

## Reference documentation

-   Tauri v2: https://v2.tauri.app/
-   Tauri v2 prerequisites: https://v2.tauri.app/start/prerequisites/
-   Vue: https://vuejs.org/
-   TypeScript: https://www.typescriptlang.org/
-   Vite: https://vite.dev/
