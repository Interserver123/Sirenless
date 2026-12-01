# Sirenless — Design Principles

> **Night watch at sea.** A dark, calm ocean. One warm lantern. A horizon you can measure yourself against.
> Everything is quiet until something is true enough to deserve your attention.

The references collected for this project (bright multi-color CRM boards, pastel learning dashboards, teal productivity kits, an orange session timer) are well made, but they're built to *engage*. Sirenless is built to *disengage you from everything except the work*. So we keep three ideas from them and reject the rest:

| Kept (as an idea, not a look) | Rejected |
|---|---|
| One huge number carries the screen (score, timer) | Rainbow stat tiles: four saturated colors competing for attention |
| A single dark "hero" card can anchor a light layout; we invert this: one *lit* element anchors a dark layout | Avatars, badges, notification dots: social noise has no place in a focus tool |
| The timer as the whole screen during a session | Gradients and glows used as decoration |

---

## 1. The metaphor: what's on screen and why

The name is the Ulysses pact: tie yourself to the mast so the sirens can't steer you. The interface carries that story without illustrations or kitsch:

| Element | In the UI | Why it works |
|---|---|---|
| **The Sea** | Deep, slightly warm near-black surfaces | Low arousal. Dark UI cuts luminance-driven stimulation and glare in long evening sessions. |
| **The Lantern** | One warm amber light: the single most important action on a screen | Your eye finds the only warm point in a cool field instantly (isolation effect). |
| **The Horizon** | A thin line showing where you *should* be (expected progress) | Pace is the core metric. Showing the gap beats showing a percentage alone. |
| **The Mast** | A vertical spine through the day timeline, with sessions hung on it | Your day reads as one committed line, not a scattered list. |
| **The Siren** | A distinct magenta used *only* for things that pull you away: urges, broken sessions, tamper events | The enemy gets its own color, so you learn to recognize it. |
| **The Tide** | Calm teal: focus state, links, progress fills | Cool hues support sustained attention without alarm. |

---

## 2. Color system

Every text pair below was checked against WCAG 2.x. Body text ≥ 4.5:1, large numerals ≥ 3:1, input borders ≥ 3:1.

| Token | Hex | Role | Contrast |
|---|---|---|---|
| `ink` | `#0A0D12` | App background (the sea) | — |
| `hull` | `#11151C` | Cards, sidebar | — |
| `deck` | `#181D26` | Raised: inputs, hover, selected | — |
| `rope` | `#252B36` | Hairline dividers (decorative only) | — |
| `rope-strong` | `#646D80` | Input and control borders | 3.0:1 on deck |
| `foam` | `#EDE6DA` | Primary text: warm off-white, never pure white | 14.8:1 on hull |
| `mist` | `#949AA6` | Secondary text, labels | 6.5:1 on hull |
| `lantern` | `#F0A93B` | **The one primary action per screen**, the score | 9.1:1 on hull; ink on lantern 9.7:1 |
| `tide` | `#3BB8A9` | Focus state, progress fills, links | 7.5:1 on hull |
| `kelp` | `#69C38A` | On track | 8.5:1 on hull |
| `coral` | `#E87458` | At risk (not pure red; see §6) | 6.2:1 on hull |
| `siren` | `#E04A7E` | Distraction: urges, broken or tampered sessions | 4.8:1 on hull |
| `iris` | `#9A8CF2` | Life-area color (Skills) | 6.5:1 on hull |
| `sand` | `#CDB78E` | Life-area color (Reading) | 9.4:1 on hull |

**Life areas** (categorical, chosen to stay distinct for common color-vision deficiencies and always paired with a label, never color alone):
Professional `lantern` · Academic `tide` · Skills `iris` · Reading `sand` · Health `kelp`.

### Color rules
1. **One lantern per screen.** If two things are amber, neither is important.
2. **Status colors only mean status.** Kelp/amber/coral appear only for pace (on track / behind / at risk).
3. **Siren is reserved.** It's never decorative, and never used for normal errors (form errors use coral).
4. **No pure white, no pure black.** Pure white on near-black causes halation (text appears to bleed), which people with astigmatism commonly report. Warm off-white reads softer on long evenings.
5. **No gradients for decoration.** The one allowed gradient is the horizon fade under the 30-day tide chart.

---

## 3. Typography

| Use | Face | Why |
|---|---|---|
| Display numerals and headings (score, timer, page titles) | **Instrument Serif** | An editorial serif makes the important numbers feel like a ledger, not a game. It's rare in productivity apps, so it identifies the brand on sight. |
| Interface text | **Inter** (variable) | Excellent small-size legibility; tabular figures available. |
| Timers, times, counts | **JetBrains Mono** (tabular) | Digits don't jitter while counting down. |

Fonts are bundled with the app (offline-first; no Google Fonts requests from a desktop app).

Scale (px): 12 · 14 · 16 · 20 · 28 · 40 · 64 · 112 (timer). Line height 1.5 for body, 1.05 for display numerals. Labels are sentence case; no ALL CAPS paragraphs.

---

## 4. Layout and shape

