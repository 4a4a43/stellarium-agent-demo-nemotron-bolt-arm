# Historical Windows 11 ARM64 source bring-up

For the packaged Spark Windows branch and verified release assets, use [Spark Windows ARM64 setup](SPARK-WINDOWS-RELEASE.md). The instructions below document the earlier source-only Windows tester and its stop conditions, not this packaged release.

Use **celestial-test-windows-5090** for Windows (the name describes the x64 reference host). **celestial-test-spark-arm64** is the separate Linux DGX tree. Neither ships an ARM64 Windows EXE. Start in a clean writable directory with approved Git, native Windows ARM64 Node >=22.12 and a local browser. If missing, request approved offline packages; do not use WSL, emulated Node, an unsigned driver, an alternate model, or the Linux launcher as a substitute.

```powershell
(Get-CimInstance Win32_OperatingSystem).Caption
(Get-CimInstance Win32_Processor).Architecture  # 12 = ARM64
node -p '[process.platform,process.arch,process.version]'
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(process.platform==='win32' && process.arch==='arm64' && (a>22 || a===22 && b>=12)?0:1)"
if ($LASTEXITCODE) { throw 'Stop: need native win32 arm64 Node >=22.12' }
git clone --branch main https://github.com/4a4a43/celestial-test-windows-5090.git
if ($LASTEXITCODE) { throw 'Clone failed' }
cd celestial-test-windows-5090
git rev-parse HEAD  # compare to the published Windows release SHA
node scripts/verify-data.mjs
if ($LASTEXITCODE) { throw 'Data integrity failed' }
node scripts/smoke.mjs
if ($LASTEXITCODE) { throw 'Shell smoke failed' }
if (Get-NetTCPConnection -State Listen -LocalPort 3217 -ErrorAction SilentlyContinue) { throw 'Choose a free web port' }
$env:CELESTIAL_REQUIRE_OWNED='1'; $env:CELESTIAL_ISOLATED_PREVIEW='1'; $env:PORT='3217'
node server.mjs
```

Use a fresh clone without `.local`. In the local browser open `http://127.0.0.1:3217/celestial-app`, open Agent, select/edit a command without Ask. Ctrl+C stops **this** shell. No npm install. Record this as shell-only, not a native or GPU pass.

**Stop here for installation.** No qualified installer/native Windows ARM64 port exists in this release. For an owner-approved port investigation, clear these gates separately, recording versions, architecture and evidence:

1. Inspect `Get-CimInstance Win32_VideoController | Select Name,DriverVersion` and `nvidia-smi`. Require a vendor-approved ARM64 driver for this exact machine and OS. Inventory is not execution. Windows x64 user-mode emulation does not emulate kernel drivers (Microsoft Learn: *How emulation works on Arm*).
2. This checkout's `scripts/build-desktop-host.ps1` emits `/platform:x64`; its win64 Stellarium 26.3 layout, Qt plugins, Win32 private-desktop host, session picker and capture are **not** ARM64 artifacts. Do not rename or run the x64 build as the ARM port. Require approved matching PE/ARM64 Stellarium, Qt/plugins/data, native helper toolchain and ported helper/launcher/picker paths. Inspect machine types (`dumpbin /headers <exe-or-dll>` in a developer shell; AA64 for native ARM64). An x64-emulation trial is a separate result, never a native pass. No Linux ELF on Windows.
3. On a dedicated host require separate writable ordinary/Mars profiles and fresh drawable windows, authenticated owned processes, free ports 8295/8296 and verified listener scope (`Get-NetTCPConnection -State Listen -LocalPort 8295,8296`). Stop on an occupied port, wrong owner, external reachability without protection, stale frames, failed picks or wrong epoch. Don't kill another user's service. Test both renderers, advancing frame timestamps, clock/pointing, picking, handoff and delayed Reset restoration.
4. Before a real Ask require approved local Ollama on `127.0.0.1:11434`; inspect `(Invoke-RestMethod http://127.0.0.1:11434/api/tags).models | Select name,digest`. Require `nemotron-bolt:latest` and `a7c71809405a8d04083dbad04b585c6d72332ec416612be353557f24949f547a`. Missing/mismatched: stop, no downloads, cloud or substitutions. On a ported host verify an actual Ask, tool results, measured tokens, and loaded digest/placement via `/api/ps`.
5. Check local Edge WebGL2 renderer/readback, then separately native ARM64 Python, NumPy and matching NVIDIA OpenCL ICD/FP64: run a real kernel and compare reference results. Do not bypass GPU gates or count software rendering. Missing capabilities block the corresponding lab. No claim about performance or memory floor.

**DGX Linux:** use the Linux tester README, native `linux arm64` Node, AArch64 ELF Stellarium and `node scripts/check-spark.mjs`. Linux window capture/input, process ownership and OpenCL loader need their own port; Windows helpers and PE binaries are not a workaround. Do not report a remote client's WebGL GPU as the DGX GPU.
