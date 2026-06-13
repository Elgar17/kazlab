<p align="center">
  <img src="public/favicon.svg" alt="kazlab logo" width="96" height="96" style="filter: drop-shadow(0 10px 20px rgba(37, 99, 235, 0.25));" />
</p>

<h1 align="center">kazlab</h1>
<h4 align="center">Kazakh text-to-speech, speech recognition, and text translation</h4>

<p align="center">
  <img src="https://img.shields.io/github/downloads/Elgar17/kazlab/total.svg" alt="Downloads">
  <a href="https://img.shields.io/badge/-macOS-black?&logo=apple&logoColor=white">
    <img src="https://img.shields.io/badge/-macOS-black?&logo=apple&logoColor=white" alt="macOS">
  </a>
</p>

<p align="center">
  <a href="README.md">中文</a> | <strong>English</strong>
</p>

kazlab is a local-first Kazakh AI language lab built with **Tauri + React + shadcn/ui**. It runs fully offline after setup.

![kazlab home](public/home.png)

- **Engine**: [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (C++), invoked through the `sherpa-onnx-offline-tts` static binary.
- **Models**: Not committed to the GitHub repository; users download them in the app on first use.
- **Optional model**: Piper VITS Kazakh models, such as `kk_KZ-issai-high` (22050 Hz, high quality).
- **Speakers**: After downloading a multi-speaker model, voices can be switched directly in the UI.
- **Phonemization**: espeak-ng data is provided through model or app resources and follows its original license.

## Installation

- <a href="https://github.com/Elgar17/kazlab/releases">Download App</a>

## Project Structure

```
kazlab/
├─ src/                       Frontend (React + TS + Tailwind + shadcn)
├─ src-tauri/                 Backend (Rust + Tauri 2)
│  └─ src/tts.rs              TTS service wrapper (calls sherpa-onnx-offline-tts)
└─ binaries/
   ├─ gen-tokens.js           Helper script for generating tokens.txt
   ├─ sherpa-onnx/            Local TTS runtime directory, not committed to GitHub
   ├─ espeak-ng-data/         Local phonemization data directory, not committed to GitHub
   └─ models/                 Local model cache directory, not committed to GitHub
```

## Getting Started

### Prerequisites

Tauri requires the Rust toolchain to be installed locally. If startup fails with
`failed to run cargo metadata` or `No such file or directory (os error 2)`,
the current terminal usually cannot find `cargo`.

On macOS, install Rust with:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
cargo --version
```

If Rust is already installed but `cargo` is still unavailable, reopen the terminal or run:

```bash
source "$HOME/.cargo/env"
```

### Development

```bash
npm install
npm run prepare:binaries
npm run tauri -- dev
```

This is the recommended way to run the desktop app during development. It starts both the Vite frontend and the Tauri desktop window.
The first `tauri dev` run compiles the Rust backend and may take a while, usually around 3-5 minutes.

On first launch, if no model is available locally, the app opens the model download screen. Choose a download source
(Hugging Face or a mirror) and a model. After download completes, the app can run offline. Model files are stored in the
application data directory and should not be committed to GitHub.

Run only the frontend development server, without Tauri backend features:

```bash
npm run dev
```

Build the frontend:

```bash
npm run build
```

Build the desktop installer:

```bash
npm run prepare:binaries
npm run build:dmg
```

After the build completes, the macOS installer is written to:

```bash
src-tauri/target/release/bundle/dmg/
```

Preview the built frontend:

```bash
npm run preview
```

## Available Voices

| ID | Display | ISSAI key                     | Gender |
|----|---------|-------------------------------|--------|
| 0  | Magzhan | ISSAI_KazakhTTS2_M2           | Male   |
| 1  | Iseke   | ISSAI_KazakhTTS_M1_Iseke      | Male   |
| 2  | Aida    | ISSAI_KazakhTTS2_F3           | Female |
| 3  | Raya    | ISSAI_KazakhTTS_F1_Raya       | Female |
| 4  | Aigerim | ISSAI_KazakhTTS2_F1           | Female |
| 5  | Aizhan  | ISSAI_KazakhTTS2_F2           | Female |

The actual voice list comes from the downloaded model's `speaker_id_map`. If a single-speaker model is selected, the number of available voices in the UI may differ.

## End-to-End CLI Verification

If you have already downloaded a model locally, you can call `sherpa-onnx-offline-tts` directly for verification. Replace the model paths below with the actual paths on your machine:

```bash
./binaries/sherpa-onnx/bin/sherpa-onnx-offline-tts \
  --vits-model="$HOME/Library/Application Support/kazlab/models/vits-piper-kk_KZ-issai-high/kk_KZ-issai-high.onnx" \
  --vits-tokens="$HOME/Library/Application Support/kazlab/models/vits-piper-kk_KZ-issai-high/tokens.txt" \
  --vits-data-dir="/path/to/espeak-ng-data" \
  --sid=3 \
  --output-filename=/tmp/test.wav \
  "Сәлеметсіз бе, бұл қазақ тіліндегі мәтін."
```

## GitHub Actions Packaging

This repository includes `.github/workflows/release.yml`, which can produce a macOS `.dmg` in two ways:

- Manually run the `Release` workflow in GitHub Actions to upload the DMG as a workflow artifact.
- Push a tag like `v0.1.0` to build the DMG and attach it to a draft GitHub Release.

CI runs `npm run prepare:binaries` to download `sherpa-onnx-offline-tts` and `espeak-ng-data`. These third-party runtime resources are not committed to the repository. Confirm their respective license requirements before publishing.

Current GitHub Actions artifacts target macOS Apple Silicon. Without an Apple Developer certificate, the DMG is unsigned and may be blocked by Gatekeeper on first launch. Users can right-click and choose "Open"; official releases should configure code signing and notarization.

## License

- Models, espeak-ng-data, and sherpa-onnx follow their respective original licenses (Piper / ISSAI / espeak-ng / sherpa-onnx).
- Code is MIT licensed.
