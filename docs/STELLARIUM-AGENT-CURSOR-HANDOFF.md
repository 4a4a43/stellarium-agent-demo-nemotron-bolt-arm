# Stellarium Agent | Presenter and Cursor handoff
**Evidence cut: December 2, 2026.** Use this brief to write a speaking script for a student-facing demonstration and the engineering Q&A that follows. The browser demonstration on Windows x64 is real. The two Windows standalone executables are proposals. The Linux ARM64 tester is a third, separate track. Do not narrate a test report as if it were happening on stage.

## Opening: let the student make the first prediction
Open `/stellarium-agent` with the ordinary sky advancing and the agent sidecar open. Point to the sky before pointing to the text. Say: “Keep an eye on the horizon. I'm going to ask for three changes. Tell me which one finally lets us see below our feet.” Select **Reveal**. Stop before Ask. “I've chosen a question, but nothing in the sky has moved. I can change the question before I send it.” Click **Ask local agent** once.

For each scene below, speak the question, perform the cue, wait for the visible result, then explain the science. The Investigation journal sits below Ask: current phase, authored teaching note, tool/confirmation pairs in Technical steps, measured evidence, and only at the endpoint an explanation and one labeled background Science fact. A phase, accepted tool or prepared route is not a completed journey. Pause leaves evidence available; reduced motion changes presentation, not the scientific test. If native capture or validation fails, stop, name the missing evidence, and use a **labeled recorded example** or move on. Do not invent a measurement to fill a pause.

## Six cue cards in the actual application order
Use the exact editable drafts below. This is the featured application picker, not the older Discovery Engine numbering. Source of order: `public/stellarium-agent-app-shell.js`; first four drafts: `datasets/stellarium-agent/scenarios.mjs` and `datasets/mars/scenario.mjs`; companion drafts: shell registry. Entry 7, Gravitational Playground, is implemented but on hold. Entries 8–10, Exoplanet Transit Lab, Asteroid Deflection Lab and Adaptive Optics Lab, are disabled and not implemented here.

### 1. Reveal the Universe Around Us

> Reveal the universe around us: hide the atmosphere, show the orange galactic grid with the ground still visible, then remove the ground.

**Do / watch:** Watch the brightness change first. Point to the outline of the terrain when the orange lines appear. Only then let the ground disappear. Use the three scene stops or Play scenes to repeat the middle comparison.

**Say why:** The galactic grid labels longitude and latitude relative to our galaxy, not Earth’s equator. The Milky Way band is the combined light seen along the galactic disk. The ground switch exposes the other half of the simulated sky; this is not what an observer could see through Earth.

**What made the result; what it cannot show:** All three sky states are native Stellarium rendering, not an AI-generated sky. Read back atmosphere, galactic and equatorial grids, and landscape independently; check fresh frames and terrain opacity through the fade. Final state: atmosphere and ground off, galactic on, equatorial off. `evaluations/reveal-reorder/`, `evaluations/endpoint-conclusions/live.json`.

**Transition:** “Now keep the same stars in view and change the date instead of the display.”

### 2. The Sky in 190,000 Years

> Take me 190,000 years into the future and show me how the constellations change.

**Do / watch:** Hold Today through the wide Reveal, glide to the named Big Dipper, then let the clock advance automatically. Ask students to follow the tip of the handle relative to the bowl. Pause midway; wait for the actual endpoint before calling it complete. Compare Today and future, then restore.

**Say why:** Stars have different proper motions. Five Dipper stars travel together; the handle tip is not one of them. Changing pair separations changes the pattern even with a fixed field.

**What made the result; what it cannot show:** Native catalog projection, not a photograph, cosmological prediction or integration of mutual gravity. The host samples seven J2000 directions at start, halfway and 190,000 Julian years (365.25 days each); checks the field contains them and that Dubhe–Alkaid changes measurably. Compare Merak–Alkaid too. Read actual JD, FOV, pointing, fresh frame timestamps and delayed return to live time; an animated counter alone proves none of these. Planets are hidden. `core/stellarium-agent/future-sky.mjs`, `evaluations/celestial-review/`.

**Transition:** “For Mars we need more than a date change: we have to solve for an encounter.”

### 3. Next Stop: Mars

