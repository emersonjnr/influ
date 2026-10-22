# Monta o HTML animado do vídeo (todas as animações em CSS, pausadas; o render.py "anda" o tempo quadro a quadro).
import json, base64, sys
from script import SCENES
DOMAIN = sys.argv[1] if len(sys.argv) > 1 else "influapp.com.br"
dur = json.load(open("vo/dur.json")); boxes = json.load(open("boxes.json"))
LEAD, TAIL = 0.35, 0.75
EXTRA = {"reveal": 0.9, "gancho": 0.4, "cta": 2.6, "extras": 0.5}
T, times = 0.0, {}
for k, _ in SCENES:
    d = LEAD + dur[k] + TAIL + EXTRA.get(k, 0)
    times[k] = (T, T + d); T += d
TOTAL = T
img = lambda n: "data:image/png;base64," + base64.b64encode(open(f"shots/{n}.png", "rb").read()).decode()

def A(name, start, d=0.6, ease="cubic-bezier(.2,.8,.2,1)", extra="both"):
    return f"{name} {d}s {ease} {start:.3f}s {extra}"
def anims(*a): return f'style="animation:{", ".join(a)}"'

def scene(k, body, bg):
    s, e = times[k]
    out = ""  # sem fade para preto: cada cena entra por cima da anterior (dissolve limpo)
    return f'<section class="sc" style="background:{bg};animation:sIn .35s ease-out {max(0, s-0.15):.3f}s both{out}">{body}</section>'

def phone(shot, s, hl=None, scale=1.0):
    hl_html = ""
    if hl:
        b = boxes[hl]; k = 300 / 390
        hl_html = f'<div class="hl" style="left:{b["x"]*k-4}px;top:{b["y"]*k-4}px;width:{b["width"]*k+8}px;height:{b["height"]*k+8}px;animation:{A("hlIn", s+0.9, 0.5)}, {A("pulse", s+1.4, 1.1, "ease-in-out", "infinite")}"></div>'
    return f'''<div class="phone" style="animation:{A("phoneIn", s+0.05, 0.8)}">
      <div class="scr"><img src="{img(shot)}" style="animation:{A("zoomSlow", s, 6, "linear")}">{hl_html}</div></div>'''

def step(n, title, s):
    return f'<div class="step" style="animation:{A("fadeUp", s+0.1)}"><span class="num">{n}</span>{title}</div>'

parts = []
# 1) gancho: as duas dores
s, e = times["gancho"]
parts.append(scene("gancho", f'''
  <h1 class="big" style="top:150px;font-size:60px;animation:{A("fadeUp", s+0.05)}">Isso te soa<br>familiar?</h1>
  <div class="pain" style="top:400px;animation:{A("slideL", s+0.25, 0.7)}">
    <div class="who">🎥 Criadora</div><p>“A marca sumiu<br>e não pagou.”</p><span class="tag" style="animation:{A("pop", s+1.0, 0.5)}">CALOTE</span></div>
  <div class="pain alt" style="top:640px;animation:{A("slideR", s+1.4, 0.7)}">
    <div class="who">🏪 Marca</div><p>“Paguei e o post<br>nunca saiu.”</p><span class="tag" style="animation:{A("pop", s+2.2, 0.5)}">PREJUÍZO</span></div>
''', "radial-gradient(120% 80% at 50% 0%, #1d3b41 0%, #0b1a1d 70%)"))

# 2) caos do direct
s, e = times["caos"]
msgs = [("me chama no zap 📲", "l"), ("paga metade antes?", "r"), ("quanto cê cobra msm?", "l"), ("esqueci de postar 😅", "r"), ("visualizado ✓✓", "l"), ("o pix caiu? 🤔", "r")]
bub = "".join(f'<div class="bub {side}" style="animation:{A("pop", s+0.15+i*0.42, 0.4)}">{t}</div>' for i, (t, side) in enumerate(msgs))
parts.append(scene("caos", f'''
  <div class="dm" style="animation:{A("shake", s+0.2, 0.5, "linear", "infinite")}"><div class="dmh">Direct</div>{bub}</div>
  <div class="stamp" style="animation:{A("stamp", s+2.6, 0.45)}">sem contrato.<br>sem garantia.</div>
''', "#0b1a1d"))

# 3) revelação
s, e = times["reveal"]
parts.append(scene("reveal", f'''
  <div class="burst" style="animation:{A("burst", s, 1.4, "cubic-bezier(.1,.7,.2,1)")}"></div>
  <div class="logo" style="animation:{A("logoIn", s+0.25, 0.9)}">influ</div>
  <p class="tagline" style="animation:{A("fadeUp", s+1.0)}">Parceria do seu <b>tamanho.</b></p>
''', "radial-gradient(120% 90% at 0% 0%, #00d2c6 0%, #00a3ad 30%, #6d35e8 70%, #f2295b 110%)"))

