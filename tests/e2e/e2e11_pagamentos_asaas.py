# Pagamentos reais (Asaas) contra um Asaas FALSO: cobrança Pix do depósito, aviso (webhook) idempotente,
# conferência sem aviso, recarga, chave Pix, saque concluído e saque recusado (valor volta), validação de saque.
# Sobe sozinho: o Asaas falso (porta 4010) e uma segunda Influ (porta 3001) com as variáveis do Asaas.
import os, sys, json, subprocess, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
from common import OUTDIR, HERE
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(HERE))
B = "http://localhost:3001"; FAKE = "http://127.0.0.1:4010"; TOKEN = "token-de-teste"
O = os.path.join(OUTDIR, "shots12/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
def http(method, url, body=None, headers=None):
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=20) as r: return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
def wait_url(url, n=60):
    for _ in range(n):
        try: urllib.request.urlopen(url, timeout=2); return
        except Exception: time.sleep(1)
    raise SystemExit(f"não subiu: {url}")

env = {**os.environ, "FAKE_ASAAS_KEY": "$aact_hmlg_fake", "APP_WEBHOOK_URL": B + "/api/webhooks/asaas", "WEBHOOK_TOKEN": TOKEN}
fake = subprocess.Popen(["node", os.path.join(HERE, "fake_asaas.mjs")], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
app_env = {**os.environ, "ASAAS_API_KEY": "$aact_hmlg_fake", "ASAAS_BASE_URL": FAKE + "/v3", "ASAAS_WEBHOOK_TOKEN": TOKEN, "COOKIE_SECURE": "0", "PORT": "3001"}
app = subprocess.Popen([os.path.join(ROOT, "node_modules/.bin/next"), "start", "-p", "3001"], cwd=ROOT, env=app_env, stdout=open(os.path.join(OUTDIR, "app3001.log"), "w"), stderr=subprocess.STDOUT)
errs = []
try:
    wait_url(FAKE + "/__state"); wait_url(B + "/api/health")
    deal = q("select d.id from deals d join users u on u.id=d.brand_id where u.email='marca@influ.app' and d.status='AGUARDANDO_PAGAMENTO' limit 1")
    assert deal, "a demo precisa ter uma parceria da Padaria aguardando pagamento"
    q("update users set balance = 0, tax_id = null, asaas_customer_id = null where email='marca@influ.app'")
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        def login(email):
            p = br.new_context(viewport={"width": 1280, "height": 900}).new_page(); p.on("pageerror", lambda e: errs.append(str(e)[:150]))
            p.goto(B + "/login"); p.fill("input[name=email]", email); p.fill("input[name=password]", "influ123"); p.click("button[type=submit]"); p.wait_for_url("**/painel", timeout=20000); return p
        m = login("marca@influ.app")
        # 1) depósito da parceria: pede CPF/CNPJ (valida), gera cobrança Pix
        m.goto(f"{B}/parcerias/{deal}"); m.fill("input[name=taxId]", "111.111.111-11"); m.click("button:has-text('Salvar')"); m.wait_for_selector("text=CPF ou CNPJ inválido")
        m.fill("input[name=taxId]", "66.720.677/0001-02"); m.click("button:has-text('Salvar')"); m.wait_for_selector("text=Pagar R$")
        m.click("button:has-text('com Pix, boleto ou cartão')"); m.wait_for_selector("text=Aguardando pagamento", timeout=20000)
        assert m.locator("button:has-text('Copiar Pix')").count() == 1 and m.locator("img[alt='QR Code Pix']").count() == 1
        m.screenshot(path=O + "01-cobranca-pix.png", full_page=True)
        pay = q(f"select provider_id from payments where deal_id='{deal}' and status='PENDENTE'"); assert pay.startswith("pay_"), pay
        # recarregar não cria cobrança duplicada
        m.reload(); m.wait_for_selector("text=Aguardando pagamento"); assert q(f"select count(*) from payments where deal_id='{deal}'") == "1"
        print("cobrança Pix gerada (sem duplicar) ✓")
        # 2) aviso de pago → depósito automático, tela atualiza sozinha
        st, r = http("POST", f"{FAKE}/__pay/{pay}?webhook=1"); assert r["hook"]["status"] == 200, r
        # (a CSP do site proíbe "eval", então esperamos pelo Python em vez de wait_for_function)
        m.locator("text=Aguardando pagamento").first.wait_for(state="detached", timeout=25000)
        assert q(f"select status from deals where id='{deal}'") == "EM_EXECUCAO"
        assert q(f"select status from payments where provider_id='{pay}'") == "PAGO"
        assert q("select balance from users where email='marca@influ.app'") == "0", "crédito e débito do depósito devem se anular"
        m.screenshot(path=O + "02-deposito-confirmado.png", full_page=True); print("aviso do Asaas → depósito retido automático ✓")
        # 3) mesmo aviso de novo: nada muda
        st, r = http("POST", f"{FAKE}/__resend/{r['hook']['id']}"); assert r["body"]["result"] == "repetido", r
        assert q(f"select count(*) from transactions where deal_id='{deal}' and type='RECARGA'") == "1"; print("aviso repetido ignorado ✓")
        # 4) aviso sem token: recusado
        st, _ = http("POST", B + "/api/webhooks/asaas", {"id": "evt_x", "event": "PAYMENT_RECEIVED", "payment": {"id": pay, "status": "RECEIVED"}}); assert st == 401
        # 5) recarga paga SEM aviso: a carteira confere sozinha no Asaas
        m.goto(B + "/carteira"); m.fill("input[name=amount]", "50"); m.click("button:has-text('Gerar pagamento')"); m.wait_for_selector("text=Aguardando pagamento")
        top = q("select provider_id from payments where kind='RECARGA' and status='PENDENTE' order by created_at desc limit 1")
        http("POST", f"{FAKE}/__pay/{top}?webhook=0"); time.sleep(9); m.reload(); m.wait_for_selector("text=Recarga recebida (Asaas)", timeout=20000)
        assert q("select balance from users where email='marca@influ.app'") == "5000"; m.screenshot(path=O + "03-carteira-marca.png", full_page=True)
        print("pagamento sem aviso conferido pela tela ✓")
        # 6) saque da influenciadora
        q("update users set balance = 20000, pix_key = null where email='influencer@influ.app'")
        i = login("influencer@influ.app"); i.goto(B + "/carteira")
        i.select_option("select[name=pixKeyType]", "CPF"); i.fill("input[name=pixKey]", "123"); i.click("button:has-text('Salvar chave')"); i.wait_for_selector("text=CPF inválido")
        i.select_option("select[name=pixKeyType]", "EMAIL"); i.fill("input[name=pixKey]", "Lari@Exemplo.com"); i.click("button:has-text('Salvar chave')"); i.wait_for_selector("text=Chave atual")
        assert q("select pix_key from users where email='influencer@influ.app'") == "lari@exemplo.com"
        i.fill("input[name=amount]", "120"); i.click("button:has-text('Sacar')"); i.wait_for_selector("text=Saque pedido")
        assert q("select balance from users where email='influencer@influ.app'") == "8000"
        tr = q("select provider_id from payouts order by created_at desc limit 1"); out_id = q("select id from payouts order by created_at desc limit 1")
        # validação de saque (mecanismo de segurança): aprova o que é nosso, recusa o resto
        st, r = http("POST", B + "/api/webhooks/asaas/saque", {"type": "TRANSFER", "transfer": {"id": tr, "value": 120.0, "externalReference": f"influ-payout:{out_id}"}}, {"asaas-access-token": TOKEN}); assert r["status"] == "APPROVED", r
        st, r = http("POST", B + "/api/webhooks/asaas/saque", {"type": "TRANSFER", "transfer": {"id": "tra_estranha", "value": 999.0}}, {"asaas-access-token": TOKEN}); assert r["status"] == "REFUSED", r
        st, r = http("POST", f"{FAKE}/__transfer/{tr}?status=DONE"); assert r["hook"]["status"] == 200, r
        assert q(f"select status from payouts where id='{out_id}'") == "CONCLUIDO"; print("saque Pix concluído ✓ (validação de saque ok)")
        # 7) saque recusado pelo banco: o dinheiro volta
        i.goto(B + "/carteira"); i.fill("input[name=amount]", "20"); i.click("button:has-text('Sacar')"); i.wait_for_selector("text=Saque mínimo")
        i.wait_for_selector("text=este saque terá tarifa")  # já sacou esta semana
        i.fill("input[name=amount]", "60"); i.click("button:has-text('Sacar')"); i.wait_for_selector("text=Saque pedido")
        assert q("select fee from payouts order by created_at desc limit 1") == "200", "2º saque da semana deve ter tarifa"
        st, state = http("GET", f"{FAKE}/__state"); last = list(state["transfers"].values())[-1]
        assert abs(last["value"] - 58.0) < 0.001, last; print("2º saque da semana com tarifa de R$ 2 ✓")
        tr2 = q("select provider_id from payouts order by created_at desc limit 1")
        http("POST", f"{FAKE}/__transfer/{tr2}?status=FAILED"); time.sleep(1); i.reload()
        assert q("select balance from users where email='influencer@influ.app'") == "8000", "valor do saque recusado deve voltar"
        i.wait_for_selector("text=Falhou (devolvido)"); i.screenshot(path=O + "04-carteira-saques.png", full_page=True); print("saque recusado devolve o saldo ✓")
finally:
    app.terminate(); fake.terminate()
    try: app.wait(10)
    except Exception: app.kill()
assert not errs, errs
print("ERROS JS: nenhum\nE2E11 OK")
