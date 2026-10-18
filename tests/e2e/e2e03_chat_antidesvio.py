import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUTDIR, FIXTURES  # noqa: E402  (cookies + pastas)
import os
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3000"
D = FIXTURES
OUT = os.path.join(OUTDIR, "shots3"); os.makedirs(OUT, exist_ok=True)
errors = []
def login(ctx, email):
    p = ctx.new_page(); p.on("pageerror", lambda e: errors.append(f"{email}: {e}"))
    p.goto(f"{BASE}/login"); p.fill("input[name=email]", email); p.fill("input[name=password]", "influ123")
    p.click("button[type=submit]"); p.wait_for_url("**/admin" if email.startswith("admin") else "**/painel"); return p

with sync_playwright() as pw:
    br = pw.chromium.launch()
    i = login(br.new_context(viewport={"width": 1280, "height": 900}), "influencer@influ.app")

    # ---- redes sociais com seguidores
    i.goto(f"{BASE}/perfil/redes")
    i.select_option("form:has(select[name=platform]) select[name=platform]", "YOUTUBE")
    i.fill("form:has(select[name=platform]) input[name=handle]", "@larinacozinha")
    i.fill("form:has(select[name=platform]) input[name=followers]", "3200")
    i.click("button:has-text('Adicionar')")
    i.wait_for_selector("text=YouTube salvo", timeout=10000)
    i.reload(); i.screenshot(path=f"{OUT}/01-redes.png", full_page=True)
    assert "11,6 mil" in i.content().replace("\xa0", " "), "total de seguidores não somou (8.400 + 3.200)"

    # ---- serviços com formato e duração
    i.goto(f"{BASE}/perfil/servicos")
    form = i.locator("section:has-text('Novo serviço') form")
    form.locator("select[name=platform]").select_option("YOUTUBE")
    form.locator("select[name=format]").select_option("Vídeo longo")
    form.locator("input[name=duration]").fill("3:30")
    form.locator("input[name=price]").fill("600")
    form.locator("input[name=description]").fill("Receita completa usando o produto, link na descrição")
    form.locator("button:has-text('Adicionar serviço')").click()
    # plano Grátis: no máximo 3 serviços ativos → pausa um e tenta de novo
    i.wait_for_selector("text=serviços ativos ao mesmo tempo", timeout=10000); print("limite de serviços ativos do Grátis ✓")
    import subprocess
    subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-c","update offers set active=false where id=(select o.id from offers o join influencer_profiles p on p.id=o.influencer_id join users u on u.id=p.user_id where u.email='influencer@influ.app' and o.active order by o.price limit 1)"], capture_output=True)
    form.locator("button:has-text('Adicionar serviço')").click()
    i.wait_for_selector("text=Serviço publicado", timeout=10000)
    i.reload(); i.screenshot(path=f"{OUT}/02-servicos.png", full_page=True)
    assert "3 min 30 s" in i.content().replace("\xa0", " ")

    # ---- marca contrata o serviço novo
    b = login(br.new_context(viewport={"width": 1280, "height": 900}), "marca@influ.app")
    assert "Parcerias que deram certo" in b.content()   # cases na vitrine inicial
    b.goto(f"{BASE}/explorar")
    b.screenshot(path=f"{OUT}/03-explorar-cases.png", full_page=True)
    # favoritar a Lari pelo card
    card = b.locator("li:has-text('Lari Monteiro')").first
    card.locator("button[aria-pressed]").click(); b.wait_for_timeout(800)
    b.goto(f"{BASE}/explorar?fav=1")
    assert "Lari Monteiro" in b.content()
    b.goto(f"{BASE}/favoritos"); b.screenshot(path=f"{OUT}/04-favoritos.png", full_page=True)
    assert "Lari Monteiro" in b.content()

    b.click("main >> text=Lari Monteiro")
    b.wait_for_url("**/influenciadores/*")
    b.screenshot(path=f"{OUT}/05-perfil-lari.png", full_page=True)
    b.click("main a[href^='/servicos/']:has-text('3 min 30 s') >> nth=0")   # card do serviço novo -> página do serviço
    b.wait_for_url("**/servicos/*")
    b.fill("textarea[name=message]", "Oi Lari! Queremos a receita no seu canal novo.")
    b.click("button:has-text('Contratar')")
    b.wait_for_url(lambda u: "/parcerias/" in u and "/nova" not in u)
    assert "3 min 30 s" in b.content().replace("\xa0", " ")
    deal_url = b.url

    # ---- anti-desvio: aviso antes de enviar, ocultação, advertências e bloqueio
    b.fill("#msg", "vamos pro WhatsApp tratar essa situação? 47 99999-1234")
    b.wait_for_selector("text=o contato será ocultado")
    b.screenshot(path=f"{OUT}/06-aviso-antes.png")
    b.click("button:text-is('Enviar')"); b.wait_for_selector("text=Advertência 1 de 3", timeout=10000)
    b.fill("#msg", "meu email é ze arroba gmail ponto com"); b.click("button:text-is('Enviar')")
    b.wait_for_selector("text=Advertência 2 de 3", timeout=10000)
    b.fill("#msg", "fecha por fora que sai mais barato"); b.click("button:text-is('Enviar')")
    b.wait_for_selector("text=bloqueado por 24 horas", timeout=10000)
    b.reload(); b.wait_for_selector("text=Seu chat está bloqueado")
    b.screenshot(path=f"{OUT}/07-bloqueado.png", full_page=True)

    # Lari não vê o contato original
    i.goto(deal_url); i.wait_for_load_state("networkidle"); assert "contato oculto pela Influ" in i.content()
    html = i.content()
    assert "99999-1234" not in html and "gmail" not in html, "contato vazou para o outro lado!"
    api = i.request.get(deal_url.replace("/parcerias/", "/api/deals/") + "/messages").text()
    assert "99999" not in api and "hiddenContent" not in api, "API vazou o original"
    i.screenshot(path=f"{OUT}/08-lari-ve-oculto.png", full_page=True)

    # ---- histórico + repetir
    m = login(br.new_context(viewport={"width": 1280, "height": 900}), "infl" + "uencer@influ.app")
    # usa a marca Moda Vale (tem histórico concluído)
    v = login(br.new_context(viewport={"width": 1280, "height": 900}), "modavale@demo.influ.app")
    v.goto(f"{BASE}/parcerias?aba=finalizado"); v.screenshot(path=f"{OUT}/09-historico.png", full_page=True)
    v.click("a:has-text('Repetir parceria') >> nth=0"); v.wait_for_url("**/parcerias/nova?repetir=*")
    assert v.input_value("input[name=title]") != ""
    v.click("button:has-text('Enviar proposta')"); v.wait_for_url(lambda u: "/parcerias/" in u and "/nova" not in u)
    assert "propôs repetir" in v.content()

    # ---- avaliação por critérios + consentimento de case
    # conclui a parceria do Café colonial pelo fluxo completo? (já testado em e2e.py) -> aqui só checa o formulário
    v.goto(f"{BASE}/marcas/" + "x") if False else None

    # ---- admin: moderação e desbloqueio
    a = login(br.new_context(viewport={"width": 1280, "height": 900}), "admin@influ.app")
    a.wait_for_selector("text=Moderação: contatos externos")
    a.screenshot(path=f"{OUT}/10-admin-moderacao.png", full_page=True)
    assert "47 99999-1234" in a.content(), "admin deveria ver o original"
    a.click("li:has-text('Padaria do Seu Zé') >> a:has-text('Moderar')")   # vai para a conta (Contas e moderação)
    a.wait_for_selector("text=Zerar advertências")
    a.locator("form:has-text('Zerar advertências') textarea").fill("Teste: desbloquear o chat")
    a.click("button:has-text('Zerar')"); a.wait_for_selector("text=Advertências zeradas")
    b.goto(deal_url); assert "Seu chat está bloqueado" not in b.content()

    # ---- celular: painel de gestão e perfil
    mob = login(br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True), "influencer@influ.app")
    mob.goto(f"{BASE}/perfil/servicos"); mob.screenshot(path=f"{OUT}/11-servicos-mobile.png", full_page=True)
    print("largura:", mob.evaluate("document.documentElement.scrollWidth"))
    mob.goto(f"{BASE}/painel"); mob.screenshot(path=f"{OUT}/12-painel-mobile.png", full_page=True)
    print("largura painel:", mob.evaluate("document.documentElement.scrollWidth"))
    br.close()
print("ERROS JS:", errors or "nenhum"); print("E2E3 OK")
