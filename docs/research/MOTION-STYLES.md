# Motion styles used by popular channels

Status: research notes, 2026-12-09 (statuses updated after MPF 1.1). Feeds the package backlog for this library.

## How this was researched, and how far to trust it

Web research on editing breakdowns of popular YouTube, TikTok and Reels creators. Most published
breakdowns come from editing-tool vendors and freelancers, not from the channels themselves, so the numbers
below (cut rate, zoom amount) are **working values for our presets, not measurements of the channels**.
Before a package is marketed as "X-style", check the values against a few of that channel's real videos
frame by frame. Channel names are used here only to describe a style. They must not appear in package
names or store copy.

## Style catalogue

| # | Style | Where it shows up | Motion signature (our preset values) | Library status |
|---|---|---|---|---|
| 1 | **Punch-in jump cut** | Talking-head and podcast clips (Hormozi, Ali Abdaal school) | Hard cut from 1.00× to about 1.10–1.20× on the same shot to land a line; no easing; every 1–5 s | ✅ `mtl.punch-in-cut` |
| 2 | **Slow push-in (Ken Burns)** | Documentaries and video essays (Johnny Harris, Vox-style explainers) | 3–6 s, 1.00× → 1.08–1.15×, sine ease in/out, barely noticeable | ✅ `mtl.slow-push-in` |
| 3 | **Zoom-out reveal** | Travel, vlog and product intros | 1–2 s, 1.6–2.0× → 1.00×, cubic ease-out | ✅ `mtl.zoom-out-reveal` |
| 4 | **Beat bump** | Beat-synced Reels / TikTok montages | Snap to 1.05–1.10× on the kick, ease out over ~0.4 s, repeat per beat | ✅ `mtl.beat-bump` (120 BPM) |
| 5 | **Zoom (punch-through) transition** | Retention-edited YouTube, CapCut "cinematic zoom" | Ease-in to ~2× on clip A, cut at peak, ease-out of clip B; 0.5–1 s | ✅ `mtl.smooth-zoom-transition` |
| 6 | **Whip pan / swipe** | Lifestyle and fashion short-form | 6–10 frames of fast horizontal travel with heavy motion blur across the cut | ✅ `mtl.whip-pan-transition` (MPF 1.1) |
| 7 | **Ken Burns pan / drift** | Documentaries | Slow diagonal drift combined with the push-in | ✅ `mtl.ken-burns-drift` (MPF 1.1) |
| 8 | **Slide-in with blur** | Johnny Harris-style photo entrances | Photo drops in from the top, blurred while moving, settles sharp | ✅ `mtl.photo-slide-in` (MPF 1.1) |
| 9 | **Spin transition** | CapCut trend lists | 180–360° rotation with zoom across the cut | ⏳ in MPF 1.1, but ComfyUI core has no arbitrary rotation node |
| 10 | **Fade / dip blend** | Storytelling and cinematic edits | Cross-dissolve or dip-to-black/white, 8–16 frames | ✅ `mtl.crossfade-transition`, `mtl.dip-to-black-transition` (MPF 1.1) |
| 11 | **Velocity / speed ramp** | Montage and car/dance edits | Slow → fast → slow time remap on a video clip | ⏳ needs video inputs (MPF 1.0 inputs are images) |
| 12 | **Glitch / RGB split** | High-energy edits | 2–6 frames of channel offset, flicker and slice displacement | ⏳ needs per-channel offset; may need a custom node |
| 13 | **Camera shake** | Impact moments, hype edits | Short, decaying random offset (and slight rotation) | ✅ `mtl.camera-shake` (MPF 1.1, translation only; rotation blocked as above) |
| 14 | **Film texture: grain, light leak, burn, gate weave** | Documentary texture (Johnny Harris), analogue-look Reels | Overlay assets blended over footage; subtle frame jitter | ⏳ needs overlay assets + blend modes + `opacity` |
| 15 | **Word-by-word captions** | Hormozi-style shorts | 2–4 words on screen, active word highlighted, pop-in scale | ⏳ text animation category; needs a text renderer |
| 16 | **Parallax (2.5D photo)** | Vox-style explainers | Foreground cut-out moves faster than background | ⏳ needs layer masks and `position` |

Pacing context: retention editing (MrBeast era) used cuts every few seconds, but MrBeast said in March 2024
that his channel was slowing down and letting scenes breathe. Fast punch-ins and bumps remain standard in
short-form; long-form is moving towards slower, story-led cuts. That supports offering both a "short-form
energy" pack and a slower "documentary" pack.

## What blocks the rest of the catalogue

MPF 1.1 (approved 2026-12-09, see `docs/standards/MPF-1.1.md`) added position, rotation, opacity and layer
stacking. Ten of the 16 styles are now built. What remains:

1. **Rotation in ComfyUI** (spin transitions, rotating shake): no core node rotates by an arbitrary angle, so this
   needs a vetted custom node. Needs approval.
2. **Per-channel offsets** (glitch / RGB split): check whether core nodes can split and shift channels before
   proposing a custom node.
3. **Video inputs** (speed ramps): MPF inputs are still images.
4. **Overlay assets with blend modes** (film grain, light leaks, burns): paid-asset candidates; rights must be
   cleared before anything public.
5. **Text rendering** (word-by-word captions) and **masks** (2.5D parallax).

## Sources

- [Tubefilter: MrBeast editing style and cut counts (2024)](https://tubefilter.com/2024/03/04/mrbeast-editing-style-number-of-cuts-per-video/)
- [Gigazine: retention editing / "Beastification" may be ending (2024)](https://gigazine.net/gsc_news/en/20240403-retention-editing-beastification-may-be-end)
- [Wikipedia (via Wikiwand): MrBeastification](https://www.wikiwand.com/en/articles/MrBeastification)
- [CapCut: trending transitions 2026](https://www.capcut.com/help/capcut-transitions) (vendor list)
- [CapCut: latest editing trends 2026](https://www.capcut.com/help/latest-capcut-editing-trends) (vendor list)
- [Motion Array: Johnny Harris-style editing tips](https://blog.motionarray.com/?p=23005)
- [Choppity: Alex Hormozi style](https://www.choppity.com/tools/recreate-video-editing-style/alex-hormozi/) and [Ali Abdaal style](https://www.choppity.com/tools/recreate-video-editing-style/ali-abdaal/) (vendor pages, unverified numbers)
- [Riverside: Hormozi-style videos](https://riverside.fm/blog/hormozi-style-videos)
- [Skillshare: Motion Graphics with Kurzgesagt, Part 1](https://www.skillshare.com/en/classes/Motion-Graphics-with-Kurzgesagt-%E2%80%93-Part-1/631970755)
- [Digital Camera World: film-look apps as a 2026 answer to AI imagery](https://www.digitalcameraworld.com/tech/apps/are-film-photography-apps-that-add-blur-and-grain-to-perfect-photos-the-2026-antidote-to-ai-imagery)
