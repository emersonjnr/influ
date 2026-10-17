import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUTDIR, FIXTURES  # noqa: E402  (cookies + pastas)
# Correções: permuta só para a marca, menu do avatar (fecha fora/Esc, alinhado à direita na agência), perfil da marca novo
import subprocess
from playwright.sync_api import sync_playwright
B="http://localhost:3000"; O=os.path.join(OUTDIR, "shots10/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
errs=[]
def login(br,email,vp={"width":1366,"height":900},mob=False):
    p=br.new_context(viewport=vp,is_mobile=mob).new_page(); p.on("pageerror",lambda e: errs.append(f"{email}: {str(e)[:150]}"))
    p.goto(B+"/login"); p.fill("input[name=email]",email); p.fill("input[name=password]","influ123"); p.click("button[type=submit]")
    p.wait_for_url(lambda u: any(x in u for x in ["/painel","/admin","/agencia"]), timeout=20000); return p
padaria=q("select id from users where email='marca@influ.app'"); lari=q("select id from users where email='influencer@influ.app'")
with sync_playwright() as pw:
    br=pw.chromium.launch()
    i=login(br,"influencer@influ.app")
    # 1) influencer propondo: sem opção de permuta, sem roteiro/mensal
    i.goto(f"{B}/parcerias/nova?com={padaria}")
    assert i.locator("input[value=PERMUTA]").count()==0, "influencer não pode ver permuta"
    assert i.locator("input[name=scriptRequired]").count()==0, "influencer não pode exigir roteiro"
    assert i.locator("input[name=amount]").count()>0; print("influencer: só valor em dinheiro ✓")
    i.fill("input[name=title]","Teste sem permuta"); i.fill("input[name=amount]","200"); i.fill("textarea[name=deliverables]","- 1 Reels")
    i.click("button:has-text('Enviar proposta')"); i.wait_for_url(lambda u: "/parcerias/" in u and "/nova" not in u, timeout=20000); did=i.url.split("/")[-1]
    assert q(f"select payment_type, script_required, recurring from deals where id='{did}'")=="DINHEIRO|f|f"; print("salvo como dinheiro ✓")
    # 2) avatar menu fecha clicando fora e com Esc
    sm=i.locator("header details.relative summary").last; sm.click(); d=i.locator("header details.relative").last
    assert d.evaluate("e=>e.open"); i.mouse.click(700,600); assert not d.evaluate("e=>e.open"), "menu não fechou ao clicar fora"
    sm.click(); i.keyboard.press("Escape"); assert not d.evaluate("e=>e.open"), "menu não fechou com Esc"; print("menu do avatar fecha sozinho ✓")
    # 3) perfil da marca novo
    i.goto(f"{B}/marcas/{padaria}"); t=i.inner_text("main")
    assert all(x in t for x in ["Comprovado na Influ","Campanhas abertas","Criadores que já trabalharam","O que os criadores dizem"]); print("perfil da marca novo ✓")
    i.screenshot(path=O+"01-marca-desktop.png", full_page=True)
    mo=login(br,"influencer@influ.app",{"width":390,"height":844},True); mo.goto(f"{B}/marcas/{padaria}"); mo.screenshot(path=O+"02-marca-mobile.png", full_page=True)
    assert mo.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), "rolagem lateral no celular"
    # 4) agência: avatar na margem direita
    a=login(br,"agencia@influ.app"); s=a.locator("header details.relative summary").last.bounding_box()
    assert s["x"]+s["width"] > 1366-120, f"avatar da agência fora da direita ({s['x']})"
    a.locator("header details.relative summary").last.click(); a.mouse.click(400,500); assert not a.locator("header details.relative").last.evaluate("e=>e.open")
    a.screenshot(path=O+"03-agencia.png")
    # 5) a marca ainda pode oferecer permuta
    m=login(br,"marca@influ.app"); m.goto(f"{B}/parcerias/nova?com={lari}"); assert m.locator("input[value=PERMUTA]").count()>0 or "Permuta" in m.inner_text("main"); print("marca ainda oferece permuta ✓")
assert not errs, errs
print("ERROS JS: nenhum\nE2E09 OK")
