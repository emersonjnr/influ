# Renderiza o HTML quadro a quadro (30 fps, 1080x1920) e junta narração + trilha.
import json, base64, os, shutil, subprocess, sys
from playwright.sync_api import sync_playwright
from script import SCENES
FPS = 30; tl = json.load(open("timeline.json")); TOTAL = tl["total"]
OUT = sys.argv[1] if len(sys.argv) > 1 else "influ-divulgacao.mp4"
shutil.rmtree("frames", ignore_errors=True); os.makedirs("frames")
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = b.new_page(viewport={"width": 540, "height": 960}, device_scale_factor=2)
    p.goto("file://" + __import__("os").path.abspath("video.html") + ""); p.wait_for_timeout(1500)
    cdp = p.context.new_cdp_session(p)
    n = int(TOTAL * FPS)
    for i in range(n):
        p.evaluate(f"seek({i / FPS})")
        d = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 93, "clip": {"x": 0, "y": 0, "width": 540, "height": 960, "scale": 2}})
        open(f"frames/{i:05d}.jpg", "wb").write(base64.b64decode(d["data"]))
        if i % 300 == 0: print("quadro", i, "/", n, flush=True)
# narração: cada fala no início da cena + LEAD
inputs, filt = [], []
for k, (key, _) in enumerate(SCENES):
    at = tl["times"][key][0] + tl["lead"]
    inputs += ["-i", f"vo/{key}.wav"]; filt.append(f"[{k}]adelay={int(at*1000)}|{int(at*1000)}[v{k}]")
mix = "".join(f"[v{k}]" for k in range(len(SCENES)))
filt.append(f"{mix}amix=inputs={len(SCENES)}:normalize=0,apad,atrim=0:{TOTAL:.3f},highpass=f=80,acompressor=threshold=-18dB:ratio=3:attack=5:release=80,volume=1.6[voice]")
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *inputs, "-filter_complex", ";".join(filt), "-map", "[voice]", "-ar", "44100", "-ac", "2", "voice.wav"], check=True)
# trilha abaixa sozinha quando a voz entra (sidechain)
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", "music.wav", "-i", "voice.wav", "-filter_complex",
    "[0]volume=0.42[m];[1]asplit[vs][vm];[m][vs]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=350[duck];[duck][vm]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.2:LRA=9[a]",
    "-map", "[a]", "-ar", "48000", "mix.wav"], check=True)
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-framerate", str(FPS), "-i", "frames/%05d.jpg", "-i", "mix.wav",
    "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", OUT], check=True)
print("OK", OUT)
