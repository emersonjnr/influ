# Catálogo de produtos da marca: cadastrar, escolher na campanha, ver no perfil, permuta com um clique e duplicar campanha.
import os, sys, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
from common import OUTDIR, FIXTURES, BASE_URL as B
from playwright.sync_api import sync_playwright

O = os.path.join(OUTDIR, "shots16/"); os.makedirs(O, exist_ok=True)
def q(s): return subprocess.run(["psql","-h","127.0.0.1","-U","postgres","-d","influ","-tAc",s],capture_output=True,text=True).stdout.strip()
errs = []
with sync_playwright() as pw:
    br = pw.chromium.launch()
    def login(e):
        p = br.new_context(viewport={"width": 1280, "height": 900}).new_page(); p.on("pageerror", lambda x: errs.append(str(x)[:150]))
        p.goto(B + "/login"); p.fill("input[name=email]", e); p.fill("input[name=password]", "influ123"); p.click("button[type=submit]")
        p.wait_for_url("**/painel", timeout=20000); return p
    m = login("marca@influ.app")
    ze = q("select id from users where email='marca@influ.app'"); bid = q(f"select id from brand_profiles where user_id='{ze}'")

    # 1) cadastrar produto (com foto) no catálogo
    m.goto(B + "/perfil/produtos"); m.wait_for_selector("text=Novo produto")
    form = m.locator("form:has-text('Novo produto')")
    form.locator("input[name=name]").fill("Sonho de doce de leite"); form.locator("input[name=price]").fill("9,50")
    form.locator("input[name=description]").fill("Recheio generoso, sai quentinho às 16h.")
    form.locator("input[name=image]").set_input_files(f"{FIXTURES}/pf.jpg"); m.wait_for_timeout(600)
    form.locator("button:has-text('Adicionar ao catálogo')").click(); m.wait_for_selector("text=Produto adicionado")
    assert q(f"select price from brand_products where brand_id='{bid}' and name='Sonho de doce de leite'") == "950"; print("produto cadastrado ✓")
    m.screenshot(path=O + "01-catalogo.png", full_page=True)

    # 2) limite do Grátis (10 produtos)
    q(f"insert into brand_products (id, brand_id, name) select gen_random_uuid()::text, '{bid}', 'Extra '||g from generate_series(1, 10 - (select count(*) from brand_products where brand_id='{bid}')::int) g")
    m.goto(B + "/perfil/produtos"); form = m.locator("form:has-text('Novo produto')")
    form.locator("input[name=name]").fill("Produto 11"); form.locator("button:has-text('Adicionar ao catálogo')").click()
    m.wait_for_selector("text=até 10 produtos no catálogo"); q(f"delete from brand_products where brand_id='{bid}' and name like 'Extra %'"); print("limite de produtos do Grátis ✓")

    # 3) escolher produtos ao criar campanha (encerra uma antiga para caber no limite do Grátis)
    q(f"update campaigns set open=false where brand_id='{bid}' and id <> (select id from campaigns where brand_id='{bid}' and open order by created_at desc limit 1)")
    m.goto(B + "/campanhas/nova"); m.wait_for_selector("[data-testid=product-picker]")
    m.fill("input[name=title]", "Tarde do sonho"); m.fill("textarea[name=deliverables]", "- 1 Reels provando o sonho")
    m.click("[data-testid=product-picker] button:has-text('Sonho de doce de leite')"); m.click("[data-testid=product-picker] button:has-text('Pão de fermentação natural')")
    m.click("label.chip:has-text('Instagram')"); m.fill("input[name=budget]", "200"); m.click("button:has-text('Publicar campanha')")
    m.wait_for_selector("[data-testid=campaign-products]"); cid = m.url.split("/campanhas/")[1].split("?")[0]
    assert q(f"select cardinality(product_ids) from campaigns where id='{cid}'") == "2"; m.screenshot(path=O + "02-campanha-produtos.png", full_page=True)
    print("campanha com 2 produtos ✓")

    # 4) o criador vê os produtos e eles vêm nas entregas da candidatura
    i = login("influencer@influ.app")
    i.goto(f"{B}/campanhas/{cid}"); i.wait_for_selector("[data-testid=campaign-products] >> text=Sonho de doce de leite")
    i.click("text=Quero participar"); i.wait_for_url("**/parcerias/nova**")
    deliv = i.input_value("textarea[name=deliverables]"); assert "Sonho de doce de leite (R$" in deliv and "Produtos:" in deliv, deliv
    print("produtos entram nas entregas da proposta ✓")
    i.goto(f"{B}/marcas/{ze}"); i.wait_for_selector("[data-testid=brand-products] >> text=Café colonial para 2"); print("vitrine de produtos no perfil da marca ✓")

    # 5) permuta com um clique a partir do catálogo
    lari = q("select id from users where email='influencer@influ.app'")
    m.goto(f"{B}/parcerias/nova?com={lari}"); m.click("button[role=radio]:has-text('🎁 Permuta')")
    m.click("[data-testid=barter-catalog] button:has-text('Café colonial para 2')"); m.click("[data-testid=barter-catalog] button:has-text('Bolo de cenoura')")
    assert m.input_value("input[name=barterDescription]") == "Café colonial para 2 + Bolo de cenoura com chocolate"
    assert m.input_value("input[name=barterValue]") == "124", m.input_value("input[name=barterValue]"); print("permuta preenchida pelo catálogo ✓")

    # 6) duplicar campanha (para separar por produto)
    q(f"update campaigns set open=false where brand_id='{bid}' and id <> '{cid}'")
    m.goto(f"{B}/campanhas/{cid}"); m.click("button:has-text('Duplicar campanha')"); m.wait_for_url("**copia=1")
    nid = m.url.split("/campanhas/")[1].split("?")[0]; assert nid != cid
    assert q(f"select title||'|'||cardinality(product_ids) from campaigns where id='{nid}'") == "Tarde do sonho (cópia)|2"; print("duplicar campanha ✓")

    # 7) esconder produto: some do perfil público; apagar tira das campanhas
    m.goto(B + "/perfil/produtos"); m.locator("li:has-text('Sonho de doce de leite') button:has-text('Apagar')").click(); m.wait_for_timeout(1200)
    assert q(f"select cardinality(product_ids) from campaigns where id='{cid}'") == "1"; print("apagar produto tira das campanhas ✓")
    # marca sem catálogo: o passo vira só um convite
    v = login("studiovittapilates@demo.influ.app"); vb = q("select b.id from brand_profiles b join users u on u.id=b.user_id where u.email='studiovittapilates@demo.influ.app'")
    q(f"delete from brand_products where brand_id='{vb}'"); v.goto(B + "/campanhas/nova"); v.wait_for_selector("text=Tem produtos?"); print("sem catálogo, o passo é opcional ✓")
print("ERROS JS:", errs if errs else "nenhum"); assert not errs
print("E2E16 OK")