# 4) níveis
s, e = times["niveis"]
tiers = [("Bronze", "#b0612a", "#fbe7d8", "🥐 Padaria do bairro", "criador local"), ("Prata", "#5f6f8c", "#e7ecf5", "👟 Loja da cidade", "micro criador"),
         ("Ouro", "#c08a00", "#fff1c7", "🏬 Rede regional", "criador médio"), ("Diamante", "#2f6fe4", "#e3ecff", "🏦 Banco nacional", "grande criador")]
rows = "".join(f'''<div class="tier" style="animation:{A("slideR", s+0.35+i*0.55, 0.6)}">
   <span class="medal" style="background:{c}">{n[0] if n!="Diamante" else "◆"}</span>
   <span class="tname" style="color:{c}">{n}</span><span class="pair">{b} <b>🤝</b> {cr}</span></div>''' for i, (n, c, soft, b, cr) in enumerate(tiers))
parts.append(scene("niveis", f'''
  <h1 class="big dark" style="top:140px;font-size:58px;animation:{A("fadeUp", s+0.05)}">Cada um no<br><span class="grad">seu nível</span></h1>
  <div class="tiers">{rows}</div>
''', "linear-gradient(180deg,#f4fbfb,#dcf7f7)"))

# 5–8) como funciona, com as telas reais
for k, n, title, shot, hl, extra in [
    ("encontre", 1, "Encontre quem combina", "02-marca-explorar-cards", None, '<div class="chip" style="top:300px;left:330px;animation:{a}">✓ números<br>verificados</div>'),
    ("contrato", 2, "Contrato digital", "09-criador-parceria", None, '''<div class="contract" style="animation:{a}"><b>📄 Contrato de divulgação</b><span>1 Reels + 2 stories · R$ 200</span>
        <i style="animation:{b1}">✓ Marca assinou</i><i style="animation:{b2}">✓ Criador assinou</i></div>'''),
    ("garantia", 3, "Pagamento protegido", "04-marca-parceria", "04-marca-parceria", '<div class="chip lock" style="top:250px;left:340px;animation:{a}">🔒</div>'),
    ("recebe", 4, "Publicou, recebeu", "10-criador-carteira", "10-criador-carteira", '<div class="chip pix" style="top:620px;left:300px;animation:{a}">⚡ Saque por Pix</div>'),
]:
    s, e = times[k]
    ex = extra.format(a=A("pop", s + 1.3, 0.5), b1=A("pop", s + 1.9, 0.4), b2=A("pop", s + 2.5, 0.4))
    parts.append(scene(k, step(n, title, s) + phone(shot, s, hl) + ex, "linear-gradient(180deg,#f4fbfb 0%,#dcf7f7 100%)"))

# 9) extras
s, e = times["extras"]
tiles = [("✓", "Selo verificado", "#13a35a"), ("🏆", "Desafios das marcas", "#7c3aed"), ("🔗", "Cupom de afiliado", "#ff6a13"), ("📣", "Campanhas em escala", "#f2295b")]
grid = "".join(f'<div class="tile" style="background:{c};animation:{A("pop", s+0.3+i*0.6, 0.5)}"><span>{ic}</span>{t}</div>' for i, (ic, t, c) in enumerate(tiles))
parts.append(scene("extras", f'<h1 class="big dark" style="top:140px;font-size:58px;animation:{A("fadeUp", s+0.05)}">E tem<br><span class="grad">muito mais</span></h1><div class="grid">{grid}</div>',
                   "linear-gradient(180deg,#fff,#f1eafe)"))

# 10) chamada final
s, e = times["cta"]
parts.append(scene("cta", f'''
  <div class="logo small" style="animation:{A("fadeUp", s+0.05)}">influ</div>
  <div class="pill" style="animation:{A("pop", s+0.3)}">🚀 Pré-lançamento</div>
  <h1 class="big white" style="top:300px;animation:{A("fadeUp", s+0.5)}">Entre na<br>lista de espera</h1>
  <ul class="ben">
    <li style="animation:{A("slideL", s+1.2, 0.5)}">✅ Conta pronta no lançamento</li>
    <li style="animation:{A("slideL", s+1.6, 0.5)}">🎁 Indique e suba na fila</li>
    <li style="animation:{A("slideL", s+2.0, 0.5)}">🔒 Contrato e pagamento garantido</li>
  </ul>
  <div class="url" style="animation:{A("pop", s+2.6, 0.5)}, {A("pulse2", s+3.2, 1.2, "ease-in-out", "infinite")}">{DOMAIN}/lista-de-espera</div>
''', "radial-gradient(120% 90% at 0% 0%, #00d2c6 0%, #00a3ad 30%, #6d35e8 70%, #f2295b 110%)"))

