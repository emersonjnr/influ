import json, sherpa_onnx, soundfile as sf
from script import SCENES
V=__import__("os").path.join(__import__("os").path.dirname(__import__("os").path.abspath(__file__)), "../video/vits-piper-pt_BR-faber-medium/")
t=sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=V+"pt_BR-faber-medium.onnx",tokens=V+"tokens.txt",data_dir=V+"espeak-ng-data"),num_threads=4)))
d={}
for k,txt in SCENES:
    a=t.generate(txt,sid=0,speed=1.08); sf.write(f"vo/{k}.wav",a.samples,samplerate=a.sample_rate); d[k]=len(a.samples)/a.sample_rate
json.dump(d,open("vo/dur.json","w"),indent=1); print(d, sum(d.values()))
