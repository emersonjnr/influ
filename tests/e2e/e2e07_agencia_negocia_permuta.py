import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUTDIR, FIXTURES  # noqa: E402  (cookies + pastas)
# Agência negociando + divisão + permuta auditada + perto de você
import subprocess, re
from playwright.sync_api import sync_playwright
B="http://localhost:3000"; O=os.path.join(OUTDIR, "shots7/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
errs=[]
def login(br,email,vp={"width":1366,"height":900},mob=False):
    p=br.new_context(viewport=vp,is_mobile=mob).new_page(); p.on("pageerror",lambda e: errs.append(f"{email}: {e}"))
    p.goto(B+"/login"); p.fill("input[name=email]",email); p.fill("input[name=password]","influ123"); p.click("button[type=submit]")
    p.wait_for_url(lambda u: any(x in u for x in ["/painel","/admin","/agencia"]), timeout=20000); return p
lari=q("select id from users where email='influencer@influ.app'")
with sync_playwright() as pw:
    br=pw.chromium.launch()
    i=login(br,"influencer@influ.app")
    # ---- perto de você
    print("perto de você:", "Perto de você" in i.inner_text("main")); i.screenshot(path=O+"01-perto.png")
    # ---- entra na agência, divisão, permissões
    i.goto(B+"/perfil/agencia"); i.fill("input[name=code]","AG-VIBE26"); i.click("button:has-text('Entrar no time')"); i.wait_for_selector("main >> text=Gerenciado por")
    g=login(br,"agencia@influ.app")
    card=g.locator("li:has-text('Lari Monteiro')"); card.locator("input[name=pct]").fill("20"); card.locator("button:has-text('Propor divisão')").click()
    g.wait_for_timeout(1500)
    i.goto(B+"/perfil/agencia"); i.click("button:has-text('Aceitar 20%')"); i.wait_for_selector("text=20% para a agência")
    i.check("input[name=canNegotiate]"); i.click("button:has-text('Salvar permissões')"); i.wait_for_selector("text=Permissões salvas")
    i.screenshot(path=O+"02-perfil-agencia.png", full_page=True)
    print("vínculo:", q(f"select can_negotiate, can_sign, split_pct from agency_members where influencer_id='{lari}' and status='ATIVO'"))
    # ---- marca contrata serviço da Lari
    m=login(br,"marca@influ.app")
    oid=q(f"select o.id from offers o join influencer_profiles p on p.id=o.influencer_id where p.user_id='{lari}' and o.active order by o.price limit 1")
    m.goto(f"{B}/servicos/{oid}"); m.fill("textarea[name=message]","Oi Lari! Topa?"); m.click("button:has-text('Contratar')")
    m.wait_for_url(lambda u: "/parcerias/" in u and "/nova" not in u, timeout=20000); deal=m.url
    # ---- agência negocia
    g.goto(deal); g.wait_for_selector("text=Negociando em nome de")
    g.fill("#msg","Olá! Sou da Vibe Talentos, cuido da agenda da Lari. Podemos gravar no sábado."); g.click("button:text-is('Enviar')")
    g.wait_for_selector("text=cuido da agenda", timeout=15000)
    g.click("button:has-text('Aceitar')"); g.wait_for_selector("text=Aguardando Lari assinar pelo app", timeout=25000)
    print("agência sem permissão de assinar vê o aviso ✓")
    g.screenshot(path=O+"03-agencia-negociando.png", full_page=True)
    print("snapshot divisão no contrato:", q(f"select agency_pct, agency_id is not null from deals where id='{deal.split('/')[-1]}'"))
    # ---- assinaturas, depósito, entrega pela agência, aprovação
    i.goto(deal); i.screenshot(path=O+"04-lari-ve-agencia.png", full_page=True)
    i.check("input[type=checkbox][required]"); i.click("button:has-text('Assinar contrato')"); i.wait_for_timeout(1500)
    m.goto(deal); m.check("input[type=checkbox][required]"); m.click("button:has-text('Assinar contrato')"); m.wait_for_selector("text=Depósito protegido", timeout=10000)
    m.click("button:has-text('Depositar')"); m.wait_for_timeout(2000)
    g.goto(deal); g.fill("input[name=url]","https://www.instagram.com/reel/agencia1"); g.fill("textarea[name=notes]","Reels publicado pela Lari, link enviado pela agência.")
    g.click("button:has-text('Enviar entrega')"); g.wait_for_selector("text=Entrega em revisão", timeout=25000)
    bal0=q(f"select balance from users where id='{lari}'"); ag0=q("select balance from users where email='agencia@influ.app'")
    m.goto(deal); m.click("button:has-text('Aprovar e liberar')"); m.wait_for_selector("text=Parceria concluída", timeout=15000)
    amt=int(q(f"select amount from deals where id='{deal.split('/')[-1]}'"))
    bal1=q(f"select balance from users where id='{lari}'"); ag1=q("select balance from users where email='agencia@influ.app'")
    print(f"valor {amt/100:.2f} → Lari +{(int(bal1)-int(bal0))/100:.2f} | agência +{(int(ag1)-int(ag0))/100:.2f} | Influ {amt*0.1/100:.2f}")
    assert int(ag1)-int(ag0)==round(amt*0.2) and int(bal1)-int(bal0)==amt-round(amt*0.1)-round(amt*0.2)
    print("avisos da Lari sobre a agência:", q(f"select count(*) from notifications where user_id='{lari}' and title like 'Vibe Talentos%'"))
    # ---- permuta
    m.goto(f"{B}/parcerias/nova?com={lari}"); m.fill("input[name=title]","Café colonial em troca de Reels")
    m.click("button[role=radio]:has-text('Permuta')"); m.fill("input[name=barterDescription]","Café colonial completo para 2 pessoas"); m.fill("input[name=barterValue]","180")
    m.fill("textarea[name=deliverables]","- 1 Reels na padaria\n- 2 stories"); m.screenshot(path=O+"05-proposta-permuta.png", full_page=True)
    m.click("button:has-text('Enviar proposta')"); m.wait_for_url(lambda u: "/parcerias/" in u and "/nova" not in u, timeout=20000); pd=m.url; pid=pd.split('/')[-1]
    i.goto(pd); i.click("button:has-text('Aceitar')"); i.wait_for_selector("main >> text=Li o contrato abaixo", timeout=25000)
    print("contrato tem cláusula de permuta:", "4.5. PERMUTA" in q(f"select contract_text from deals where id='{pid}'"))
    i.check("input[type=checkbox][required]"); i.click("button:has-text('Assinar contrato')"); i.wait_for_timeout(1500)
    m.goto(pd); m.check("input[type=checkbox][required]"); m.click("button:has-text('Assinar contrato')"); m.wait_for_selector("text=Confirmar a permuta", timeout=10000)
    m.screenshot(path=O+"06-confirmar-permuta.png", full_page=True)
    m.click("button:has-text('Confirmar permuta')"); m.wait_for_selector("text=Permuta em andamento", timeout=15000)
    print("taxa cobrada da marca:", q(f"select amount from transactions where deal_id='{pid}' and type='TAXA_PERMUTA'"), "| receita Influ:", q(f"select amount from transactions where deal_id='{pid}' and type='TAXA'"))
    i.wait_for_timeout(1000); i.goto(pd); i.wait_for_selector("main >> text=Seu código de permuta", timeout=20000); print("Lari não vê 'Enviar entrega' antes de receber:", i.locator("button:has-text('Enviar entrega')").count()==0)
    i.screenshot(path=O+"07-lari-codigo.png", full_page=True)
    code=q(f"select barter_voucher from deals where id='{pid}'")
    m.goto(pd); m.fill("input[name=code]","PX-ERRADO"); m.click("button:has-text('Validar código')"); m.wait_for_selector("text=Código não confere"); print("código errado recusado ✓")
    m.fill("input[name=code]",code.lower()); m.click("button:has-text('Validar código')"); m.wait_for_timeout(2000)
    print("status permuta:", q(f"select barter_status, barter_confirmed_by from deals where id='{pid}'"))
    i.goto(pd); i.fill("input[name=url]","https://www.instagram.com/reel/cafe"); i.fill("textarea[name=notes]","Reels na padaria + stories."); i.click("button:has-text('Enviar entrega')")
    i.wait_for_selector("text=Entrega em revisão", timeout=25000)
    m.goto(pd); m.click("button:has-text('Aprovar entrega')"); m.wait_for_selector("main >> text=Parceria em permuta concluída", timeout=20000)
    print("permuta concluída:", q(f"select status from deals where id='{pid}'"), "| LIBERACAO criada?", q(f"select count(*) from transactions where deal_id='{pid}' and type='LIBERACAO'"))
    m.screenshot(path=O+"08-permuta-concluida.png", full_page=True)
    # ---- contestação de permuta (influencer de uma parceria gerada)
    row=q("select d.id, u.email from deals d join users u on u.id=d.influencer_id where d.payment_type<>'DINHEIRO' and d.status='EM_EXECUCAO' and d.barter_status in ('PENDENTE','ENVIADA') limit 1")
    if row:
        did,email=row.split("|"); x=login(br,email); x.goto(f"{B}/parcerias/{did}")
        x.click("summary:has-text('Não recebi')"); x.fill("textarea[name=reason]","O kit não chegou e o rastreio está parado há 10 dias."); x.click("button:has-text('Contestar')")
        x.wait_for_timeout(2000); print("contestação:", q(f"select status, barter_status from deals where id='{did}'"))
    br.close()
print("ERROS JS:", errs or "nenhum"); print("E2E7 OK")
