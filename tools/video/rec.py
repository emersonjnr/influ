# Motor de gravação: captura a tela em alta qualidade (CDP screencast), cursor visível,
# narração (TTS pt-BR), legendas e montagem final com ffmpeg.
import os, time, base64, json, subprocess, shutil, wave, math
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
B = "http://localhost:3000"
VOICE = os.path.join(HERE, "vits-piper-pt_BR-faber-medium/")
SPEED = 1.04

_tts = None
def tts(text, out):
    global _tts
    import sherpa_onnx, soundfile as sf
    if _tts is None:
        cfg = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(vits=sherpa_onnx.OfflineTtsVitsModelConfig(
            model=VOICE + "pt_BR-faber-medium.onnx", tokens=VOICE + "tokens.txt", data_dir=VOICE + "espeak-ng-data"), num_threads=4))
        _tts = sherpa_onnx.OfflineTts(cfg)
    a = _tts.generate(text, sid=0, speed=SPEED)
    sf.write(out, a.samples, samplerate=a.sample_rate)
    return len(a.samples) / a.sample_rate

CURSOR_JS = r"""
(() => {
  const mobile = %MOBILE%;
  const add = () => {
    if (document.getElementById('__cur')) return;
    const c = document.createElement('div'); c.id = '__cur';
    c.style.cssText = 'position:fixed;left:-100px;top:-100px;z-index:2147483647;pointer-events:none;transition:transform .08s;';
    c.innerHTML = mobile
      ? '<div style="width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(20,20,20,.28);border:3px solid rgba(255,255,255,.9);box-shadow:0 2px 10px rgba(0,0,0,.35)"></div>'
      : '<svg width="26" height="26" viewBox="0 0 24 24" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))"><path d="M4 2l15 9-7 1.6L8.6 20z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(c);
    const st = document.createElement('style');
    st.textContent = '@keyframes __rip{from{transform:scale(.3);opacity:.7}to{transform:scale(2.6);opacity:0}}.__rip{position:fixed;z-index:2147483646;pointer-events:none;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:rgba(0,178,189,.55);animation:__rip .6s ease-out forwards}' +
      '@keyframes __hl{0%,100%{box-shadow:0 0 0 0 rgba(242,41,91,0)}50%{box-shadow:0 0 0 6px rgba(242,41,91,.55)}}.__hl{animation:__hl 1.1s ease-in-out 2;border-radius:14px}';
    document.documentElement.appendChild(st);
  };
  document.addEventListener('mousemove', (e) => { add(); const c = document.getElementById('__cur'); c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
  document.addEventListener('mousedown', (e) => { add(); const r = document.createElement('div'); r.className = '__rip'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.documentElement.appendChild(r); setTimeout(() => r.remove(), 700); const c = document.getElementById('__cur'); c.style.transform = 'scale(.85)'; setTimeout(() => c.style.transform = '', 140); }, true);
  document.addEventListener('DOMContentLoaded', add);
})();
"""