> Find how soon we could leave Earth on a modeled flight path to Mars after today. Show the earliest sampled departure with a checked intercept and animate the journey. Explain why we must aim for where Mars will be when we arrive.

**Do / watch:** Let the agent check departure dates chronologically from Ask UTC. Point to the chosen departure and arrival, then follow the flight dashboard until the arrival card appears. Ask where Mars was at launch versus where it is when the spacecraft arrives. Replay the first qualifying sampled departure; speed score ranks routes on that day.

**Say why:** A modeled intercept aims at a moving target. Good Earth–Mars geometry recurs about every 26 months; that is not the trip duration. A bounded search over three years does not establish a global optimum.

**What made the result; what it cannot show:** CPU tools use manifest-pinned JPL Horizons state vectors, solve heliocentric Lambert transfers, rank candidates and independently propagate the chosen Sun-only route. Check endpoint miss, step-halving, arrival velocity and energy/angular-momentum residuals before reporting. A separate owned native Stellarium renderer/profile visualizes the synthetic spacecraft and planets; neither the trajectory nor the search comes from the language model. The ordinary sky is preserved. Intercept, not capture, landing, launch ascent or operational mission design. `core/astronomy/{mars-transfer,lambert}.mjs`, `datasets/mars/manifest.json`, `docs/mars-native-proof.md`.

**Transition:** “Back on Earth, a repeated measurement means keeping the observer still.”

### 4. A Year of Sunrises

> Show me how the sunrise position changes over the next year, starting today.

**Do / watch:** Watch the Sun meet one fixed eastern horizon as the dates advance. Point to bearing, not clock time. Pause and compare dated samples; Return to starting sky and wait for the live clock to advance.

**Say why:** Earth’s tilted axis changes solar declination through the year, so sunrise moves along the horizon. A bearing is an angle clockwise from north; due east is 90°. Earliest sunrise time is a different question.

**What made the result; what it cannot show:** The CPU solver asks native Stellarium for 54 weekly/endpoint topocentric solutions, iteratively solving for a rising Sun-center altitude of −50 arcmin; requires <0.003° residual and a higher altitude one minute later. The dashboard’s daily comparisons interpolate between solutions; they are not 365 independent measurements. Native Sun and atmosphere; terrain hidden. Earth sites within ±60°, host calendar start, UTC event instants. Standard horizon/refraction approximation, not a forecast through local hills or weather. `core/stellarium-agent/sunrise-year.mjs`, `docs/sunrise-year.md`.

**Transition:** “The Sun moved relative to the horizon. Can stars change position relative to each other?”

### 5. Star Cluster Evolution

> Show me how the stars of the Hyades cluster move relative to one another over time.

**Do / watch:** Let the wide view glide into the Hyades. Keep the camera fixed and compare two pairs, one opening while another closes. Only after that comparison open the optional particle experiment.

**Say why:** Native catalog proper motion changes the Hyades pattern. Aldebaran is a foreground comparison, not a cluster member. Gaia’s observed tidal tails are a background fact, not tails measured by this display.

**What made the result; what it cannot show:** Five member directions give ten pair separations per epoch at start, midpoint and finish. Check fixed center/FOV and changing separations on actual native frames; restore the observer/clock. The optional seeded Plummer cluster is a different experiment: a local NVIDIA FP64 OpenCL worker integrates softened self-gravity, returns sampled particle positions and diagnostics. Compare bound/unbound presets at the same seed and count, validate energy and numerical parity. UI presets 256/1024; 10k is a compute test, not the on-screen group size. No simulated particle is a measured Hyades star. `docs/experiment-7-{native,cluster}.md` (historical numbering), `evaluations/star-cluster/`.

**Transition:** “Now keep a background field and change the light path, not the stars.”

### 6. Gravitational Lensing Lab

> How does a massive object bend light?

**Do / watch:** Point to M 31. Drag the lens handle, not the camera; use the unwarped comparison, show both states, then choose Finish M 31 comparison. For the physics close-up switch to the computed field and bring source and lens into alignment.

**Say why:** A point mass redirects light; inverse mapping samples source brightness. An aligned extended source can form a ring; image area can increase without changing surface brightness.

