# Kurogane Aura Creator Sandbox

Standalone React/Vite snapshot of the real Aura Creator (SolarisMockSandbox) and all fourteen visual Auras. The renderer, shader sources, tier presets, global mixer, tilt, local storage, controls, styles, and relevant vendor reference files are copied directly from Kurogane's working tree. See SOURCE_MANIFEST.json for byte-for-byte verification.

## Run locally
npm install
npm run dev

## Google AI Studio
Create a separate private GitHub repository with the contents of this folder (excluding node_modules and dist). In AI Studio Build choose Add files (+), then Import from GitHub, and select that repository. Do not connect the main Kurogane repo. If prompted to adapt the project, preserve the existing renderer and Aura Creator; use this project as the source of truth. No Gemini API key or backend is needed. This is an isolated visual sandbox, not the learning/progression engine. It starts with code defaults; the original browser's locally saved custom presets are not included. The sandbox saves its own customization on its own origin.

The only new application-specific code is the minimal standalone entry point, HTML and Vite/package configuration. Included vendor reference code remains subject to its original licenses. This does not grant additional redistribution rights.