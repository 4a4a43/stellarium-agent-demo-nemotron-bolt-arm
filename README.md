# Stellarium Agent Demo — Nemotron Bolt — ARM

**Start here:** [clean Windows ARM64 setup in Hermes](docs/NEMOTRON-HERMES-SETUP.md) · [copy/paste demo prompts](docs/NEMOTRON-CLEAN-PROMPTS.txt). This is a Windows ARM64 source snapshot; its pinned runtime assets are downloaded from the original release.

# Stellarium Agent — Spark Windows ARM64

For Windows 11 ARM64 on RTX Spark, use the [pinned Spark release and setup guide](docs/SPARK-WINDOWS-RELEASE.md). The `windows-arm64` branch is the ongoing Windows development line; the repository's `main` branch is the separate Linux/DGX tester. [Lensing presenter card](docs/LENSING-SCIENCE-VALIDATION.md) separates measured reference-host evidence from target testing.


## Legacy x64 reference checkout

The following source-only commands are for the separate legacy Windows RTX 5090 tester, not this distribution:

```powershell
git clone https://github.com/4a4a43/celestial-test-windows-5090.git
cd celestial-test-windows-5090
# Run tests in a fresh PowerShell, before setting native launch flags.
node scripts/verify-data.mjs
node scripts/smoke.mjs
node --test
$env:CELESTIAL_REQUIRE_OWNED='1'; $env:PORT='3200'; $env:CELESTIAL_ISOLATED_PREVIEW='1'; node server.mjs
```
Open `http://127.0.0.1:3200/celestial-app` in Edge for that legacy checkout. Ctrl+C stops the server. No npm install or cloud credentials are required for the shell. Use a free port and do not start native experiments against another checkout's running renderer.

## Browser checklist
Choose each entry without submitting; the prompt should be editable. 1: Reveal (atmosphere, grid, ground); 2: Big Dipper through time; 3: Mars transfer; 4: annual sunrises; 5: Hyades cluster; 6: draggable lens. 7 is on hold and 8–10 are disabled. The shell smoke checks the three HTTP routes, application assets, synthetic observations and local Kepler data; it does not exercise a native renderer.

## Offline provisioning (full demos only)

Stop your shell with Ctrl+C. Use a fresh checkout, not an existing native profile. Ask the owner for approved offline media and its provenance; if unavailable, stop at shell testing. Do not pull a substitute model, run an installer, enable online catalogs, or copy someone's `.local` directory. The following steps require no package manager.

1. Use a local Ollama service bound to `127.0.0.1:11434`. Have the owner provision `nemotron-bolt:latest` from authorized offline media. Inspect `(Invoke-RestMethod http://127.0.0.1:11434/api/tags).models | Select-Object name,digest`. The launcher requires this exact tag and manifest digest `a7c71809405a8d04083dbad04b585c6d72332ec416612be353557f24949f547a`; a match identifies local bytes, not upstream ownership or redistribution rights.
2. Require **unmodified Stellarium 26.3 Qt6 win64**, `stellarium-26.3-qt6-win64.exe`, 489006448 bytes, SHA-256 `06d0444e02bca3ad9703e08a641270576c1df581088eb3e7549870887e039cd8`. Check the offline artifact with `Get-FileHash -Algorithm SHA256` and `(Get-Item $artifact).Length` before extraction. Do not execute it. With an approved offline extractor, place the complete extracted `app` tree in `.local/stellarium/win64/app/` (including `stellarium.exe`, Qt DLLs, plugins, sky cultures and `data/ssystem_minor.ini`). Place the matching pristine v26.3 `cmake/default_cfg.ini.cmake` at `.local/stellarium/default_cfg.ini`; have the owner attest the template and extracted layout. Do not use an installed user config. Keep the project directory writable. Ordinary `profile/` and `mars-native-view/` are generated under `.local/stellarium`, not shipped.
3. Both pinned Mars vector tables are included. Run `node --test test/mars-transfer.test.mjs test/mars-earliest.test.mjs` to check hashes, withheld samples and strictly future departure selection.
4. For the Hyades particle simulation, provide offline Python with NumPy and the NVIDIA FP64 OpenCL driver; set `CELESTIAL_PYTHON` to that interpreter's absolute executable path (default `python.exe` on PATH). Native catalog motion and a successful compute dispatch are separate checks. For the draggable lens use hardware-accelerated Edge and verify the live frame with and without lensing. Speech is optional; no speech model or runtime is shipped.
5. In Windows PowerShell, use the installed 64-bit .NET Framework compiler and start the browser presentation:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\scripts\build-desktop-host.ps1
if ($LASTEXITCODE) { throw "Helper build failed" }
$env:PORT='3200'; $env:CELESTIAL_ISOLATED_PREVIEW='1'
node scripts/start-nemotron.mjs
```

This builds `desktop-host.exe` and `session-picker.exe` under ignored `.local/stellarium/`. The private desktop keeps renderer windows drawable without putting them on the user's input desktop. Use `CELESTIAL_WINDOWS_PRESENTATION=visible` only for diagnostics. Use a free web port and leave both renderer ports 8295/8296 free; do not terminate unrelated programs. Use only on a trusted, firewalled test machine: web host loopback does not prove native RemoteControl listeners are loopback-only. Open the same local browser URL. Validate advancing frames, a real model-backed Ask, experiment switching without Home, and footer Reset returning to cold sky after a delay. None follows from a green shell smoke.

## Review boundary

Source-only private test handoff, not a licensed public distribution. `RELEASE-NOTES.md` records the verification scope and outstanding owner review. No installer or automatic acquisition step.

## Polished shell smoke

Run `node scripts/smoke.mjs` and `node --test` before setting native launch flags. On `/stellarium-agent`, open the sidecar: count 18 commands excluding the placeholder, choose one, edit its draft, and confirm no Ask was sent. Check that Reset sky, Fullscreen and Agent are in the footer. On an independently provisioned native host, submit a featured experiment: pause before the endpoint (no conclusion), finish playback (summary plus one Science fact), then replay or switch experiments (old conclusion clears). Repeat with reduced motion. Record shell, native frames, local model and GPU results separately.

Automated rendered fixture: `node scripts/check-client-handoffs.mjs shell` (Edge on Windows; Chromium on Linux, or set `BROWSER_EXE`). It blocks production API dispatch and does not need Mars vector files.