**What made the result; what it cannot show:** Digest-checked bounded `plan_lens` cannot choose code, files or targets. Verify owned M 31 selection/center/FOV around native capture, advancing live frames, GPU WebGL2 dispatch and pixel readback, then delayed restoration. The live flat-plane warp is hypothetical and display-scaled over the native sky (labels included); the raw comparison is native. The separate arcsecond synthetic source map uses fixed illustrative distances, not the degree-scale M 31 capture. Its ring is not observed Andromeda lensing. No absorption, realistic PSF or cosmological fit. Use independent CPU pixel checks, including an unwarped same-backend control; fail closed on unsupported/software GPU. `public/lensing-{lab,live,map}.js`, `core/experiments/lens-{plan,reference}.mjs`, `evaluations/{lensing-live,lensing-acceptance}/`.

**Transition:** “Close on a question: Which pixels came from the planetarium, and which changed because we supplied a lens?”

## Basic-command interlude: a single cumulative conversation
Use the other picker, **Basic Stellarium commands**. Pick, show the editable draft, then Ask each time. Keep one session; a later command deliberately depends on earlier state. Preserve capitalization, punctuation and the two different forms of “let’s.” Do not execute all 18 during a short talk: use 1, 6–8 and 18 as speaker examples, and keep the full rehearsal sequence below.

1. `Show the galactic grid, remove the atmosphere, and get rid of the ground.`
2. `turn on the constellation lines, boundaries, and labels.`
3. `Turn on the constellations and the constellation boundaries.`
4. `Turn on the celestial artwork.`
5. `Turn off the celestial artwork including its boundaries and labels and then turn on the zodiac.`
6. `Ok, turn the zodiac and constellation lines off and let's go to Mars, and zoom in.`
7. `Tell me about Mars.`
8. `Can you tell me why Mars is red?`
9. `Can you zoom in on Phobos?`
10. `Give me facts about Phobos.`
11. `Now, lets go to Saturn, then zoom in.`
12. `Now let's go to the Andromeda galaxy and zoom in.`
13. `Tell me about the Andromeda Galaxy.`
14. `Show me the Horsehead Nebula and zoom in.`
15. `Tell me about the Horsehead Nebula.`
16. `Go to the moon, then zoom in.`
17. `Give me facts about our Moon.`
18. `Reset view.`

Commands 1–6 layer or clear displays before the Mars zoom. Zodiac divisions are not zodiacal light. Commands 7, 8, 10, 13, 15 and 17 retrieve local sourced explanations without moving the camera. Phobos can hit the native zoom floor. Horsehead means B 33, not IC 434 with the same display name. Check serial native readbacks for selected designation and FOV; a rotating central longitude is not a stable identity. Command 18 restores cold-start flags, observer, 70° camera, no selection and computer clock. Today is an experiment control, not a synonym for Reset. `public/basic-commands.js`, `evaluations/basic-commands/{README.md,qualified.json}`.

## Engineering Q&A: who does the work?
Follow one Ask: `public/index.html` → application shell and `public/stellarium-agent.js` → loopback `server.mjs` → bounded investigation toolkit. Ordinary cases submit `POST /api/run`; companion labs also have dedicated transaction paths. `core/agents/controller.mjs` selects allowed tools and enforces turn/tool budgets, argument schemas, cancellation and validation. `core/inference/ollama.mjs` requests one constrained JSON action at a time from fixed `127.0.0.1:11434/api/chat`. The model proposes actions; it does not send arbitrary native commands, calculate an ephemeris or paint the sky. Measured prompt/output token counts belong to the actual calls; playback and sliders need not call the model again. Hermes, Codex and Cursor are development tools, not a runtime AI service. A deterministic diagnostic pass is not inference.

`core/tools/` and `core/astronomy/` carry out measurements and calculations; `core/stellarium-agent/{runtime,adapter,frames,stream,picking,mars-native-runtime}.mjs` own native control and fresh imagery. The ordinary and Mars sessions have separate profiles, clocks, frame paths and leases. `public/investigation-journal.js` filters the run's technical steps and renders teaching copy. The browser GPU handles the lens; the separate cluster worker uses FP64 OpenCL; Stellarium renders its own scene. Never add their timings together as a single GPU speedup. A receipt for a tool call is weaker than an independent readback, and a fresh JPEG alone does not prove the ephemeris updated.

