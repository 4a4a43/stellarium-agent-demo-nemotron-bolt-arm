## Current tester source release

Command drafts retain the displayed view until Ask. Mars uses computer UTC at Ask and selects the first eligible sampled day with a checked intercept, ranking routes within that day. Both JPL vector tables are included and integrity checked. Sunrise fixes the horizon before sampling and restores tracking/mount on exit. See `docs/LENSING-SCIENCE-VALIDATION.md` for recorded x64 evidence and `docs/WINDOWS-ARM64.md` for the Windows ARM64 shell-only path. Prior entries below are historical, not this release’s test results.

## December 2, 2026 — private tester update

The basic command picker offers 18 editable Stellarium commands. Selecting one fills the prompt; only Ask submits it. The sidecar replaces the branded app header and keeps the hardware indicator, Reset sky, Fullscreen and Agent in its footer. The Investigation journal shows allowlisted tool steps, teaching notes and evidence. A confirmed playback endpoint adds a summary and a labeled Science fact; reduced motion displays narration immediately. See `docs/endpoint-science-facts.md` for the background sources.

These are separate source handoffs: Windows x64 (RTX 5090) and **Linux ARM64 (DGX Spark)**. The Linux tester is not a native Windows ARM64 RTX Spark EXE. Future Windows ARM64 for RTX Spark is a separate target; no port, installer or third repository is included. Existing offline provisioning and redistribution boundaries still apply.

Verification on Windows x64: 53 passed, 11 skipped, 0 failed. Windows data checks and private-desktop helper compilation passed. HTTP asset bytes and the rendered 18-command picker and six fixture journal endpoints passed. No live native playback, inference, GPU dispatch or ARM64 execution was tested.

---

# Windows private tester candidate · 2026-11-23

Base main: `677401696336d7ad1cad36124a1626076bfcb33f`. Integration source was the current dirty `celestial-browser-polish` tree (base `8e5040ae5b8466cbe693400ef8052b9c57d491a7`, not a claim that this commit contains those changes). Existing distribution exclusions, source/data notices, local-only package and shell smoke were retained. No remote update is part of release preparation.

## Changes and evidence

- Integrated browser experiment release on selection and Reset, host-side busy/drain and stale lens handling, and renderer ownership/window checks. Picker transitions release the old experiment; Reset additionally initializes cold sky. The shell starts with no draft selected. Existing six enabled demos and four disabled entries are retained.
- Included the private-desktop host and session-picker sources. Both helpers build without a pre-existing output directory, including from a path with spaces. Outputs are generated locally, never tracked. Repeat compilation is a buildability test, not a bit-identical binary guarantee with the legacy Framework compiler.
- Launcher checks exact local Ollama manifest rather than trusting a mutable tag; cluster and parked gravity workers accept a tester-selected Python interpreter. No new acquisition script or npm dependency.
- Repeat offline checks: `node scripts/verify-data.mjs`, `node scripts/smoke.mjs`, `node --test`. Only skip Mars data integration when neither vector is installed; partial/corrupt provisioning fails. Installed native sky-culture validation is distinct from the simulated restoration test. For the optional three browser fixtures set `GRAVITY_TEST_BROWSER` to the local Edge executable before `node --test`. The fixtures exercise picker/layout/export behavior, not live sky or model calls.
- Windows x64 shell exercised with Node v26.7.0, Edge 158.0.4370.33, PowerShell and the local Framework64 compiler. Checks include three HTML routes, served assets, real/synthetic observation routes, idle handoff, enabled/disabled rendered picker entries, and desktop/narrow browser fixtures. No fresh model-backed investigation, six-demo native handoff matrix, native Reset, private-desktop frame freshness, Mars playback, speech, or GPU benchmark is claimed.

## Rights and data review before any push

| Scope | Review finding |
|---|---|
| App, tests, helpers, scripts, schemas, fixtures, styling | Project handoff; no blanket redistribution license is inferred. Keep private pending owner review. |
| `vendor/jpeg-js` | Upstream version, file pins, original license, Apache notice and embedded headers retained. |
| `public/vendor/kaizen`, `public/nvidia-logo.svg` | Derived CSS and upstream notice retained. A CSS license is not a trademark or logo grant. Confirm internal brand use. |
| Astronomy and Mars | Prepared Kepler subset (mission/archive attribution), project-generated teaching observations, JPL manifest and withheld numerical samples. Verify prepared bytes/generated pins locally; raw FITS, daily vectors and upstream responses not bundled or reacquired. |
| Celestial, galaxy and experiment datasets | Teaching material, numerical catalog extracts, guide/API references and credited metadata (including JADES). Check underlying catalog/guide terms, individual image credits and permitted use; metadata is not permission to ship archive images, tiles, guides or native catalogs. |
| Speech manifests | Provenance/pins only, not licenses to distribute models or libraries. |

No external provenance or legal clearance is inferred from matching hashes. No native executable, weights, profile, real credential, recording, private history or installer belongs in the candidate. Keep all optional offline assets outside Git. Parent retains the final data and rights gate.
