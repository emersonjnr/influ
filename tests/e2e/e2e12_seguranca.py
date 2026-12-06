# Segurança: cabeçalhos, upload falso, link "javascript:", acesso a parceria alheia (IDOR),
# "sair de todos os aparelhos", freio contra abuso (rate limit) e parâmetro inválido no chat.
import os, sys, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
from common import OUTDIR, BASE_URL as B
from playwright.sync_api import sync_playwright

def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
errs = []
with sync_playwright() as pw:
    br = pw.chromium.launch()
    def login(email):
        p = br.new_context(viewport={"width": 1280, "height": 900}).new_page(); p.on("pageerror", lambda e: errs.append(str(e)[:150]))
        p.goto(B + "/login"); p.fill("input[name=email]", email); p.fill("input[name=password]", "influ123"); p.click("button[type=submit]")
        p.wait_for_url(lambda u: any(x in u for x in ["/painel", "/admin", "/agencia"]), timeout=20000); return p
    # 1) cabeçalhos de segurança
    anon = br.new_context().new_page(); r = anon.request.get(B + "/login"); h = r.headers
    for k in ["content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy", "strict-transport-security"]:
        assert k in h, f"faltou cabeçalho {k}"
    assert "frame-ancestors 'none'" in h["content-security-policy"] and "x-powered-by" not in h
    print("cabeçalhos de segurança ✓")
    # 2) dados pessoais e chat sem login
    assert anon.request.get(B + "/api/meus-dados").status == 401
    deal = q("select d.id from deals d join users u on u.id=d.influencer_id where u.email='influencer@influ.app' limit 1")
    assert anon.request.get(f"{B}/api/deals/{deal}/messages").status == 403
    # 3) IDOR: outro influenciador não vê a parceria da Lari
    other = q("select email from users where role='INFLUENCER' and email like '%@demo.influ.app' limit 1")
    o = login(other)
    assert o.request.get(f"{B}/api/deals/{deal}/messages").status == 403
    o.goto(f"{B}/parcerias/{deal}"); o.wait_for_selector("text=/não existe|404/", timeout=10000); assert "não existe" in o.inner_text("body") or "404" in o.inner_text("body"), "parceria alheia apareceu"
    print("parceria de outra pessoa bloqueada (IDOR) ✓")
    # 4) chat com parâmetro quebrado não derruba o servidor
    i = login("influencer@influ.app")
    assert i.request.get(f"{B}/api/deals/{deal}/messages?after=nao-e-data").status == 200
    # 5) upload de arquivo que finge ser imagem
    fake = os.path.join(OUTDIR, "falso.png"); open(fake, "w").write("<script>alert(1)</script>")
    i.goto(B + "/perfil"); i.set_input_files("input[name=avatar]", fake); i.click("button:has-text('Salvar')")
    i.wait_for_selector("text=não é uma imagem", timeout=15000); print("upload falso recusado ✓")
    # 6) link "javascript:" não é salvo
    m = login("marca@influ.app"); m.goto(B + "/perfil"); m.fill("input[name=website]", "javascript:alert(document.cookie)"); m.click("button:has-text('Salvar')"); m.wait_for_timeout(2500)
    w = q("select website from brand_profiles b join users u on u.id=b.user_id where u.email='marca@influ.app'")
    assert not w.lower().startswith("javascript"), w; print("link javascript: bloqueado ✓")
    # 7) sair de todos os aparelhos derruba a outra sessão
    i2 = login("influencer@influ.app")
    i.goto(B + "/conta"); i.click("button:has-text('Sair de todos os outros aparelhos')"); i.wait_for_timeout(2000)
    i2.goto(B + "/carteira"); assert "/login" in i2.url, "sessão antiga continuou valendo"
    i.goto(B + "/carteira"); assert "/carteira" in i.url, "a sessão atual deveria continuar"
    print("sair de todos os aparelhos ✓")
    # 8) freio contra abuso
    codes = [anon.request.post(B + "/api/erros", data={"message": "spam"}).status for _ in range(35)]
    assert 429 in codes, codes; print("rate limit ✓")
assert not errs, errs
print("ERROS JS: nenhum\nE2E12 OK")