### Model identity, memory and the honest answer about minimum hardware
**Smallest configuration with recorded end-to-end native/model evidence found here:** Windows 11 x64, GeForce RTX 5090 (32 GB dedicated class; 32,607 MiB reported), Core Ultra 9 285K, about 127.27 GiB OS-visible host RAM. This is the only such configuration identified, **not a proved minimum**. No physical 24 GB GPU, 32 GB unified RTX Spark, or DGX Spark full-stack run is established. There is no measured lower floor or measured minimum host RAM. Say this before giving any allocation number.

| Evidence and unit | What it supports | What it does not support |
|---|---|---|
| Read-only installed tag list: `nemotron-bolt:latest`, manifest digest `a7c71809405a8d04083dbad04b585c6d72332ec416612be353557f24949f547a`, 7,908,813,066 bytes (7.91 GB / 7.37 GiB). Parent `nemotron-3.5-bolt:e4b`; local metadata GGUF, `gemma4`, 7.5B, Q4_K_M. | Local store identity and reported artifact size match the recorded evaluation. | Not VRAM, effective active parameters, independent upstream NVIDIA provenance, or permission to ship. The locally returned OpenMDW-1.1 text is not a chain of title for all layers. A mutable alias is insufficient; compare the actual loaded digest on every qualification. |
| Nov 18 `evaluations/model-runs/2026-11-18T22-37-35-708Z/local-smoke-test.json`: 14 passing model cases. Entries report `size` and `size_vram` both **1,241,367,182 bytes (1.16 GiB)** at loaded context 8,192, same digest. `evaluations/sunrise-live-20261120-130903/agent2.json` repeats that residency. | Ollama runner-reported snapshots during those workflows. Model metadata advertises 65,536; the application requested 8,192, 256 max output per turn, temperature 0, thinking off. | Neither process-wide peak nor proof that all 7.91 GB of disk layers were resident on GPU. Equal returned fields do not reconcile disk bytes, driver memory, offload split, KV bytes or hidden allocations. No 65,536-context demonstration here. |
| Phase-0 device audit: free GPU memory ranged from 30,076 to 21,904 MiB (`docs/experiments-5-10-audit.md`). Read-only Dec 2 check: `nvidia-smi` total 32,607, used 4,427, free 27,761 MiB; loopback `/api/ps` returned no loaded models. | Device-wide background snapshots, not sampled at the same instant as the historical loaded-model records. | Not Celestial peak VRAM. Do not subtract cross-run readings or assign the idle GPU allocation to the model. No service was started to obtain these figures. |
| `docs/master-project-design.md` and `docs/Stellarium-Agent-POR-CPU-GPU.docx`: 32 GB **unified** Windows target; provisional combined app/inference working-set budget ≤12 GB. POR estimates roughly 10–13 GB installer with one approved model (~7.9 GB model + ~0.95 GB staged assets plus wrapper/runtime allowance). | Planning constraints and payload arithmetic. | Neither installed footprint nor compressed installer nor live working set measured for a finished package. This is not a requirement for 32 GB **dedicated** VRAM. |

KV cache holds per-layer attention keys and values for retained tokens. Its footprint depends on model architecture, cache precision, context allocation, parallel sequences and backend. Active tokens and reserved context need not match. We have no separate measured KV allocation here: do not infer it from 4-bit **weight** quantization or multiply a reported snapshot by eight. Other consumers include model work buffers, runtime/driver, desktop compositor, browser/decoder, WebGL textures, native render targets, readback buffers, OpenCL worker and host-side copies. On a discrete GPU, track host RAM, dedicated VRAM and spill separately. On unified memory the OS, CPU and iGPU contend for one physical pool; adding overlapping counters double-counts. A 24 GB dedicated device may be worth testing; a 32 GB shared machine is not its equivalent. Neither is qualified by fitting the model file on disk.

### Three deliverables, not one “Spark executable”

