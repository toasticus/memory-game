# Face generation (on your own PC)

Faces are made once, locally, with a free open model: **Z-Image-Turbo** (Apache-2.0), run through Hugging Face `diffusers`. About 400 headshots (200 USA, 200 Philippines) take roughly 20–60 minutes depending on the graphics card. The model download is about 20 GB the first time.

## Steps (Windows, PowerShell, from the repo folder)

1. One-time setup: `powershell -ExecutionPolicy Bypass -File tools\faces\setup.ps1`
2. Quick test, 6 faces: `tools\faces\.venv\Scripts\python tools\faces\generate_faces.py --limit 6`
3. Look at `public\content\faces\` and the contact sheets in `tools\faces\out\`.
4. Everything: `tools\faces\.venv\Scripts\python tools\faces\generate_faces.py` (stop and rerun any time; finished faces are skipped)
5. Redo a bad one: `... generate_faces.py --only usa-f0042 --force`
6. Commit `public/content/faces` and push; the site redeploys with the faces.

Each image is logged with its prompt, seed and model in `tools/faces/out/log.jsonl`, to trace flagged pictures back to how they were made. `--model flux2-klein` switches to FLUX.2 klein 4B (also Apache-2.0), which can later make the same-face variants from a headshot.
