"""Render six original looping stereo cues. Requires NumPy, SciPy and FFmpeg."""
from functools import lru_cache
from pathlib import Path
import subprocess
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

sr=44100
rng=np.random.default_rng(3187)
tau=np.pi*2
def lp(y,f):
    return sosfilt(butter(2,f,fs=sr,output='sos'),y,axis=0)
def hp(y,f):
    return sosfilt(butter(2,f,fs=sr,btype='highpass',output='sos'),y,axis=0)
@lru_cache(maxsize=256)
def sample(inst,n,duration):
    t=np.arange(int(sr*duration),dtype='f')/sr
    f=440*2**((n-69)/12)
    p=tau*f*t
    env=lambda a,b: np.minimum(1,t/a)*np.minimum(1,(duration-t)/b)
    if inst=='choir' or inst=='strings':
        y=0
        for k in range(5):
            a=p*(1+(k-2)*.0024)+rng.random()*tau+.18*np.sin(tau*(4+k*.36)*t+k)
            for j in range(1,11):
                amp=1/j if inst=='strings' else (np.exp(-((j*f-530)/220)**2)+.4*np.exp(-((j*f-1130)/280)**2)+.11)/np.sqrt(j)
                y+=np.sin(j*a)*amp
        return lp(y,2000 if inst=='choir' else 3250)*env(.48,.59)*.43
    if inst=='brass':
        a=p+.18*np.sin(t*27)+.17*np.exp(-40*t)
        return lp(sum(np.sin(j*a)*np.exp(-t*j*.23)/(j**.65) for j in range(1,10)),3600)*env(.055,.19)
    if inst=='bow':
        return lp(sum(np.cos(j*p)/np.sqrt(j) for j in range(1,11)),1900)*np.exp(-10*t)*env(.012,.09)
    if inst=='keys':
        return sum(np.sin(p*j*(1+.00027*j*j))*(np.exp(-t*(.9+j*.65)))/j**1.35 for j in range(1,8))*env(.004,.22)
    if inst=='lead':
        a=p+.10*np.sin(tau*5*t)+np.exp(-40*t)*.73
        return (np.sin(a+.67*np.sin(2*a)*np.exp(-2*t))+.32*np.sin(a*2.006)+.22*np.sin(a*3.004))*env(.035,.26)*np.exp(-t*.33)
    if inst=='bass':
        return np.tanh(1.4*np.sin(p)+np.sin(2*p)*.54+np.sin(p*4)*np.exp(-16*t)*.37)*env(.008,.06)
    noise=rng.normal(size=len(t))
    if inst=='kick':
        return (np.sin(tau*(48*t-1.77*np.exp(-55*t)))*np.exp(-8*t)+.095*noise*np.exp(-160*t))*env(.001,.03)
    if inst=='drum':
        return (np.sin(p-3*np.exp(-24*t))*.82+np.sin(p*1.38)*.34+lp(noise,1600)*2.7)*np.exp(-5*t)*env(.002,.06)
    if inst=='snare':
        return (np.sin(t*1150)*np.exp(-23*t)+hp(lp(noise,8500),900)*np.exp(-12*t))*env(.002,.03)
    if inst=='hat':return hp(noise,7400)*np.exp(-t*38)*env(.001,.03)
    if inst=='air':return hp(noise,5400)*env(duration*.86,duration*.12)
    return hp(noise,3700)*np.exp(-2.8*t)*env(.001,.04)

