# One Stellarium window for all six experiments

**Acceptance criterion:** Keep one native Stellarium process and its original main window on the right of Hermes Desktop from launch through experiments 1–6 and back to the live sky. Use Hermes chat for transitions. No Preview, second renderer, replacement window, or renderer restart during the sequence. Preserve the experiment results, including the Mars trajectory and the illustrative warped/unwarped M31 comparison.

| Experiment | Current renderer path | Work to qualify |
|---|---|---|
| 1 Reveal, 2 Big Dipper, 4 Sunrises, 5 Hyades | Ordinary native Stellarium scene | Verify each transition drains playback and restores the prior scene without replacing the window. Confirm the endpoint in native Stellarium. |
| 3 Next Stop: Mars | Default: separate renderer. Development: same-window native playback. | A live prototype ran departure, cruise, pause/scrub/resume, visible Mars intercept and live-Earth restoration without replacing or resizing the native window. The opt-in endpoint still needs an end-to-end chat handoff test before becoming the demo default. |
| 6 Gravitational Lensing | Native M31 reference, with the warp and comparison implemented in the WebGL web client | Move the illustrative warp and bypass comparison into the native rendering path. Merely centering M31 is not completion. Keep the distinction between a synthetic warp and observed lensing. |

## Continuity check

From the Windows dev checkout serving the demo, with the owned renderer connected:

```powershell
$baseline = Join-Path (Resolve-Path .local) 'stellarium-demo-continuity.json'
.\scripts\check-native-demo-continuity.ps1 | Set-Content -LiteralPath $baseline -Encoding UTF8
# At each experiment's visible endpoint and after each handoff:
.\scripts\check-native-demo-continuity.ps1 -Baseline $baseline
```

The read-only check requires one Stellarium process with a main window in the session, the launcher's process identity, and the original PID, start time and HWND. Pair it with process/window observation throughout each transition to catch transient windows, plus an actual native frame and experiment-specific readback at each endpoint. Test `1 → 2 → 3 → 4 → 5 → 6 → 1` without restarting anything. Current live checks do not qualify the complete sequence.

In the Windows development sweep, 1, 2, 4 and 5 reached their native endpoints. The Mars route validated without starting its secondary renderer; the native M31 reference validated without running the web comparison. Reveal ran again after the M31 check. Window identity remained stable during 934 sampled checks. These are partial results, not native-only qualification for 3 or 6.

## Development-only same-window Mars

Leave `CELESTIAL_MARS_IN_PLACE` unset in the release launcher. To qualify the opt-in on a dedicated development session, start the backend with `CELESTIAL_MARS_IN_PLACE=1` before launching its owned sky. Hand off the previous scenario, verify the live Earth clock and close Preview clients before preparing the existing validated route with `/api/run`. Send the resulting `nativeMissionId` as `missionId` with a fresh `requestId` and `presentation: "in-place"` to `/api/celestial/mars-native/start`, without viewport dimensions. Use `tour`, `pause`, `seek`, and `play` on the existing mission control route and poll mission status during playback. Test a cruise scrub before the close-up phase; the arrival should stay on screen until a handoff or reset. If opening fails, do not retry in the separate renderer. A leftover `.local/stellarium/mars-in-place-recovery.ini` is a recovery marker, not disposable scratch data.

Inspect a fresh Stellarium framebuffer from the owned profile's configured screenshot directory. Window-level GDI capture can return stale pixels even when native state has advanced. Validate visual arrival, original window geometry, and restoration separately from route validation; then test all handoffs with the opted-in server before changing the default.

Do not run overlapping sky controls or shut down the backend while the experimental mission owns the renderer. Hand off first and independently verify that the original catalog and live Earth view were restored. If restoration cannot be verified or the recovery marker remains, stop before restarting or mutating the profile. Shutdown ordering, recovery gating, and concurrent sky controls are not yet qualified.
