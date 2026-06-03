# Erosion — Design Specification

> For use with Antigravity IDE. This file defines the complete visual, interaction, and audio design for the project. Reference this before writing any rendering or UI code.

---

## Philosophy

This project has no UI. It has a presence.

Every design decision should ask: *does this feel like something that was already happening before I arrived?* If a decision draws attention to itself — an animation that feels designed, a transition that feels coded — redo it. The goal is inevitability, not craft.

**Three rules that override everything else:**
1. Never explain. No labels, no tooltips, no instructions.
2. Never let the user feel in control. No buttons. No settings. No reset.
3. Never look designed. The more intentional something looks, the more wrong it is.

---

## Color

The entire palette lives on a single axis: **warmth → cold**.

The canvas starts warm. As time passes — both active time and inactivity — it moves toward cold. This is the only color dynamic in the project. No accent colors. No semantic colors. No brand palette.

```
Warm (fresh state)
  Background:  #F5F0EB   (off-white with slight amber warmth)
  Particles:   #2C2520   (very dark warm brown, not black)
  Canvas tint: rgba(240, 220, 200, 0.15)

Neutral (absent state, 1hr–2wks gap)
  Background:  #F0EEF0   (cooler, slightly gray)
  Particles:   #2A2A2C   (neutral dark)
  Canvas tint: none

Cold (2wk+ gap)
  Background:  #ECEEF2   (blue-gray)
  Particles:   #28292E   (cool dark)
  Canvas tint: rgba(200, 210, 230, 0.08)

Abandoned (6mo+ gap)
  Background:  #E8ECF4   (noticeably blue)
  Particles:   #26272E   (cold dark)
  Canvas tint: rgba(180, 195, 225, 0.12)
```

Transitions between states happen over **60 seconds of real time** on load — never instantly, never announced. The shift is imperceptible moment-to-moment.

---

## Typography

There is one typographic element in the entire project: the birthdate input on first visit.

```
Font:           system-ui, -apple-system, sans-serif
Size:           18px
Weight:         300 (light)
Color:          #888888 (muted, not prominent)
Caret:          default browser caret, color #888888
Letter spacing: 0.05em
Text align:     center
```

The input has no border. No background. No placeholder text. No label. It sits in the exact center of the screen — horizontally and vertically. The cursor blinks. That's the entire first-run experience.

After birthdate is entered, the input fades to opacity 0 over 2 seconds. The canvas fades in over 3 seconds. These two transitions slightly overlap.

---

## Canvas & Particles

### Grid

The canvas is always exactly `window.innerWidth × window.innerHeight`. It resizes on window resize but particle positions are re-mapped proportionally — density is preserved, not reset.

### Particle anatomy

Each particle is a single canvas point rendered with `fillRect(x, y, size, size)`.

```
size:       0.8px to 2.2px  (varies per particle, set once at creation)
opacity:    0.0 to 0.85     (never fully opaque — the portrait is always slightly unreal)
drift:      ±0.04px/frame   (slow, imperceptible movement over long periods)
```

### Density distribution

Particles are not evenly distributed. They form a loose human-figure density — denser in the upper-center (head region), slightly denser mid-canvas (torso), sparser toward edges. This is achieved by a gaussian distribution centered slightly above canvas-center, not by any actual face/body detection.

The figure is **never recognizable**. It should feel like looking at a face through frosted glass — the *sense* of a presence, not a portrait.

If asked: there is no face here. It's just density.

### Erosion rendering

Each frame, the particle system calculates:

```
erosionFactor = (totalActiveSeconds / LIFESPAN_SECONDS) + gapErosionAccumulated
```

Particles with index > (totalParticles × (1 - erosionFactor)) are not rendered. The cutoff advances from the edges inward — not randomly, not from top-to-bottom — **from the periphery inward**, so the center (the densest, most "present" region) erodes last.

---

## Inactivity States

These are not modes. They are conditions the site discovers about itself on load.

### Fresh (< 1hr gap)
No visual change from last session. Breathing continues at normal rate.

### Absent (1hr – 2wks)
Particle drift slows by 30%. Background shifts 15% toward neutral on load over 60s. No other change.

### Cold (2wks – 6 months)
Background shifts to cold palette over 90s. Particle movement slows to 40% of normal. Faint horizontal scan artifacts appear at canvas edges — 1px wide, 10–20% opacity, appearing randomly every 8–15 seconds, lasting 2–3 seconds. These look almost like monitor artifacts.