| Target | What exists | Release gate |
|---|---|---|
| Windows x86-64 + RTX 5090 | Qualified **browser** paths and buildable Win32 helper EXEs. | Planned standalone Windows x64 `.exe`: one user-facing launcher/window; owned, unmodified Stellarium behind it. Package, sign, offline install, launch, interact, exit, repair/uninstall and retest on a clean machine. No finished installer demonstrated. |
| **RTX Spark: Windows 11 ARM64** | Native ARM64 Windows `.exe` is the requested second Windows target. NVIDIA lists unified memory up to 32 GB or 128 GB depending on SKU [1–3]. | Build native PE ARM64 app, Node/webview or wrapper, inference runtime, Qt/Stellarium + plugins, C#/Win32 desktop and picking helpers, Python/NumPy and driver-facing dependencies. Inventory actual DLL ABI and native OS vs emulated process. Prove GPU inference and FP64/OpenCL/graphics support and renderer identity with dispatch/readback on the target; do not loosen a name check into software acceptance. Rebuild and qualify optional speech or disable it explicitly. Test private-desktop capture, input, epoch freshness and lifecycle on the actual driver. x64 emulation or a shell launching is not a native pass. |
| **DGX Spark: Linux ARM64** | Existing `celestial-test-spark-arm64` source/browser tester, not the Windows RTX Spark EXE. NVIDIA lists GB10 Arm, DGX OS (Ubuntu-based Linux), coherent 128 GB or 64 GB exclusively via participating OEMs [2,4–6]. | Any future standalone executable is AArch64 Linux ELF with Linux libraries, not `.exe`. Replace Win32 desktop/picker with owned drawable display/session and authorized capture/input (qualify actual X11/Wayland setup); port loader to Linux OpenCL ICD and check FP64, local inference placement and local browser GPU. Prove no unauthorized input or stale frames. Hardware specs do not qualify this application. |

**Why not just minimize Stellarium?** `evaluations/background-renderer/README.md`: on the x64 private desktop, ordinary and Mars renderer windows remain normally drawable, invisible on the user's input desktop. The launcher starts owned descendants in a kill-on-close job; no switching the user's desktop or borrowing an open Stellarium. In a controlled six-hour time jump, truly minimized windows returned changed pixels and the requested JD yet still reported the old Sun altitude (−34.372° vs +26.522° in the drawable control). Qualify native state at the requested epoch **as well as** frame timestamps. Keep `CELESTIAL_WINDOWS_PRESENTATION=visible` for explicit diagnostics only. Unknown GPU/capture support means unavailable, not silent software success.

