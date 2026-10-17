import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUTDIR, FIXTURES  # noqa: E402  (cookies + pastas)
import re, sys
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:3000"
OUT = os.path.join(OUTDIR, "shots")
import os; os.makedirs(OUT, exist_ok=True)
errors = []

def login(ctx, email):
    p = ctx.new_page()
    p.on("pageerror", lambda e: errors.append(f"{email}: {e}"))
    p.goto(f"{BASE}/login")
    p.fill("input[name=email]", email)
    p.fill("input[name=password]", "influ123")
    p.click("button[type=submit]")
    p.wait_for_url("**/admin" if email.startswith("admin") else "**/painel")
    return p

with sync_playwright() as pw:
    br = pw.chromium.launch()
    # landing
    c0 = br.new_context(viewport={"width": 1280, "height": 900})
    lp = c0.new_page(); lp.goto(BASE); lp.screenshot(path=f"{OUT}/01-landing.png", full_page=True)

    brand_ctx = br.new_context(viewport={"width": 1280, "height": 900})
    inf_ctx = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    b = login(brand_ctx, "marca@influ.app")
    b.screenshot(path=f"{OUT}/02-painel-marca.png", full_page=True)

    # busca inteligente
    b.goto(f"{BASE}/explorar?q=" + "influenciadora de gastronomia em Joinville no Instagram")
    b.screenshot(path=f"{OUT}/03-explorar.png", full_page=True)
    assert "Lari Monteiro" in b.content(), "busca não achou Lari"

    # abre a negociação existente
    b.goto(f"{BASE}/parcerias"); b.click("main >> text=Café colonial de domingo")
    b.wait_for_url("**/parcerias/*")
    deal_url = b.url
    b.fill("#msg", "Fechado em R$ 300! Me chama no whats 47 99999-1234 pra combinar")
    b.click("button:text-is('Enviar')")
    b.wait_for_selector("text=Advertência 1 de 3", timeout=10000)
    # gera contrato
    b.click("button:has-text('Gerar contrato')")
    b.wait_for_selector("text=Assinatura do contrato", timeout=20000)
    b.check("input[type=checkbox][required]")
    b.click("button:has-text('Assinar contrato')")
    b.wait_for_selector("text=Você já assinou", timeout=10000)
    b.screenshot(path=f"{OUT}/04-contrato.png", full_page=True)

    # influencer assina (celular)
    i = login(inf_ctx, "influencer@influ.app")
    i.screenshot(path=f"{OUT}/05-painel-influencer-mobile.png", full_page=True)
    i.goto(deal_url)
    i.check("input[type=checkbox][required]")
    i.click("button:has-text('Assinar contrato')")
    i.wait_for_selector("text=Aguardando o depósito", timeout=10000)

    # marca deposita (tem R$ 1.500 de saldo)
    b.goto(deal_url)
    b.click("button:has-text('Depositar')")
    b.wait_for_selector("text=retidos com segurança", timeout=10000)

    # influencer entrega
    i.goto(deal_url)
    i.fill("input[name=url]", "https://www.instagram.com/reel/abc123")
    i.fill("textarea[name=notes]", "Reels publicado domingo com a mesa e o pão de linguiça + 3 stories com localização.")
    i.click("button:has-text('Enviar entrega')")
    i.wait_for_selector("text=Entrega em revisão", timeout=20000)
    i.screenshot(path=f"{OUT}/06-entrega-mobile.png", full_page=True)

    # marca aprova
    b.goto(deal_url)
    b.click("button:has-text('Aprovar e liberar')")
    b.wait_for_selector("text=Parceria concluída", timeout=10000)
    b.click("button:has-text('Enviar avaliação')")
    b.wait_for_selector("text=Sua avaliação", timeout=10000)
    b.screenshot(path=f"{OUT}/07-concluida.png", full_page=True)

    # carteira do influencer
    i.goto(f"{BASE}/carteira")
    assert "270,00" in i.content(), "influencer não recebeu R$ 270"
    i.screenshot(path=f"{OUT}/08-carteira-mobile.png", full_page=True)

    # nova campanha (briefing)
    b.goto(f"{BASE}/campanhas/nova")
    b.fill("#idea", "quero divulgar o pão de queijo recheado novo para quem toma café da manhã perto do trabalho")
    b.click("button:has-text('Gerar briefing')")
    b.wait_for_selector("text=Revise e publique", timeout=20000)
    b.fill("input[name=budget]", "200")
    b.click("button:has-text('Publicar campanha')")
    b.wait_for_url("**/campanhas/*", timeout=10000)
    b.screenshot(path=f"{OUT}/09-campanha.png", full_page=True)

    # influencer explora campanhas e vê perfil de marca
    i.goto(f"{BASE}/explorar")
    i.screenshot(path=f"{OUT}/10-campanhas-mobile.png", full_page=True)

    # perfil do influencer visto pela marca
    b.goto(f"{BASE}/explorar"); b.click("main >> text=Pedro Ramos")
    b.screenshot(path=f"{OUT}/11-perfil-influencer.png", full_page=True)

    # admin
    a = login(br.new_context(viewport={"width": 1280, "height": 900}), "admin@influ.app")
    a.goto(f"{BASE}/admin"); a.screenshot(path=f"{OUT}/12-admin.png", full_page=True)

    # cadastro novo
    n = br.new_context().new_page(); n.goto(f"{BASE}/cadastro?tipo=INFLUENCER")
    n.fill("input[name=name]", "Teste Novo"); n.fill("input[name=email]", "teste@x.com"); n.fill("input[name=password]", "senha123")
    n.fill("input[name=birthDate]", "1998-05-10")
    n.fill("input[name=city]", "Joinville"); n.select_option("select[name=state]", "SC")
    n.click("label.chip:has-text('games')"); n.click("label.chip:has-text('TikTok')"); n.click("label.chip:has-text('YouTube')")
    n.fill("input[name=followers_TIKTOK]", "90000"); n.fill("input[name=followers_YOUTUBE]", "60000")
    n.screenshot(path=f"{OUT}/13-cadastro.png", full_page=True)
    n.check("input[name=terms]"); n.click("button:has-text('Criar conta')"); n.wait_for_url("**/painel", timeout=10000)

    br.close()
print("ERROS JS:", errors or "nenhum")
print("E2E OK")
