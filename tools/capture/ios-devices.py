"""从 README 的 iPhone 合成图里抠出单台设备，去掉阴影和说明文字，直接写到 assets/img/app/。

用法：python tools/capture/ios-devices.py <NeriPlayer 源码目录>
需要 numpy、pillow
"""
import sys; from pathlib import Path
import numpy as np; from PIL import Image
src=Path(sys.argv[1])/'docs/images/readme'; out=Path(__file__).resolve().parents[2]/'assets/img/app'
names={'ios-phone':['ios-home','ios-player','ios-lyrics','ios-stats'],'ios-duo':['duo-closed','duo-open','duo-half']}
for k,ns in names.items():
  for l in('zh','en'):
    im=Image.open(src/f'{k}-{l}.webp').convert('RGBA'); a=np.asarray(im).astype(np.float32)
    al=np.clip((a[...,3]-90)/165,0,1)
    bottom=970 if k=='ios-phone' else 690
    al[bottom:]=0
    cols=np.where((al>.5).any(0))[0]; g=[c for c in np.split(cols,np.where(np.diff(cols)>12)[0]+1) if len(c)>50]
    assert len(g)==len(ns),len(g)
    for n,c in zip(ns,g):
        x0,x1=c[0]-1,c[-1]+2; rows=np.where((al[:,x0:x1]>.5).any(1))[0]; y0,y1=rows[0]-1,rows[-1]+2
        p=np.dstack([a[y0:y1,x0:x1,:3],al[y0:y1,x0:x1]*255]).round().astype(np.uint8)
        q=Image.fromarray(p,'RGBA'); q.save(out/f'{n}-{l}.webp','WEBP',quality=88,method=6); print(n,l,q.size,(out/f'{n}-{l}.webp').stat().st_size//1024)
