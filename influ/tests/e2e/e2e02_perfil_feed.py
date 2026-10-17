import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUTDIR, FIXTURES  # noqa: E402  (cookies + pastas)
import os
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3000"
D = FIXTURES
OUT = os.path.join(OUTDIR, "shots2"); os.makedirs(OUT, exist_ok=True)

# imagens de teste
av = Image.new("RGB", (600, 600), "#e8a87c"); dr = ImageDraw.Draw(av); dr.ellipse((150, 120, 450, 420), fill="#7a3e1d"); av.save(f"{D}/avatar.png")
cv = Image.new("RGB", (1800, 600), "#f3d9b1"); dr = ImageDraw.Draw(cv)
for x in range(0, 1800, 120): dr.rectangle((x, 380, x + 80, 600), fill="#c47a3a")
cv.save(f"{D}/cover.jpg")
pf = Image.new("RGB", (900, 700), "#d9c2a7"); ImageDraw.Draw(pf).ellipse((250, 150, 650, 550), fill="#8b5a2b"); pf.save(f"{D}/pf.jpg")

errors = []
def login(ctx, email):
    p = ctx.new_page(); p.on("pageerror", lambda e: errors.append(f"{email}: {e}"))
    p.goto(f"{BASE}/login"); p.fill("input[name=email]", email); p.fill("input[name=password]", "influ123")
    p.click("button[type=submit]"); p.wait_for_url("**/admin" if email.startswith("admin") else "**/painel"); return p

with sync_playwright() as pw:
    br = pw.chromium.launch()
    i = login(br.new_context(viewport={"width": 1280, "height": 900}), "influencer@influ.app")
    i.screenshot(path=f"{OUT}/01-painel-influencer.png", full_page=True)
    assert "Top marcas" in i.content() and "Destaque" in i.content()

    # ---- perfil completo
    i.goto(f"{BASE}/perfil")
    i.set_input_files("input[name=avatar]", f"{D}/avatar.png")
    i.set_input_files("input[name=cover]", f"{D}/cover.jpg")
    i.wait_for_timeout(800)
    i.fill("input[name=audienceFemalePct]", "71")
    i.fill("input[name=contentTypes]", "Reels, Stories, Review de restaurante")
    i.click("button:text-is('Salvar')")
    i.wait_for_selector("text=Perfil salvo", timeout=15000)
    i.goto(f"{BASE}/perfil/portfolio")
    # portfólio com imagem
    i.set_input_files("input[name=image]", f"{D}/pf.jpg"); i.wait_for_timeout(600)
    i.fill("form:has(input[name=image]) input[name=title]", "Festival do pastel")
    i.fill("form:has(input[name=image]) input[name=partner]", "Pastelaria Vó Nena")
    i.fill("form:has(input[name=image]) input[name=results]", "15 mil views, fila na porta no sábado")
    i.click("button:text-is('Adicionar')")
    i.wait_for_selector("text=Trabalho adicionado", timeout=15000)
    i.screenshot(path=f"{OUT}/02-editar-perfil.png", full_page=True)

    # ---- comprar destaque
    i.goto(f"{BASE}/carteira"); i.fill("#topup", "100"); i.click("button:has-text('Pagar (simulado)')")
    i.wait_for_selector("text=Pix recebido", timeout=10000)
    i.goto(f"{BASE}/destaque"); i.click("label:has-text('7 dias')")
    i.click("button:has-text('Ativar destaque')")
    i.wait_for_selector("text=Destaque ativado", timeout=10000)
    i.screenshot(path=f"{OUT}/03-destaque.png", full_page=True)

    # ---- marca vê Lari em destaque e clica
    b = login(br.new_context(viewport={"width": 1280, "height": 900}), "marca@influ.app")
    b.goto(f"{BASE}/explorar?tab=influenciadores")
    b.screenshot(path=f"{OUT}/04-explorar-com-destaque.png", full_page=True)
    first = b.locator("ul li").first.inner_text()
    print("primeiro card:", first.split("\n")[:2])
    for _ in range(15):
        if b.locator("li:has-text('Lari Monteiro') a[href*='?d=']").count(): break
        b.reload()
    b.screenshot(path=f"{OUT}/04b-lari-em-destaque.png")
    b.click("li:has-text('Lari Monteiro') a[href*='?d='] >> nth=0")
    b.wait_for_selector("text=Portfólio")
    b.screenshot(path=f"{OUT}/05-perfil-publico.png", full_page=True)
    assert "Festival do pastel" in b.content() and "71%" in b.content()

    # ---- marca destaca uma campanha
    b.goto(f"{BASE}/painel"); b.click("text=Café colonial de domingo >> nth=-1")
    b.wait_for_url("**/campanhas/*"); b.click("text=Destacar esta campanha")
    b.wait_for_url("**/destaque?campanha=*")
    b.click("button:has-text('Ativar destaque')")
    b.wait_for_selector("text=Destaque ativado", timeout=10000)
    b.goto(f"{BASE}/marcas/" + b.evaluate("1") if False else f"{BASE}/destaque")
    b.screenshot(path=f"{OUT}/06-destaque-marca.png", full_page=True)

    # ---- Lari vê o clique registrado
    i.goto(f"{BASE}/destaque")
    rows = i.locator("tbody tr").first.inner_text()
    print("linha destaque Lari:", rows.replace("\t", " | "))

    # ---- admin
    a = login(br.new_context(viewport={"width": 1280, "height": 900}), "admin@influ.app")
    a.screenshot(path=f"{OUT}/07-admin.png", full_page=True)

    # ---- celular: perfil público e explorar campanhas
    m = login(br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True), "influencer@influ.app")
    m.goto(f"{BASE}/explorar"); m.screenshot(path=f"{OUT}/08-explorar-mobile.png", full_page=True)
    m.goto(f"{BASE}/destaque"); m.screenshot(path=f"{OUT}/09-destaque-mobile.png", full_page=True)
    w = m.evaluate("document.documentElement.scrollWidth")
    print("largura mobile:", w)
    br.close()
print("ERROS JS:", errors or "nenhum"); print("E2E2 OK")
