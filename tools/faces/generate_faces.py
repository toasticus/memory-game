"""Generate the face pool from tools/faces/specs.json with a free open image model.

Default model: Z-Image-Turbo (Apache-2.0, photoreal portraits, 8-step).
Runs locally on an NVIDIA card. Safe to stop and rerun: finished faces are skipped.

  tools\\faces\\.venv\\Scripts\\python tools\\faces\\generate_faces.py --limit 6      # quick test
  tools\\faces\\.venv\\Scripts\\python tools\\faces\\generate_faces.py                # every face still missing
  tools\\faces\\.venv\\Scripts\\python tools\\faces\\generate_faces.py --sheet        # contact sheets only

Every image is logged with its prompt, seed and model in tools/faces/out/log.jsonl,
so faces flagged later can be traced back to how they were made.
"""
import argparse
import json
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MODELS = {
    "zimage": {"repo": "Tongyi-MAI/Z-Image-Turbo", "steps": 9, "guidance": 0.0},
    "flux2-klein": {"repo": "black-forest-labs/FLUX.2-klein-4B", "steps": 4, "guidance": 1.0},
}
OUT_W, OUT_H = 480, 580  # matches the app's portrait frame (288 x 348), at 1.67x for sharp phone screens


def load_pipeline(name: str):
    import torch
    from diffusers import DiffusionPipeline

    cfg = MODELS[name]
    pipe = DiffusionPipeline.from_pretrained(cfg["repo"], torch_dtype=torch.bfloat16)
    vram_gb = torch.cuda.get_device_properties(0).total_memory / 2**30
    if vram_gb < 20:
        print(f"{vram_gb:.0f} GB of video memory: offloading parts of the model to system RAM (slower, still fine).")
        pipe.enable_model_cpu_offload()
    else:
        pipe.to("cuda")
    pipe.set_progress_bar_config(disable=True)
    return pipe, cfg


def to_portrait(img):
    """Center-crop to the frame's 288:348 ratio (keeping the top, where the face is) and downscale."""
    from PIL import Image

    w, h = img.size
    target = OUT_W / OUT_H
    if w / h > target:
        nw = round(h * target)
        img = img.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = round(w / target)
        top = max(0, round((h - nh) * 0.35))
        img = img.crop((0, top, w, top + nh))
    return img.resize((OUT_W, OUT_H), Image.LANCZOS)


def contact_sheets(specs, out_dir: Path):
    from PIL import Image, ImageDraw

    for region in sorted({s["region"] for s in specs}):
        files = [out_dir / region / f"{s['faceId']}-headshot.webp" for s in specs if s["region"] == region]
        files = [f for f in files if f.exists()]
        if not files:
            continue
        cols, tw, th = 10, 160, 193
        rows = (len(files) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * tw, rows * (th + 18)), "white")
        draw = ImageDraw.Draw(sheet)
        for k, f in enumerate(files):
            x, y = (k % cols) * tw, (k // cols) * (th + 18)
            sheet.paste(Image.open(f).convert("RGB").resize((tw, th)), (x, y))
            draw.text((x + 4, y + th + 2), f.stem.replace("-headshot", ""), fill="black")
        path = ROOT / "tools/faces/out" / f"sheet-{region}.jpg"
        path.parent.mkdir(parents=True, exist_ok=True)
        sheet.save(path, quality=85)
        print("Contact sheet:", path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="zimage", choices=MODELS)
    ap.add_argument("--specs", default=str(ROOT / "tools/faces/specs.json"))
    ap.add_argument("--out", default=str(ROOT / "public/content/faces"))
    ap.add_argument("--limit", type=int, default=0, help="stop after this many new faces")
    ap.add_argument("--region", nargs="*", help="one or more regions, e.g. vietnam france egypt")
    ap.add_argument("--only", nargs="*", help="face ids to (re)generate, e.g. usa-f0007")
    ap.add_argument("--force", action="store_true", help="regenerate even if the file exists")
    ap.add_argument("--sheet", action="store_true", help="only build contact sheets")
    args = ap.parse_args()

    specs = json.loads(Path(args.specs).read_text(encoding="utf-8"))
    out_dir = Path(args.out)
    if args.sheet:
        contact_sheets(specs, out_dir)
        return
    todo = [s for s in specs if (not args.region or s["region"] in args.region) and (not args.only or s["faceId"] in args.only)]
    todo = [s for s in todo if args.force or not (out_dir / s["region"] / f"{s['faceId']}-headshot.webp").exists()]
    if args.limit:
        todo = todo[: args.limit]
    print(f"{len(todo)} faces to generate with {args.model}.")
    if not todo:
        contact_sheets(specs, out_dir)
        return

    import torch

    pipe, cfg = load_pipeline(args.model)
    log_path = ROOT / "tools/faces/out/log.jsonl"
    log_path.parent.mkdir(parents=True, exist_ok=True)
    start = time.time()
    for k, s in enumerate(todo, 1):
        t0 = time.time()
        gen = torch.Generator("cpu").manual_seed(s["seed"])
        img = pipe(prompt=s["prompt"], width=s["width"], height=s["height"], num_inference_steps=cfg["steps"],
                   guidance_scale=cfg["guidance"], generator=gen).images[0]
        dest = out_dir / s["region"] / f"{s['faceId']}-headshot.webp"
        dest.parent.mkdir(parents=True, exist_ok=True)
        to_portrait(img).save(dest, "WEBP", quality=80, method=6)
        secs = time.time() - t0
        with log_path.open("a", encoding="utf-8") as log:
            log.write(json.dumps({"faceId": s["faceId"], "image": "headshot", "model": cfg["repo"], "steps": cfg["steps"],
                                  "seed": s["seed"], "prompt": s["prompt"], "seconds": round(secs, 1),
                                  "bytes": dest.stat().st_size}) + "\n")
        eta = (time.time() - start) / k * (len(todo) - k)
        print(f"[{k}/{len(todo)}] {s['faceId']} {secs:.1f}s, {dest.stat().st_size // 1024} KB, about {eta / 60:.0f} min left")
    contact_sheets(specs, out_dir)


if __name__ == "__main__":
    main()
