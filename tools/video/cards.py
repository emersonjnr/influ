# Telas de título com a identidade da Influ (gradiente da marca, Plus Jakarta Sans, animação de entrada).
def card(kicker, title, sub="", footer="", vertical=False, bullets=None, zoom=1.0):
    size = "112px" if vertical else "100px"
    pad = "90px 70px" if vertical else "80px 120px"
    items = "".join(f'<li style="animation-delay:{0.5 + i * 0.35:.2f}s">{b}</li>' for i, b in enumerate(bullets or []))
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>
    * {{ box-sizing: border-box; margin: 0; }}
    html {{ zoom: {zoom}; }} html, body {{ height: 100%; }}
    body {{ font-family: "Plus Jakarta Sans", sans-serif; color: #fff; overflow: hidden;
      background: radial-gradient(120% 90% at 0% 0%, #00d2c6 0%, #00a3ad 30%, #6d35e8 70%, #f2295b 110%); }}
    .wrap {{ height: 100%; display: flex; flex-direction: column; justify-content: center; padding: {pad}; gap: 26px; position: relative; }}
    .logo {{ font-weight: 800; font-size: {"58px" if vertical else "44px"}; letter-spacing: -0.04em; position: absolute; top: 46px; left: {"70px" if vertical else "120px"}; opacity: .95 }}
    .k {{ font-weight: 700; font-size: {"34px" if vertical else "26px"}; text-transform: uppercase; letter-spacing: .14em; opacity: .85; animation: up .7s ease both; }}
    h1 {{ font-weight: 800; font-size: {size}; line-height: 1.02; letter-spacing: -0.04em; animation: up .8s .15s ease both; max-width: 1500px }}
    p {{ font-size: {"46px" if vertical else "40px"}; line-height: 1.35; font-weight: 500; opacity: .92; animation: up .8s .35s ease both; max-width: 1300px }}
    ul {{ list-style: none; padding: 0; display: flex; flex-direction: column; gap: 16px; margin-top: 8px }}
    li {{ font-size: {"44px" if vertical else "34px"}; font-weight: 700; background: rgba(255,255,255,.16); border: 1.5px solid rgba(255,255,255,.35);
      border-radius: 22px; padding: 16px 24px; animation: up .6s ease both; backdrop-filter: blur(4px) }}
    .f {{ position: absolute; bottom: 46px; left: {"70px" if vertical else "120px"}; right: 70px; font-size: {"30px" if vertical else "24px"}; font-weight: 600; opacity: .85 }}
    .blob {{ position: absolute; border-radius: 50%; filter: blur(60px); opacity: .45; animation: float 6s ease-in-out infinite alternate }}
    @keyframes up {{ from {{ opacity: 0; transform: translateY(26px) }} to {{ opacity: 1; transform: none }} }}
    @keyframes float {{ from {{ transform: translate(0,0) scale(1) }} to {{ transform: translate(40px,-30px) scale(1.15) }} }}
    </style></head><body>
    <div class="blob" style="width:520px;height:520px;background:#ffb800;right:-120px;top:-140px"></div>
    <div class="blob" style="width:460px;height:460px;background:#ff6a13;left:-160px;bottom:-160px;animation-delay:-3s"></div>
    <div class="wrap"><div class="logo">influ</div>
      <div class="k">{kicker}</div><h1>{title}</h1>{f"<p>{sub}</p>" if sub else ""}{f"<ul>{items}</ul>" if items else ""}
      {f'<div class="f">{footer}</div>' if footer else ""}
    </div></body></html>"""
