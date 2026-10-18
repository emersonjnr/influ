# Vídeo para MARCAS (horizontal 16:9): busca, perfil, campanha com IA, contrato e pagamento protegido, campanha distribuída.
import subprocess, sys
from rec import Rec, B
from cards import card
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True,env={"PGPASSWORD":"postgres","PATH":"/usr/bin:/bin"}).stdout.strip()
subprocess.run("npm run -s db:seed", cwd=__import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "../.."), shell=True, capture_output=True)

r = Rec("marca", {"width": 1280, "height": 720}, 1.5, (1920, 1080), mobile=False).start()
FOOT = "Demonstração com dados fictícios"
Z = 0.6667
p = r.context("studiovittapilates@demo.influ.app")

def b1(p):
    r.card(card("Para marcas", "Marketing de influência<br>simples, seguro e medido.", footer=FOOT, zoom=Z))
r.scene(["Divulgar com influenciadores pode ser simples, seguro e medido.", "Esta é a Influ, para marcas."], b1, tail=0.9)

def b2(p):
    p.goto(B + "/painel"); p.wait_for_timeout(700)
    box = p.locator("header input[placeholder^='Busque']").first
    r.type(box, "fitness em Joinville no Instagram", delay=45); p.keyboard.press("Enter")
    p.wait_for_url("**/explorar**"); p.wait_for_timeout(1300)
    r.scroll(320, 1500); r.scroll(320, 1500)
r.scene(["Busque do seu jeito: a inteligência artificial entende.", "Você vê criadores do seu porte, com seguidores, preço, avaliações e compatibilidade com a sua marca."], b2)

def b3(p):
    tile = p.locator("article a[href^='/influenciadores/']").first
    r.click(tile); p.wait_for_url("**/influenciadores/**"); p.wait_for_timeout(1000)
    for _ in range(5): r.scroll(380, 1250)
r.scene(["No perfil, o que importa: resultados comprovados em parcerias anteriores, o público e os preços de cada serviço."], b3)

def b4(p):
    p.goto(B + "/campanhas/nova"); p.wait_for_timeout(800)
    r.type(p.locator("#idea"), "quero divulgar a aula experimental grátis de pilates para mulheres de Joinville", delay=16)
    r.click(p.locator("button:has-text('Gerar briefing')")); p.wait_for_timeout(1600)
    pk = p.locator("[data-testid=product-picker] button")
    r.scroll_to(p.locator("[data-testid=product-picker]"), offset=200)
    r.click(pk.nth(0)); r.click(pk.nth(1))
    b = p.locator("input[name=budget]"); r.scroll_to(b, offset=260); r.type(b, "800", delay=80)
    r.click(p.locator("label.chip:has-text('Instagram')").first) if p.locator("input[name=platforms]:checked").count() == 0 else None
    r.click(p.locator("button:has-text('Publicar campanha')")); p.wait_for_url("**/campanhas/**"); p.wait_for_timeout(1500)
r.scene(["Para receber candidaturas, crie uma campanha em minutos.", "Descreva a ideia numa frase e a Influ monta o briefing. Você escolhe os produtos do catálogo e o orçamento.", "Publicou, e os criadores do seu nível já podem se candidatar."], b4)

pad = r.context("marca@influ.app")
deal = q("select id from deals where status='AGUARDANDO_PAGAMENTO' and brand_id=(select id from users where email='marca@influ.app') limit 1")
def b5(p):
    p.goto(f"{B}/parcerias/{deal}"); p.wait_for_timeout(1000)
    c = p.locator("summary:has-text('Contrato')").first
    if c.count(): r.scroll_to(c, offset=300); r.click(c); p.wait_for_timeout(900); r.scroll(260, 1200)
    btn = p.locator("button:has-text('Depositar')").first
    r.scroll_to(btn, offset=320); r.hl(btn); p.wait_for_timeout(700); r.click(btn); p.wait_for_timeout(1800)
    r.scroll(-10000, 1000)
r.scene(["Fechou o acordo? O contrato é gerado e assinado digitalmente pelas duas partes.", "Você deposita, e a Influ guarda o dinheiro. O criador só recebe quando você aprova a entrega."], b5)

ba = r.context("bancoaurora@demo.influ.app")
def b6(p):
    p.goto(B + "/distribuidas/dist-demo-diamante"); p.wait_for_timeout(1000)
    r.move(p.locator("[data-testid=dist-kpis] > div").nth(0)); p.wait_for_timeout(700)
    r.move(p.locator("[data-testid=dist-kpis] > div").nth(7)); p.wait_for_timeout(700)
    r.click(p.locator("button:has-text('Aprovar entregas')")); p.wait_for_timeout(1800)
    r.scroll(420, 1500)
r.scene(["Para lançamentos, use a campanha distribuída: uma verba dividida entre dezenas de micro e pequenos criadores.", "Num só painel, você acompanha as vagas, aprova as entregas em lote e vê o alcance e o custo por mil visualizações."], b6)

def b7(p):
    p.goto(B + "/planos"); p.wait_for_timeout(1000)
    r.scroll(150, 1400); r.hl(p.locator("[data-testid=plans-BRAND] article").nth(1)); p.wait_for_timeout(1500); r.scroll(330, 1500)
r.scene(["Comece grátis. A Influ cobra dez por cento só quando a parceria é concluída.", "E o plano Pro libera ferramentas para quem quer ir além."], b7)

def b8(p):
    r.card(card("Comece agora", "Crie a conta da sua marca grátis", sub="influ-golm.vercel.app", footer=FOOT, zoom=Z,
                bullets=["🔎 Criadores do seu porte, perto de você", "✍️ Contrato digital e pagamento protegido", "📊 Resultados comprovados"]))
r.scene(["Influ. Marketing de influência com contrato, pagamento protegido e resultado comprovado.", "Crie a conta da sua marca grátis."], b8, tail=1.6)

STYLE = "Style: S,Plus Jakarta Sans,52,&H00FFFFFF,&H00FFFFFF,&H00000000,&H9E101828,1,0,0,0,100,100,0,0,3,16,0,2,160,160,60,1"
r.build(sys.argv[1] if len(sys.argv) > 1 else __import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'influ-marcas.mp4'), STYLE)
