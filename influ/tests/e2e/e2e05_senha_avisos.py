import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUTDIR, FIXTURES  # noqa: E402  (cookies + pastas)
import subprocess, re, os, json
from playwright.sync_api import sync_playwright
B="http://localhost:3000"; O=os.path.join(OUTDIR, "shots5") + "/"; os.makedirs(O,exist_ok=True)
def q(sql): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",sql],capture_output=True,text=True).stdout.strip()
errs=[]
def login(ctx,email,pw="influ123"):
    p=ctx.new_page(); p.on("pageerror",lambda e: errs.append(f"{email}: {e}"))
    p.goto(B+"/login"); p.fill("input[name=email]",email); p.fill("input[name=password]",pw); p.click("button[type=submit]")
    p.wait_for_url(lambda u: "/painel" in u or "/admin" in u, timeout=20000); return p
def bell(p): return p.evaluate("fetch('/api/notificacoes').then(r=>r.json())")

oid=q("select o.id from offers o join influencer_profiles ip on ip.id=o.influencer_id join users u on u.id=ip.user_id where u.email='influencer@influ.app' and o.active limit 1")
with sync_playwright() as pw:
    br=pw.chromium.launch()
    i=login(br.new_context(viewport={"width":1366,"height":900}),"influencer@influ.app")
    b=login(br.new_context(viewport={"width":1366,"height":900}),"marca@influ.app")
    print("Lari antes:", bell(i)["unread"])

    b.goto(f"{B}/servicos/{oid}"); b.fill("textarea[name=message]","Oi Lari! Bora fazer um Reels?")
    b.click("button:has-text('Contratar')"); b.wait_for_url(lambda u: "/parcerias/" in u and "/nova" not in u, timeout=20000)
    deal=b.url
    for t in ["Pode ser no sábado?", "Levamos os pães às 9h", "Combinado?"]:
        b.fill("#msg", t); b.click("button:text-is('Enviar')"); b.wait_for_selector(f"text={t}", timeout=20000)
        b.wait_for_selector("#msg:not([disabled])"); b.wait_for_timeout(300)
    j=bell(i); print("Lari depois da proposta+3 msgs:", j["unread"], [(n["kind"], n["count"]) for n in j["items"]])
    assert any(n["kind"]=="MENSAGEM" and n["count"]>=3 for n in j["items"]), "mensagens não agrupadas"
    assert any(n["kind"]=="PROPOSTA" for n in j["items"])

    # sino aberto (print)
    i.goto(B+"/painel"); i.wait_for_timeout(500); i.click("summary[title=Notificações]"); i.wait_for_timeout(600)
    i.screenshot(path=O+"01-sino-aberto.png")
    # clicar no aviso da proposta leva ao chat e marca como lido
    i.click("a[href^='/notificacoes/ir/']:has-text('quer fechar')"); i.wait_for_url(lambda u: "/parcerias/" in u, timeout=15000)
    print("clique levou para:", i.url.replace(B,""))

    i.click("button:has-text('Aceitar')"); i.wait_for_selector("text=Assinatura do contrato", timeout=25000)
    i.check("input[type=checkbox][required]"); i.click("button:has-text('Assinar contrato')"); i.wait_for_selector("text=Você já assinou")
    b.goto(deal); b.check("input[type=checkbox][required]"); b.click("button:has-text('Assinar contrato')")
    b.wait_for_selector("text=Depósito protegido", timeout=10000)
    b.click("button:has-text('Depositar')"); b.wait_for_timeout(2500)
    i.goto(deal); i.fill("input[name=url]","https://www.instagram.com/reel/teste123")
    i.fill("textarea[name=notes]","Reels publicado com os pães + stories."); i.click("button:has-text('Enviar entrega')")
    i.wait_for_selector("text=Entrega em revisão", timeout=25000)
    b.goto(deal); b.click("button:has-text('Aprovar e liberar')"); b.wait_for_selector("text=Parceria concluída", timeout=15000)
    b.wait_for_timeout(1500)

    print("e-mails por tipo:", q("select string_agg(kind||'='||n, ', ') from (select kind, count(*) n from email_outbox group by kind order by kind) x"))
    print("status:", q("select string_agg(distinct status, ',') from email_outbox"))
    i.goto(B+"/notificacoes"); i.screenshot(path=O+"02-pagina-notificacoes.png", full_page=True)
    b.goto(B+"/notificacoes"); b.screenshot(path=O+"03-notificacoes-marca.png", full_page=True)

    a=login(br.new_context(viewport={"width":1366,"height":900}),"admin@influ.app")
    a.goto(B+"/admin/emails"); a.screenshot(path=O+"04-admin-emails.png", full_page=True)
    a.click("a[href^='/admin/emails/']:has-text('Você recebeu')"); a.wait_for_timeout(800)
    a.screenshot(path=O+"05-email-recebido.png", full_page=True)

    # ---- esqueci minha senha
    x=br.new_context(viewport={"width":390,"height":844},is_mobile=True).new_page(); x.on("pageerror",lambda e: errs.append(str(e)))
    x.goto(B+"/login"); x.click("text=Esqueci minha senha"); x.wait_for_url("**/esqueci-senha")
    x.fill("input[name=email]","influencer@influ.app"); x.click("button:has-text('Enviar link')")
    x.wait_for_selector("text=Se existir uma conta", timeout=10000); x.screenshot(path=O+"06-esqueci.png")
    x.goto(B+"/esqueci-senha"); x.fill("input[name=email]","naoexiste@x.com"); x.click("button:has-text('Enviar link')")
    x.wait_for_selector("text=Se existir uma conta", timeout=10000); print("e-mail inexistente: mesma resposta OK")
    x.wait_for_timeout(1200)
    html=q("select html from email_outbox where kind='SENHA' order by created_at desc limit 1")
    link=re.search(r'href="([^"]*redefinir-senha\?token=[^"]+)"', html).group(1)
    x.goto(link); x.screenshot(path=O+"07-nova-senha.png")
    x.fill("input[name=password]","nova1234"); x.fill("input[name=confirm]","nova1234"); x.click("button:has-text('Salvar e entrar')")
    x.wait_for_url("**/painel", timeout=15000); print("redefiniu e entrou:", x.url.replace(B,""))
    x.goto(link); assert "Link expirado" in x.content(); print("link reaproveitado: bloqueado OK")
    y=login(br.new_context(),"influencer@influ.app","nova1234"); print("login com senha nova OK")
    print("aviso de senha alterada:", q("select count(*) from notifications where title='Sua senha foi alterada'"))
    br.close()
print("ERROS JS:", errs or "nenhum"); print("E2E5 OK")