### Abandoned (6 months+)
Immediate: one canvas quadrant (top-left) has 60% fewer particles rendered — it looks hollow.
Over 120s on load: background shifts fully to abandoned palette.
Particle movement: 15% of normal. Drift is still visible but barely.
Sound: ambient hum is absent. Only occasional brown noise.

---

## Memory Scars

On every visit, before the canvas renders, 4–6 random coordinate pairs are appended to a `visitScars` array in localStorage. This array is never cleared.

During particle placement, any particle within 12px of a scar coordinate has its maximum opacity reduced by 15%. After 15+ visits, clusters of scars overlap enough to create faint "burn" topology — slightly darker, slightly emptier regions that accumulate over time.

The user should never think "oh that's a feature." They should think "this looks slightly different than I remember."

---

## The Irreversible Moment

**Trigger condition:** `totalActiveSeconds >= 14400` (4 hours) OR `visitCount >= 30`

**Execution:**
1. Check fires once per session, 3–8 minutes after load (randomized to avoid feeling scheduled)
2. Flag `irreversibleTriggered = true` written to localStorage immediately
3. Top-left quadrant particles (x < width/2, y < height/2) begin fading
4. Fade duration: 7–9 seconds (randomized per session, same final result)
5. Easing: linear. No ease-in, no ease-out. A slow exhale, not an animation
6. After fade: that quadrant is permanently excluded from the render loop

**What the user sees:** A portion of themselves quietly disappears while they're watching. They may not notice immediately. When they do notice — they will test it. Refresh. Come back. Still gone.

**Do not:**
- Play a sound at this moment (the thud happens at irreversible trigger only if sound is active, and even then barely)
- Change the background
- Add any visual punctuation
- Log this event anywhere

---

## Sound Design

All audio via Web Audio API. Starts only after first user interaction (birthdate entry counts).

### Layers

**Layer 1: Brown noise**
```
Type:        AudioBuffer of brown noise (generate procedurally)
Gain:        -48dB (master), felt not heard
Loop:        true
Purpose:     Fills silence. Makes the space feel inhabited.
```

**Layer 2: Breathing LFO**
```
Type:        GainNode modulated by OscillatorNode
LFO rate:    0.22hz (fresh) → 0.12hz (cold) → 0hz (abandoned)
LFO depth:   ±1.5dB modulation on master gain
Purpose:     The canvas breathes. Not literally. Just barely.
```

**Layer 3: Low hum**
```
Type:        OscillatorNode, sine wave
Frequency:   38–42hz (randomized at start, fixed for session)
Gain:        -52dB
Active:      Fresh + Absent states only
Purpose:     Physical. You feel it before you hear it. Or think you do.
```

**Irreversible moment thud (one-shot):**
```
Type:        Synthesized — sine wave at 55hz, 180ms duration
Envelope:    0ms attack, 180ms decay to 0 (no sustain)
Gain:        -38dB (louder than ambient, but still quiet)
Timing:      Fires at start of quadrant fade
```

### State transitions

Gain changes between states are always over 60+ seconds — never perceptible as a mix change.

---

## Layout

### Canvas
- Position: fixed, `top: 0, left: 0, width: 100vw, height: 100vh`
- z-index: 0
- Background: set via CSS, transitions handled separately from canvas render

### First-run input
- Position: absolute center (flexbox on body, `align-items: center, justify-content: center`)
- z-index: 1
- Removed from DOM after birthdate confirmed (not just hidden)

### Everything else
There is nothing else.

---

## What Not to Build

- No loading indicator
- No progress bar or counter
- No "about" page or info modal
- No keyboard shortcuts
- No right-click menu (suppress default, return nothing)
- No social share buttons
- No analytics that slow the first paint
- No cookie banner (localStorage only, no tracking)
- No favicon that's too clever
- No scroll behavior (body: overflow hidden)
- No cursor change on hover

---

## File Structure

```
/
├── index.html          # Minimal shell. No visible content in HTML.
├── src/
│   ├── main.js         # Entry point. Init order: state → canvas → audio → loop
│   ├── state.js        # All localStorage read/write. Single source of truth.
│   ├── canvas.js       # Particle system, erosion, render loop
│   ├── audio.js        # Web Audio engine, state-based mixing
│   └── math.js         # Biometric calculations, gap classification
├── vite.config.js
└── design.md           # This file
```

---

## Performance Targets

- First paint: < 200ms (canvas visible before any JS finishes)
- 60fps maintained on mid-range hardware with 10,000 particles
- No jank on resize
- Bundle size: < 20kb gzipped
- Zero network requests after initial load

---

*Last updated: project inception. This document does not version — if the design changes, this file changes with it.*
