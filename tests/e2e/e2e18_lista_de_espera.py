# Lista de espera (pré-lançamento): pré-cadastro de criador e marca, confirmação por e-mail, posição e indicação,
# mínimo de seguidores, curadoria do admin, ativação das contas ("defina sua senha"), destaque grátis por indicação,
# encerramento da lista. E também: demonstração pública (/como-funciona) e a tela única "Vagas".
import os, sys, re, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
from common import OUTDIR, BASE_URL as B
from playwright.sync_api import sync_playwright

O = os.path.join(OUTDIR, "shots18/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
D = "@e2e18.test"
q(f"delete from boosts where user_id in (select id from users where email like '%{D}')")
q(f"delete from password_resets where user_id in (select id from users where email like '%{D}')")
q(f"delete from social_accounts where user_id in (select id from users where email like '%{D}')")
q(f"delete from influencer_profiles where user_id in (select id from users where email like '%{D}')")
q(f"delete from brand_profiles where user_id in (select id from users where email like '%{D}')")
q(f"delete from email_outbox where \"to\" like '%{D}'")
q(f"delete from users where email like '%{D}'")
q("delete from waitlist"); q("delete from rate_limits where key like 'waitlist:%' or key like 'signup:%'")
def token(email, path):
    html = q(f"select html from email_outbox where \"to\"='{email}' order by created_at desc limit 1")
    m = re.search(re.escape(path) + r"[^\"'<\s]*?(?:t|token)=([A-Za-z0-9_\-]+)", html); assert m, (email, html[:300]); return m.group(1)

errs = []
with sync_playwright() as pw:
    br = pw.chromium.launch()
    def page(w=1280):
        p = br.new_context(viewport={"width": w, "height": 900}).new_page(); p.on("pageerror", lambda x: errs.append(str(x)[:150])); return p

    def join_creator(p, email, name, nets, extra=True, birth="1996-05-10", ref=None):
        p.goto(B + "/lista-de-espera" + (f"?ref={ref}" if ref else "")); p.wait_for_selector("[data-testid=waitlist-form]")
        p.fill("input[name=name]", name); p.fill("input[name=email]", email); p.fill("input[name=phone]", "13999990000")
        p.fill("input[name=city]", "Santos"); p.select_option("select[name=state]", "SP"); p.fill("input[name=birthDate]", birth)
        for net, h, f in nets:
            p.locator(f"[data-testid=net-{net}]").check(force=True); p.fill(f"input[name=handle_{net}]", h); p.fill(f"input[name=followers_{net}]", str(f))
        if extra:
            p.fill("input[name=priceFrom]", "350"); p.locator("label.chip:has-text('gastronomia')").click(); p.locator("label.chip:has-text('Reels')").first.click()
            p.fill("textarea[name=bio]", "Receitas rápidas e restaurantes da Baixada Santista, público 25-40.")
        p.check("[data-testid=consent]"); p.click("button:has-text('Garantir meu lugar')")

    # 1) criador completo: 5 mil seguidores em 2 redes
    c1 = page(); join_creator(c1, f"marina{D}", "Marina Souza", [("INSTAGRAM", "@marinacozinha", 4000), ("TIKTOK", "@marina.tk", 1000)])
    c1.wait_for_selector("[data-testid=waitlist-ok]"); c1.screenshot(path=O + "01-ok.png", full_page=True)
    assert q(f"select followers||'|'||jsonb_array_length(socials)||'|'||(confirmed_at is null) from waitlist where email='marina{D}'") == "5000|2|true"
    c1.goto(B + "/lista-de-espera/confirmar?t=" + token(f"marina{D}", "/lista-de-espera/confirmar"))
    c1.wait_for_selector("[data-testid=position] >> text=#1"); ref = c1.input_value("[data-testid=ref-link]").split("ref=")[1].split("&")[0]
    c1.screenshot(path=O + "02-posicao.png", full_page=True); print("criador entrou, confirmou e viu a posição ✓", ref)

    # 2) indicado abaixo do mínimo: fica guardado, com aviso honesto
    c2 = page(390); join_creator(c2, f"joao{D}", "João Pequeno", [("TIKTOK", "@joaozinho", 300)], extra=False, ref=ref)
    c2.wait_for_selector("text=Você entra no lançamento como")
    c2.goto(B + "/lista-de-espera/confirmar?t=" + token(f"joao{D}", "/lista-de-espera/confirmar")); c2.wait_for_selector("[data-testid=below-min]")
    assert q(f"select referred_by from waitlist where email='joao{D}'") == ref; print("abaixo do mínimo vira Semente + indicação contada ✓")

    # 3) marca, indicada pela Marina, com Instagram (só o @)
    b = page(); b.goto(f"{B}/lista-de-espera?ref={ref}&tipo=marca"); b.wait_for_selector("[data-testid=ref-banner]")
    b.click("button[role=radio]:has-text('Sou marca')")
    b.fill("input[name=name]", "Paula Dona"); b.fill("input[name=email]", f"graodeouro{D}"); b.fill("input[name=phone]", "13988887777")
    b.fill("input[name=city]", "Santos"); b.select_option("select[name=state]", "SP"); b.fill("input[name=companyName]", "Cafeteria Grão de Ouro")
    b.locator("[data-testid=net-INSTAGRAM]").check(force=True); b.fill("input[name=handle_INSTAGRAM]", "@graodeouro")
    b.select_option("select[name=segment]", "gastronomia"); b.fill("input[name=monthlyBudget]", "3000"); b.fill("input[name=website]", "graodeouro.com.br")
    b.fill("textarea[name=lookingFor]", "Criadoras de gastronomia de Santos"); b.fill("textarea[name=campaignIdea]", "Menu de outono com 5 criadoras")
    b.check("[data-testid=consent]"); b.click("button:has-text('Garantir meu lugar')"); b.wait_for_selector("[data-testid=waitlist-ok]")
    b.goto(B + "/lista-de-espera/confirmar?t=" + token(f"graodeouro{D}", "/lista-de-espera/confirmar")); b.wait_for_selector("[data-testid=position]")
    c1.reload(); c1.wait_for_selector("text=2 indicação(ões) confirmada(s)"); print("marca com rede social + 2 indicações confirmadas ✓")

    # 4) menor de idade: pede responsável; e-mail repetido já confirmado é barrado
    m = page(); m.goto(B + "/lista-de-espera"); m.fill("input[name=birthDate]", "2011-03-01"); m.wait_for_selector("text=Responsável legal")
    join_creator(m, f"marina{D}", "Marina Souza", [("INSTAGRAM", "@x", 2000)], extra=False)
    m.wait_for_selector("text=Você já está na lista"); print("menor pede responsável; duplicado barrado ✓")

    # 5) cadastro direto abaixo do mínimo é barrado
    s = page(); s.goto(B + "/cadastro?tipo=INFLUENCER")
    s.fill("input[name=name]", "Teste Mínimo"); s.fill("input[name=email]", f"minimo{D}"); s.fill("input[name=password]", "influ12345")
    s.fill("input[name=city]", "Santos"); s.select_option("select[name=state]", "SP"); s.fill("input[name=birthDate]", "1990-01-01")
    s.locator("label.chip:has-text('humor')").click(); s.locator("label.chip:has-text('TikTok')").click(); s.fill("input[name=followers_TIKTOK]", "500")
    s.wait_for_selector("[data-testid=signup-seed]")
    s.check("input[name=terms]"); s.click("button:has-text('Criar conta')"); s.wait_for_url("**/painel**"); s.wait_for_selector("[data-testid=seed-progress]")
    assert q(f"select seed from influencer_profiles p join users u on u.id=p.user_id where u.email='minimo{D}'") == "t"; print("cadastro abaixo de 3.000 numa rede principal entra como Semente ✓")

    # 6) admin: curadoria
    a = page(); a.goto(B + "/login"); a.fill("input[name=email]", "admin@influ.app"); a.fill("input[name=password]", "influ123"); a.click("button[type=submit]"); a.wait_for_url("**/admin**")
    a.goto(B + "/admin/lista"); a.wait_for_selector("[data-testid=wl-kpis]")
    assert a.locator("[data-testid=wl-row]").count() == 3
    a.wait_for_selector(f"[data-email='marina{D}'] >> text=recomendado"); a.wait_for_selector(f"[data-email='joao{D}'] >> text=🌱 semente")
    a.wait_for_selector(f"[data-email='marina{D}'] >> text=2 indicação(ões)"); a.screenshot(path=O + "03-admin.png", full_page=True)
    a.click("button:has-text('Aprovar todos os recomendados')"); a.wait_for_selector("text=recomendado(s) aprovado(s)")
    assert q(f"select status from waitlist where email='joao{D}'") == "PENDENTE"
    a.goto(B + "/admin/lista"); a.check(f"[data-email='graodeouro{D}'] input[name=ids]"); a.click("#wl-review button:has-text('Confirmar')"); a.wait_for_selector("text=1 cadastro(s) aprovado(s)")
    a.goto(B + "/admin/lista"); a.check(f"[data-email='joao{D}'] input[name=ids]"); a.click("#wl-review button:has-text('Confirmar')"); a.wait_for_selector("text=1 cadastro(s) aprovado(s)")
    assert q(f"select status from waitlist where email='joao{D}'") == "APROVADO"
    r = a.request.get(B + "/api/admin/lista"); assert r.ok and "Marina Souza" in r.text(), r.status; print("curadoria e CSV ✓")

    # 7) ativação: contas criadas, e-mail "crie sua senha", abaixo do mínimo não ativa, destaque por indicação
    a.goto(B + "/admin/lista"); a.fill("[data-testid=wl-activate] input[name=confirm]", "ATIVAR"); a.click("button:has-text('Ativar')")
    a.wait_for_selector("text=conta(s) criada(s)", timeout=30000); a.screenshot(path=O + "04-ativado.png", full_page=True)
    assert q(f"select count(*) from users where email in ('marina{D}','graodeouro{D}')") == "2"
    assert q(f"select p.seed from users u join influencer_profiles p on p.user_id=u.id where u.email='joao{D}'") == "t"  # ativado como Semente
    assert q(f"select p.tier||'|'||p.followers||'|'||(select count(*) from social_accounts s where s.user_id=u.id) from users u join influencer_profiles p on p.user_id=u.id where u.email='marina{D}'") == "BRONZE|5000|2"
    assert "instagram.com/graodeouro" in q(f"select social_links::text from brand_profiles b join users u on u.id=b.user_id where u.email='graodeouro{D}'")
    assert q(f"select days||'|'||amount from boosts b join users u on u.id=b.user_id where u.email='marina{D}'") == "7|0"
    print("contas ativadas com perfil e redes + 7 dias de destaque pela indicação ✓")

    # 8) a pessoa cria a senha pelo link e entra direto (Termos já aceitos no pré-cadastro)
    n = page(390); n.goto(B + "/redefinir-senha?token=" + token(f"marina{D}", "/redefinir-senha") + "&boas-vindas=1"); n.wait_for_selector("text=Bem-vindo(a) à Influ")
    n.fill("input[name=password]", "senhaNova123"); n.fill("input[name=confirm]", "senhaNova123"); n.click("button:has-text('Salvar e entrar')")
    n.wait_for_url("**/painel**"); n.screenshot(path=O + "05-primeiro-acesso.png", full_page=True); print("primeiro acesso direto no painel ✓")

    # 9) encerrar a lista: apaga os pré-cadastros, contas continuam
    a.goto(B + "/admin/lista"); a.fill("[data-testid=wl-purge] input[name=confirm]", "APAGAR LISTA"); a.click("button:has-text('Apagar todos')"); a.wait_for_selector("text=Lista encerrada")
    assert q("select count(*) from waitlist") == "0" and q(f"select count(*) from users where email like '%{D}'") == "4"; print("lista encerrada, contas mantidas ✓")

    # 10) demonstração pública
    t = page(390); t.goto(B + "/como-funciona"); t.wait_for_selector("[data-testid=tour]")
    for _ in range(5): t.click("[data-testid=tour-next]")
    t.wait_for_selector("[data-testid=tour-cta]"); t.screenshot(path=O + "06-tour-criador.png", full_page=True)
    t.click("button[role=tab]:has-text('Sou marca')"); t.wait_for_selector("[data-testid=tour-title] >> text=Perfil da marca"); t.screenshot(path=O + "07-tour-marca.png", full_page=True)
    print("demonstração criador/marca ✓")

    # 11) tela única "Vagas"
    v = page(); v.goto(B + "/login"); v.fill("input[name=email]", "studiovittapilates@demo.influ.app"); v.fill("input[name=password]", "influ123"); v.click("button[type=submit]"); v.wait_for_url("**/painel**")
    v.goto(B + "/vagas"); v.wait_for_selector("text=Evento ou ação em grupo"); v.wait_for_selector("text=Divulgação em escala"); v.screenshot(path=O + "08-vagas-marca.png", full_page=True)
    i = page(); i.goto(B + "/login"); i.fill("input[name=email]", "influencer@influ.app"); i.fill("input[name=password]", "influ123"); i.click("button[type=submit]"); i.wait_for_url("**/painel**")
    i.goto(B + "/vagas"); i.wait_for_selector("text=Vagas abertas"); print("Vagas unificada ✓")
print("ERROS JS:", errs if errs else "nenhum"); assert not errs
print("E2E18 OK")
