# Trilha original sintetizada (sem direitos autorais): tensão nos primeiros segundos, "drop" na revelação da marca.
import json, numpy as np, soundfile as sf
tl = json.load(open("timeline.json")); TOTAL = tl["total"]; DROP = tl["times"]["reveal"][0]
SR = 44100; N = int((TOTAL + 0.5) * SR); t = np.arange(N) / SR
BPM = 112; beat = 60 / BPM
out = np.zeros((N, 2))
def note(f): return 440 * 2 ** ((f - 69) / 12)
def env(n, a=0.005, d=0.25, s=0.0, sus=1.0):
    x = np.arange(n) / SR; e = np.minimum(1, x / a) * (s + (1 - s) * np.exp(-x / d)); return e
def add(sig, at, pan=0.0, g=1.0):
    i = int(at * SR); j = min(N, i + len(sig))
    if j <= i: return
    l, r = (1 - pan) / 2 ** .5 * g, (1 + pan) / 2 ** .5 * g
    out[i:j, 0] += sig[:j - i] * l; out[i:j, 1] += sig[:j - i] * r
# progressão Am – F – C – G (cada acorde 2 compassos de 4 tempos = 8 tempos)
prog = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [55, 60, 64]), (55, [55, 59, 62])]
bar_len = 4 * beat; chord_len = 2 * bar_len
def chord_at(x): return prog[int(x // chord_len) % 4]
# PAD (o tempo todo; abafado antes do drop)
for k in range(int(TOTAL // chord_len) + 1):
    at = k * chord_len; root, ch = prog[k % 4]; n = int(chord_len * SR)
    tt = np.arange(n) / SR
    sig = sum(np.sin(2 * np.pi * note(m + 12) * tt + 0.3 * np.sin(2 * np.pi * 0.3 * tt)) + 0.5 * np.sin(2 * np.pi * note(m) * 1.003 * tt) for m in ch) / 6
    e = np.minimum(1, tt / 0.4) * np.minimum(1, (chord_len - tt) / 0.3)
    add(sig * e, at, 0, 0.16 if at < DROP else 0.12)
# hi-hat (ruído curto) a cada colcheia; antes do drop, só nos tempos
rng = np.random.default_rng(7)
def hat(n=int(0.045 * SR)):
    s = rng.standard_normal(n); s = np.diff(np.concatenate([[0], s])); return s * env(n, 0.001, 0.015)
x = 0.0
while x < TOTAL:
    on = x >= DROP or abs((x / beat) - round(x / beat)) < 1e-6
    if on: add(hat(), x, 0.3, 0.10 if x >= DROP else 0.06)
    x += beat / 2
# riser antes do drop
rl = 1.6; n = int(rl * SR); tt = np.arange(n) / SR
riser = rng.standard_normal(n) * (tt / rl) ** 2; riser = np.convolve(riser, np.ones(8) / 8, "same")
add(riser * 0.35, DROP - rl, 0, 1)
# KICK, CLAP, BAIXO e ARPEJO a partir do drop
def kick():
    n = int(0.35 * SR); tt = np.arange(n) / SR; f = 50 + 110 * np.exp(-tt / 0.03)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.12)
def clap():
    n = int(0.2 * SR); s = rng.standard_normal(n) * env(n, 0.002, 0.06); return np.convolve(s, [1, -0.6], "same")
b = 0
while DROP + b * beat < TOTAL - 1.8:
    at = DROP + b * beat
    add(kick(), at, 0, 0.55)
    if b % 2 == 1: add(clap(), at, -0.1, 0.18)
    root, ch = chord_at(at)
    for half in (0, 0.5):  # baixo em colcheias
        n = int(beat / 2 * SR * 0.9); tt = np.arange(n) / SR
        bs = (np.sign(np.sin(2 * np.pi * note(root - 12) * tt)) * 0.5 + np.sin(2 * np.pi * note(root - 12) * tt)) * env(n, 0.004, 0.12, 0.3)
        add(np.tanh(bs * 1.5) * 0.5, at + half * beat, 0, 0.22)
    for q in range(4):  # arpejo em semicolcheias
        m = ch[q % 3] + 24 - (12 if q == 3 else 0)
        n = int(0.18 * SR); tt = np.arange(n) / SR
        pl = (np.sin(2 * np.pi * note(m) * tt) + 0.3 * np.sin(4 * np.pi * note(m) * tt)) * env(n, 0.002, 0.07)
        add(pl, at + q * beat / 4, 0.4 if q % 2 else -0.4, 0.07)
    b += 1
# acorde final soando
n = int(2.2 * SR); tt = np.arange(n) / SR
fin = sum(np.sin(2 * np.pi * note(m + 12) * tt) for m in [57, 60, 64, 69]) / 4 * np.exp(-tt / 0.9)
add(fin, TOTAL - 2.2, 0, 0.3)
add(kick(), TOTAL - 2.2, 0, 0.5)
# master
out[-int(0.5 * SR):] *= np.linspace(1, 0, int(0.5 * SR))[:, None]
out /= np.max(np.abs(out)) * 1.12
sf.write("music.wav", out, SR)
print("música", round(TOTAL, 1), "s, drop em", round(DROP, 2))
