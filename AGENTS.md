# AGENTS.md

## Project Overview

kazlab is an offline Kazakh text-to-speech desktop app built with Tauri 2, Rust, React, TypeScript, Tailwind CSS, and shadcn/ui-style components. The Rust side wraps model management and the `sherpa-onnx-offline-tts` binary; the React side provides the desktop UI and calls Tauri commands through typed helpers.

## Repository Layout

- `src/`: React + TypeScript frontend.
- `src/components/`: UI views and reusable components.
- `src/lib/tts.ts`: typed frontend wrappers around Tauri commands.
- `src/lib/i18n.ts`: English and Kazakh UI strings.
- `src-tauri/src/`: Rust backend and Tauri command registration.
- `src-tauri/src/tts.rs`: TTS configuration, voice metadata, and synthesis process invocation.
- `src-tauri/src/model_manager.rs`: model source, download, status, and active model handling.
- `binaries/`: local native runtime assets such as the `sherpa-onnx` binary. Do not commit downloaded model files.

## Development Commands

- Install dependencies: `npm install`
- Frontend dev server only: `npm run dev`
- Full desktop dev app: `npm run tauri -- dev`
- Frontend typecheck/build: `npm run build`
- Rust backend check: `cargo check --manifest-path src-tauri/Cargo.toml`
- Rust formatting: `cargo fmt --manifest-path src-tauri/Cargo.toml`
- Desktop build: `npm run tauri -- build`

Prefer `npm run tauri -- dev` when validating behavior that depends on Tauri commands, filesystem access, audio files, model paths, or the local TTS binary.

## Coding Guidelines

- Keep frontend code strict TypeScript friendly. `tsconfig.app.json` enables `strict`, `noUnusedLocals`, and `noUnusedParameters`.
- Use the `@/` alias for imports from `src`.
- Keep Tauri command names and payload shapes synchronized between `src-tauri/src/lib.rs` and `src/lib/tts.ts`.
- When adding user-facing text, update both `en` and `kk` sections in `src/lib/i18n.ts`.
- Preserve the existing React pattern: small functional components, local state where practical, and Tailwind utility classes for layout/styling.
- Keep Rust command handlers thin; put TTS/model logic in `tts.rs` or `model_manager.rs`.
- Return user-facing Rust errors through `anyhow`/`CommandError` with useful context instead of panicking.
- For blocking synthesis or filesystem-heavy work, avoid blocking the async runtime; use existing patterns such as `tokio::task::spawn_blocking`.

## TTS And Model Notes

- The app is designed to run offline after the user downloads a model through the app.
- Downloaded models are local artifacts and must not be committed to GitHub.
- Keep `binaries/models/` ignored; use it only for local experimentation or legacy dev assets.
- Do not casually change `binaries/`, generated audio paths, or Tauri asset protocol scope. These affect packaging and local file playback.
- `tauri.conf.json` controls bundled runtime resources; update it deliberately if resource locations change.
- Generated audio, build outputs, and downloaded artifacts should not be committed unless the task explicitly requires it.

## Verification Expectations

- For frontend-only edits, run `npm run build`.
- For Rust/backend edits, run `cargo fmt --manifest-path src-tauri/Cargo.toml` and `cargo check --manifest-path src-tauri/Cargo.toml`.
- For changes crossing the frontend/backend boundary, run both `npm run build` and `cargo check --manifest-path src-tauri/Cargo.toml`, then smoke test with `npm run tauri -- dev` when feasible.
