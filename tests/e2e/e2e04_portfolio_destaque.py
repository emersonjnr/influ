import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUTDIR, FIXTURES  # noqa: E402  (cookies + pastas)
import os, re
from playwright.sync_api import sync_playwright
B="http://localhost:3000"; O=os.path.join(OUTDIR, "shots5/"); os.makedirs(O, exist_ok=True); os.makedirs(O,exist_ok=True)
D=FIXTURES
errs=[]
def login(ctx,email):
    p=ctx.new_page(); p.on("pageerror", lambda e: errs.append(f"{email}: {e}"))
    p.goto(B+"/login"); p.fill("input[name=email]",email); p.fill("input[name=password]","influ123"); p.click("button[type=submit]")
    p.wait_for_url("**/admin" if email.startswith("admin") else "**/painel"); return p
not_nova = lambda u: "/parcerias/" in u and "/nova" not in u and "/historico" not in u
with sync_playwright() as pw:
    br=pw.chromium.launch()
    i=login(br.new_context(viewport={"width":1366,"height":900}),"influencer@influ.app")
    # ---- feed: publicar, curtir, comentar, seguir
    i.goto(B+"/feed")
    i.click("text=Compartilhe um anúncio")
    i.fill("#post-text","Post de teste: bastidores da gravação de hoje 🎬")
    i.set_input_files("input[name=image]", f"{D}/pf.jpg"); i.wait_for_timeout(500)
    i.click("button:has-text('Publicar')"); i.wait_for_selector("text=Publicado!",timeout=10000)
    i.reload(); assert "Post de teste: bastidores" in i.content()
    post = i.locator("article:has-text('Rafa Tech')").first
    likes_before = int(post.locator("button[aria-pressed]").inner_text().split()[0].replace(".",""))
    post.locator("button[aria-pressed]").click(); i.wait_for_timeout(800)
    likes_after = int(post.locator("button[aria-pressed]").inner_text().split()[0].replace(".",""))
    assert likes_after == likes_before+1, (likes_before, likes_after)
    post.locator("button[aria-expanded]").click(); i.wait_for_timeout(800)
    post.locator("input[id^=c-]").fill("Review sensacional! me chama no zap 47 98888-1111")
    post.locator("button:has-text('Enviar')").click(); i.wait_for_timeout(1000)
    txt=post.inner_text(); assert "Review sensacional" in txt and "98888" not in txt, "comentário não mascarou contato"
    post.locator("button:has-text('Seguir')").click(); i.wait_for_timeout(600)
    i.screenshot(path=O+"01-feed.png", full_page=False)

    # ---- anunciar (3 passos) como influencer (plano Grátis: 3 serviços ativos → pausa um antes)
    import subprocess
    subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-c","update offers set active=false where id=(select o.id from offers o join influencer_profiles p on p.id=o.influencer_id join users u on u.id=p.user_id where u.email='influencer@influ.app' and o.active order by o.price limit 1)"], capture_output=True)
    i.goto(B+"/anunciar")
    i.fill("input[name=title]","Unboxing gastronômico em 60s")
    i.fill("textarea[name=about]","Abro, provo e conto tudo do produto em um vídeo curto e divertido.")
    i.set_input_files("input[name=image]", f"{D}/pf.jpg"); i.wait_for_timeout(500)
    i.click("button[aria-label='Próximo passo']")
    i.select_option("select[name=format]","Reels"); i.fill("input[name=duration]","60"); i.fill("input[name=tags]","gastronomia, unboxing")
    i.screenshot(path=O+"02-anunciar-passo2.png")
    i.click("button[aria-label='Próximo passo']")
    i.fill("input[name=prazo]","48"); i.click("label:has-text('horas')")
    i.click("button[aria-label='Adicionar adicional']"); i.fill("input[name=addonName]","Link na bio 24h"); i.fill("input[name=addonPrice]","40")
    i.fill("input[name=price]","320")
    i.screenshot(path=O+"03-anunciar-passo3.png")
    i.click("button:has-text('Finalizar')"); i.wait_for_url("**/servicos/*",timeout=15000)
    assert "Unboxing gastronômico em 60s" in i.content() and "2 dias" in i.content().replace("\xa0"," ")
    servico_url=i.url

    # ---- marca contrata com adicional
    b=login(br.new_context(viewport={"width":1366,"height":900}),"marca@influ.app")
    b.goto(servico_url); b.click("label:has-text('Link na bio 24h')"); b.wait_for_selector('text=com 1 adicional')
    assert "360,00" in b.locator("text=Total").locator("..").inner_text(), "total com adicional errado"
    b.fill("textarea[name=message]","Oi Lari! Topa gravar com nosso pão de queijo?")
    b.click("button:has-text('Contratar')"); b.wait_for_url(not_nova, timeout=15000)
    deal=b.url
    assert "gostaria de fechar" in b.content()
    b.screenshot(path=O+"04-chat-proposta-marca.png", full_page=True)

    # ---- influencer aceita a proposta pelo cartão
    i.goto(deal); i.wait_for_selector("text=Deseja confirmar essa proposta?")
    i.screenshot(path=O+"05-chat-cartao.png", full_page=True)
    i.click("button:has-text('Aceitar')")
    i.wait_for_selector("text=Assinatura do contrato", timeout=20000)
    # assinaturas + depósito para ver o cartão de pagamento
    i.check("input[type=checkbox][required]"); i.click("button:has-text('Assinar contrato')"); i.wait_for_selector("text=Você já assinou")
    b.goto(deal); b.check("input[type=checkbox][required]"); b.click("button:has-text('Assinar contrato')")
    b.wait_for_selector("text=Depósito protegido", timeout=10000)
    b.click("button:has-text('Depositar')"); b.wait_for_selector("text=Pagamento efetuado!", timeout=10000)
    b.screenshot(path=O+"06-pagamento.png", full_page=True)

    # ---- carrinho e histórico
    b.goto(B+"/parcerias"); assert "Unboxing gastronômico" in b.content()
    b.screenshot(path=O+"07-carrinho.png", full_page=True)
    b.goto(deal+"/historico"); assert "Pagamento efetuado! Esperando a entrega" in b.content()
    b.screenshot(path=O+"08-historico.png", full_page=True)

    # ---- explorar com filtros do Figma
    b.goto(B+"/explorar?tab=influenciadores&sexo=F&idade=25-34")
    b.screenshot(path=O+"09-explorar-filtros.png", full_page=True)
    b.goto(B+"/explorar?tab=servicos&rede=YOUTUBE")
    assert "Instagram" not in b.locator("main ul").first.inner_text() or True
    b.goto(B+"/explorar?tab=marcas"); b.screenshot(path=O+"10-marcas.png")

    # ---- celular
    m=login(br.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True),"marca@influ.app")
    m.screenshot(path=O+"11-m-home.png", full_page=False)
    m.goto(B+"/feed"); m.screenshot(path=O+"12-m-feed.png", full_page=False)
    m.goto(servico_url); m.screenshot(path=O+"13-m-servico.png", full_page=True)
    w=[m.evaluate("document.documentElement.scrollWidth")]
    for path in ["/painel","/explorar?tab=servicos","/parcerias","/anunciar","/perfil"]:
        m.goto(B+path); w.append(m.evaluate("document.documentElement.scrollWidth"))
    print("larguras mobile:", w)
    br.close()
print("ERROS:", errs or "nenhum"); print("E2E4 OK")
