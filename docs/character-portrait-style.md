# Character Portrait Style

This document is the project-facing summary for character avatar portraits. The operational generation and QA workflow lives in `.codex/skills/wuxia-avatar-portrait-pipeline/`.

## Current State

The game uses the approved v10 set of 20 portraits. For each gender, scores 0, 2, 4 and 6 have one portrait each. Scores 8 and 10 have three each. The canonical 1254×1254 PNGs are in `docs/assets/character-portraits/wuxia-avatar-beauty-scale-v10/originals/`, and the 512×512 WebP game images are in `client/public/portraits/`.

The creation preview, desktop header and character panel select portraits by gender and the existing even-score mapping (odd scores round up; scores are clamped to 0–10). For a given name, the variant is chosen deterministically and stays the same across reloads. Old saves without a gender use the new style with the earlier score-only fallback's presentation: male-looking 0/2 and female-looking 4/6/8/10. The client loads portrait images on demand instead of preloading all variants.

Originals use `beauty-<gender>-<score>-<variant>-source.png`. Game images use `beauty-v10-<gender>-<score>-<variant>.webp`. To rebuild them, convert each original to RGB, resize to 512×512 with Lanczos resampling, and encode to WebP at quality 82 (Pillow/libwebp method 6).

| Score | Female variants in file order | Male variants in file order |
| --- | --- | --- |
| 8 | 回眸, 灵动（齐刘海长直发）, 沉静（低束直发） | 回眸, 爽朗, 温润 |
| 10 | 清冷, 明艳, 温柔 | 清冷, 风流, 沉静 |

The v4 reference originals remain locked in:

`docs/assets/character-portraits/wuxia-avatar-beauty-scale-v4/originals/`

Do not crop, redraw, downsample, overwrite, or replace the v4 originals unless the user explicitly provides a replacement for that exact score. Any further style or identity change starts a new iteration.

Only full-size originals are stored as canonical assets. Thumbnail folders, contact sheets, preview grids, and rejected candidates are disposable QA artifacts and should not be treated as source assets.

## Previous V8 and V9 Originals

The v8 and v9 full-size PNGs remain in their respective `wuxia-avatar-beauty-scale-v8/originals/` and `wuxia-avatar-beauty-scale-v9/originals/` folders under `docs/assets/character-portraits/`. Each gender and score in these sets uses variants `01`–`04`.

The generation prompts, brush sample, contact sheets and QA notes are under `harness/portrait-generation/jobs/v8-coarse-ink/` and `harness/portrait-generation/jobs/v9-beauty/`.

## Previous V7 Originals

| Score | Female | Male |
| --- | --- | --- |
| 0 | [Original](./assets/character-portraits/wuxia-avatar-beauty-scale-v7/originals/beauty-female-00-source.png) | [Original](./assets/character-portraits/wuxia-avatar-beauty-scale-v7/originals/beauty-male-00-source.png) |
| 2 | [Original](./assets/character-portraits/wuxia-avatar-beauty-scale-v7/originals/beauty-female-02-source.png) | [Original](./assets/character-portraits/wuxia-avatar-beauty-scale-v7/originals/beauty-male-02-source.png) |
| 4 | [Original](./assets/character-portraits/wuxia-avatar-beauty-scale-v7/originals/beauty-female-04-source.png) | [Original](./assets/character-portraits/wuxia-avatar-beauty-scale-v7/originals/beauty-male-04-source.png) |
| 6 | [Original](./assets/character-portraits/wuxia-avatar-beauty-scale-v7/originals/beauty-female-06-source.png) | [Original](./assets/character-portraits/wuxia-avatar-beauty-scale-v7/originals/beauty-male-06-source.png) |
| 8 | [Original](./assets/character-portraits/wuxia-avatar-beauty-scale-v7/originals/beauty-female-08-source.png) | [Original](./assets/character-portraits/wuxia-avatar-beauty-scale-v7/originals/beauty-male-08-source.png) |
| 10 | [Original](./assets/character-portraits/wuxia-avatar-beauty-scale-v7/originals/beauty-female-10-source.png) | [Original](./assets/character-portraits/wuxia-avatar-beauty-scale-v7/originals/beauty-male-10-source.png) |

The v7 generation prompts, contact sheet and QA notes remain under `harness/portrait-generation/jobs/v7-unified/`.

## Locked V4 Originals

