# Clean setup: Stellarium Agent with local Nemotron in Hermes

This Windows 11 ARM64 RTX Spark snapshot uses native Hermes Desktop and one launcher-owned Stellarium 26.3 window. It has two local model roles: `nvidia-bolt-e4b-gguf-exp:q4-k-m` runs the experiment planner; a separate `nemotron-bolt-hermes-test:64k` tag runs the Hermes demo chat. Do not change your existing development chat or global default.

## 1. Verify and stage

- Use a new checkout of the `windows-arm64` branch and verify the exact full source commit supplied by the operator. Do not overwrite an existing checkout. Use native Git for Windows ARM64 from its official installer if Desktop’s bundled Git is inaccessible; do not change WindowsApps permissions. Try anonymous HTTPS first; if access is restricted, use GitHub’s official sign-in flow.
- Obtain the named runtime assets in `scripts/spark-arm64-assets.json` from the [original asset release](https://github.com/4a4a43/stellarium-agent-spark-arm64/releases/tag/spark-windows-arm64-v1.0.0), whose peeled tag is `69626a3a55c6f9c76c08c18e45af4aa34681df0d`. Do not check out that tag as demo source. The new source repository does not duplicate these downloads. Allow at least 25 GB free. The supported runtime is native ARM64; no x64 emulation, WSL, npm install, or substitute model.
- In a dedicated **PowerShell** at the new checkout root, run the pinned launcher with `-VerifyOnly` first. Then run `-PrepareOnly` (add `-InstallDependencies` if the pinned Stellarium install is missing). `-PrepareOnly` does not install Ollama; add `-InstallDependencies` to the live launcher invocation below if the approved pinned Ollama install is missing. Use the same absolute asset directory in each step. Do not copy `.local` or a model store from another machine. Read [the launcher and asset details](SPARK-WINDOWS-RELEASE.md) for installer behavior and licensing.

```powershell
# Set this to the directory with the verified named assets.
$assets = 'C:\path\to\release-assets'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-spark-arm64.ps1 -AssetDirectory $assets -VerifyOnly
# Stop if the prior command failed. Add -InstallDependencies only if needed.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-spark-arm64.ps1 -AssetDirectory $assets -PrepareOnly
```

## 2. Start local services and the native window

Check ports `3217`, `8295`, `8296`, and `11434`. Do not stop unrelated listeners. The launcher may reuse an existing Ollama only if it accepts the exact version, model and digest required by the manifest. Do not approve inbound firewall access. Launch in a dedicated console after staging:

```powershell
# Optional: enable only for an authorized same-window Mars test.
# $env:CELESTIAL_MARS_IN_PLACE = '1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-spark-arm64.ps1 -AssetDirectory $assets
```

Keep that console open. If no renderer is connected, `POST {}` as JSON to `http://127.0.0.1:3217/api/celestial/start`. Verify ownership with `scripts/check-native-demo-continuity.ps1`. Run `scripts/position-spark-demo.ps1 -RendererPid <verified PID> -RendererPath <verified executable>`; it targets Hermes left 20%, Stellarium right 80%, subject to Hermes’s minimum width. Keep Preview, the custom sidecar, and native menus closed. Explicitly reset to live Earth at 70° with `POST {}` to `/api/celestial/home` only after the idle/ownership checks, then verify with a fresh status read. Do not run Mars during installation, even if opted in.

## 3. Configure the local test chat

Check `/api/tags` on `127.0.0.1:11434` for the exact planner tag and digest `ad05ee19aa07e4401f4be6d2e95f0366aad1414cfccabbb2587df6c0895173e3`. With the verified native Ollama executable and process-local `OLLAMA_HOST=127.0.0.1:11434`, run `ollama create nemotron-bolt-hermes-test:64k -f scripts/nemotron/Modelfile` only if that test tag does not already exist. If it exists, verify its base weights and `num_ctx 65536` before reuse; do not overwrite it blindly. Verify `/v1/models` lists the new chat tag and `/api/tags` shows the original planner tag has not changed. No alternate model pull is needed.

In the intended Hermes profile, add a custom **Chat Completions** endpoint in **Providers & Keys → Advanced → Custom Endpoints**. Set base URL `http://127.0.0.1:11434/v1`, model `nemotron-bolt-hermes-test:64k`, context length `65536` if the UI supports it, and no API key. If the UI lacks the context setting, use the supported scoped `hermes config set providers.local-nemotron-bolt-64k` with JSON `{"name":"Local Nemotron Bolt (64K Test)","base_url":"http://127.0.0.1:11434/v1","api_mode":"chat_completions","model":"nemotron-bolt-hermes-test:64k","context_length":65536}` only after verifying the intended profile and that the provider key is free or already matches. Do not replace other providers. Refresh models, then select the local model in a separate test chat. In Hermes Desktop, use the chat’s **Rename…** action and set its exact title to **Stellarium Agent Nemotron Demo**. Verify the title in the tab or chat list. This is only a chat label; do not rename the provider or change the development chat. Enable Terminal for that chat and set its working directory to this checkout (or specify the checkout as the tool working directory). The helper prompts assume fixed port 3217, Bash, and a working native `python3` (Python 3.10+); probe it first. Do not guess at a missing executable or install without approval.

## Daily reuse and reset verification

Daily Start must verify window placement every time, even with both apps already running. Require the placement helper’s `Demo layout verified` output and report the actual split. The target is 20/80; if Hermes enforces a wider minimum, use the closest non-overlapping split. Placement never requires restarting either app or resetting the sky.

For an operator-requested reset, safely hand off a held experiment and use the existing renderer. Verify the same PID/HWND and read `/api/celestial/status` fresh after Home. After an empty reply, timeout, or conflicting status, allow up to 15 seconds of read-only polling before deciding the outcome. Require `connected:true`, `activeScenario:null`, `clockMode:live`, current time, Earth, and 70° FOV. If still inconsistent, report the visible view and last backend readback separately without repeating Home or restarting.

## 4. Prove the control path

The Mars and Sunrise playback helpers display short bottom-right readouts with Stellarium’s own label system. The helper verifies that the original native renderer owns the Remote Control connection before sending telemetry. On completion or failure it retries label cleanup briefly and checks Stellarium’s execution receipt. If the renderer changes or cleanup cannot be verified, the labels expire automatically; no cleanup is sent to a replacement renderer. The final sky view remains held. Neither readout requires Preview or additional packages.

First ask the local test chat to use Terminal for a read-only `GET http://127.0.0.1:3217/api/celestial/status`. Observe the actual tool result. Then open [the copy/paste prompt sheet](NEMOTRON-CLEAN-PROMPTS.txt) and run the setup block and Experiment 1; independently verify the ordered atmosphere, orange galactic grid, and ground changes as observed, and hold the final view. Read native properties instead of relying on app status for display flags. Leave live Earth ready with a final authorized reset after the smoke test. Experiments 2–5 are separate verification steps; the run of 3 must show a validated route table before any playback and stop if same-window support is unavailable. Skip 6 in the native demo; its lens warp requires separate WebGL Preview. Never assume setup success is a full demo pass.