html = f'''<!doctype html><html><head><meta charset="utf-8"><style>
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{width:540px;height:960px;overflow:hidden;background:#000;font-family:"Plus Jakarta Sans",sans-serif;-webkit-font-smoothing:antialiased}}
.sc{{position:absolute;inset:0;overflow:hidden;opacity:0}}
@keyframes sIn{{from{{opacity:0}}to{{opacity:1}}}} @keyframes sOut{{from{{opacity:1}}to{{opacity:0}}}}
@keyframes fadeUp{{from{{opacity:0;transform:translateY(34px)}}to{{opacity:1;transform:none}}}}
@keyframes pop{{0%{{opacity:0;transform:scale(.55)}}70%{{opacity:1;transform:scale(1.07)}}100%{{opacity:1;transform:scale(1)}}}}
@keyframes slideL{{from{{opacity:0;transform:translateX(-110%)}}to{{opacity:1;transform:none}}}}
@keyframes slideR{{from{{opacity:0;transform:translateX(110%)}}to{{opacity:1;transform:none}}}}
@keyframes shake{{0%,100%{{transform:rotate(-1.2deg)}}50%{{transform:rotate(1.2deg)}}}}
@keyframes stamp{{0%{{opacity:0;transform:translate(-50%,-50%) rotate(-8deg) scale(2.4)}}100%{{opacity:1;transform:translate(-50%,-50%) rotate(-8deg) scale(1)}}}}
@keyframes burst{{from{{transform:translate(-50%,-50%) scale(0);opacity:.9}}to{{transform:translate(-50%,-50%) scale(3.2);opacity:0}}}}
@keyframes logoIn{{0%{{opacity:0;transform:scale(.4);filter:blur(12px)}}100%{{opacity:1;transform:scale(1);filter:blur(0)}}}}
@keyframes phoneIn{{from{{opacity:0;transform:translate(-50%,60px) scale(.94)}}to{{opacity:1;transform:translate(-50%,0)}}}}
@keyframes zoomSlow{{from{{transform:scale(1)}}to{{transform:scale(1.05)}}}}
@keyframes hlIn{{from{{opacity:0;transform:scale(1.15)}}to{{opacity:1;transform:none}}}}
@keyframes pulse{{0%,100%{{box-shadow:0 0 0 0 rgba(242,41,91,.0),0 0 0 3px #f2295b}}50%{{box-shadow:0 0 0 12px rgba(242,41,91,.25),0 0 0 3px #f2295b}}}}
@keyframes pulse2{{0%,100%{{transform:scale(1)}}50%{{transform:scale(1.05)}}}}
.big{{position:absolute;left:36px;right:36px;font-weight:800;font-size:52px;line-height:1.02;letter-spacing:-.04em;color:#fff}}
.big.dark{{color:#10272b}} .big.white{{color:#fff;text-align:center}}
.grad{{background:linear-gradient(90deg,#00b2bd,#7c3aed,#f2295b);-webkit-background-clip:text;color:transparent}}
.pain{{position:absolute;left:36px;right:36px;background:#fff;border-radius:26px;padding:22px 24px;box-shadow:0 20px 50px -20px rgba(0,0,0,.6)}}
.pain .who{{font-weight:700;font-size:17px;color:#6e8286}} .pain p{{font-weight:800;font-size:34px;line-height:1.12;color:#10272b;margin-top:6px;letter-spacing:-.02em}}
.pain .tag{{position:absolute;right:18px;top:-16px;background:#e0243f;color:#fff;font-weight:800;font-size:16px;padding:6px 12px;border-radius:10px;letter-spacing:.08em}}
.pain.alt .tag{{background:#ff6a13}}
.dm{{position:absolute;left:40px;right:40px;top:120px;bottom:180px;background:#132a2f;border-radius:30px;padding:70px 18px 18px;display:flex;flex-direction:column;gap:12px}}
.dmh{{position:absolute;top:22px;left:24px;color:#9fb3b7;font-weight:700;font-size:18px}}
.bub{{max-width:78%;padding:14px 18px;border-radius:22px;font-size:22px;font-weight:600;color:#fff}}
.bub.l{{background:#2a4248;align-self:flex-start;border-bottom-left-radius:6px}} .bub.r{{background:#7c3aed;align-self:flex-end;border-bottom-right-radius:6px}}
.stamp{{position:absolute;left:50%;top:52%;border:6px solid #e0243f;color:#e0243f;background:rgba(255,255,255,.94);font-weight:800;font-size:44px;line-height:1.05;padding:16px 26px;border-radius:18px;text-transform:uppercase;letter-spacing:-.01em;text-align:center;white-space:nowrap}}
.burst{{position:absolute;left:50%;top:44%;width:420px;height:420px;border-radius:50%;background:radial-gradient(circle,#fff 0%,rgba(255,255,255,.4) 35%,transparent 70%)}}
.logo{{position:absolute;left:0;right:0;top:300px;text-align:center;color:#fff;font-weight:800;font-size:150px;letter-spacing:-.06em;text-shadow:0 10px 50px rgba(0,0,0,.25)}}
.logo.small{{top:70px;font-size:64px}}
.tagline{{position:absolute;left:0;right:0;top:520px;text-align:center;color:#fff;font-size:38px;font-weight:600;letter-spacing:-.02em}}
.tiers{{position:absolute;left:28px;right:28px;top:320px;display:flex;flex-direction:column;gap:22px}}
.tier{{display:grid;grid-template-columns:52px 1fr;grid-template-rows:auto auto;column-gap:14px;background:#fff;border-radius:24px;padding:20px 20px;box-shadow:0 10px 30px -18px rgba(16,39,43,.5)}}
.medal{{grid-row:span 2;width:52px;height:52px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:800;font-size:24px}}
.tname{{font-weight:800;font-size:25px}} .pair{{font-size:20px;color:#3e5559;font-weight:600}}
.step{{position:absolute;left:36px;right:36px;top:64px;font-weight:800;font-size:38px;letter-spacing:-.03em;color:#10272b;display:flex;align-items:center;gap:14px}}
.num{{display:grid;place-items:center;width:54px;height:54px;border-radius:16px;background:linear-gradient(135deg,#00b2bd,#7c3aed);color:#fff;font-size:28px;flex:none}}
.phone{{position:absolute;left:50%;top:160px;width:316px;height:665px;border-radius:44px;background:#10272b;padding:8px;box-shadow:0 40px 80px -30px rgba(16,39,43,.6)}}
.scr{{position:relative;width:300px;height:649px;border-radius:36px;overflow:hidden;background:#fff}}
.scr img{{width:300px;height:649px;display:block;transform-origin:50% 30%}}
.hl{{position:absolute;border-radius:16px;opacity:0}}
.chip{{position:absolute;background:#fff;border-radius:18px;padding:12px 16px;font-weight:800;font-size:19px;color:#13a35a;box-shadow:0 14px 30px -12px rgba(0,0,0,.35);line-height:1.15}}
.chip.lock{{font-size:46px;padding:10px 14px}} .chip.pix{{color:#ff6a13}}
.contract{{position:absolute;left:60px;right:60px;top:560px;background:#fff;border-radius:22px;padding:18px 20px;box-shadow:0 24px 50px -20px rgba(16,39,43,.6);display:flex;flex-direction:column;gap:6px}}
.contract b{{font-size:21px;color:#10272b}} .contract span{{font-size:17px;color:#6e8286}}
.contract i{{font-style:normal;font-weight:800;color:#13a35a;font-size:18px;background:#e2f6ea;border-radius:10px;padding:6px 10px;align-self:flex-start}}
.grid{{position:absolute;left:30px;right:30px;top:330px;display:grid;grid-template-columns:1fr 1fr;gap:16px}}
.tile{{border-radius:26px;height:236px;padding:22px;color:#fff;font-weight:800;font-size:25px;line-height:1.1;display:flex;flex-direction:column;justify-content:flex-end;letter-spacing:-.02em}}
.tile span{{font-size:54px;margin-bottom:auto}}
.pill{{position:absolute;left:50%;top:205px;transform:translateX(-50%);background:rgba(255,255,255,.2);border:2px solid rgba(255,255,255,.5);color:#fff;font-weight:800;font-size:20px;padding:8px 18px;border-radius:999px;white-space:nowrap}}
.pill{{left:0;right:0;margin:auto;width:max-content;transform:none}}
.ben{{position:absolute;left:40px;right:40px;top:450px;list-style:none;display:flex;flex-direction:column;gap:12px}}
.ben li{{background:rgba(255,255,255,.18);border:1.5px solid rgba(255,255,255,.4);color:#fff;font-weight:700;font-size:22px;padding:14px 18px;border-radius:18px}}
.url{{position:absolute;left:0;right:0;margin:auto;width:max-content;top:690px;background:#fff;color:#007f88;font-weight:800;font-size:21px;padding:16px 22px;border-radius:999px;white-space:nowrap;box-shadow:0 20px 40px -16px rgba(0,0,0,.5)}}
</style></head><body>{"".join(parts)}
<script>
window.TOTAL={TOTAL:.3f};
document.getAnimations().forEach(a=>a.pause());
window.seek=(t)=>{{document.getAnimations().forEach(a=>{{a.pause();a.currentTime=t*1000;}});}};
</script></body></html>'''
open("video.html", "w").write(html)
json.dump({"total": TOTAL, "times": times, "lead": LEAD}, open("timeline.json", "w"), indent=1)
print("total", round(TOTAL, 2), {k: [round(a, 2), round(b, 2)] for k, (a, b) in times.items()})