- **8-pt grid.** Spacing 4 · 8 · 12 · 16 · 24 · 32 · 48.
- **Radius:** 12 (controls), 18 (cards), 28 (hero surfaces). Consistent radii read as one system.
- **Depth through tone, not shadows.** Ink → hull → deck. Shadows on dark UI look muddy, so we use one hairline `rope` edge and a 1-px top highlight instead.
- **Density is calm.** Max 3 information groups above the fold on any screen (Hick's law: decision time grows with the number of choices).
- **Mobile parity.** Every screen works at 360 px. The sidebar becomes a bottom rail with at most 5 destinations.

---

## 5. Principles (each with its evidence)

**1. One next stroke.** Every screen answers "what do I do now?" with a single lit action. *Hick–Hyman law* (fewer choices, faster decisions); the *isolation (Von Restorff) effect* makes the lantern findable.

**2. Calm until true.** Color, motion and sound are spent only on information that changes a decision. A dashboard where everything is highlighted teaches you to ignore it (the signal-to-noise problem behind alarm fatigue).

**3. Show the horizon, not just the progress.** Progress bars always carry an *expected-by-today* marker. People speed up as they see the goal get closer (*goal-gradient effect*, Kivetz, Urminsky & Zheng 2006), and pre-filled progress increases completion (*endowed progress effect*, Nunes & Drèze 2006). Pace makes both honest.

**4. Friction is a feature, aimed carefully.** Good actions are one click; leaving a session takes a 3-minute wait plus a reason. Behavior happens when motivation, ability and a prompt line up (*Fogg Behavior Model*), so we lower ability for the bad path and raise it for the good path.

**5. Empty the mind, then the work.** The distraction parking lot is always visible during a session. Unfinished goals intrude on attention (*Zeigarnik effect*), and simply writing a concrete plan for them reduces those intrusions (*Masicampo & Baumeister 2011*).

**6. Single-tasking is the interface.** Focus mode hides navigation, dims every color except tide, and shows only the task, the timer and the parking lot. Switching tasks leaves *attention residue* that hurts the next task (*Leroy 2009*).

**7. If-then, not to-do.** Habits are written as "At [time] in [place], I will…". *Implementation intentions* reliably raise follow-through (*Gollwitzer 1999*).

**8. Identity over streaks.** Streaks motivate until they break, then they demotivate. We count *votes for an identity* ("23 votes for: I am an engineer") and use "never miss twice" instead of resetting to zero.

**9. Loss framing: short, factual, never shaming.** Losses weigh roughly twice as much as gains (*prospect theory*, Kahneman & Tversky), so "45 min of reels = 1 physics chapter" works. Shame lowers motivation, so the coach states facts and the next step, never insults.

**10. End well.** People judge an experience mostly by its peak and its end (*peak–end rule*, Kahneman et al. 1993). Every session ends on a short, earned moment: minutes added, the progress bar moving. The nightly review opens with wins before misses.

---

## 6. A note on color psychology (honest version)

Color effects are real but **smaller and more context-dependent than design blogs claim**, and several famous findings replicate weakly. So we use color mainly for *information* (contrast, isolation, consistent meaning) and only lightly for *mood*:

- Red has been linked to avoidance motivation and worse performance on achievement tasks (*Elliot et al. 2007*). We avoid red for normal states and use a softer coral only for "at risk".
- Some studies find red helps detail tasks and blue helps creative ones (*Mehta & Zhu 2009*), but results are mixed, so we don't rely on them.
- Dark interfaces lower overall screen luminance at night. They aren't automatically "more focused"; low clutter does that work.

---

## 7. Motion

- **Purposeful only:** state changes (session start, progress gained, lock). 180–260 ms, ease-out.
- **The breath:** during focus, an optional ring around the timer expands and contracts at **6 breaths/min** (a slow-breathing rate associated with calmer arousal). Off by default; never flashes.
- **No confetti, no bounce, no slot-machine reveals.** Variable rewards build compulsion, which is exactly what we're fighting.
- Respect `prefers-reduced-motion`: all motion collapses to instant state changes.

---

## 8. Voice

Strict coach. Second person, present tense, numbers first, under 20 words.

| Instead of | Write |
|---|---|
| "Great job! Keep it up! 🎉" | "52 min logged. Physics is 4 days ahead of pace." |
| "Oops, you haven't completed this yet" | "Needs 48 focus min. You have 25." |
| "Are you sure you want to leave?" | "Leaving breaks this session. Wait 3:00, then write why." |

No emoji in the interface. Bangla and English input are both accepted; the interface is English.

---

## 9. Signature screens

- **Dashboard:** one serif score in lantern, the Horizon chart (30-day tide line against the pace line), area cards as quiet hull tiles with a single status word.
- **Today:** the Mast, a vertical timeline with session blocks hung on it; the next block is the only lit element.
- **Focus room:** a full-bleed scene (night sea with moonlight on the water, rain on glass, aurora, dusk, abyss, or your own photo under a legibility scrim) with one of three timer faces: *Ring*, *Monolith* (giant mono digits) or *Horizon* (a dot crossing the horizon line). Controls sit in a floating dock that fades after 3 s of stillness. Notes, tutorials and the emergency exit live in a side drawer, so nothing but the work is on screen. Ambient sound is synthesised on the device (rain, sea, wind, fire, brown/pink noise, "night pads" generative music): no files, no licences, works offline, mixable, always fades in and out so nothing ever startles. Scene motion is slow and low-amplitude, and stops under `prefers-reduced-motion`.
- **Guardian:** a status line ("Guardian armed · 18 rules · last heartbeat 9 s ago"), the rules list with pending changes shown as "takes effect in 23 h".

---

## 10. Do and don't

| Do | Don't |
|---|---|
| One lantern action per screen | Several "primary" buttons |
| Status color plus a word ("behind") | Color alone |
| Serif numerals for the things that matter | Serif for body text |
| Tone steps for depth | Drop shadows, glassmorphism |
| Plain, dated facts in warnings | Exclamation marks, guilt |
