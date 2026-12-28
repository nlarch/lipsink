import numpy as np, scipy.io.wavfile as w, subprocess
from PIL import Image, ImageDraw
fs=48000;T=.06;n=int(T*fs);t=np.arange(n)/fs
c=np.sin(2*np.pi*(1500*t+4500*t*t/(2*T)))*np.sin(np.pi*t/T)**2*.6
x=np.zeros(int(9.5*fs))
for b in range(1,9): x[b*fs:b*fs+n]=c
w.write('b.wav',fs,(x*32767).astype(np.int16))
fps=60
p=subprocess.Popen(f'ffmpeg -v error -y -f rawvideo -pix_fmt rgb24 -s 640x360 -r {fps} -i - -i b.wav -c:v libvpx-vp9 -b:v 0 -crf 34 -g 60 -c:a libopus -b:a 128k ext/test.webm'.split(),stdin=subprocess.PIPE)
for i in range(int(9.5*fps)):
    s=i/fps; k=round(s) if abs(s-round(s))<1e-9 or 0<=s-int(s)<.1 else 0
    f=np.zeros((360,640,3),np.uint8); f[:]=(18,18,18)
    if 1<=int(s)<=8 and s-int(s)<.1: f[:]=(93,202,165)
    f[350:360,:int(640*s/9.5)]=(93,202,165)
    p.stdin.write(f.tobytes())
p.stdin.close();p.wait()
for z in (16,48,128):
    S=512;im=Image.new('RGBA',(S,S));d=ImageDraw.Draw(im)
    d.rounded_rectangle((0,0,S-1,S-1),110,fill='#0F6E56')
    d.rounded_rectangle((90,120,330,392),36,fill='#5DCAA5'); d.rounded_rectangle((180,120,422,392),36,fill='white')
    d.polygon([(262,190),(262,322),(368,256)],fill='#0F6E56')
    im.resize((z,z),Image.LANCZOS).save(f'ext/icons/{z}.png')
