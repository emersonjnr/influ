# Vídeo para CRIADORES (vertical 9:16): da vaga paga ao dinheiro na carteira.
import subprocess, sys
from rec import Rec, B
from cards import card
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True,env={"PGPASSWORD":"postgres","PATH":"/usr/bin:/bin"}).stdout.strip()
subprocess.run("npm run -s db:seed", cwd=__import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "../.."), shell=True, capture_output=True)

r = Rec("criador", {"width": 432, "height": 768}, 2.5, (1080, 1920), mobile=True).start()
FOOT = "Demonstração com dados fictícios"
p = r.context("influencer@influ.app")

def s1(p):
    r.card(card("Para criadores de conteúdo", "Feche parcerias com marcas.<br>Com contrato e pagamento garantido.", footer=FOOT, vertical=True, zoom=0.4))
r.scene(["Você cria conteúdo e quer fechar parcerias com marcas, sem levar calote?", "Conheça a Influ."], s1, tail=0.9)

def s2(p):
    p.goto(B + "/painel"); p.wait_for_timeout(900)
    for _ in range(5): r.scroll(330, 1300)
    r.scroll(-10000, 900)
r.scene(["Na Influ, você vê marcas e campanhas do seu tamanho, inclusive comércios perto de você.", "Pequeno ou grande, cada criador tem o seu espaço."], s2)

def s3(p):
    card_ = p.locator("[data-testid=dist-card][href='/distribuidas/dist-demo-diamante']")
    r.scroll_to(card_, offset=260); r.click(card_); p.wait_for_url("**/distribuidas/**"); p.wait_for_timeout(700)
    r.scroll(380, 1400)
    r.scroll_to(p.locator("text=Você recebe"), offset=120, ms=1300); r.hl(p.locator("text=Você recebe").locator(".."))
    p.wait_for_timeout(900)
    r.click(p.locator("input[name=aceite]"))
    r.click(p.locator("button:has-text('Assinar e entrar na campanha')")); p.wait_for_url("**/parcerias/**"); p.wait_for_timeout(900)
r.scene(["Nas vagas pagas, a marca já depositou o dinheiro antes de você entrar.", "É só ler o termo, aceitar, e a vaga já começa paga."], s3)

def s4(p):
    r.hl(p.locator("text=Pago · em produção").first); p.wait_for_timeout(1200)
    msg = p.locator("#msg"); r.scroll_to(msg, offset=420)
    r.type(msg, "me chama no zap 13 99876-5432", delay=55); p.wait_for_timeout(1600)
    msg.fill(""); r.type(msg, "Oi! Já vou gravar amanhã cedo 😉", delay=45)
    r.click(p.get_by_role("button", name="Enviar", exact=True)); p.wait_for_timeout(1200)
r.scene(["Tudo acontece num só lugar: contrato, chat e entrega.", "Telefone e e-mail são ocultados, para ninguém te tirar da plataforma, e você não cair em golpe."], s4)

DEAL = None
def s5(p):
    global DEAL
    DEAL = p.url.split("/parcerias/")[1]
    url = p.locator("input[name=url]"); r.scroll_to(url, offset=200)
    r.type(url, "https://instagram.com/reel/lari-conta", delay=30)
    r.type(p.locator("textarea[name=notes]"), "Reels publicado + 2 stories com o link.", delay=30)
    r.click(p.locator("button:has-text('Enviar entrega')")); p.wait_for_timeout(1500)
    r.scroll(-10000, 900)
r.scene(["Publicou? Mande o link aqui.", "A marca tem três dias para aprovar. Se não responder, o pagamento é liberado sozinho."], s5)

# fora da gravação: a marca aprova a entrega
b = r.br.new_context(); bp = b.new_page()
bp.goto(B + "/login"); bp.fill("input[name=email]", "bancoaurora@demo.influ.app"); bp.fill("input[name=password]", "influ123"); bp.click("button[type=submit]"); bp.wait_for_url("**/painel")
bp.goto(B + "/distribuidas/dist-demo-diamante"); bp.click("button:has-text('Aprovar entregas')"); bp.wait_for_timeout(4000); b.close()

def s6(p):
    p.goto(B + "/carteira"); p.wait_for_timeout(1200)
    r.scroll(300, 1400); r.scroll(300, 1400)
r.scene(["Aprovou, o dinheiro cai na sua carteira, e você saca por Pix.", "A taxa da Influ é de dez por cento, e só quando você recebe."], s6)

def s7(p):
    p.goto(B + "/perfil/redes"); p.wait_for_timeout(1000); r.scroll(260, 1500)
    lari = q("select id from users where email='influencer@influ.app'")
    p.goto(f"{B}/influenciadores/{lari}"); p.wait_for_timeout(1000)
    for _ in range(4): r.scroll(420, 1200)
r.scene(["Conecte suas redes e ganhe o selo de verificado.", "Seu perfil vira um mídia kit vivo, com números comprovados em cada parceria."], s7)

def s8(p):
    r.card(card("Comece agora", "Crie sua conta grátis", sub="influ-golm.vercel.app", footer=FOOT, vertical=True, zoom=0.4,
                bullets=["✍️ Contrato digital", "🔒 Pagamento garantido", "⚡ Saque por Pix"]))
r.scene(["Crie sua conta grátis e comece a fechar parcerias com segurança.", "Influ. Parceria boa é parceria garantida."], s8, tail=1.6)

STYLE = "Style: S,Plus Jakarta Sans,58,&H00FFFFFF,&H00FFFFFF,&H00000000,&H9E101828,1,0,0,0,100,100,0,0,3,18,0,2,70,70,330,1"
r.build(sys.argv[1] if len(sys.argv) > 1 else __import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'influ-criadores.mp4'), STYLE)