class Rec:
    def __init__(self, name, viewport, dpr, out_size, mobile):
        self.name, self.viewport, self.dpr, self.W, self.H, self.mobile = name, viewport, dpr, out_size[0], out_size[1], mobile
        self.dir = os.path.join(HERE, name); shutil.rmtree(self.dir, ignore_errors=True); os.makedirs(self.dir + "/frames"); os.makedirs(self.dir + "/audio")
        self.frames = []          # (timestamp, path)
        self.segments = []        # dict(start, end, audio:[(offset, wav, text)])
        self.mouse = (viewport["width"] / 2, viewport["height"] / 2)
        self.n = 0

    # ---------- navegador ----------
    def start(self):
        self.pw = sync_playwright().start()
        self.br = self.pw.chromium.launch()
        return self

    def context(self, email=None):
        """Novo contexto (pessoa logada). O login acontece FORA da gravação."""
        if getattr(self, "cdp", None):
            try: self.cdp.send("Page.stopScreencast")
            except Exception: pass
            try: self.page.context.close()
            except Exception: pass
        ctx = self.br.new_context(viewport=self.viewport, device_scale_factor=self.dpr, is_mobile=self.mobile, has_touch=self.mobile, locale="pt-BR")
        ctx.add_cookies([{"name": "influ_cookies_ok", "value": "1", "url": B}])
        ctx.add_init_script(CURSOR_JS.replace("%MOBILE%", "true" if self.mobile else "false"))
        p = ctx.new_page()
        if email:
            p.goto(B + "/login"); p.fill("input[name=email]", email); p.fill("input[name=password]", "influ123"); p.click("button[type=submit]")
            p.wait_for_url(lambda u: "/login" not in u, timeout=30000)
        self.page = p
        cdp = ctx.new_cdp_session(p)
        def on(e):
            self.n += 1
            path = f"{self.dir}/frames/{self.n:06d}.jpg"
            with open(path, "wb") as f: f.write(base64.b64decode(e["data"]))
            self.frames.append((e["metadata"]["timestamp"], path))
            try: cdp.send("Page.screencastFrameAck", {"sessionId": e["sessionId"]})
            except Exception: pass
        cdp.on("Page.screencastFrame", on)
        cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 92, "maxWidth": self.W, "maxHeight": self.H})
        self.cdp = cdp
        p.mouse.move(*self.mouse)
        return p

    # ---------- cenas ----------
    def scene(self, lines, action, tail=0.7, lead=0.25):
        """lines: frases da narração. action(page): o que acontece na tela enquanto narra."""
        audio, off = [], lead
        for t in lines:
            k = len(self.segments) * 100 + len(audio)
            wav = f"{self.dir}/audio/{k:05d}.wav"; d = tts(t, wav)
            audio.append((off, wav, t, d)); off += d + 0.32
        dur = off - 0.32 + tail
        self.page.evaluate("1")  # garante um frame
        self.nudge()
        t0 = time.time()
        action(self.page)
        while time.time() - t0 < dur:
            self.page.wait_for_timeout(120)
        self.nudge()
        t1 = time.time()
        self.segments.append({"start": t0, "end": t1, "audio": audio})
        print(f"[{self.name}] cena {len(self.segments)}: {t1 - t0:.1f}s (narração {dur:.1f}s)")

    def nudge(self):
        """Força um frame novo (o screencast só manda quando a tela muda)."""
        x, y = self.mouse; self.page.mouse.move(x + 0.5, y); self.page.mouse.move(x, y)

    # ---------- ações humanas ----------
    def move(self, loc, steps=22):
        loc.scroll_into_view_if_needed(); self.page.wait_for_timeout(250)
        b = loc.bounding_box()
        x, y = b["x"] + b["width"] / 2, b["y"] + min(b["height"] / 2, 22)
        self.page.mouse.move(x, y, steps=steps); self.mouse = (x, y)
        return x, y

    def click(self, loc, pause=350):
        self.move(loc); self.page.wait_for_timeout(pause)
        loc.click(); self.page.wait_for_timeout(300)

    def type(self, loc, text, delay=45):
        self.click(loc); loc.press_sequentially(text, delay=delay)

    def scroll(self, dy, ms=1200):
        self.page.evaluate(f"window.scrollBy({{top:{dy},behavior:'smooth'}})"); self.page.wait_for_timeout(ms)

    def scroll_to(self, loc, offset=90, ms=1200):
        y = loc.evaluate("e => e.getBoundingClientRect().top + window.scrollY")
        self.page.evaluate(f"window.scrollTo({{top:{y} - {offset},behavior:'smooth'}})"); self.page.wait_for_timeout(ms)

    def hl(self, loc):
        loc.evaluate("e => { e.classList.remove('__hl'); void e.offsetWidth; e.classList.add('__hl'); }")

    def card(self, html):
        """Tela de título (HTML com a cara da Influ) — mostrada no navegador e gravada igual ao resto."""
        self.page.set_content(html); self.page.wait_for_timeout(200)

    # ---------- montagem ----------
    def build(self, out, subs_style):
        self.br.close(); self.pw.stop()
        frames = sorted(self.frames)
        concat, audio_parts, subs, T = ["ffconcat version 1.0"], [], [], 0.0
        for s in self.segments:
            before = [f for f in frames if f[0] <= s["start"]]
            inside = [f for f in frames if s["start"] < f[0] < s["end"]]
            seq = ([before[-1]] if before else []) + inside
            if not seq: continue
            starts = [s["start"]] + [f[0] for f in seq[1:]]
            ends = starts[1:] + [s["end"]]
            for (ts, path), a, b in zip(seq, starts, ends):
                concat += [f"file '{path}'", f"duration {max(0.001, b - a):.4f}"]
            for off, wav, text, d in s["audio"]:
                audio_parts.append((T + off, wav)); subs.append((T + off, T + off + d, text))
            T += s["end"] - s["start"]
        concat.append(f"file '{seq[-1][1]}'")
        open(f"{self.dir}/list.txt", "w").write("\n".join(concat))
        # vídeo a 30 fps constantes
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", f"{self.dir}/list.txt",
                        "-vf", f"scale={self.W}:{self.H}:force_original_aspect_ratio=decrease,pad={self.W}:{self.H}:(ow-iw)/2:(oh-ih)/2:color=white,fps=30,format=yuv420p",
                        "-c:v", "libx264", "-preset", "medium", "-crf", "20", f"{self.dir}/video.mp4"], check=True)
        # áudio: cada frase no seu tempo
        inputs, filters = [], []
        for i, (at, wav) in enumerate(audio_parts):
            inputs += ["-i", wav]; filters.append(f"[{i}]adelay={int(at * 1000)}|{int(at * 1000)}[a{i}]")
        mix = "".join(f"[a{i}]" for i in range(len(audio_parts)))
        filters.append(f"{mix}amix=inputs={len(audio_parts)}:normalize=0,apad,atrim=0:{T:.3f},loudnorm=I=-16:TP=-1.5[out]")
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *inputs, "-filter_complex", ";".join(filters), "-map", "[out]", "-ar", "48000", f"{self.dir}/voice.wav"], check=True)
        # legendas (ASS)
        def ts(x): h = int(x // 3600); m = int(x % 3600 // 60); s_ = x % 60; return f"{h}:{m:02d}:{s_:05.2f}"
        ass = ["[Script Info]", "ScriptType: v4.00+", f"PlayResX: {self.W}", f"PlayResY: {self.H}", "", "[V4+ Styles]",
               "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
               subs_style, "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
        for a, b, text in subs:
            ass.append(f"Dialogue: 0,{ts(a)},{ts(b + 0.15)},S,,0,0,0,,{text}")
        open(f"{self.dir}/subs.ass", "w").write("\n".join(ass))
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", f"{self.dir}/video.mp4", "-i", f"{self.dir}/voice.wav",
                        "-vf", f"ass={self.dir}/subs.ass", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-c:a", "aac", "-b:a", "160k",
                        "-shortest", "-movflags", "+faststart", out], check=True)
        print("OK", out, f"{T:.1f}s")
        return out
