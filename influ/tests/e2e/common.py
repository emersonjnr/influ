# Configuração comum dos testes de ponta a ponta (Playwright, Python).
# - OUTDIR: onde os prints são salvos (tests/e2e/out, fora do git)
# - FIXTURES: imagens usadas nos uploads
# - todo navegador aberto já "fechou" o aviso de cookies (senão ele cobre botões no rodapé)
import os
from playwright.sync_api import Browser

HERE = os.path.dirname(os.path.abspath(__file__))
OUTDIR = os.path.join(HERE, "out")
FIXTURES = os.path.join(HERE, "fixtures")
BASE_URL = os.environ.get("BASE_URL", "http://localhost:3000")
os.makedirs(OUTDIR, exist_ok=True)

_new_context = Browser.new_context
def _ctx(self, **kw):
    c = _new_context(self, **kw)
    c.add_cookies([{"name": "influ_cookies_ok", "value": "1", "url": BASE_URL}])
    return c
Browser.new_context = _ctx

_new_page = Browser.new_page
def _page(self, **kw):
    return _ctx(self, **kw).new_page()
Browser.new_page = _page
