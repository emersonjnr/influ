# Sobreposições com fundo transparente (PNG) para colar por cima das cenas geradas por IA (CapCut, InShot, Premiere...)
from playwright.sync_api import sync_playwright
CSS = """*{box-sizing:border-box;margin:0}body{background:transparent;font-family:'Plus Jakarta Sans',sans-serif;padding:30px;display:inline-block}
.n{width:960px;background:rgba(255,255,255,.96);border-radius:44px;padding:30px 36px;display:flex;gap:26px;align-items:center;box-shadow:0 30px 60px -20px rgba(0,0,0,.45)}
.ic{width:96px;height:96px;border-radius:26px;display:grid;place-items:center;color:#fff;font-weight:800;font-size:40px;flex:none}
.t{font-size:30px;color:#6e8286;font-weight:700}.b{font-size:42px;color:#10272b;font-weight:800;line-height:1.15;letter-spacing:-.02em}
.bub{max-width:900px;font-size:52px;font-weight:700;color:#fff;padding:30px 40px;border-radius:50px;line-height:1.15}
.card{width:900px;background:#fff;border-radius:44px;padding:40px;box-shadow:0 30px 60px -20px rgba(0,0,0,.45)}
.ok{display:inline-block;margin-top:16px;margin-right:14px;background:#e2f6ea;color:#13a35a;font-weight:800;font-size:36px;padding:12px 22px;border-radius:20px}
.logo{font-weight:800;font-size:260px;letter-spacing:-.06em;line-height:1}
.badge{display:inline-flex;gap:18px;align-items:center;background:#fff;border-radius:999px;padding:24px 40px;font-weight:800;font-size:46px;box-shadow:0 20px 40px -14px rgba(0,0,0,.45)}
.grad{background:linear-gradient(90deg,#00b2bd,#7c3aed,#f2295b);-webkit-background-clip:text;color:transparent}
"""
G = "linear-gradient(135deg,#00b2bd,#7c3aed)"
ITEMS = {
 "01-dm-calote": '<div class="bub" style="background:#2a4248;border-bottom-left-radius:14px">A marca sumiu e não pagou 😤</div>',
 "02-dm-post-nao-saiu": '<div class="bub" style="background:#7c3aed;border-bottom-right-radius:14px">Paguei e o post nunca saiu 🙄</div>',
 "03-sem-contrato": '<div style="border:12px solid #e0243f;color:#e0243f;background:rgba(255,255,255,.95);font-weight:800;font-size:90px;line-height:1.02;padding:30px 50px;border-radius:36px;transform:rotate(-7deg);text-align:center;margin:60px">SEM CONTRATO.<br>SEM GARANTIA.</div>',
 "04-logo-branco": '<div class="logo" style="color:#fff;text-shadow:0 10px 50px rgba(0,0,0,.25)">influ</div>',
 "05-logo-colorido": '<div class="logo grad">influ</div>',
 "06-slogan": '<div style="color:#fff;font-weight:700;font-size:72px;text-shadow:0 6px 30px rgba(0,0,0,.35)">Parceria do seu <b>tamanho.</b></div>',
 "07-notif-proposta": f'<div class="n"><div class="ic" style="background:{G};font-size:58px">i</div><div><div class="t">INFLU · agora</div><div class="b">🤝 Padaria do Seu Zé quer fechar uma parceria com você</div></div></div>',
 "08-contrato-assinado": '<div class="card"><div class="b" style="font-size:48px">📄 Contrato de divulgação</div><div class="t" style="font-size:36px;margin-top:8px">1 Reels + 2 stories · R$ 200,00</div><span class="ok">✓ Marca assinou</span><span class="ok">✓ Criador assinou</span></div>',
 "09-pagamento-protegido": '<div class="badge" style="color:#007f88">🔒 R$ 200,00 protegidos até o post ir ao ar</div>',
 "10-notif-pagamento": f'<div class="n"><div class="ic" style="background:{G};font-size:58px">i</div><div><div class="t">INFLU · agora</div><div class="b">💰 R$ 180,00 caíram na sua carteira. Saque por Pix!</div></div></div>',
 "11-selo-verificado": '<div class="badge" style="color:#13a35a">✓ Seguidores verificados</div>',
 "12-cta-lista": '<div class="card" style="text-align:center"><div class="t" style="font-size:38px">🚀 Pré-lançamento</div><div class="b" style="font-size:72px;margin:10px 0">Entre na lista de espera</div><div style="display:inline-block;background:linear-gradient(90deg,#00b2bd,#7c3aed);color:#fff;font-weight:800;font-size:34px;padding:22px 32px;border-radius:999px;white-space:nowrap">influapp.com.br/lista-de-espera</div></div>',
}
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = b.new_page(viewport={"width": 1100, "height": 900})
    for name, html in ITEMS.items():
        p.set_content(f"<html><head><style>{CSS}</style></head><body>{html}</body></html>"); p.wait_for_timeout(150)
        p.locator("body > *").first.screenshot(path=f"kit/sobreposicoes/{name}.png", omit_background=True)
print(len(ITEMS), "sobreposições")
