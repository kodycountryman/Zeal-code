# Exercise GIF cleanup worksheet

> Historical worksheet. For every new exercise, follow the [permanent style guide](../animation-production/STYLE_GUIDE.md) and [production workflow](../animation-production/README.md). Earlier creative directions below are retired.

Goal: replace the current exercise animations with cleaner, higher-resolution ones that match the Zeal+ look.

## STOP: rights check result (2026-12-01)
The current GIFs are **ExerciseDB** animations (downloaded Apr 4 2026 by `scripts/migrate_exercise_gifs.js`, re-hosted in our Supabase bucket `exercise-gifs`). I read ExerciseDB's Terms of Use. Key points:
- "All rights are reserved by AscendAPI": the GIFs and images are their exclusive property.
- The license is only for paid subscribers and only while subscribed.
- **Strict storage prohibition:** no storing GIFs or images on servers or cloud storage; real-time fetch only, cache at most 1 hour. Bulk downloading is prohibited.
- No creating backups or copies, no redistributing, and no "derivative works that incorporate API content beyond active subscription". When a subscription ends, derivatives must be removed.

What that means:
1. **Our current setup (download, then host in our own bucket) is against these terms** unless we hold a separate paid or custom license. I could not find one in the repo.
2. **Cleaning, upscaling or restyling their GIFs would create derivative works.** So this worksheet must NOT be used on the ExerciseDB frames.
3. MuscleWiki's API terms (read the same day) are just as strict: no downloading, no storing, no re-encoding or altering the video, no use to train AI.

The cleanup plan below is still good, but only for **art we have the right to use**. Options, best first:
- **A. Original art:** new frames drawn from scratch from our own how-to text and pose descriptions (never from their frames). We own the result.
- **B. A properly licensed pack:** a one-time paid commercial license (ExerciseDB lists one on Gumroad; read its license text first) that allows storing and modifying.
- **C. Public-domain images:** the `free-exercise-db` dataset is described as public domain (still start/end images). Check its license file, then restyle.
- **D. Decision for the existing 168 GIFs** (owner call): keep for now, replace gradually, or remove from the app until a license is in place.

## Where the current GIFs come from (found 2026-12-01)
- 168 of 267 exercises have a GIF (`docs/gif-cleanup-list.csv`). 99 have none (`docs/gif-missing-list.csv`).

## Why one-by-one in chat is the hard way
A GIF is 20 to 40 still frames. A chat image tool restyles each frame a little differently, so the figure "wobbles" when frames are put back together. Plan for that:

1. **Preferred (consistent, no wobble):** run a deterministic upscaler on every frame (for example Real-ESRGAN) on this Mac, then rebuild the animation. Same result for every frame.
2. **ChatGPT key frames (chosen):** 3 frames per exercise (start, middle, end), drawn from our own description, to define the look. Then either (a) animate between them, or (b) use them as a reference and re-render the full sequence.
3. Keep every output at the same size, background and framing so the whole library looks like one set.

## Step 0: lock the look first (owner note 2026-12-01)
Before any exercise, ask ChatGPT for **1 or 2 different "3D model styles"** that match Zeal+'s clean, high-aesthetic look (for example: A) soft matte clay mannequin, B) smooth glossy studio figure). Same neutral pose for both, plain background, Zeal orange `#f87116` on the working muscle.
1. Pick ONE winner. Save it as the **anchor image** (`gif-work/_style/anchor.png`) plus a short **style card** (body shape, proportions, skin/material, lighting angle, camera angle, background, orange highlight rule), copied word for word from ChatGPT's own description of the winner.
2. Every exercise prompt starts with the style card and attaches the anchor image, so the figure cannot drift.
3. Drift check: after every 10 exercises, put 3 random exercises side by side with the anchor. Same body, same light, same camera, or redo those frames.
4. Keep the same ChatGPT conversation per batch where possible; if a new chat is needed, re-paste the style card and re-attach the anchor first.
5. The style is not changed mid-project. A new look means redoing the finished exercises, so decide at the pilot (20 exercises).

## Style target (edit this before starting)
- Square, 1:1, about 1080 x 1080, then exported at 540 x 540 for the app.
- Plain light background (we currently show them on a white card), or transparent if you want them to sit on the dark cards.
- Same body model in every exercise, same muscle highlight colour. Zeal orange `#f87116` for the working muscle.
- No text, no watermark, no logos.
- Clean edges, no blur, no extra limbs, correct equipment.

## Process, per exercise
1. I give you the exercise name, working muscle, equipment and its how-to steps (all written by us).
2. You paste the prompt below into ChatGPT with those details. Do not attach ExerciseDB or MuscleWiki frames.
3. You save the result back to the folder `gif-work/<exercise_id>/`.
4. I check the frames, rebuild the animation, and swap the URL after you approve.
Track progress in the `status` column of `docs/gif-cleanup-list.csv`: `todo` -> `frames` -> `styled` -> `rebuilt` -> `approved` -> `live`.

## Paste-ready ChatGPT prompt
```
I'm cleaning up exercise animations for a fitness app called Zeal+. I will send you one exercise at a time with a written pose description. Do not copy any existing artwork; draw original frames.

For each exercise:
- Exercise name: {NAME}
- Working muscle (highlight in orange #f87116): {PRIMARY_MUSCLE}
- Equipment: {EQUIPMENT}
- Pose description (from our how-to steps): {HOW_TO_STEPS}

Draw three frames (start, middle, end) from scratch at 1080x1080, square, from the pose description above, with:
- a clear side or three-quarter camera angle that shows the movement,
- a plain white background,
- clean sharp edges, smooth shading, no blur, no noise,
- the same male body model for every exercise,
- only the working muscle highlighted in orange,
- the correct equipment, drawn cleanly,
- no text, no watermark, no logos.

Return the three frames separately, same size, same framing, same figure position in all three. If you are unsure about a pose, ask instead of guessing.
Wait for my next exercise after each one.
```

## Batch format to paste after the prompt
Paste five at a time, then the attached frames:
```
1. Barbell Back Squat | quads | barbell
2. Goblet Squat | quads | dumbbell
3. Barbell Bench Press | chest | barbell
4. Dumbbell Bench Press | chest | dumbbell
5. ...
```
The full list with links is in `docs/gif-cleanup-list.csv`.

## Order of work (suggested)
1. The 20 most popular exercises (by `style_popularity`) as a pilot. Decide on the look before doing more.
2. The rest of the 168 that already have a GIF.
3. The 99 that have none (new media, so the rights question matters even more).
