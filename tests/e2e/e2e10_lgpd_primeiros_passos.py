# Termos/Privacidade, aceite no cadastro e re-aceite, primeiros passos, baixar dados, excluir conta, erros, 404, aviso de cookies
import os, sys, json, subprocess, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
from common import OUTDIR, BASE_URL as B
from playwright.sync_api import sync_playwright

O = os.path.join(OUTDIR, "shots11/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
errs = []
def page(br, vp={"width":1366,"height":900}, mob=False):
    p = br.new_context(viewport=vp, is_mobile=mob).new_page(); p.on("pageerror", lambda e: errs.append(str(e)[:150])); return p
def login(br, email, pw="influ123"):
    p = page(br); p.goto(B+"/login"); p.fill("input[name=email]",email); p.fill("input[name=password]",pw); p.click("button[type=submit]"); return p

email = f"nova.{int(time.time())}@teste.com"
with sync_playwright() as pw:
    br = pw.chromium.launch()
    # 1) páginas públicas
    v = page(br); v.goto(B+"/termos"); t = v.inner_text("main")
    assert "Termos de Uso" in t and "Santos/SP" in t and "66.720.677/0001-02" in t and "[A PREENCHER" not in t; v.screenshot(path=O+"01-termos.png", full_page=True)
    v.goto(B+"/privacidade"); t = v.inner_text("main"); assert "LGPD" in t and "emerson.oliveira.junior.2001@gmail.com" in t
    v.goto(B+"/"); assert v.locator("footer >> text=Política de Privacidade").count() == 1
    print("termos e privacidade públicos ✓")
    # 2) aviso de cookies (contexto sem o cookie)
    c = common._new_context(br).new_page(); c.goto(B+"/termos"); c.wait_for_selector("text=Usamos só cookies essenciais")
    c.click("button:has-text('Entendi')"); c.reload(); c.wait_for_timeout(500); assert c.locator("text=Usamos só cookies essenciais").count() == 0
    print("aviso de cookies some depois de 'Entendi' ✓")
    # 3) cadastro exige aceite (inclusive no servidor)
    n = page(br); n.goto(B+"/cadastro?tipo=BRAND")
    n.fill("input[name=name]","Bia Teste"); n.fill("input[name=email]",email); n.fill("input[name=password]","segredo1")
    n.fill("input[name=city]","Santos"); n.select_option("select[name=state]","SP"); n.fill("input[name=companyName]","Café da Bia"); n.fill("input[name=monthlyBudget]","600")
    n.evaluate("document.querySelector('input[name=terms]').removeAttribute('required')"); n.click("button:has-text('Criar conta')")
    n.wait_for_selector("text=aceite os Termos de Uso"); print("servidor recusa cadastro sem aceite ✓")
    n.check("input[name=terms]"); n.click("button:has-text('Criar conta')"); n.wait_for_url("**/painel", timeout=20000)
    assert q(f"select terms_version is not null and terms_accepted_at is not null from users where email='{email}'") == "t"
    uid = q(f"select id from users where email='{email}'")
    # 4) primeiros passos
    n.wait_for_selector("text=Primeiros passos"); body = n.inner_text("main")
    assert "Publique sua primeira campanha" in body and "Coloque o logo da marca" in body; n.screenshot(path=O+"02-primeiros-passos.png")
    m = page(br, {"width":390,"height":844}, True); m.context.add_cookies(n.context.cookies()); m.goto(B+"/painel"); m.screenshot(path=O+"03-primeiros-passos-mobile.png")
    assert m.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    n.click("button[title='Esconder os primeiros passos']"); n.wait_for_timeout(1500); n.reload(); assert n.locator("text=Primeiros passos").count() == 0
    assert q(f"select onboarding_dismissed_at is not null from users where email='{email}'") == "t"; print("primeiros passos aparecem e escondem ✓")
    # 5) re-aceite quando a versão muda
    q("update users set terms_version = null where email='influencer@influ.app'")
    l = login(br, "influencer@influ.app"); l.wait_for_url("**/aceitar-termos", timeout=15000); l.screenshot(path=O+"04-aceitar-termos.png")
    l.goto(B+"/explorar"); assert "/aceitar-termos" in l.url, "app liberado sem aceite"
    l.check("input[name=terms]"); l.click("button:has-text('Aceitar e continuar')"); l.wait_for_url("**/painel", timeout=15000)
    print("re-aceite obrigatório ✓")
    # 6) baixar meus dados
    r = l.request.get(B+"/api/meus-dados"); data = r.json()
    assert r.headers["content-disposition"].startswith("attachment") and data["conta"]["email"] == "influencer@influ.app"
    assert "passwordHash" not in json.dumps(data["conta"]) and len(data["parcerias"]) > 0; print(f"exportação: {len(data['parcerias'])} parcerias, {len(data['mensagens_enviadas'])} mensagens ✓")
    assert page(br).request.get(B+"/api/meus-dados").status == 401
    # 7) Lari não pode excluir (parcerias em andamento / saldo)
    l.goto(B+"/conta"); assert "Excluir minha conta para sempre" not in l.inner_text("main"); l.screenshot(path=O+"05-conta-bloqueada.png", full_page=True)
    # 8) conta nova pode excluir
    n.goto(B+"/conta"); n.fill("input[name=password]","errada"); n.fill("input[name=confirm]","EXCLUIR"); n.click("button:has-text('Excluir minha conta')")
    n.wait_for_selector("text=Senha incorreta")
    n.fill("input[name=password]","segredo1"); n.click("button:has-text('Excluir minha conta')"); n.wait_for_url("**/?conta=excluida", timeout=20000)
    n.wait_for_selector("text=Sua conta foi excluída")
    row = q(f"select email like 'excluido-%', name, deleted_at is not null from users where id='{uid}'")
    assert q(f"select company_name from brand_profiles where user_id='{uid}'") == "Marca excluída"
    assert row == "t|Conta excluída|t", row
    x = login(br, email, "segredo1"); x.wait_for_selector("text=E-mail ou senha incorretos"); print("exclusão de conta ✓")
    # 9) erros: tela 404 e registro de erro do navegador
    l.goto(B+"/influenciadores/nao-existe"); l.wait_for_selector("text=não existe", timeout=10000)
    l.evaluate("fetch('/api/erros',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'teste e2e de erro',path:'/teste'})})"); l.wait_for_timeout(800)
    assert q("select count(*) from error_log where message='teste e2e de erro' and user_id is not null") != "0"
    a = login(br, "admin@influ.app"); a.wait_for_url("**/admin", timeout=15000); a.goto(B+"/admin/erros"); a.wait_for_selector("text=teste e2e de erro")
    a.screenshot(path=O+"06-admin-erros.png", full_page=True); print("registro de erros ✓")
assert not errs, errs
print("ERROS JS: nenhum\nE2E10 OK")
