# Menores de idade (autorização e coassinatura do responsável) e moderação de contas pelo admin.
import os, sys, re, subprocess, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
from common import OUTDIR, BASE_URL as B
from playwright.sync_api import sync_playwright

O = os.path.join(OUTDIR, "shots13/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
def years_ago(y, extra_days=30):
    t = time.localtime(); return f"{t.tm_year - y:04d}-{max(1, t.tm_mon - 1):02d}-{min(t.tm_mday, 28):02d}"
def link_from_mail(to, path):
    html = q(f"select html from email_outbox where \"to\"='{to}' order by created_at desc limit 1")
    m = re.search(r'(/responsavel/' + path + r'[A-Za-z0-9_-]+)', html); assert m, f"link não achado no e-mail para {to}"; return m.group(1)
errs = []
email = f"menor.{int(time.time())}@teste.com"; guard = f"mae.{int(time.time())}@teste.com"
with sync_playwright() as pw:
    br = pw.chromium.launch()
    def page():
        p = br.new_context(viewport={"width": 1280, "height": 900}).new_page(); p.on("pageerror", lambda e: errs.append(str(e)[:150])); return p
    def login(e, pw_="influ123"):
        p = page(); p.goto(B + "/login"); p.fill("input[name=email]", e); p.fill("input[name=password]", pw_); p.click("button[type=submit]")
        p.wait_for_url(lambda u: any(x in u for x in ["/painel", "/admin", "/agencia"]), timeout=20000); return p
    # 1) cadastro: menor de 13 não pode
    n = page(); n.goto(B + "/cadastro?tipo=INFLUENCER"); n.fill("input[name=birthDate]", years_ago(12)); n.wait_for_selector("text=13 anos ou mais")
    # 2) 15 anos: pede responsável e valida CPF
    n.fill("input[name=birthDate]", years_ago(15)); n.wait_for_selector("text=Responsável legal")
    n.fill("input[name=name]", "Júlia Teste Menor"); n.fill("input[name=email]", email); n.fill("input[name=password]", "segredo12")
    n.fill("input[name=city]", "Joinville"); n.select_option("select[name=state]", "SC")
    n.click("label.chip:has-text('moda')"); n.click("label.chip:has-text('Instagram')"); n.fill("input[name=followers_INSTAGRAM]", "4000")
    n.fill("input[name=guardianName]", "Márcia Teste Menor"); n.select_option("select[name=guardianRelation]", "Mãe")
    n.fill("input[name=guardianEmail]", guard); n.fill("input[name=guardianTaxId]", "111.111.111-11")
    n.check("input[name=terms]"); n.click("button:has-text('Criar conta')"); n.wait_for_selector("text=CPF do responsável inválido")
    n.fill("input[name=guardianTaxId]", "529.982.247-25"); n.click("button:has-text('Criar conta')"); n.wait_for_url("**/painel", timeout=20000)
    n.wait_for_selector("text=Falta a autorização do seu responsável"); n.screenshot(path=O + "01-aguardando-responsavel.png")
    uid = q(f"select id from users where email='{email}'")
    print("cadastro de menor com responsável ✓")
    # 3) sem autorização: não aparece e não negocia
    m = login("marca@influ.app"); m.goto(f"{B}/influenciadores/{uid}"); m.wait_for_selector("text=não existe", timeout=10000)  # perfil de menor sem autorização não pode aparecer
    brand = q("select id from users where email='marca@influ.app'")
    n.goto(f"{B}/parcerias/nova?com={brand}"); n.fill("input[name=title]", "Teste"); n.fill("input[name=amount]", "100"); n.fill("textarea[name=deliverables]", "- 1 Reels")
    n.click("button:has-text('Enviar proposta')"); n.wait_for_selector("text=esperando a autorização"); print("bloqueado até a autorização ✓")
    # 4) responsável autoriza pelo link do e-mail (confere nome e CPF)
    g = page(); g.goto(B + link_from_mail(guard, "")); g.screenshot(path=O + "02-pagina-responsavel.png", full_page=True)
    g.fill("input[name=name]", "Marcia teste menor"); g.fill("input[name=cpf]", "000.000.000-00"); g.check("input[name=accept]"); g.click("button:has-text('Autorizar a conta')")
    g.wait_for_selector("text=CPF não confere")
    g.fill("input[name=cpf]", "52998224725"); g.click("button:has-text('Autorizar a conta')"); g.wait_for_url("**/responsavel/ok**")
    assert q(f"select guardian_consent_at is not null from users where id='{uid}'") == "t"
    m.goto(f"{B}/influenciadores/{uid}"); m.wait_for_selector("text=Menor de idade"); print("responsável autorizou, perfil com selo ✓")
    # 5) contrato: marca e menor assinam, falta o responsável
    m.goto(f"{B}/parcerias/nova?com={uid}"); m.fill("input[name=title]", "Look da semana"); m.fill("input[name=amount]", "150"); m.fill("textarea[name=deliverables]", "- 1 Reels")
    m.click("button:has-text('Enviar proposta')"); m.wait_for_url(lambda u: "/parcerias/" in u and "/nova" not in u, timeout=20000); deal = m.url
    n.goto(deal); n.click("button:has-text('Aceitar')"); n.wait_for_selector("main >> text=Li o contrato abaixo", timeout=25000)
    did = deal.split("/")[-1]; assert "menor de idade" in q(f"select contract_text from deals where id='{did}'")
    n.check("input[type=checkbox][required]"); n.click("button:has-text('Assinar contrato')"); n.wait_for_selector("text=Você já assinou")
    m.goto(deal); m.check("input[type=checkbox][required]"); m.click("button:has-text('Assinar contrato')"); m.wait_for_selector("text=Falta só o responsável", timeout=15000)
    assert q(f"select status from deals where id='{did}'") == "CONTRATO_PENDENTE"
    g.goto(B + link_from_mail(guard, "contrato/")); g.fill("input[name=cpf]", "529.982.247-25"); g.check("input[name=accept]"); g.click("button:has-text('Assinar o contrato')")
    g.wait_for_url("**/responsavel/ok**"); assert q(f"select status from deals where id='{did}'") == "AGUARDANDO_PAGAMENTO"
    m.goto(deal); m.screenshot(path=O + "03-contrato-com-responsavel.png", full_page=True); print("responsável coassinou o contrato ✓")
    # 6) admin: advertir, suspender, reativar, banir
    a = login("admin@influ.app"); a.goto(B + "/admin/usuarios?q=Júlia Teste"); a.wait_for_selector("text=Júlia Teste Menor"); a.click("text=Júlia Teste Menor")
    a.wait_for_selector("text=Menor de idade"); a.screenshot(path=O + "04-admin-conta.png", full_page=True)
    a.locator("form:has-text('1. Advertir') textarea").fill("Pediu contato fora da plataforma"); a.click("button:has-text('Registrar advertência')"); a.wait_for_selector("text=Advertência registrada")
    assert q(f"select strikes from users where id='{uid}'") == "1"
    a.locator("form:has-text('2. Suspender') textarea").fill("Insistiu em negociar por fora"); a.select_option("select[name=days]", "7"); a.click("button:has-text('Suspender')")
    a.wait_for_selector("main >> text=Suspensa até")
    n.goto(B + "/painel"); assert "/login" in n.url, "sessão de conta suspensa continuou valendo"
    x = page(); x.goto(B + "/login"); x.fill("input[name=email]", email); x.fill("input[name=password]", "segredo12"); x.click("button[type=submit]"); x.wait_for_selector("text=suspensa até")
    m.goto(f"{B}/influenciadores/{uid}", wait_until="networkidle"); m.wait_for_selector("text=não existe", timeout=10000)
    a.locator("form:has-text('Reativar conta') textarea").fill("Conversamos e ficou resolvido"); a.click("button:has-text('Reativar')"); a.wait_for_selector("text=1. Advertir")
    login(email, "segredo12"); print("advertir → suspender → reativar ✓")
    a.reload(); a.locator("form:has-text('3. Banir') textarea").fill("Reincidência grave"); a.fill("input[name=confirm]", "banir"); a.click("button:has-text('Banir conta')")
    a.wait_for_selector("main >> text=Banida"); assert q(f"select status from users where id='{uid}'") == "BANIDO"
    x.goto(B + "/login"); x.fill("input[name=email]", email); x.fill("input[name=password]", "segredo12"); x.click("button[type=submit]"); x.wait_for_selector("text=encerrada pela equipe")
    assert q(f"select count(*) from admin_actions where user_id='{uid}'") == "4"; print("banimento e histórico ✓")
    # 7) admin não vê opções de marca/influencer
    nav = a.inner_text("header"); assert "Contas" in nav and "Anunciar" not in nav and "Serviços prontos" not in nav
assert not errs, errs
print("ERROS JS: nenhum\nE2E13 OK")