# Chord voicings relative to the tonic. The ascending 1-5-9 signal links the cues.
chords=[(0,7,12,15,26),(-4,3,12,15,19),(-9,-2,7,14,19),(-2,5,10,14,17),(-5,2,7,10,14),(-7,0,8,12,15),(1,8,13,17,20),(-5,2,7,11,14)]
tunes=[
 [(0,2,12),(2,1,19),(3,1,26),(4,3,27),(7,1,26),(8,2,22),(10,2,19),(12,3,17),(15,1,14)],
 [(0,1,19),(1.5,.5,15),(2,1,19),(3,1,26),(4,1.5,24),(6,2,20),(8,1,19),(9,1,22),(10,2,26),(12,3,29)],
 [(0,1,24),(1,1,19),(2,2,15),(4,2,20),(6,2,17),(8,3,14),(11,1,15),(12,1,17),(13,1,14),(14,2,12)],
 [(0,3,19),(3,1,22),(4,2,27),(6,1,26),(7,1,24),(8,3,22),(11,1,19),(12,4,14)]
]
def cue(name,bpm,root,seq,style):
    beat=60/bpm
    total=round(beat*len(seq)*4*sr)
    dry=np.zeros((total,2),'f')
    wet=dry.copy()
    def play(inst,at,n,beats,vol,pan=0,send=.32):
        buf=sample(inst,n,round(beats*beat,3))
        t=round(at*beat*sr)%total
        layer=buf[:,None]*(vol*np.sqrt([1-pan,1+pan]))
        k=min(len(buf),total-t)
        for start,a in ((t,layer[:k]),(0,layer[k:])):
            dry[start:start+len(a)]+=a
            wet[start:start+len(a)]+=a*send
    for bar,index in enumerate(seq):
        start=bar*4
        c=[root+i for i in chords[index]]
        build=bar%16>=8
        intense=style in [1,2,3,4]
        for i in range(1,5):
            play('choir' if style in [3,5] or i==4 else 'strings',start,c[i],5,.086 if intense else .123,(-1)**i*.63,.68)
        if bar%4==0:
            play('air',start-2,0,2,.03,0,.5)
            play('crash',start,0,4,.065,0,.6)
            for pos,dur,pitch in tunes[(bar//4+style)%4]:
                play('keys' if style in (0,5) else 'lead',start+pos,root+pitch,dur+1 if style in (0,5) else dur+.22,.205,.12,.73)
                if build or style==4:
                    play('brass',start+pos,root+pitch-12,dur+.3,.145,-.32,.55)
        if intense:
            for j in range(16):
                v=(j+bar)%8
                if j%2==0 or build:
                    play('bow',start+j*.25,c[[0,2,1,2,3,1,2,1][v]]+(12 if style==2 else 0),.59,.15 if j%2==0 else .08,.54*np.sin(j*1.2),.4)
                if j%2 or (style==3 and j>11):play('hat',start+j*.25,0,.28,.05 if j%4==3 else .023,(-1)**(j//2)*.52,.1)
            for j in ([0,1.5,2,3.5] if style==3 else [0,1,2,3] if style==2 else [0,.75,2,2.75]):
                play('bass',start+j,c[0]-12,.64,.256,0,.015)
            for j in ([0,.75,2,2.5,3.5] if style==3 else [0,1,2,3] if style==2 else [0,1.5,2.75]):
                play('kick',start+j,0,1,.62,0,.07)
            for j in ([1,3] if style!=3 else [2]):
                play('snare',start+j,0,1,.19,.06,.49)
            if bar%4==3 or style in [3,4]:
                for j in [0,2,2.75,3.25,3.5]:
                    play('drum',start+j,35 if j==0 else 43 if j<3 else 40,1.3,.25,np.sin(j*5)*.55)
        else:
            play('bass',start,c[0]-12,4,.155,0,.06)
            for i in range(8):
                play('keys',start+i*.5,c[[1,2,3,2,4,3,2,1][i]],2,.065,.52*np.cos(i*1.5),.65)
            if build and not style:
                for j in (0,2.75,3.5):play('drum',start+j,35,1.67,.255)
    # Circular convolution renders seamless tails across the bar boundary.
    t=np.arange(sr*3)/sr
    for ch in (0,1):
        ir=lp(rng.normal(size=len(t)),5600)*np.exp(-2.3*t)*(t>.04)*.009
        echo=fftconvolve(wet[:,ch],ir)
        dry[:,ch]+=echo[:total]
        dry[:len(echo)-total,ch]+=echo[total:]
        dry[:,ch]+=np.roll(wet[:,1-ch],int(sr*beat*(.75+.5*ch)))*.214
    dry=hp(dry,29)
    dry=np.tanh(dry*.185/np.std(dry))*.89
    path=Path('public/score')/(name+'.ogg')
    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(sr),'-ac','2','-i','-','-c:a','libvorbis','-q:a','4',str(path)],input=dry.astype('<f4').tobytes(),check=True)
    print(name,total/sr,flush=True)

if __name__=='__main__':
    cue('horizon',80,50,[0,1,2,3,5,1,4,7,0,1,3,2,5,0,1,3],0)
    cue('ascent',132,50,[0,1,2,3,0,1,5,7,1,3,0,2,1,5,3,4,0,0,1,3,2,3,5,7,1,3,2,0,5,1,4,7],1)
    cue('prism',144,52,[0,3,5,1,0,2,1,4,5,3,2,0,1,4,0,3,2,3,1,0,5,1,4,7],2)
    cue('eclipse',150,48,[0,6,0,4,1,6,5,7,0,0,3,6,5,1,4,7,0,6,2,4,0,1,6,7],3)
    cue('origin',156,50,[0,6,1,3,5,1,0,7,0,3,5,6,1,3,4,7,1,3,0,2,5,1,4,7],4)
    cue('return',72,50,[1,3,0,2,1,5,0,3,2,3,1,0,5,1,3,0],5)
