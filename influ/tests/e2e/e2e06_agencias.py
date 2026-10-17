import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUTDIR, FIXTURES  # noqa: E402  (cookies + pastas)
# Limite diário + pacote extra + agências (convite, aceite, leitura, saída, código, cadastro)
import subprocess, re, json
from playwright.sync_api import sync_playwright
B="http://localhost:3000"; O=os.path.join(OUTDIR, "shots6/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
errs=[]
def login(br,email,vp={"width":1366,"height":900},mob=False):
    p=br.new_context(viewport=vp,is_mobile=mob).new_page(); p.on("pageerror",lambda e: errs.append(f"{email}: {e}"))
    p.goto(B+"/login"); p.fill("input[name=email]",email); p.fill("input[name=password]","influ123"); p.click("button[type=submit]")
    p.wait_for_url(lambda u: any(x in u for x in ["/painel","/admin","/agencia"]), timeout=20000); return p

lari=q("select id from users where email='influencer@influ.app'")
brands=q("select u.id from users u join brand_profiles b on b.user_id=u.id where b.tier in ('BRONZE','PRATA') and u.id not in (select brand_id from deals where influencer_id=(select id from users where email='influencer@influ.app')) order by u.email limit 12").split()
with sync_playwright() as pw:
    br=pw.chromium.launch()
    i=login(br,"influencer@influ.app")
    # ---------- limite diário ----------
    i.goto(B+"/carteira"); t=i.inner_text("#creditos"); print("cota inicial:", re.search(r"(\d+ de 5 candidaturas grátis hoje|Você usou[^\n]*)", t).group(1))
    sent=0; blocked=None
    for bid in brands:
        i.goto(f"{B}/parcerias/nova?com={bid}")
        i.fill("input[name=title]","Reels de teste"); i.fill("input[name=amount]","200"); i.fill("textarea[name=deliverables]","- 1 Reels")
        i.click("button:has-text('Enviar proposta')")
        i.wait_for_timeout(1500)
        if "/parcerias/nova" in i.url:
            blocked=i.inner_text("form [role=alert]") if i.locator("form [role=alert]").count() else i.inner_text("form")
            break
        sent+=1
    print("propostas enviadas antes do bloqueio:", sent); print("mensagem:", (blocked or "")[:140])
    assert blocked and "Amanhã renova" in blocked
    i.screenshot(path=O+"05-bloqueado.png", full_page=True)
    # compra pacote (põe saldo antes)
    i.goto(B+"/carteira"); i.fill("#topup","20"); i.click("button:has-text('Pagar (simulado)')"); i.wait_for_selector("text=Pix recebido", timeout=10000)
    i.goto(B+"/carteira#creditos"); i.click("button:has-text('Comprar pacote')"); i.wait_for_selector("text=Pronto! +5", timeout=10000)
    print("créditos extras:", q(f"select extra_credits from users where id='{lari}'"))
    i.screenshot(path=O+"06-carteira-pacote.png", full_page=True)
    bid=brands[sent+1]
    i.goto(f"{B}/parcerias/nova?com={bid}"); i.fill("input[name=title]","Com crédito extra"); i.fill("input[name=amount]","200"); i.fill("textarea[name=deliverables]","- 1 Reels")
    i.click("button:has-text('Enviar proposta')"); i.wait_for_url(lambda u: "/parcerias/" in u and "/nova" not in u, timeout=15000)
    print("depois de usar 1 extra:", q(f"select extra_credits from users where id='{lari}'"), "| receita CREDITOS:", q("select count(*) from transactions where type='CREDITOS' and user_id='"+lari+"'"))

    # ---------- agência ----------
    g=login(br,"agencia@influ.app")
    g.fill("input[name=email]","influencer@influ.app"); g.click("button:has-text('Convidar')"); g.wait_for_selector("text=Convite enviado", timeout=10000)
    i.goto(B+"/perfil/agencia"); i.wait_for_selector("main >> text=convidou você"); i.screenshot(path=O+"07-convite.png", full_page=True)
    i.click("button:has-text('Aceitar convite')"); i.wait_for_selector("main >> text=Gerenciado por", timeout=10000)
    g.goto(B+"/agencia"); assert "Lari Monteiro" in g.inner_text("main"); print("agência vê Lari no time ✓")
    m=login(br,"marca@influ.app"); m.goto(f"{B}/influenciadores/{lari}"); assert "Gerenciado por Vibe Talentos" in m.inner_text("main"); print("selo no perfil público ✓")
    deal=q(f"select id from deals where influencer_id='{lari}' and status='NEGOCIACAO' order by created_at limit 1")
    g.goto(f"{B}/parcerias/{deal}"); g.wait_for_selector("text=acompanhando como agência")
    print("composer da agência:", "desabilitado ✓" if g.locator("#msg").count()==0 or g.locator("#msg").is_disabled() else "HABILITADO ✗")
    r=g.evaluate(f"fetch('/api/deals/{deal}/messages',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{content:'oi'}})}}).then(r=>r.status)")
    print("POST mensagem como agência ->", r); assert r==403
    g.screenshot(path=O+"08-agencia-lendo.png", full_page=True)
    # agência não acessa parceria de quem não é do time
    other=q(f"select id from deals where influencer_id not in (select influencer_id from agency_members where status='ATIVO') limit 1")
    g.goto(f"{B}/parcerias/{other}"); print("parceria fora do time:", "404 ✓" if "404" in g.title() or "não" in g.inner_text("body").lower() else g.title())
    # sair e entrar por código
    i.goto(B+"/perfil/agencia"); i.click("button:has-text('Sair da agência')"); i.wait_for_selector("text=Tem o código")
    i.fill("input[name=code]","ag-hubsp7"); i.click("button:has-text('Entrar no time')"); i.wait_for_selector("main >> text=Creators Hub SP", timeout=10000)
    print("Lari agora em:", q(f"select a.agency_name from agency_members m join agency_profiles a on a.user_id=m.agency_id where m.influencer_id='{lari}' and m.status='ATIVO'"))
    # cadastro de agência nova
    n=br.new_context(viewport={"width":390,"height":844},is_mobile=True).new_page(); n.on("pageerror",lambda e: errs.append(str(e)))
    n.goto(B+"/cadastro?tipo=AGENCY"); n.fill("input[name=name]","Paula Teste"); n.fill("input[name=email]","paula@agencianova.com"); n.fill("input[name=password]","segredo1")
    n.fill("input[name=city]","Santos"); n.select_option("select[name=state]","SP"); n.fill("input[name=agencyName]","Onda Criativa")
    n.check("input[name=terms]"); n.click("button:has-text('Criar conta')"); n.wait_for_url("**/agencia", timeout=20000)
    code=re.search(r"AG-[A-Z0-9]{6}", n.inner_text("main")).group(0); print("nova agência, código:", code)
    n.screenshot(path=O+"09-agencia-nova-mobile.png", full_page=True); print("largura:", n.evaluate("document.documentElement.scrollWidth"))
    br.close()
print("ERROS JS:", errs or "nenhum"); print("E2E6 OK")
