# 🌱 Semente (rede principal ≥ 3.000), 🏆 desafios abertos, 🔗 afiliados, verificação por print,
# nível da marca para baixo nas vagas, carrinho, nomes do público por rede e novas conexões
# (Facebook, Discord, Telegram, YouTube com inscritos ocultos) contra redes FALSAS.
import os, sys, re, json, subprocess, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
from common import OUTDIR, HERE, FIXTURES, BASE_URL as B
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(HERE)); B2 = "http://localhost:3003"; FAKE = "http://127.0.0.1:4020"
O = os.path.join(OUTDIR, "shots19/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
def bal(e): return int(q(f"select balance from users where email='{e}'"))
errs = []
BIA = "semente@influ.app"
with sync_playwright() as pw:
    br = pw.chromium.launch()
    def login(e, w=1280, base=B):
        p = br.new_context(viewport={"width": w, "height": 900}).new_page(); p.on("pageerror", lambda x: errs.append(str(x)[:150]))
        p.goto(base + "/login"); p.fill("input[name=email]", e); p.fill("input[name=password]", "influ123"); p.click("button[type=submit]")
        p.wait_for_url(lambda u: "/painel" in u or "/admin" in u, timeout=20000); return p

    # 1) Semente: painel com progresso, sem vagas pagas, sem destaque pago
    s = login(BIA, 390)
    s.wait_for_selector("[data-testid=seed-progress] >> text=Faltam"); s.screenshot(path=O + "01-painel-semente.png", full_page=True)
    s.goto(B + "/vagas"); s.wait_for_selector("[data-testid=vagas-seed]")
    bia = q(f"select id from users where email='{BIA}'"); print("Semente vê progresso e não vê vagas pagas ✓")

    # 2) marca não acha a Semente na busca e o perfil não tem "Contratar"
    m = login("marca@influ.app")
    m.goto(B + "/explorar?tab=influenciadores&q=Bia"); m.wait_for_load_state("networkidle")
    assert m.locator(f"a[href='/influenciadores/{bia}']").count() == 0, "Semente apareceu na busca"
    m.goto(f"{B}/influenciadores/{bia}"); m.wait_for_selector("[data-testid=profile-seed]")
    assert m.locator("a:has-text('Contratar')").count() == 0; print("Semente fora da busca e sem contratação ✓")

    # 3) desafio: Semente participa, marca destaca
    s.goto(B + "/desafios/desafio-vitta"); s.fill("input[name=url]", "https://www.instagram.com/reel/bia-alonga"); s.click("button:has-text('Enviar participação')")
    s.wait_for_selector("[data-testid=my-entry]")
    v = login("studiovittapilates@demo.influ.app")
    v.goto(B + "/desafios/desafio-vitta"); v.locator("[data-testid=entry]:has-text('Bia Rocha') button:has-text('Destacar')").click()
    v.wait_for_selector("[data-testid=entry]:has-text('Bia Rocha') >> text=🏆 Destaque")
    assert q(f"select count(*) from challenge_entries where user_id='{bia}' and status='DESTAQUE'") == "2"
    m.goto(f"{B}/influenciadores/{bia}"); m.wait_for_selector("text=2 destaque(s) em desafios"); print("desafio: participação + destaque ✓")
    # marca lança um desafio
    m.goto(B + "/desafios/novo"); m.fill("input[name=title]", "Seu lanche da tarde"); m.fill("textarea[name=rules]", "- 1 story com o lanche e marcar @padaria")
    m.click("button:has-text('Publicar desafio')"); m.wait_for_url("**/desafios/*?novo=1"); m.screenshot(path=O + "02-desafio.png", full_page=True); print("marca publicou desafio ✓")

    # 4) afiliados: venda gera comissão; marca paga; Semente recebe (menos a taxa)
    s.goto(B + "/afiliados"); s.wait_for_selector("[data-testid=my-coupons] >> text=BIA10")
    s.locator("[data-testid=program-card]:has-text('Studio Vitta') input[name=code]").fill("BIAVITTA")
    s.locator("[data-testid=program-card]:has-text('Studio Vitta') button:has-text('Pegar cupom')").click(); s.wait_for_selector("[data-testid=program-card]:has-text('Studio Vitta') >> text=Você já divulga")
    assert q(f"select code from coupons where influencer_id=(select id from users where email='{BIA}') and affiliate_program_id='afiliados-vitta'") == "BIAVITTA"
    m.goto(B + "/afiliados"); m.locator("li:has-text('BIA10') input[name=amount]").fill("100"); m.locator("li:has-text('BIA10') button:has-text('Registrar venda')").click()
    m.wait_for_selector("text=Venda registrada")
    pend = int(q("select sum(commission) from coupon_uses where coupon_id='cupom-bia' and commission_paid_at is null")); assert pend == 384 + 1000 + 800, pend
    mb, sb = bal("marca@influ.app"), bal(BIA)
    m.reload(); m.click("button:has-text('Pagar comissões')"); m.locator("button:has-text('Pagar comissões')").wait_for(state="detached")
    assert bal("marca@influ.app") == mb - pend and bal(BIA) == sb + pend - round(pend * 0.10), (bal("marca@influ.app"), bal(BIA))
    m.screenshot(path=O + "03-afiliados-marca.png", full_page=True); print("afiliado: comissão registrada e paga ✓")

    # 5) promoção automática: Instagram passa de 3.000
    s.goto(B + "/perfil/redes"); s.locator("form:has(input[name=platform][value=INSTAGRAM]) input[name=followers]").fill("3200")
    s.locator("form:has(input[name=platform][value=INSTAGRAM]) button:has-text('Salvar')").click(); s.wait_for_timeout(1500)
    assert q(f"select seed from influencer_profiles where user_id='{bia}'") == "f"
    assert "saiu do nível Semente" in q(f"select title from notifications where user_id='{bia}' order by created_at desc limit 1")
    s.goto(B + "/painel"); s.wait_for_load_state("networkidle"); assert s.locator("[data-testid=seed-progress]").count() == 0; print("promoção automática do Semente ✓")
    # e a soma de redes pequenas não vale: 2.900 + 2.900 continua Semente
    q(f"update social_accounts set followers = 2900 where user_id='{bia}'")
    s.goto(B + "/perfil/redes"); s.locator("form:has(input[name=platform][value=TIKTOK]) button:has-text('Salvar')").click(); s.wait_for_timeout(1500)
    assert q(f"select seed from influencer_profiles where user_id='{bia}'") == "t"; print("soma de redes pequenas não tira do Semente ✓")

    # 6) vagas em escala: marca Bronze só chama Bronze
    v.goto(B + "/distribuidas/nova"); v.wait_for_selector("[data-testid=tier-rule]")
    assert v.locator("input[name=targetTiers][value=PRATA]").is_disabled() and not v.locator("input[name=targetTiers][value=BRONZE]").is_disabled(); print("nível da marca para baixo ✓")

    # 7) verificação por print (Kwai) e aprovação do admin
    l = login("influencer@influ.app")
    l.goto(B + "/perfil/redes"); l.select_option("select[name=platform]", "KWAI"); l.locator("form:has(select[name=platform]) input[name=handle]").fill("@larikwai")
    l.locator("form:has(select[name=platform]) input[name=followers]").fill("5000"); l.click("button:has-text('Adicionar')"); l.wait_for_selector("[data-testid=proof-KWAI]")
    l.locator("[data-testid=proof-KWAI] input[type=file]").set_input_files(os.path.join(FIXTURES, "pf.jpg")); l.wait_for_timeout(800)
    l.locator("[data-testid=proof-KWAI] button:has-text('Enviar print')").click(); l.wait_for_selector("[data-testid=proof-KWAI] >> text=Print enviado")
    a = login("admin@influ.app"); a.goto(B + "/admin/conferencias"); a.wait_for_selector("[data-testid=proof-row]"); a.screenshot(path=O + "04-conferencia.png", full_page=True)
    a.locator("[data-testid=proof-row]:has-text('larikwai') button:has-text('Confirmar')").click(); a.locator("[data-testid=proof-row]:has-text('larikwai')").wait_for(state="detached")
    lari = q("select id from users where email='influencer@influ.app'")
    assert q(f"select proof_status from social_accounts where user_id='{lari}' and platform='KWAI'") == "APROVADO"
    m.goto(f"{B}/influenciadores/{lari}"); m.wait_for_selector("text=✓ conferido"); print("verificação por print ✓")

    # 8) carrinho com miniatura quadrada; nomes do público por rede
    l.goto(B + "/parcerias"); l.wait_for_selector("[data-testid=cart-row]"); l.screenshot(path=O + "05-carrinho.png", full_page=True)
    box = l.locator("[data-testid=cart-row] img").first.bounding_box()
    if box: assert box["width"] <= 100 and abs(box["width"] - box["height"]) < 2, box
    yt = q("select user_id from social_accounts where platform='YOUTUBE' and followers > 0 limit 1")
    m.goto(f"{B}/influenciadores/{yt}"); m.wait_for_selector("text=inscritos"); print("carrinho e 'inscritos' no YouTube ✓")
print("parte 1 ok")

# ---------- parte 2: novas conexões contra redes falsas ----------
def wait_url(url, n=60):
    for _ in range(n):
        try: urllib.request.urlopen(url, timeout=2); return
        except Exception: time.sleep(1)
    raise SystemExit(f"não subiu: {url}")
fake = subprocess.Popen(["node", os.path.join(HERE, "fake_social.mjs")], stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
env = {**os.environ, "SOCIAL_TEST_BASE": FAKE, "APP_URL": B2, "COOKIE_SECURE": "0", "GOOGLE_CLIENT_ID": "g-id", "GOOGLE_CLIENT_SECRET": "g-secret",
       "FACEBOOK_APP_ID": "fb-id", "FACEBOOK_APP_SECRET": "fb-secret", "DISCORD_CLIENT_ID": "dc-id", "DISCORD_CLIENT_SECRET": "dc-secret",
       "TELEGRAM_BOT_TOKEN": "tg-token", "TELEGRAM_BOT_USERNAME": "InfluTesteBot"}
app = subprocess.Popen([os.path.join(ROOT, "node_modules/.bin/next"), "start", "-p", "3003"], cwd=ROOT, env=env, stdout=open(os.path.join(OUTDIR, "app3003.log"), "w"), stderr=subprocess.STDOUT)
try:
    wait_url(B2 + "/api/health")
    urllib.request.urlopen(urllib.request.Request(FAKE + "/__followers", data=json.dumps({"ytHidden": True}).encode(), method="POST"))
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        p = br.new_context(viewport={"width": 1280, "height": 900}).new_page(); p.on("pageerror", lambda x: errs.append(str(x)[:150]))
        p.goto(B2 + "/login"); p.fill("input[name=email]", "influencer@influ.app"); p.fill("input[name=password]", "influ123"); p.click("button[type=submit]"); p.wait_for_url("**/painel")
        p.goto(B2 + "/perfil/redes")
        for label in ["Facebook", "Discord"]:
            p.click(f"a:has-text('Conectar {label}')"); p.wait_for_url("**/perfil/redes?ok=**", timeout=20000); p.wait_for_selector(f"text={label} conectado!")
        lari = q("select id from users where email='influencer@influ.app'")
        rows = q(f"select platform||':'||followers from social_accounts where user_id='{lari}' and verified and platform in ('FACEBOOK','DISCORD') order by platform")
        assert rows == "DISCORD:1500\nFACEBOOK:12800", rows
        p.wait_for_selector("text=1,5 mil membros"); print("Facebook (maior página) e Discord (servidores próprios) ✓")
        p.locator("[data-testid=telegram-connect] summary").click(); p.fill("input[name=channel]", "@canaldalari"); p.click("button:has-text('Verificar')")
        p.wait_for_selector("text=Telegram conectado ✓"); assert q(f"select followers from social_accounts where user_id='{lari}' and platform='TELEGRAM' and verified") == "3400"; print("Telegram pelo robô ✓")
        p.click("a:has-text('Conectar YouTube')"); p.wait_for_url("**/perfil/redes?ok=**", timeout=20000); p.wait_for_selector("text=Inscritos ocultos no YouTube")
        p.screenshot(path=O + "06-novas-redes.png", full_page=True); print("YouTube com inscritos ocultos avisa ✓")
finally:
    app.terminate(); fake.terminate()
    try: app.wait(10)
    except Exception: app.kill()
print("ERROS JS:", errs if errs else "nenhum"); assert not errs
print("E2E19 OK")
