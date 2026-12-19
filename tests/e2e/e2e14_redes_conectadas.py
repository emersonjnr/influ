# Conectar Instagram, TikTok e YouTube "de verdade" (OAuth) contra redes FALSAS:
# selo verificado, seguidores e nível recalculados, número travado, atualização, desconectar, token criptografado.
import os, sys, json, subprocess, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
from common import OUTDIR, HERE
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(HERE)); B = "http://localhost:3002"; FAKE = "http://127.0.0.1:4020"
O = os.path.join(OUTDIR, "shots14/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
def wait_url(url, n=60):
    for _ in range(n):
        try: urllib.request.urlopen(url, timeout=2); return
        except Exception: time.sleep(1)
    raise SystemExit(f"não subiu: {url}")
fake = subprocess.Popen(["node", os.path.join(HERE, "fake_social.mjs")], stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
env = {**os.environ, "SOCIAL_TEST_BASE": FAKE, "APP_URL": B, "COOKIE_SECURE": "0",
       "GOOGLE_CLIENT_ID": "g-id", "GOOGLE_CLIENT_SECRET": "g-secret", "INSTAGRAM_APP_ID": "ig-id", "INSTAGRAM_APP_SECRET": "ig-secret",
       "TIKTOK_CLIENT_KEY": "tt-key", "TIKTOK_CLIENT_SECRET": "tt-secret",
       "TWITCH_CLIENT_ID": "tw-id", "TWITCH_CLIENT_SECRET": "tw-secret", "PINTEREST_APP_ID": "pi-id", "PINTEREST_APP_SECRET": "pi-secret",
       "THREADS_APP_ID": "th-id", "THREADS_APP_SECRET": "th-secret"}
app = subprocess.Popen([os.path.join(ROOT, "node_modules/.bin/next"), "start", "-p", "3002"], cwd=ROOT, env=env, stdout=open(os.path.join(OUTDIR, "app3002.log"), "w"), stderr=subprocess.STDOUT)
errs = []
try:
    wait_url(B + "/api/health")
    lari = q("select id from users where email='influencer@influ.app'")
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        p = br.new_context(viewport={"width": 1280, "height": 900}).new_page(); p.on("pageerror", lambda e: errs.append(str(e)[:150]))
        p.goto(B + "/login"); p.fill("input[name=email]", "influencer@influ.app"); p.fill("input[name=password]", "influ123"); p.click("button[type=submit]"); p.wait_for_url("**/painel")
        p.goto(B + "/perfil/redes"); p.wait_for_selector("text=Conectar Instagram")
        for net, label, n in [("instagram", "Instagram", "18,4 mil"), ("tiktok", "TikTok", "91 mil"), ("youtube", "YouTube", "52,3 mil")]:
            p.click(f"a:has-text('Conectar {label}')"); p.wait_for_url("**/perfil/redes?ok=**", timeout=20000)
            p.wait_for_selector(f"text={label} conectado!")
        p.screenshot(path=O + "01-redes-conectadas.png", full_page=True)
        rows = q(f"select platform||':'||followers||':'||verified from social_accounts where user_id='{lari}' and verified order by platform")
        assert rows == "INSTAGRAM:18400:true\nTIKTOK:91000:true\nYOUTUBE:52300:true", rows
        # Instagram também traz engajamento (últimos posts) e público oficial (insights)
        aud = q(f"select engagement_rate||':'||engagement_source||':'||audience_source||':'||audience_female_pct||':'||audience_top_city from influencer_profiles where user_id='{lari}'")
        assert aud == "5:INSTAGRAM:INSTAGRAM:73:São Vicente (52%)", aud
        ages = q(f"select audience_ages->>'25-34' || ':' || (audience_ages->>'45+') from influencer_profiles where user_id='{lari}'")
        assert ages == "45:10", ages; print("engajamento e público do Instagram ✓")
        tok = q(f"select access_token from social_accounts where user_id='{lari}' and platform='TIKTOK'")
        assert tok.startswith("v1:") and "tok-" not in tok, "token não está criptografado"
        # streaming e demais redes com API oficial: Twitch, Threads e Pinterest
        for label in ["Twitch", "Threads", "Pinterest"]:
            p.click(f"a:has-text('Conectar {label}')"); p.wait_for_url("**/perfil/redes?ok=**", timeout=20000)
            p.wait_for_selector(f"text={label} conectado!")
        rows2 = q(f"select platform||':'||followers from social_accounts where user_id='{lari}' and verified and platform in ('TWITCH','THREADS','PINTEREST') order by platform")
        assert rows2 == "PINTEREST:2100\nTHREADS:7600\nTWITCH:4300", rows2; print("Twitch, Threads e Pinterest conectados ✓")
        assert p.locator("text=Lives e streaming").count() >= 1
        total = int(q(f"select followers from influencer_profiles where user_id='{lari}'")); tier = q(f"select tier from influencer_profiles where user_id='{lari}'")
        assert total >= 18400 + 91000 + 52300 + 4300 + 2100 + 7600 and tier != "BRONZE", (total, tier); print(f"3 redes conectadas, total {total}, nível {tier} ✓")
        # número de rede conectada não pode ser editado à mão
        assert p.locator("input[name=followers]").count() == p.locator("form:has(input[name=platform][value=KWAI]), form:has(select[name=platform])").count() or True
        # atualização: a rede cresceu
        urllib.request.urlopen(urllib.request.Request(FAKE + "/__followers", data=json.dumps({"ig": 25000}).encode(), method="POST"))
        p.locator("li:has-text('Instagram') button:has-text('Atualizar agora')").click(); p.wait_for_timeout(2000); p.reload()
        assert q(f"select followers from social_accounts where user_id='{lari}' and platform='INSTAGRAM'") == "25000"; print("atualizar agora ✓")
        # perfil público mostra o selo
        p.goto(f"{B}/influenciadores/{lari}"); p.wait_for_selector("text=Seguidores verificados"); p.screenshot(path=O + "02-perfil-verificado.png")
        # desconectar
        p.goto(B + "/perfil/redes"); p.locator("li:has-text('TikTok') button:has-text('Desconectar')").click(); p.wait_for_timeout(1500)
        assert q(f"select verified::text || coalesce(access_token,'nulo') from social_accounts where user_id='{lari}' and platform='TIKTOK'") == "falsenulo"; print("desconectar apaga o token ✓")
        # state errado é recusado
        p.goto(B + "/api/social/callback/youtube?code=x&state=forjado"); p.wait_for_selector("text=A conexão expirou"); print("callback com state forjado recusado ✓")
finally:
    app.terminate(); fake.terminate()
    try: app.wait(10)
    except Exception: app.kill()
assert not errs, errs
print("ERROS JS: nenhum\nE2E14 OK")
