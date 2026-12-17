"""Render original orbital backdrops and atmospheric scattering. Run from the repo root."""
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter

np.random.seed(136)
H,W=1620,2880
y,x=np.mgrid[:H,:W].astype('f')/H
def noise(u,v,k):
    return map_coordinates(np.random.normal(size=(1024,1024)).astype('f'), (u*k,v*k),mode='wrap',order=1)
def fb(u,v,k,n=8,f=.62):
    return sum(noise(u,v,k*2**i)*f**i for i in range(n))
def rgb(v,c):
    return v[:,:,None]*np.asarray(c,dtype='f')
def sat(v):
    return np.clip(v,0,1)
def save(im,name):
    Image.fromarray(np.clip(im,0,255).astype('uint8')).save('public/'+name+'.webp',quality=94)

# Filaments are advected by two fields at successively finer scales.
a,b=x,y
for i in range(5):
    a,b=a+.074*noise(a,b,3*2**i)/2**i,b+.084*noise(b,a,3*2**i)/2**i
n=fb(a,b,5,10,.72)
m=fb(a,b,13,9,.74)
d=b+.61*a-1.07
density=np.exp(-abs(d)*6)*np.exp(np.clip(.64*n,-3,1.4))*(.25+.46*sat(m))
veil=np.exp(-abs(d+.16)*5)*sat(.3+.38*fb(a,b,7,7,.8))
im=rgb(np.exp(-abs(d)*3),[5,18,48])+[1,3,11]
im+=rgb(veil,[66,42,72])+rgb(density,[28,72,117])+rgb(density**2,[35,13,3])
im+=rgb(sat(1-abs(d+.03)*19)*sat(n*.7+.23),[96,53,33])
im*=.38+.62*sat(1.55*x[:,:,None]-.27)
# Three ranges of stellar magnitudes and a few diffraction spikes.
for count,sigma,scale in [(51000,.47,54),(7200,.85,170),(450,1.12,380)]:
    layer=np.zeros_like(y)
    layer[np.random.randint(0,H,count),np.random.randint(0,W,count)]=np.random.rand(count)**2*scale
    im+=rgb(gaussian_filter(layer,sigma)*sigma*6,[.76,.88,1])+rgb(gaussian_filter(layer,sigma*3.6)*sigma*5,[.26,.48,1])
for i in range(34):
    j=np.random.randint(66,H-66); k=np.random.randint(66,W-66)
    u,v=np.mgrid[-64:65,-64:65]
    im[j-64:j+65,k-64:k+65]+=rgb(np.exp(-np.hypot(u,v)/10)+np.exp(-abs(u)*1.6-abs(v)/19)+.6*np.exp(-abs(v)*2-abs(u)/11),[74,141,228])
save(im,'nebula')

def world(im,cx,cy,R,moon=False):
    X=(x-cx)/R; Y=(y-cy)/R
    h=np.hypot(X,Y)-1
    z=np.sqrt(np.maximum(0,1-X*X-Y*Y))
    u=X+.025*fb(X,z,9,5)
    v=z+.026*fb(z,X,8,5)
    land=fb(u,v,7,10,.75)
    cloud=fb(u,v,21,9,.81)
    light=sat((-.79*X-.64*Y-.93*z+.03)*1.25)
    rim=np.exp(-abs(h)*38)
    if moon:
        sphere=rgb((.51+.16*land+.04*cloud)*light,[119,139,172])+[5,12,26]+rgb(rim*light,[65,84,112])
        return np.where((h<0)[:,:,None],sphere,im)
    surface=rgb(sat(land+.16),[57,54,42])+[4,22,52]+rgb(sat(cloud*.36-.02),[156,183,209])
    planet=surface*light[:,:,None]**1.42+[2,6,15]+rgb(rim,[14,63,114])
    town=(noise(X,z,1200)>1.03)*sat(land-.24)*np.maximum(0,noise(X,z,49))**2*(1-light)**2
    planet+=rgb(town+.95*gaussian_filter(town,2)+.8*gaussian_filter(town,7),[235,124,35])
    im=np.where((h<0)[:,:,None],planet,im)
    im+=rgb(np.exp(-abs(h)*165),[98,183,235])+rgb(np.exp(-abs(h)*16),[6,31,81])
    sx=1.055
    u=x-sx;v=y-(cy-np.sqrt(R**2-(sx-cx)**2))
    r=np.hypot(u,v)
    im+=rgb(np.exp(-r*6),[43,73,108])+rgb(np.exp(-r*23),[340,304,235])+rgb(np.exp(-abs(v)*580-abs(u)*6),[152,180,221])
    return im
im=world(im,1.579,.168,.072,True)
save(world(im,1.83,1.76,1.44),'orbit')
