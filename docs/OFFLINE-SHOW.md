# Stellarium Agent Nemotron Demo — offline show kit

**Windows 11 ARM64 / RTX Spark.** The USB drive carries the Git checkout in `source`, pinned assets in `assets`, ARM64 Python in `tools`, and the walkthrough and speaking script in `Presentation`. Do not move one folder by itself. Nothing needs to be fetched from GitHub during setup. No source-host settings, credentials, sessions, or staged `.local` are included in the handoff.

## Before leaving internet access

Install and open native **Hermes Desktop** on the show computer while online. This kit does not include a Hermes Desktop installer, Store entitlement, or sign-in. Confirm Terminal is available in Hermes. Reserve at least 25 GB free on the show computer and keep the NVIDIA drivers already installed. Use the kit's pinned Ollama and Stellarium versions; if a different build is installed, stop rather than silently replacing it. Install only with approval; do not approve inbound firewall access. Physically disconnect from internet for the rehearsal, leaving loopback available.

## Bootstrap from the USB drive (no model needed)

1. Copy the entire `Stellarium-Nemotron-Offline` folder to `%LOCALAPPDATA%\Stellarium-Nemotron-Offline` on the show machine. Keep the USB copy unchanged. If that destination already exists, don't merge with it; use a fresh directory and change the path in the commands and prompt. You do not need Git to run a copied working tree.
2. Open **Windows PowerShell** (not the Nemotron chat yet). Run:

   ```powershell
   $script = Join-Path $env:LOCALAPPDATA 'Stellarium-Nemotron-Offline/source/scripts/start-offline-show.ps1'
   powershell.exe -NoProfile -File $script -Mode Verify
   # Stop if Verify fails. Add -InstallDependencies only if you approve installing the pinned apps.
   powershell.exe -NoProfile -File $script -Mode Prepare
   ```

   `Prepare` reconstructs the exact model from the local assets and stages the renderer, Node, picker, and Python. If the approved Ollama installer opens its tray app with the default empty store, quit that Ollama instance normally before Start so the launcher can use its kit-local store. Don't change the machine-wide Ollama settings. If a PowerShell policy blocks a reviewed script, use a consented process-local `-ExecutionPolicy Bypass` on that invocation only; don't change machine policy.
3. With Hermes Desktop open, run `powershell.exe -NoProfile -File $script -Mode Start`. This first start bootstraps the local Ollama endpoint before the Hermes chat is configured. It opens only one connected native Stellarium window and applies placement. Keep its separate worker console open. Stop on the first error. If port 3217 is in use by anything else, don't kill it.
4. In Hermes **Providers & Keys → Advanced → Custom Endpoints**, add a dedicated **Chat Completions** endpoint at `http://127.0.0.1:11434/v1`, exact model `nemotron-bolt-hermes-test:64k`, context length `65536`, no API key. If necessary, use the scoped provider setting in `source/docs/NEMOTRON-HERMES-SETUP.md` for the active profile. Keep other providers and the default untouched. Select that model in a separate chat named **Stellarium Agent Nemotron Demo**, enable Terminal, and set its project/workdir to this kit's `source` directory. Verify a read-only Terminal call in that chat before proceeding. No internet fallback.
5. **Install the student demo skill once, off camera.** In Windows PowerShell, set `$hermesHome` to the active Hermes profile directory (the directory containing its `config.yaml`). Then run `& (Join-Path (Split-Path $script) 'install-student-demo-skill.ps1') -HermesHome $hermesHome`. If updating a different installed copy in that same profile, review the destination and then add `-Replace`. In the local Nemotron demo chat, send `/stellarium-student-demo Load this skill for the next experiment. Reply Ready without changing the view.` once. No model training, model pull, or provider replacement is involved.
6. For subsequent sessions paste `HERMES-OFFLINE-START.txt` into that chat. For the show, use `source/docs/NEMOTRON-AUDIENCE-PROMPTS.txt`: `Reset view.` → Reveal → Big Dipper → Mars → `Reset view.`. Submit one prompt at a time. The skill calls the bundled tools and gives the **What we learned** recap. Hold Mars long enough to read the intercept UTC, flight days, and zero days remaining in the bottom right before resetting. Reload the skill after replacing its files or when starting a new chat, not between experiments. `source/docs/OFFLINE-SHOW-PROMPTS.txt` is the off-camera operator fallback only.

## Show rehearsal

With internet disconnected, open Hermes and use the startup prompt. Require the actual `Demo layout verified` output (20/80 target, or the closest non-overlapping split). Run Experiment 1, verify the native changes and sky-only reset, then qualify Big Dipper and same-window Mars on the show computer. Close/reopen Hermes and repeat startup to test continuity. Keep the full-simulations MP4 on hand as an offline fallback. A passing USB asset check is not proof of a clean installation or playback on another computer.
