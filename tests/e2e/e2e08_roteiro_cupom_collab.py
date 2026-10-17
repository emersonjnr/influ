import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUTDIR, FIXTURES  # noqa: E402  (cookies + pastas)
# Roteiro + embaixador + cupom (manual e API) + resultados + collab em grupo + WhatsApp + indicação
import subprocess, re, json, urllib.request
from playwright.sync_api import sync_playwright
B="http://localhost:3000"; O=os.path.join(OUTDIR, "shots9/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
errs=[]
def login(br,email,vp={"width":1366,"height":900},mob=False):
    p=br.new_context(viewport=vp,is_mobile=mob).new_page(); p.on("pageerror",lambda e: errs.append(f"{email}: {str(e)[:150]}"))
    p.goto(B+"/login"); p.fill("input[name=email]",email); p.fill("input[name=password]","influ123"); p.click("button[type=submit]")
    p.wait_for_url(lambda u: any(x in u for x in ["/painel","/admin","/agencia"]), timeout=20000); return p
lari=q("select id from users where email='influencer@influ.app'")
with sync_playwright() as pw:
    br=pw.chromium.launch()
    i=login(br,"influencer@influ.app"); m=login(br,"marca@influ.app")
    # ---- WhatsApp opt-in
    i.goto(B+"/perfil"); i.fill("input[name=phone]","(47) 99999-1234"); i.check("input[name=optIn]"); i.click("button:has-text('Salvar WhatsApp')")
    i.wait_for_selector("text=também vão chegar no seu WhatsApp"); print("whatsapp:", q(f"select phone, whatsapp_opt_in from users where id='{lari}'"))
    # ---- proposta com roteiro + mensal
    m.goto(f"{B}/parcerias/nova?com={lari}"); m.fill("input[name=title]","Embaixadora do café"); m.fill("input[name=amount]","300")
    m.check("input[name=scriptRequired]"); m.check("input[name=recurring]"); m.fill("textarea[name=deliverables]","- 1 Reels por mês\n- 3 stories")
    m.click("button:has-text('Enviar proposta')"); m.wait_for_url(lambda u: "/parcerias/" in u and "/nova" not in u, timeout=20000); deal=m.url; did=deal.split("/")[-1]
    i.goto(deal); i.click("button:has-text('Aceitar')"); i.wait_for_selector("main >> text=Li o contrato abaixo", timeout=25000)
    ct=q(f"select contract_text from deals where id='{did}'"); print("contrato tem 2.1 roteiro e 8-A mensal:", "2.1. APROVAÇÃO DE ROTEIRO" in ct, "8-A" in ct)
    i.check("input[type=checkbox][required]"); i.click("button:has-text('Assinar contrato')"); i.wait_for_selector("text=Você já assinou")
    m.goto(deal); m.check("input[type=checkbox][required]"); m.click("button:has-text('Assinar contrato')"); m.wait_for_selector("text=Depósito protegido", timeout=10000)
    m.click("button:has-text('Depositar')"); m.wait_for_timeout(2500)
    # ---- cupom (marca cria após o contrato)
    m.goto(deal); m.fill("input[name=code]","lari10"); m.fill("input[name=benefit]","10% no café colonial"); m.click("button:has-text('Criar cupom')"); m.wait_for_selector("main >> text=Cupom LARI10", timeout=15000)
    m.fill("input[name=amount]","48,90"); m.click("button:has-text('Registrar venda')"); m.wait_for_selector("text=Venda registrada")
    # ---- roteiro: entrega bloqueada → envia → ajustes → reenvia → aprova
    i.goto(deal); print("entrega bloqueada sem roteiro:", "envie o roteiro" in i.inner_text("main"))
    i.fill("textarea[name=script]","Abro mostrando a mesa do café colonial, provo o pão de linguiça e falo do cupom LARI10 no final.")
    i.click("button:has-text('Enviar roteiro para aprovação')"); i.wait_for_selector("text=Aguardando a marca", timeout=15000)
    m.goto(deal); m.fill("textarea[name=feedback]","Mostre a fachada no começo, por favor."); m.click("button:has-text('Pedir ajustes')"); m.wait_for_selector("text=Ajustes pedidos", timeout=15000)
    i.goto(deal); i.click("button:has-text('Enviar versão ajustada')"); i.wait_for_selector("text=Aguardando a marca", timeout=15000)
    m.goto(deal); m.click("button:has-text('Aprovar roteiro')"); m.wait_for_selector("main >> text=✅ Aprovado", timeout=15000)
    m.screenshot(path=O+"01-roteiro-cupom.png", full_page=True)
    i.goto(deal); i.fill("input[name=url]","https://www.instagram.com/reel/embaixadora1"); i.fill("textarea[name=notes]","Reels com a fachada e o cupom."); i.click("button:has-text('Enviar entrega')")
    i.wait_for_selector("text=Entrega em revisão", timeout=25000)
    m.goto(deal); m.click("button:has-text('Aprovar e liberar')"); m.wait_for_selector("main >> text=Parceria concluída", timeout=20000)
    nxt=q(f"select id||'|'||status||'|'||cycle||'|'||(brand_signed_at is not null) from deals where repeat_of_id='{did}' and recurring")
    print("próximo ciclo:", nxt)
    # ---- resultados
    i.goto(deal+"#resultados"); 
    for k,v in [("reach","5400"),("views","7200"),("likes","610"),("comments","44"),("clicks","180")]: i.fill(f"input[name={k}]",v)
    i.click("button:has-text('Enviar resultados')"); i.wait_for_selector("text=Resultados da publi", timeout=15000)
    m.goto(deal); print("marca vê custo por mil:", "Custo por mil" in m.inner_text("main"))
    # ---- API do cupom
    m.goto(B+"/perfil/integracao"); m.click("button:has-text('Gerar chave')"); m.wait_for_timeout(1500); m.reload()
    key=re.search(r"influ_[A-Za-z0-9_-]{20,}", m.inner_text("main")).group(0)
    req=urllib.request.Request(B+"/api/cupons/vendas", data=json.dumps({"cupom":"LARI10","valor":129.9,"pedido":"#1042"}).encode(), headers={"Authorization":"Bearer "+key,"Content-Type":"application/json"}, method="POST")
    r=urllib.request.urlopen(req); print("API venda:", r.status, r.read().decode())
    try:
        bad=urllib.request.Request(B+"/api/cupons/vendas", data=b'{"cupom":"LARI10","valor":10}', headers={"Authorization":"Bearer errada","Content-Type":"application/json"}, method="POST"); urllib.request.urlopen(bad)
    except urllib.error.HTTPError as e: print("API chave errada:", e.code)
    print("vendas do cupom:", q("select count(*), sum(amount) from coupon_uses cu join coupons c on c.id=cu.coupon_id where c.code='LARI10'"))
    m.screenshot(path=O+"02-integracao.png", full_page=True)
    # ---- encerrar renovação no novo ciclo
    nid=nxt.split("|")[0]; m.goto(f"{B}/parcerias/{nid}"); m.click("button:has-text('Encerrar renovação')"); m.wait_for_timeout(1500)
    print("renovação encerrada:", q(f"select recurring_ended_at is not null from deals where id='{nid}'"))
    # ---- collab em grupo
    m.goto(B+"/collabs/nova"); m.fill("input[name=title]","Noite do pão de queijo"); m.fill("input[name=amount]","150"); m.fill("input[name=slots]","3")
    m.click("button:has-text('Abrir collab')"); m.wait_for_url(lambda u: "/collabs/" in u and "/nova" not in u, timeout=20000); col=m.url
    i.goto(col); i.fill("textarea[name=message]","Topo! Moro perto."); i.click("button:has-text('Candidatar-me')"); i.wait_for_url(lambda u: "/parcerias/" in u, timeout=20000)
    print("parceria da collab:", q(f"select count(*) from deals where collab_id='{col.split('/')[-1]}' and influencer_id='{lari}'"))
    i.goto(col); i.fill("input[name=content]","Gente, me chama no zap 47 98888-7777 pra combinar"); i.click("button:has-text('Enviar')"); i.wait_for_timeout(1500)
    print("contato ocultado no grupo:", "98888" not in q(f"select string_agg(content,' ') from collab_messages where collab_id='{col.split('/')[-1]}'"))
    i.fill("input[name=content]","Chego às 19h com a ring light!"); i.click("button:has-text('Enviar')"); i.wait_for_timeout(1500)
    m.goto(col); m.wait_for_timeout(800); print("marca vê mensagem do grupo:", "ring light" in m.inner_text("main")); m.screenshot(path=O+"03-collab.png", full_page=True)
    # ---- WhatsApp registrado na caixa de saída
    print("whatsapp na caixa de saída:", q(f"select count(*) from email_outbox where kind like 'WHATSAPP%' and user_id='{lari}'"))
    # ---- indicação
    n=br.new_context(viewport={"width":390,"height":844},is_mobile=True).new_page(); n.on("pageerror",lambda e: errs.append(str(e)[:150]))
    n.goto(B+"/cadastro?ref=LARI-DEMO&tipo=BRAND"); print("banner de indicação:", "Indicado por Lari" in n.inner_text("body"))
    n.fill("input[name=name]","Rafa Doceria"); n.fill("input[name=email]","rafa@doceria.com"); n.fill("input[name=password]","segredo1"); n.fill("input[name=city]","Joinville"); n.select_option("select[name=state]","SC")
    n.fill("input[name=companyName]","Doceria da Rafa"); n.fill("input[name=monthlyBudget]","800"); n.check("input[name=terms]"); n.click("button:has-text('Criar conta')"); n.wait_for_url("**/painel", timeout=20000)
    print("indicado:", q(f"select (referred_by_id='{lari}'), extra_credits, referral_code is not null from users where email='rafa@doceria.com'"))
    i.goto(B+"/indique"); i.screenshot(path=O+"04-indique.png", full_page=True); print("página indique mostra 1 cadastro:", re.search(r"(\d+)\s*Cadastros pelo seu link", i.inner_text("main")).group(1))
    # ---- perfil novo com prova
    m.goto(f"{B}/influenciadores/{lari}"); t=m.inner_text("main"); print("perfil: comprovado", "Comprovado na Influ" in t, "| vendas", "Vendas com o cupom" in t)
    m.screenshot(path=O+"05-perfil-lari.png", full_page=True)
    br.close()
print("ERROS JS:", errs or "nenhum"); print("E2E8 OK")
