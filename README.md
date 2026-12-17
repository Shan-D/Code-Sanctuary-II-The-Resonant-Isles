# Code Sanctuary II: The Resonant Isles

A calming, physics-driven 3D puzzle-exploration game built with **Three.js**, **custom GLSL shaders**, and **generative Web Audio** — with zero external audio files or heavy game engines.

**[Play Live Demo](https://code-sanctuary-ii-the-resonant-isle.vercel.app)** *(Best experienced on desktop with keyboard)*

![Code Sanctuary II Gameplay Preview](assets/preview.gif)
<!-- Tip: Record a 5–10s GIF of Level 4 (wind currents + falling petals) and save it as assets/preview.gif -->

---

## About the Game

Three floating islands — and a wind-swept fourth terrace — have faded into cold wireframe. Move across the stones, push runestones with momentum, weigh down ancient pressure plates, ride glowing wind currents, and ring harmonic chimes to awaken the living sakura tree.

### Levels
1. **The Awakening Glade** — Roll the cyan Runestone into the Altar Socket and leap across stepping pillars to ignite the Sky Lantern.
2. **The Hanging Garden** — Push two heavy Resonance Blocks onto matching pressure plates to raise a hidden floating bridge.
3. **The Quiet Spire** — Cross moving platforms, align the central sphere, and ring all three Harmonic Chimes.
4. **The Windward Terrace** — Guide a Runestone through glowing crosswind and tailwind force fields while sakura petals drift dynamically around you.

---

## Tech Stack & Engineering Highlights

* **Three.js (WebGL) & ES Modules** — Lightweight, zero-build-step architecture (`index.html`, `style.css`, `audio.js`, `game.js`).
* **Custom GLSL Shaders** — Procedural tree growth that transitions smoothly from glowing wireframe skeleton to textured bark and blooming blossoms.
* **Custom Physics Loop** — Platform collision with momentum transfer, player-to-object bump physics, moving platform carry, and wind-zone force fields affecting the player, runestones, and instanced falling petals.
* **Generative Web Audio API** — A built-in pentatonic ambient synthesizer that dynamically layers richer harmonies as you restore each island, paired with procedural jump, bump, plate, and chime sound effects.
* **Post-Processing** — Selective `UnrealBloomPass` glow paired with ACES Filmic tone mapping.

---

## Controls

| Action | Input |
| :--- | :--- |
| Move | `W A S D` or `Arrow Keys` |
| Jump | `Space` |
| Push Objects | Walk / bump into spheres and blocks |
| Orbit Camera | `Mouse Drag` |
| Zoom | `Scroll Wheel` |
| Reset Level | `R` |
| Mute / Unmute Audio | `M` |

---

## Running Locally

Because this project uses native ES Modules (`<script type="module">`), modern browsers require a local HTTP server rather than opening `index.html` directly via `file://`.

**Using Python:**
```bash
git clone [https://github.com/YOUR-USERNAME/code-sanctuary-2.git](https://github.com/YOUR-USERNAME/code-sanctuary-2.git)
cd code-sanctuary-2
python -m http.server 8000
