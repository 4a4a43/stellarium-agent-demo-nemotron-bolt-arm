# Stellarium Agent — Spark Windows ARM64

This is the **Windows 11 ARM64 RTX Spark** distribution. The repository's `main` branch remains the Linux/DGX tester. Use the `windows-arm64` branch for development and the tagged GitHub release for reproducible deployment. Do not mix its binaries with the x64 tester or Linux tree.

## Set up another Spark

Prerequisites: Windows 11 running natively on ARM64; NVIDIA's Windows ARM64 driver for this Spark; Git; and Hermes Desktop for the demo chat. Allow at least 25 GB of free disk for the release assets, unpacked model, and renderer. Windows may ask for permission to install Stellarium. The local astronomy workflow does not require a separate browser, npm packages, or a cloud model. Hermes chat inference depends on its configured provider.

Use the [private release](https://github.com/4a4a43/stellarium-agent-spark-arm64/releases/tag/spark-windows-arm64-v1.0.0) while signed in to GitHub. Download its named assets (not the automatically generated source archives) into one directory. With an authenticated GitHub CLI, these commands fetch exactly those named assets:

```powershell
$release = 'spark-windows-arm64-v1.0.0'
$pin = gh release view $release --repo 4a4a43/stellarium-agent-spark-arm64 --json targetCommitish --jq .targetCommitish
if ($LASTEXITCODE -or $pin -cnotmatch '^[0-9a-f]{40}$') { throw 'Cannot read the release commit pin' }
git clone --branch $release --depth 1 https://github.com/4a4a43/stellarium-agent-spark-arm64.git stellarium-agent
if ($LASTEXITCODE) { throw 'Clone failed' }
cd stellarium-agent
if ((git rev-parse HEAD) -cne $pin -or $LASTEXITCODE) { throw 'Checkout did not match the release' }
gh release download spark-windows-arm64-v1.0.0 --repo 4a4a43/stellarium-agent-spark-arm64 --dir .local/release-assets
if ($LASTEXITCODE) { throw 'Release asset download failed' }
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-spark-arm64.ps1 -AssetDirectory .local/release-assets -InstallDependencies
```

The launcher checks every asset against the Git-tracked SHA-256 manifest before it installs or stages anything. It uses the supplied signed installers only if Stellarium or Ollama are absent. For Stellarium, keep the default install directory, or pass `-StellariumDirectory`. For a custom Ollama install, pass `-OllamaExe`. Node is portable; the native picker is built with the Windows ARM64 .NET Framework compiler. The model is reconstructed locally from its indexed parts, and its exact Ollama tag and manifest digest are verified before Stellarium Agent starts. No remote inference or model pull is performed.

If the Ollama installer starts Ollama automatically or an existing listener doesn't contain the pinned checkpoint, quit Ollama from its tray menu and rerun the same command. The launcher won't stop a pre-existing listener or change persistent Ollama settings. It starts its own loopback-only Ollama service if port 11434 is free. Do not approve inbound firewall access for Stellarium. Ports 3217 (or `-Port`), 8295 and 8296 must be free. Ctrl+C in the launch PowerShell stops Stellarium Agent. Do not stop other processes based only on a port number.

## Default demo layout on another Windows laptop or desktop

Place **native Hermes Desktop chat on the left** and the **standalone Stellarium Windows app on the right**. Use Windows Snap or arrange the two windows manually, giving Stellarium most of the screen. Bring the launcher-owned Stellarium window into view rather than starting a second copy. Type prompts directly in Hermes chat and show the result in Stellarium. Keep the Stellarium Preview tab and custom Agent sidecar closed, but leave the local control service running. These are two separate native windows, not an embedded or streamed view.

The launcher starts the service, not the native window. For an agent-connected demo on a trusted, firewalled machine, explicitly start the owned renderer without Preview: `Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3217/api/celestial/start -ContentType application/json -Body '{}'`. Wait for `/api/celestial/status` to report `connected: true`. The Node service listens on loopback; this does not establish that Stellarium's Remote Control listener is loopback-only. Do not approve inbound access.

Use Windows Snap for the pinned release. On the Windows development branch, `scripts/position-spark-demo.ps1` can target 20% Hermes / 80% Stellarium, using Hermes’s minimum width if it cannot shrink to 20%, when given the verified Stellarium PID and executable path (`-RendererPid`, `-RendererPath`). This helper only positions windows; it does not launch Stellarium or configure Hermes control or MCP. Verify a chat command changes the intended window before presenting. See [single-window qualification](NATIVE-DEMO-CONTINUITY.md) for the current experiment limits.

Use Hermes Preview only for QA or an experiment with web-specific controls or visuals. The fallback URL is `http://127.0.0.1:3217/celestial-app` on the immutable v1.0.0 tag and `http://127.0.0.1:3217/stellarium-agent` on the Windows branch; use the launcher's port if changed. Preview streams the Stellarium view, and its optional sidecar uses local Ollama. Do not bypass a GPU gate or turn on a software fallback.

- `-VerifyOnly` verifies the bundle without installing or staging anything.
- `-PrepareOnly` stages the runtime and exact model and runs data and shell checks without starting services. Stellarium must already be installed unless `-InstallDependencies` is supplied.
- For the latest demo baseline, clone `windows-arm64` in a separate checkout and verify the full commit SHA from your handoff. Use the same named v1.0.0 assets with the branch launcher only after its `-VerifyOnly` passes. Do not switch the source checkout to the asset release tag or move that tag. See the [native demo prompts and behavior checklist](NATIVE-DEMO-BASELINE.md).

## Qualification boundaries

The pinned weights are NVIDIA Nemotron 3.5 Bolt E4B Q4_K_M, not the older `nemotron-bolt:latest` checkpoint used in the other tester. This build does not enable the on-hold Gravitational Playground or install optional Python/NumPy/OpenCL components. A passing shell smoke test does not substitute for real nearby sky frames, native object picking, local model inference, or GPU qualification on the receiving laptop. Verify those capabilities separately on each new device. The M31 lensing comparison is an illustration, not observed lensing.

## Third-party material

- NVIDIA weights: [publisher model card at the pinned revision](https://huggingface.co/nvidia/NVIDIA-Nemotron-3.5-Bolt-E4B-4GB/tree/0e5d71fc20036486786f71befa103d23a97b79b1). The original model card and OpenMDW 1.1 terms are distributed alongside the unchanged weight bytes. Git tracks the hashes of all parts and the reconstructed Ollama blobs.
- Stellarium: original [26.3 Windows ARM64 installer](https://github.com/Stellarium/stellarium/releases/tag/v26.3) and matching pinned [upstream source](https://github.com/Stellarium/stellarium/tree/v26.3); see `stellarium-26.3-source.tar.gz` and its GPL/credits. Qt's applicable terms and source are available from [Qt 6.5.3](https://download.qt.io/archive/qt/6.5/6.5.3/).
- Ollama: original [0.40.20 Windows installer](https://ollama.com/download/OllamaSetup.exe?version=0.40.20) and [upstream source and license](https://github.com/ollama/ollama/tree/v0.40.20).
- Node.js: original [26.13.1 win-arm64 archive](https://nodejs.org/dist/v26.13.1/) with its bundled notices.