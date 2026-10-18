# Campanha distribuída: verba única para muitos criadores (de qualquer nível), adesão com vaga já paga,
# aprovação de entregas em lote, modo "eu escolho", prazo vencido e encerramento com devolução.
import os, sys, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
from common import OUTDIR, BASE_URL as B
from playwright.sync_api import sync_playwright

O = os.path.join(OUTDIR, "shots17/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
def bal(email): return int(q(f"select balance from users where email='{email}'"))
errs = []
VITTA = "studiovittapilates@demo.influ.app"
with sync_playwright() as pw:
    br = pw.chromium.launch()
    def login(e):
        p = br.new_context(viewport={"width": 1280, "height": 900}).new_page(); p.on("pageerror", lambda x: errs.append(str(x)[:150]))
        p.goto(B + "/login"); p.fill("input[name=email]", e); p.fill("input[name=password]", "influ123"); p.click("button[type=submit]")
        p.wait_for_url(lambda u: "/painel" in u or "/admin" in u, timeout=20000); return p

    # 1) marca no Grátis: recurso do Pro
    z = login("marca@influ.app"); z.goto(B + "/distribuidas/nova"); z.wait_for_selector("[data-testid=dist-pro-gate]"); print("Grátis vê o convite do Pro ✓")

    # 2) marca Pro cria campanha AUTOMÁTICA: 3 vagas × R$ 60 só para Bronze
    v = login(VITTA); before = bal(VITTA)
    v.goto(B + "/distribuidas/nova")
    v.fill("input[name=title]", "Aula aberta de sábado"); v.fill("textarea[name=description]", "Mostre a aula aberta gratuita do Studio Vitta.")
    v.fill("textarea[name=deliverables]", "- 1 Reels na aula\n- 2 stories com o endereço")
    v.locator("input[name=targetTiers][value=PRATA]").uncheck()
    v.fill("input[name=slots]", "3"); v.fill("input[name=amountPerSlot]", "60")
    v.wait_for_selector("[data-testid=dist-total] >> text=R$ 180,00")
    v.check("input[name=aceite]"); v.click("button:has-text('Assinar e publicar a campanha')")
    v.wait_for_url("**/distribuidas/*?nova=1"); did = v.url.split("/distribuidas/")[1].split("?")[0]
    assert bal(VITTA) == before - 18000, (before, bal(VITTA))
    assert q(f"select funded||'|'||array_to_string(target_tiers, ',') from distributed_campaigns where id='{did}'") == "18000|BRONZE"
    v.screenshot(path=O + "01-painel-vazio.png", full_page=True); print("campanha distribuída criada e verba reservada ✓")

    # 3) criador Bronze vê a vaga no Início e entra: a vaga já começa paga, sem gastar candidatura
    i = login("influencer@influ.app"); lari_bal = bal("influencer@influ.app")
    i.goto(B + "/painel"); i.wait_for_selector(f"[data-testid=dist-card][href='/distribuidas/{did}']")
    used_before = q("select count(*) from deals where created_by_id=(select id from users where email='influencer@influ.app') and created_at::date = now()::date and distributed_id is null")
    i.goto(f"{B}/distribuidas/{did}"); i.wait_for_selector("text=Você recebe")
    i.check("input[name=aceite]"); i.click("button:has-text('Assinar e entrar na campanha')"); i.wait_for_url("**/parcerias/**")
    deal = i.url.split("/parcerias/")[1]
    row = q(f"select status||'|'||escrow_amount||'|'||(influencer_signed_at is not null)||'|'||(contract_text like '%Lari%') from deals where id='{deal}'")
    assert row == "EM_EXECUCAO|6000|true|true", row; i.wait_for_selector("text=Campanha distribuída")
    assert q("select count(*) from deals where created_by_id=(select id from users where email='influencer@influ.app') and created_at::date = now()::date and distributed_id is null") == used_before
    i.screenshot(path=O + "02-vaga-paga.png", full_page=True); print("criador entrou: vaga paga e contrato com o nome dele ✓")

    # 4) nível fora do alvo: não entra (e não vê na lista)
    ouro = q("select u.email from users u join influencer_profiles p on p.user_id=u.id where p.tier='OURO' and u.status='ATIVO' and u.birth_date is null and u.email like '%@demo.influ.app' limit 1")
    if ouro:
        o = login(ouro); o.goto(f"{B}/distribuidas/{did}"); o.wait_for_selector("[data-testid=dist-why] >> text=criadores Bronze"); print("nível fora do alvo bloqueado ✓")

    # 5) entrega + aprovação em lote no painel da marca
    i.fill("input[name=url]", "https://www.instagram.com/reel/aula123"); i.fill("textarea[name=notes]", "Reels publicado na aula com marcação e 2 stories."); i.click("button:has-text('Enviar entrega')"); i.wait_for_timeout(1500)
    assert q(f"select status from deals where id='{deal}'") == "ENTREGUE"
    v.goto(f"{B}/distribuidas/{did}"); v.click("button:has-text('Aprovar entregas')"); v.wait_for_selector("text=1 entrega(s) aprovada(s)")
    assert q(f"select status from deals where id='{deal}'") == "CONCLUIDA"
    assert bal("influencer@influ.app") == lari_bal + 6000 - 600, (lari_bal, bal("influencer@influ.app")); print("aprovação em lote libera o pagamento ✓")

    # 6) encerrar devolve as 2 vagas não usadas
    b2 = bal(VITTA); v.click("button:has-text('Encerrar e devolver')"); v.wait_for_selector("text=Encerrada em")
    assert bal(VITTA) == b2 + 12000, (b2, bal(VITTA)); print("encerrar devolve a verba não usada ✓")

    # 7) modo "eu escolho": aprova 2 candidatos marcados, recusa o resto
    v.goto(B + "/distribuidas/dist-demo-vitta"); v.wait_for_selector("[data-testid=dist-apps]")
    boxes = v.locator("input[name=apps]"); n = boxes.count(); assert n == 3, n
    boxes.nth(2).uncheck(); v.click("button:has-text('Confirmar')"); v.wait_for_selector("text=2 criador(es) aprovado(s)")
    assert q("select count(*) from deals where distributed_id='dist-demo-vitta' and status='EM_EXECUCAO'") == "2"
    v.locator("input[name=apps]").first.check(); v.check("input[name=decision][value=reject]"); v.click("button:has-text('Confirmar')"); v.locator("[data-testid=dist-apps]").wait_for(state="detached")
    assert q("select count(*) from distributed_applications where distributed_id='dist-demo-vitta' and status='RECUSADA'") == "1"
    v.screenshot(path=O + "03-painel-manual.png", full_page=True); print("aprovação de candidatos em lote ✓")

    # 8) prazo vencido: cancelar a vaga devolve o valor
    late = q("select id from deals where distributed_id='dist-demo-vitta' order by created_at limit 1")
    q(f"update deals set deadline = now() - interval '1 day' where id='{late}'"); b3 = bal(VITTA)
    v.reload(); v.click("button:has-text('Prazo vencido: cancelar e devolver')"); v.locator("button:has-text('Prazo vencido')").wait_for(state="detached")
    assert q(f"select status from deals where id='{late}'") == "CANCELADA" and bal(VITTA) == b3 + 8000; print("vaga com prazo vencido cancelada e devolvida ✓")

    # 9) a campanha da marca Diamante aparece para criadores Bronze/Prata, com painel consolidado para o admin
    i.goto(B + "/distribuidas"); i.wait_for_selector("text=Lançamento nacional")
    a = login("admin@influ.app"); a.goto(B + "/distribuidas/dist-demo-diamante"); a.wait_for_selector("[data-testid=dist-kpis] >> text=7 de 40")
    a.screenshot(path=O + "04-painel-diamante.png", full_page=True); print("painel consolidado (admin) ✓")
print("ERROS JS:", errs if errs else "nenhum"); assert not errs
print("E2E17 OK")
