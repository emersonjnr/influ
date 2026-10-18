# Vídeos de demonstração da Influ

Gera dois vídeos narrados, com legenda, gravando o próprio site (dados da demo):
- `creator.py` → **influ-criadores.mp4** (vertical 9:16, ~75 s)
- `brand.py` → **influ-marcas.mp4** (horizontal 16:9, ~85 s)

## Como gerar de novo (quando o site mudar)
1. Com o app rodando em http://localhost:3000 e o banco local (o script recria a demo com `npm run db:seed`).
2. Instale uma vez: `pip install sherpa-onnx soundfile playwright` e o ffmpeg.
3. Baixe a voz uma vez, nesta pasta:
   `curl -L -o v.tar.bz2 https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-pt_BR-faber-medium.tar.bz2 && tar xjf v.tar.bz2`
4. `python3 creator.py` e `python3 brand.py`.

Para mudar o texto falado, edite as frases de cada `r.scene([...])`. A legenda acompanha sozinha.
Para usar a SUA voz: grave cada frase, e troque o áudio (ou peça ajuda).
