import subprocess, json
from playwright.sync_api import sync_playwright
B="http://localhost:3000"; O="shots/"
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
DEAL="1f095913-d48b-4a9d-8f5b-3c05d7cc5923"
q("update users set balance = 128000 where email='pedrotreina@demo.influ.app'")
boxes={}
with sync_playwright() as pw:
    b=pw.chromium.launch()
    def ctx(email):
        c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=3,is_mobile=True,has_touch=True,locale="pt-BR")
        c.add_cookies([{"name":"influ_cookies_ok","value":"1","url":B}]); p=c.new_page()
        p.goto(B+"/login"); p.fill("input[name=email]",email); p.fill("input[name=password]","influ123"); p.click("button[type=submit]"); p.wait_for_url(lambda u:"/login" not in u)
        return p
    def shot(p,url,name,hl):
        p.goto(B+url); p.wait_for_load_state("networkidle"); p.wait_for_timeout(600)
        loc=p.locator(hl).first; bb=loc.bounding_box(); boxes[name]=bb
        p.screenshot(path=O+name+".png")
    m=ctx("marca@influ.app")
    shot(m,f"/parcerias/{DEAL}","04-marca-parceria","text=retidos com segurança >> xpath=..")
    pe=ctx("pedrotreina@demo.influ.app")
    shot(pe,"/carteira","10-criador-carteira","text=Saldo disponível >> xpath=..")
    shot(pe,f"/parcerias/{DEAL}","09-criador-parceria","text=Hora de publicar >> xpath=..")
json.dump(boxes,open("boxes.json","w"),indent=1); print(boxes)