**Official platform references** (hardware and OS, not application test results):
1. [NVIDIA Windows on Arm porting guide: RTX Spark system overview](https://docs.nvidia.com/rtx-spark/rtx-spark-porting-guide/latest/overview.html)
2. [NVIDIA PAIR: supported architectures and platforms](https://build.nvidia.com/rtx-spark/pair). Cited for the Windows/Linux distinction only; PAIR is not part of this fixed-loopback application.
3. [NVIDIA RTX Spark specifications](https://www.nvidia.com/en-us/products/rtx-spark/specifications/)
4. [DGX Spark system overview](https://docs.nvidia.com/dgx/dgx-spark/system-overview.html)
5. [NVIDIA DGX Spark product specifications and OEM footnote](https://www.nvidia.com/en-us/products/workstations/dgx-spark/)
6. [DGX Spark user guide: DGX OS](https://docs.nvidia.com/dgx/dgx-spark/dgx-os.html)

## Operator runbook (rehearsal, not instructions to modify the source)
**Preflight for all paths.** Use one viewer on an authorized, firewalled test machine. Check native OS, process architecture, driver and free ports first. No runtime downloads, cloud fallback, online catalog updates, analytics or model substitutions. Provision approved installers, dependencies, correct model layers/template, native catalogs and hash-pinned scientific data **before** disconnecting. Access to clone a private tester is a provisioning step, not an offline dependency; transfer an approved clone offline if necessary. Do not copy a personal profile. Stop at the shell if assets are unavailable. Neither serving HTML nor listing an installed model proves a full demo.

### Developer: `celestial-browser-polish`, Windows PowerShell
From a disposable, properly staged working copy (not the source-only ZIP), verify the expected working-file checkpoint where applicable. Compare the source/data hashes for the actual revision; do not silently repin a stale baseline. Stage unmodified Stellarium 26.3 Qt6 win64, native data/template, separate writable ordinary/Mars profiles, approved Ollama on `127.0.0.1:11434`, and the required JPL files. Allow only a trusted local native control path. Ports 3200, 8295, 8296 must be free for this isolated setup; otherwise allocate a genuinely isolated copy or stop. Never kill an existing preview to make room.

```powershell
$env:CELESTIAL_ISOLATED_PREVIEW='0'; npm test
python -B scripts/verify_runtime_data.py
# Review the known strict vendor JSON failure; never edit or exempt it for a green log.
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\build-desktop-host.ps1
if ($LASTEXITCODE) { throw 'Renderer helper build failed' }
$env:CELESTIAL_ISOLATED_PREVIEW='1'; $env:PORT='3200'; $env:NEMOTRON_MODEL='nemotron-bolt:latest'
npm run start:nemotron
```
Open `http://127.0.0.1:3200/stellarium-agent`; `/` is the existing Discovery Engine. Default non-isolated developer host uses 3000 and native 8095/8096. Inspect `/api/celestial/status`, serial native readbacks and capture times, then Ask. Confirm `/api/ps` loaded digest during the run and measured tokens. On an authorized scratch copy `npm run evaluate:local` with `LOCAL_MODEL=nemotron-bolt:latest` runs separate integration cases and writes results. For browser fixtures use `node scripts/check-client-handoffs.mjs journal` and `journal-reduced` with the documented local browser dependencies; for real lab checks use `scripts/check-star-cluster.mjs` and `scripts/check-lensing.mjs` on an owned isolated host with local Playwright. Stop with Ctrl+C. Confirm owned descendants and leases release; leave user-owned Ollama, unrelated windows and ports alone.

### Windows x64 tester: shell first, full presentation separately
```powershell
git clone https://github.com/4a4a43/celestial-test-windows-5090.git
cd celestial-test-windows-5090
node -p '[process.version, process.platform, process.arch]'
node scripts/verify-data.mjs
node scripts/smoke.mjs
node --test
$env:CELESTIAL_REQUIRE_OWNED='1'; $env:PORT='3200'; $env:CELESTIAL_ISOLATED_PREVIEW='1'; node server.mjs
```
Use native Node ≥22.12; no `npm install` for the shell. Visit the same loopback route; inspect draft-only selection. Ctrl+C. For full mode, in fresh PowerShell verify the authorized installer **489,006,448 bytes**, SHA-256 `06d0444e02bca3ad9703e08a641270576c1df581088eb3e7549870887e039cd8`; extract offline, do not execute it. Stage complete `.local/stellarium/win64/app/` and matching pristine `.local/stellarium/default_cfg.ini`; compare both daily JPL vectors against `datasets/mars/manifest.json` (not bundled in this tester README). Provide Python/NumPy + NVIDIA FP64 OpenCL for particles; accelerated local Edge for lens; speech is optional. Build the two helpers as above; set isolated ports as above and run `node scripts/start-nemotron.mjs`. Require tag **and** digest, fresh native frames, model-backed Ask and delayed reset. A helper named `.exe` is not the standalone app. Follow the tester's own `README.md` and `RELEASE-NOTES.md` for its revision; not every polish feature is promised in both tester snapshots.

### Linux ARM64 tester: DGX Spark only
```sh
git clone https://github.com/4a4a43/stellarium-agent-spark-arm64.git
cd celestial-test-spark-arm64
uname -m                       # expect aarch64
node -p '[process.version, process.platform, process.arch]'  # linux, arm64
node --test
node scripts/smoke.mjs
node scripts/check-spark.mjs    # prerequisite gate; report missing components
CELESTIAL_ISOLATED_PREVIEW=1 PORT=3200 node server.mjs
```
Use native Node ≥22.12. The capability checker inspects native AArch64 Stellarium and loopback model identity; a missing prerequisite blocks full mode, not shell inspection. Same URL and Ctrl+C. This tester README lists the Mars numeric tables as included; verify the manifest on the checkout in hand. A forwarded browser tab tests the client's WebGL, not the Spark GPU. Do not point Windows-specific runtime code at `/usr/bin/stellarium` and call it ported. After approved ports exist, set `LOCAL_MODEL=nemotron-bolt:latest` for inference, verify `/api/tags` then `/api/ps` during Ask, and separately prove ordinary/Mars capture, input, actual epoch, FP64 compute and local WebGL. Do not claim publication, access, full native qualification or an ARM64 executable from a clone command.

## Evidence ledger: what can go in the talk?

| Classification | Evidence and scope |
|---|---|
| Demonstrated on x64, historical | `evaluations/background-renderer/qualified/`: six real local-model Asks, native frames and reset on private desktop. `evaluations/experiment-handoffs/native/`: final 30/30 directed handoffs in one run without Home; earlier failures/retries retained. `evaluations/reset-sky/native/`: six active demos, outstanding sunrise Ask and next Ask; compare later clock/camera and fresh frames, not only acknowledgments. These were not rerun for this writing task. |
| Demonstrated, narrower revisions | `evaluations/basic-commands/qualified.json`: 18 sequential picks and 18 explicit validated submissions. Initial/serial failures retained, including worker saturation and identity issues. `evaluations/endpoint-conclusions/live.json`: Reveal only, three scenes, four accepted model actions, independent flags and advancing frame times. Not six live demonstrations of the revised journal. |
| Fixture and regression | `docs/endpoint-science-facts.md`: 8 unit tests; 8 normal + 8 reduced-motion browser cases covering six completions, failure and cancelled late response. `evaluations/hygiene-pass/browser.md`: 154/154 client matrix, 8/8 each journal mode. Focus, scrolling, endpoint gating and visual disclosure are UI evidence, not fresh native physics. Standard suite reported for last full run: **349 pass, 8 skipped** (project handoff); `evaluations/basic-commands/suite.log` separately records 348 pass/8 skipped. Earlier `evaluations/endpoint-conclusions/hardware-clean.log`: **355/355**, zero skips at that revision, after a prior timeout. Do not merge these denominators. |
| Data / cleanup | `evaluations/hygiene-pass/data.md`: 1,066 SHA-256 declarations and 1,059 sizes matched; 93/94 strict runtime JSON passed. One vendor `nebulae/default/textures.json` fails strict JSON; verifier exits 1. Private targets deliberately not opened; unpinned files are coverage gaps, not hash failures. All 24 generated teaching samples reproduced; derived Kepler rows matched the staged FITS, not a fresh upstream acquisition. Backend cleanup removed unused imports; retain live tiles, profiles and historical failure evidence, no blanket clean. |
| Inspection bundle | Sibling `celestial-artifacts/celestial-polish-source-da8ee9e268c8.zip`, 432,579 bytes; SHA-256 `da8ee9e268c8ebc5327202366d416bb2902ae5d948a74311fb68e994588a84dd`. 170 entries; all 169 `SHA256SUMS` entries matched when inspected. `SCOPE.txt` describes an exact-path source selection, not full dependency/test closure. No weights, native runtimes, scientific payloads, profiles, credentials, recordings, Git or installer. **Not runnable and not redistribution approval.** |
| Future / not tested | Native Windows ARM64 EXE, DGX Linux native port, standalone clean-install/uninstall on either Windows target, whole-demo peak, qualified lower memory floor, broad scientific accuracy and distribution clearance. |

## Qualification protocol: earn a hardware claim
1. Freeze and hash one build, profile template, validated assets, model manifest/template, inference/runtime versions and settings. Record OS/architecture, dedicated vs unified capacity, usable host RAM, GPU/driver/backend, local display resolution and active background workload. Prove a native binary or label emulation. Compare real physical 32 GB discrete baseline, 24 GB discrete candidate, 32 GB unified Windows target, and the actual DGX OEM configuration separately. Never use an artificially occupied 5090 as proof of a smaller physical GPU.
2. Begin disconnected after authorized provisioning. Start monitoring **before** loading the model. Sample at a declared interval (e.g. 250 ms driver/OS, 1 s Ollama) with monotonic timestamps and phase markers. Record `nvidia-smi --query-gpu=memory.total,memory.used,memory.free --format=csv,noheader,nounits` where supported, `/api/ps` digest/size/size_vram/context, Windows dedicated/shared GPU counters, system available/commit and process private bytes, or Linux available RAM, RSS/PSS, swap and pressure. For shared memory avoid summing overlapping CPU/GPU accounts. Mark unsupported counters N/A; sample maxima are lower bounds on instantaneous peaks. Keep private identifiers out of exported logs.
3. Capture background-only, app + each renderer, model warm-up, first Ask, largest supported prompt/history at 8,192 context, each of six real Asks through endpoint, all 18 commands sequentially, both renderers, cluster compute and raw/warped lens. Record token counts, placement/offload, native JD/coordinates plus frame freshness, CPU validation, GPU dispatch/readback, UI responsiveness, latency and headroom. A larger context or different cache precision, concurrency, CPU offload or quant is a **different profile**; repeat independently. Do not confuse `num_ctx` with observed prompt length.
4. Predeclare headroom and acceptable latency with the device owner. Run at least three independent cold launches and three warm repetitions per workload; include sustained repeated handoffs (all 30 ordered pairs), cancellation during Ask, pause, replay, Reset, delayed restore, exit/relaunch and network-disabled first launch. Keep failures, retries, timeouts, paging, OOM, driver resets and fallback events. Summarize p50/p95 with sample counts, time to first fresh frame, cold ready time, peak and minimum free memory by phase. The design's <60 s cold-ready and <30 s warm default are **targets**, not timed claims for every journey. For formal model selection, use 20 cases per active demo ×3, ≥95% correct task completions, zero accepted validator bypasses.
5. Pass a named profile only if every required native, inference, physics, interaction and lifecycle path works offline on that physical configuration with no silent fallback, unapproved memory pressure or missed predeclared limits. Reconfirm digest and release of owned resources after the soak. Report failures by subsystem, not just “didn’t fit.” Publish a matrix with capacity/type, context, offload, workload, n, sampled peaks/units, latency, headroom and result. **Smallest measured passing configuration** means the smallest physical configuration actually passing that defined protocol; none has completed this full proposed floor study. The smallest documented demonstration host remains the 5090 system above.

## Offline release and rights gates
Keep an SBOM and separate manifest for each target; include versions, licenses, source, transformations, hashes, notices and corresponding-source arrangements. `THIRD_PARTY_NOTICES.md` is an inventory, not clearance. Unmodified Stellarium 26.3 is GPL; review GPL and separately licensed catalogs, sky cultures, textures, Qt/plugins and derived tables. Review JPL Horizons numerical data, Kepler and image/galaxy credits separately; raw data, imagery and generated examples are not interchangeable. Preserve jpeg-js and Kaizen notices; CSS licensing does not grant NVIDIA logo/trademark rights. Optional whisper.cpp and Whisper model have their own notices and pinned offline assets. Review wrapper, model runtime, model weights/templates and all layers independently. No blanket application distribution license is established. No bundling of model, drivers, native payloads or optional media until authorized. Offline means no automatic acquisition, redirects or cloud/telemetry fallback, including during first launch. Test local listeners/firewall scope: choosing different ports is not network isolation.

## Paste into Cursor (with this entire brief attached)
```text
Write a speaking script for a presenter teaching students with Stellarium Agent. This brief is your evidence packet; do not require access to the repos. Return a stage-ready script, not a README. Start with the horizon prediction and the pause between selecting a draft and pressing Ask. For each of the six experiments in the listed display order use the exact question, then separate SAY, DO, WATCH/WAIT, EVIDENCE and IF IT FAILS. End each beat with the scientific distinction a student can see and a transition to the next beat. Use measured run values only when attributed to the recorded example. For lensing require both views and explicit Finish. Keep the exact eighteen-command sequence in an operator appendix. Suggest optional cuts, not invented timings, click counts or speedups.
Close with one question that lets a student distinguish measured native state, catalog extrapolation and hypothetical simulation. Add a short engineering Q&A covering bounded local inference, offline provisioning, why the drawable private desktop matters, exact model digest and limits, disk versus residency versus peak, and why no 24 GB minimum has been proved. Distinguish historical live x64 evidence, fixtures, and proposed work. Keep Windows x64 standalone, RTX Spark Windows 11 native ARM64 EXE, and DGX Spark Linux ARM64 tester separate. Cite the NVIDIA platform sources and relative project evidence. Give the operator a fallback line for missing native frames, wrong model digest, unsupported GPU or failed validator. Never say a package shipped, a license cleared, a smaller device passed, or an astronomical event was observed when the evidence says otherwise. Do not change files, start services or publish anything.
```
