# recorte de colagem: foto -> preto e branco de xerox, pontilhado, borda branca de tesoura; a vírgula continua colorida
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
rng=np.random.default_rng(7)
def ruido(h,w,s): 
    r=nd.gaussian_filter(rng.standard_normal((h,w)),s); return r/r.std()
def xerox(im, larg, borda=9, cor=False, contraste=1.55, meio=.5, grao=.34):
    im=im.convert('RGBA'); esc=larg/im.width; im=im.resize((larg,round(im.height*esc)),Image.LANCZOS)
    P=borda*3; a=np.zeros((im.height+2*P,im.width+2*P,4)); a[P:-P,P:-P]=np.asarray(im)/255.
    rgb,al=a[...,:3],a[...,3]; h,w=al.shape
    g=rgb@np.array([.3,.59,.11]); m=al>.5; lo,hi=np.percentile(g[m],[1.5,98.5]); g=np.clip((g-lo)/(hi-lo),0,1)
    g=np.clip((g-meio)*contraste+meio,0,1); g=np.clip(g+.5*(g-nd.gaussian_filter(g,3)),0,1)
    n=ruido(h,w,.75)*.6+ruido(h,w,.45)*.5                      # pontinho de xerox
    pont=1/(1+np.exp(-(g-.5+n*.30)*13))
    k=grao+(1-grao)*0; v=g*(1-.62)+pont*.62
    v=.055+v*.90                                                # preto de tinta, branco de papel
    pap=np.array([.957,.945,.918]); out=v[...,None]*pap/ .957
    if cor:                                                     # cabeça vírgula: cor da marca com textura leve
        import colorsys
        mx,mn=rgb.max(-1),rgb.min(-1); d=np.where(mx-mn==0,1,mx-mn); r,gg,b=rgb[...,0],rgb[...,1],rgb[...,2]
        hue=np.where(mx==r,((gg-b)/d)%6,np.where(mx==gg,(b-r)/d+2,(r-gg)/d+4))*60; sat=(mx-mn)/np.maximum(mx,1e-6)
        c=(hue>150)&(hue<218)&(sat>.28)&(mx>.48)&m; lb,q=nd.label(c)
        if q: t=nd.sum(c,lb,range(1,q+1)); c=lb==1+np.argmax(t); c=nd.binary_fill_holes(c); c=nd.binary_dilation(c,iterations=1)
        cf=nd.gaussian_filter(c.astype(float),.7)[...,None]; tx=1+(n*.035)[...,None]
        out=out*(1-cf)+np.clip(rgb*tx,0,1)*cf
    # borda de tesoura: engorda a máscara e deixa a beira um pouco torta
    dist=nd.distance_transform_edt(~m); torta=ruido(h,w,14)*1.7+ruido(h,w,3)*.6
    bd=np.clip(borda+torta-dist+.5,0,1); bd=np.maximum(bd,al)
    aa=nd.gaussian_filter(al,.5)[...,None]; pb=pap*(1+(ruido(h,w,1)*.012)[...,None])
    beira=np.clip((dist-(borda+torta-1.6))/1.6,0,1)*(dist<borda+4); pb=pb*(1-.16*beira[...,None])
    fim=pb*(1-aa)+out*aa
    return Image.fromarray((np.clip(np.dstack([fim,bd]),0,1)*255).astype('uint8'))
def semfundo(im,lim=.93):   # tira o fundo branco ligado à beira
    a=np.asarray(im.convert('RGB'))/255.; b=a.min(-1)>lim; lb,_=nd.label(b); bor=set(lb[0])|set(lb[-1])|set(lb[:,0])|set(lb[:,-1]); bor.discard(0)
    f=np.isin(lb,list(bor)); al=1-nd.gaussian_filter(f.astype(float),.8); al=np.where(f,0,al)
    return Image.fromarray((np.dstack([a,al])*255).astype('uint8'))
