# Vídeo de divulgação da Influ (9:16, ~52 s)

Animação em HTML/CSS renderizada quadro a quadro, com narração (voz pt-BR offline) e trilha original sintetizada.

1. Com o app rodando (`localhost:3000`) e a demo carregada: `mkdir -p shots vo && python3 capture.py && python3 capture2.py` (telas reais do app).
2. Narração: edite as falas em `script.py` e rode `python3 tts.py` (usa a voz baixada em `../video/`, veja o README de lá).
3. `python3 build.py SEU-DOMINIO.com.br` → monta o `video.html` (o domínio aparece na chamada final).
4. `python3 music.py` → trilha. `python3 render.py` → `influ-divulgacao.mp4` (1080×1920, 30 fps).
5. `python3 overlays.py` → PNGs transparentes para editar no CapCut (pasta `kit/sobreposicoes`).
