"""Render video/scene.html to video/cite-or-refund-demo.mp4 (1920x1080, 30 fps, 45 s).

Every frame is drawn deterministically by pausing all CSS animations and seeking them to the
frame time, then screenshotting. Needs: playwright (chromium), ffmpeg on PATH.
    python video/render.py            # full render
    python video/render.py 16.8 26.2  # stills at given seconds -> video/stills/
"""
import pathlib
import shutil
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
FPS, SECONDS = 30, 45

SEEK = """t => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = t; } }"""


def main(args):
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1920, "height": 1080})
        pg.goto((HERE / "scene.html").as_uri())
        pg.wait_for_load_state("networkidle")
        if args:
            out = HERE / "stills"
            out.mkdir(exist_ok=True)
            for s in args:
                pg.evaluate(SEEK, float(s) * 1000)
                pg.screenshot(path=str(out / f"t{float(s):05.1f}.png"))
            b.close()
            return
        tmp = pathlib.Path(tempfile.mkdtemp(prefix="cor-frames-"))
        for i in range(FPS * SECONDS):
            pg.evaluate(SEEK, i * 1000 / FPS)
            pg.screenshot(path=str(tmp / f"f{i:05d}.png"))
        b.close()
    out = HERE / "cite-or-refund-demo.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", str(tmp / "f%05d.png"),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-movflags", "+faststart", str(out)], check=True)
    shutil.rmtree(tmp, ignore_errors=True)
    print(out)


if __name__ == "__main__":
    main(sys.argv[1:])
