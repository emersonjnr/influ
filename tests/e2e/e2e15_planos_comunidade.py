# Planos (Grátis x Pro), "Sobre" + IA, campanha agendada, patrocinados, hype da comunidade e conversa entre criadores.
import os, sys, re, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
from common import OUTDIR, BASE_URL as B
from playwright.sync_api import sync_playwright

O = os.path.join(OUTDIR, "shots15/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
errs = []
with sync_playwright() as pw:
    br = pw.chromium.launch()
    def page(w=1280):
        p = br.new_context(viewport={"width": w, "height": 900}).new_page(); p.on("pageerror", lambda e: errs.append(str(e)[:150])); return p
    def login(e):
        p = page(); p.goto(B + "/login"); p.fill("input[name=email]", e); p.fill("input[name=password]", "influ123"); p.click("button[type=submit]")
        p.wait_for_url(lambda u: any(x in u for x in ["/painel", "/admin", "/agencia"]), timeout=20000); return p

    # 1) página pública de planos (investidor, sem login)
    a = page(); a.goto(B + "/planos")
    for t in ["Grátis para começar", "Para marcas", "Para criadores de conteúdo", "Quem vê o quê", "Como a Influ ganha dinheiro", "R$ 99,00", "R$ 29,90"]:
        a.wait_for_selector(f"text={t}")
    a.screenshot(path=O + "01-planos.png", full_page=True); print("página /planos pública ✓")

    # 2) marca grátis: público completo trancado, agendar é do Pro, limite de 2 campanhas abertas
    m = login("marca@influ.app")
    lari = q("select id from users where email='influencer@influ.app'")
    m.goto(f"{B}/influenciadores/{lari}"); m.wait_for_selector("[data-testid=audience-locked]"); print("público completo trancado no Grátis ✓")
    m.goto(B + "/campanhas/nova"); m.wait_for_selector("text=Recurso do Pro")
    assert m.locator("input[name=agendar]").count() == 0
    open_n = int(q("select count(*) from campaigns c join brand_profiles b on b.id=c.brand_id join users u on u.id=b.user_id where u.email='marca@influ.app' and c.open"))
    if open_n >= 2:
        m.fill("input[name=title]", "Campanha extra"); m.fill("textarea[name=deliverables]", "- 1 Reels")
        m.click("label.chip:has-text('Instagram')"); m.fill("input[name=budget]", "300"); m.click("button:has-text('Publicar campanha')")
        m.wait_for_selector("text=campanhas abertas ao mesmo tempo"); print("limite de campanhas abertas do Grátis ✓")

    # 3) IA formata o "Sobre" (sem chave de IA: regras simples) e limite diário de 3
    m.goto(B + "/campanhas/nova")
    m.fill("textarea[name=description]", "queremos divulgar nosso café colonial de domingo\n- foco em familias da cidade\n- mostrar a mesa completa")
    m.click("[data-testid=ai-format]"); m.wait_for_selector("text=Revise")
    assert m.input_value("input[name=summary]").startswith("Queremos divulgar"), m.input_value("input[name=summary]")
    assert "- Foco em familias" in m.input_value("textarea[name=description]"); print("Melhorar com IA preenche o Sobre e organiza ✓")
    m.click("button:has-text('Desfazer')"); assert m.input_value("textarea[name=description]").startswith("queremos")
    for _ in range(2): m.click("[data-testid=ai-format]"); m.wait_for_timeout(700)
    m.click("[data-testid=ai-format]"); m.wait_for_selector("text=textos com IA de hoje"); print("limite diário de IA do Grátis (3) ✓")

    # 4) assinar o Pro com o saldo → agendar campanha passa a existir
    bal = int(q("select balance from users where email='marca@influ.app'"))
    m.goto(B + "/planos"); m.click("button:has-text('Assinar o Pro')"); m.wait_for_selector("text=Você é Pro até")
    assert int(q("select balance from users where email='marca@influ.app'")) == bal - 9900
    assert q("select type||':'||amount from transactions t join users u on u.id=t.user_id where u.email='marca@influ.app' order by t.created_at desc limit 1") == "ASSINATURA:-9900"
    print("assinatura Pro debitada do saldo ✓")
    m.goto(f"{B}/influenciadores/{lari}"); assert m.locator("[data-testid=audience-locked]").count() == 0; m.wait_for_selector("text=Engajamento médio")
    m.goto(B + "/campanhas/nova"); m.fill("input[name=title]", "Campanha agendada de teste"); m.fill("textarea[name=description]", "Lançamento do pão de fermentação natural para a vizinhança.")
    m.fill("input[name=summary]", "Pão de fermentação natural chegando no bairro.")
    m.fill("textarea[name=deliverables]", "- 1 Reels"); m.click("label.chip:has-text('Instagram')"); m.fill("input[name=budget]", "250")
    m.check("input[name=agendar]")
    when = q("select to_char((now() + interval '2 days') at time zone 'America/Sao_Paulo', 'YYYY-MM-DD\"T\"HH24:MI')")
    m.fill("input[name=publishAt]", when); m.click("button:has-text('Publicar campanha')")
    m.wait_for_selector("[data-testid=scheduled-banner]"); cid = m.url.split("/campanhas/")[1].split("?")[0]
    m.screenshot(path=O + "02-agendada.png"); print("campanha agendada criada ✓")

    # 5) criador não vê a agendada (nem na busca, nem pelo link); "Publicar agora" libera
    i = login("influencer@influ.app")
    i.goto(B + "/explorar?tab=campanhas"); assert i.locator(f"a[href^='/campanhas/{cid}']").count() == 0
    r = i.goto(f"{B}/campanhas/{cid}"); assert r.status == 404; print("agendada invisível para criadores ✓")
    m.click("button:has-text('Publicar agora')"); m.locator("[data-testid=scheduled-banner]").wait_for(state="detached")
    i.goto(f"{B}/campanhas/{cid}"); i.wait_for_selector("text=Pão de fermentação natural chegando no bairro."); print("publicar agora + Sobre visível ✓")

    # 6) patrocinados: aparecem marcados entre os resultados
    m.goto(B + "/explorar?tab=influenciadores"); m.wait_for_selector("[data-testid=sponsored]")
    assert m.locator("[data-testid=sponsored] >> text=Patrocinado").count() >= 1
    assert m.locator("[data-testid=sponsored]").count() <= 2; m.screenshot(path=O + "03-patrocinado.png", full_page=True); print("card Patrocinado (máx. 2) ✓")

    # 7) hype: dar, contar, retirar; não hypa a si mesmo; limite de 3 por semana
    ACTIVE = "('NEGOCIACAO','CONTRATO_PENDENTE','AGUARDANDO_PAGAMENTO','EM_EXECUCAO','ENTREGUE','DISPUTA')"
    free_brands = q(f"select u.id from users u join brand_profiles b on b.user_id=u.id where u.status='ATIVO' and u.deleted_at is null and not exists (select 1 from deals d where d.brand_id=u.id and d.influencer_id='{lari}' and d.status in {ACTIVE}) order by u.email limit 5").split("\n")
    ze = free_brands[0]
    q(f"delete from hypes where from_user_id='{lari}'")
    i.goto(f"{B}/marcas/{ze}"); before = int(q(f"select count(*) from hypes where target_user_id='{ze}' and created_at > now() - interval '7 days'"))
    i.click("[data-testid=hype-btn]"); i.wait_for_selector("[data-testid=hype-btn]:has-text('Hypado')")
    assert int(q(f"select count(*) from hypes where target_user_id='{ze}'")) == before + 1; print("hype dado ✓")
    i.click("[data-testid=hype-btn]"); i.wait_for_selector("[data-testid=hype-btn]:has-text('Hypar')"); print("hype retirado ✓")
    i.goto(f"{B}/influenciadores/{lari}"); assert i.locator("[data-testid=hype-btn]").count() == 0; print("não dá para hypar o próprio perfil ✓")
    others = free_brands[1:5]
    for k, o in enumerate(others):
        i.goto(f"{B}/marcas/{o}"); i.click("[data-testid=hype-btn]")
        if k < 3: i.wait_for_selector("[data-testid=hype-btn]:has-text('Hypado')")
        else: i.wait_for_selector("text=seus 3 hypes desta semana")
    print("limite de 3 hypes por semana ✓")
    i.goto(B + "/painel"); i.wait_for_selector("[data-testid=trending]"); print("faixa Em alta pela comunidade ✓")

    # 8) conversa entre criadores: convite, aceite, chat com contato oculto; menor não participa
    other = q("select u.id from users u join influencer_profiles p on p.user_id=u.id where u.email like '%@demo.influ.app' and u.birth_date is null and p.tier='BRONZE' and u.status='ATIVO' order by u.email desc limit 1")
    oemail = q(f"select email from users where id='{other}'")
    q(f"delete from peer_threads where (from_user_id='{lari}' and to_user_id='{other}') or (from_user_id='{other}' and to_user_id='{lari}')")
    i.goto(f"{B}/influenciadores/{other}"); i.click("summary:has-text('Convidar para collab')")
    i.fill("textarea[name=topic]", "Vamos gravar um desafio de receitas em dupla no fim de semana?"); i.click("button:has-text('Enviar convite')")
    i.wait_for_url("**/conversas/**"); i.wait_for_selector("text=Convite enviado"); tid = i.url.split("/conversas/")[1]
    o = login(oemail); o.goto(f"{B}/conversas/{tid}"); o.click("button:has-text('Aceitar')"); o.wait_for_selector("input[name=text]")
    o.fill("input[name=text]", "Bora! me chama no zap 47 99999-1234"); o.click("button:has-text('Enviar')"); o.wait_for_selector("text=Ocultamos um contato")
    assert "99999" not in q(f"select string_agg(content, ' ') from peer_messages where thread_id='{tid}'"); print("conversa entre criadores com contato oculto ✓")
    o.screenshot(path=O + "04-conversa.png", full_page=True)
    minor = q("select id from users where birth_date is not null and guardian_consent_at is not null limit 1")
    i.goto(f"{B}/influenciadores/{minor}"); assert i.locator("[data-testid=peer-invite]").count() == 0; print("menor de idade fora das conversas ✓")
    # marca não tem conversa entre pares
    r = m.goto(B + "/conversas"); assert "/conversas" not in m.url or r.status != 200; print("marca não acessa conversas entre criadores ✓")

    # 9) admin: MRR e Pro de cortesia
    ad = login("admin@influ.app"); ad.goto(B + "/admin"); ad.wait_for_selector("text=Receita recorrente mensal (MRR)")
    ad.goto(f"{B}/admin/usuarios/{lari}"); ad.fill("input[name=reason]", "Demonstração para investidor"); ad.click("button:has-text('Dar Pro')")
    ad.wait_for_selector("text=Pro de cortesia ativo"); assert q(f"select plan from users where id='{lari}'") == "PRO"; print("Pro de cortesia pelo admin ✓")
print("ERROS JS:", errs if errs else "nenhum"); assert not errs
print("E2E15 OK")