| Score | Face/personality target | Canonical original |
| --- | --- | --- |
| 0 | abstract comedy Jianghu face, lopsided zero-attractiveness gag | ![Beauty score 0 v4 original](./assets/character-portraits/wuxia-avatar-beauty-scale-v4/originals/beauty-score-00-source.png) |
| 2 | human-ish comic crooked face, foolish smug grin | ![Beauty score 2 v4 original](./assets/character-portraits/wuxia-avatar-beauty-scale-v4/originals/beauty-score-02-source.png) |
| 4 | cute pure herb-runner type, clear freckles and slightly upturned nose, still harmonious | ![Beauty score 4 v4 original](./assets/character-portraits/wuxia-avatar-beauty-scale-v4/originals/beauty-score-04-source.png) |
| 6 | pleasant tea-house disciple, clear open smile, balanced normal appeal | ![Beauty score 6 v4 original](./assets/character-portraits/wuxia-avatar-beauty-scale-v4/originals/beauty-score-06-source.png) |
| 8 | fox-like inn spy, teasing smirk, sly charm | ![Beauty score 8 v4 original](./assets/character-portraits/wuxia-avatar-beauty-scale-v4/originals/beauty-score-08-source.png) |
| 10 | high-cold immortal sword disciple, direct cold gaze, top-tier facial harmony | ![Beauty score 10 v4 original](./assets/character-portraits/wuxia-avatar-beauty-scale-v4/originals/beauty-score-10-source.png) |

## Visual Style

- Square `1:1` parchment avatar portrait.
- Rough old Chinese wuxia mobile-game portrait feeling.
- Thick uneven black ink brush lines, dry-brush texture, controlled roughness.
- Muted flat watercolor on pale, low-saturation grey-ivory rice paper in v8; the locked v4 references use aged tan paper.
- Low detail: broad solid ink hair masses, not individually drawn strands; expressive facial marks and a few bold costume folds. The v9 high-score portraits use slightly more expressive eyes and muted facial washes while keeping the coarse hair and ink style.
- Jianghu clothing only: cloth robes, collars, scarves, simple hairpins, small weapon hints when needed.
- No UI frame, text, watermark, logo, scenery, modern props, 3D render, photorealism, polished anime cleanup, or ornate fantasy armor.

## V5+ Hard Composition Rules

The locked v4 originals are exempt from later framing rules. For any new v5+ portrait:

- Face plus hair should occupy about `84-90%` of the square height.
- Clothing should be only a narrow collar strip plus tiny shoulder hints in the bottom `6-12%`.
- Explicit over-shoulder or back-turn views may allow collar/shoulder mass up to `18%`, but must still read as a head-and-collar avatar.
- Do not show chest, torso mass, waist, broad shoulders, arms, hands, forearms, elbows, full sleeves, or action-pose limbs.
- Do not erase clothing into a floating head; preserve neck, neckline, collar, and tiny shoulder tips.
- Do not crop off hair buns, ornaments, chin, or shoulder tips.

## Angle And Face Diversity

Avoid letting a set collapse into repeated same-side 45-degree half-profile portraits. For any group of three or more portraits, require at least two clearly different angle families, such as:

- strict symmetrical front
- near-front with downward tilt
- slight top-down front
- slight low-angle front
- lifted chin with direct gaze
- reverse-direction over-the-shoulder
- turned head that is not the same default 45-degree view

Beauty and personality must come from facial structure and expression, not clothing luxury. Vary face shape, eyes, brows, nose, mouth, expression, hair silhouette, and angle between nearby scores.

## Score Semantics

- `0`: abstract comedy gag, almost non-attractive, still parchment ink style.
- `2`: human-ish comic distortion, intentionally goofy and unattractive.
- `4`: pleasant and naturally cute or handsome, with an ordinary, approachable face.
- `6`: clearly pleasant and attractive, with a distinct expression and personality.
- `8`: clearly beautiful with distinct charm, such as sly, fox-like, lively, or teasing.
- `10`: strongest facial harmony and presence, cold, iconic, commanding, or immortal-like.

The v4 locked set currently covers scores `0`, `2`, `4`, `6`, `8`, and `10`. Missing odd scores should be generated in a later iteration instead of filled by resurrecting discarded exploration assets.

## Prompt Source

Use the prompt template and strict blocks in:

`.codex/skills/wuxia-avatar-portrait-pipeline/references/v4-style-lock.md`

Use the strict composition and angle blocks in that reference, with the current v8 palette, coarse detail level and score guidance above when making a v8-style derivative. Every new prompt should include:

- `STRICT COMPOSITION`
- one applicable `STRICT ANGLE` block
- a face-diversity line explaining how this character differs from nearby portraits

## QA Policy

Use the project skill QA script for canonical sets:

```bash
.codex/skills/wuxia-avatar-portrait-pipeline/scripts/qa-portrait-set.sh \
  --out harness/portrait-generation/jobs/<slug>/qa \
  docs/assets/character-portraits/<iteration>/originals/*.png
```

Inspect the contact sheet and any questionable image manually. Reject or regenerate if the portrait fails square-ratio, crop safety, rough brushwork, head-and-collar framing, upper-body limits, angle diversity, face diversity, or score/personality intent.

Run `npm --prefix client run test:portraits` to check score rounding, stable variant selection and the presence of all 20 game images.

Do not document local generated-image cache paths or temporary paths. Project docs should use repository-relative paths only.
