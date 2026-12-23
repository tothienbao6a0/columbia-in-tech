# reveal.npz, pool.npy -> public/demo-2/*.png|webp, and the grain of the stone. Run: python3 pack.py <folder with the bakes>
import sys, os, numpy as np
from PIL import Image
S=sys.argv[1]; P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../../public/demo-2/')
def smooth(a,r=3):
    k=np.array([1,6,15,20,15,6,1])/64
    for ax in (0,1):
        a=np.pad(a,[(r,r) if i==ax else (0,0) for i in (0,1)],mode='reflect',reflect_type='odd'); a=np.apply_along_axis(lambda v:np.convolve(v,k,'valid'),ax,a)
    return a
save=lambda a,n:Image.fromarray((np.sqrt(np.clip(a,0,1))*255+.5).astype(np.uint8)).save(P+n,optimize=True)
z=np.load(S+'/reveal.npz'); save(np.hstack([smooth(z[f'grand_{s}_lamp']) for s in ('sill','soffit','left','right')]),'reveal.png')
a=np.load(S+'/pool.npy'); save(smooth(smooth(a))/a.max(),'pool.png')
rng=np.random.default_rng(7); N=256
def noise(beta,lo=0):
    fy=np.fft.fftfreq(N)[:,None]*N; fx=np.fft.rfftfreq(N)[None]*N; f=np.hypot(fx,fy); f[0,0]=1; m=f**(-beta/2); m[f<lo]=0; m[0,0]=0
    n=np.fft.irfft2(np.fft.rfft2(rng.standard_normal((N,N)))*m,s=(N,N)); return np.clip(.5+n/n.std()*.17,0,1)
fine,cloud=noise(1.1,6),noise(2.6)
Image.fromarray((np.dstack([fine,cloud,fine*0])*255).astype(np.uint8)).save(P+'grain.webp',quality=70,method=6)
