import subprocess, sys
from playwright.sync_api import sync_playwright
B="http://localhost:3000"; O="shots/"
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
lari=q("select id from users where email='influencer@influ.app'")
DEAL="1f095913-d48b-4a9d-8f5b-3c05d7cc5923"
with sync_playwright() as pw:
    b=pw.chromium.launch()
    def ctx(email=None):
        c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=3,is_mobile=True,has_touch=True,locale="pt-BR")
        c.add_cookies([{"name":"influ_cookies_ok","value":"1","url":B}]); p=c.new_page()
        if email:
            p.goto(B+"/login"); p.fill("input[name=email]",email); p.fill("input[name=password]","influ123"); p.click("button[type=submit]"); p.wait_for_url(lambda u:"/login" not in u)
        return p
    def shot(p,url,name,sel=None,off=90):
        p.goto(B+url); p.wait_for_load_state("networkidle"); p.wait_for_timeout(600)
        if sel:
            p.evaluate(f"(()=>{{const e=document.querySelector({sel!r}); if(e) window.scrollTo(0, e.getBoundingClientRect().top+scrollY-{off});}})()"); p.wait_for_timeout(500)
        p.screenshot(path=O+name+".png")
    m=ctx("marca@influ.app")
    shot(m,"/explorar?tab=influenciadores","01-marca-explorar")
    shot(m,"/explorar?tab=influenciadores","02-marca-explorar-cards","article",150)
    shot(m,"/painel","03-marca-painel")
    shot(m,f"/parcerias/{DEAL}","04-marca-parceria")
    shot(m,"/afiliados","05-marca-afiliados")
    i=ctx("influencer@influ.app")
    shot(i,"/painel","06-criador-painel")
    shot(i,f"/influenciadores/{lari}","07-criador-perfil")
    shot(i,"/perfil/redes","08-criador-redes")
    pe=ctx("pedrotreina@demo.influ.app")
    shot(pe,f"/parcerias/{DEAL}","09-criador-parceria")
    shot(pe,"/carteira","10-criador-carteira")
    s=ctx("semente@influ.app")
    shot(s,"/desafios","11-desafios")
    a=ctx("bancoaurora@demo.influ.app")
    shot(a,"/distribuidas/dist-demo-diamante","12-escala")
    v=ctx()
    shot(v,"/lista-de-espera","13-lista")
    shot(v,"/como-funciona","14-como-funciona")
    shot(v,"/","15-home")
