# retrato (gravura de 1850, domínio público) e a onda de Hokusai (c. 1831, domínio público): recorte de tesoura + xerox
import sys; sys.path.insert(0,'.')
from xerox import *; from PIL import ImageDraw,ImageFilter
def corta(arq,pts,larg,saida,suave=True,**k):
    im=Image.open(arq).convert('RGB'); m=Image.new('L',(im.width*2,im.height*2),0)
    p=np.array(pts,float)
    if suave:   # Catmull-Rom: contorno sem quinas
        q=[]; n=len(p)
        for i in range(n):
            a,b,c,d=p[i-1],p[i],p[(i+1)%n],p[(i+2)%n]
            for t in np.linspace(0,1,8,endpoint=False): q.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
        p=np.array(q)
    ImageDraw.Draw(m).polygon([tuple(x*2) for x in p],fill=255); m=m.resize(im.size,Image.LANCZOS); im.putalpha(m); xerox(im.crop(m.getbbox()),larg,**k).save(saida)
which=sys.argv[1]
if which=='fibo': corta('wiki/fib2.jpg',[(158,106),(200,84),(250,58),(300,40),(350,34),(410,40),(455,58),(500,96),(530,148),(540,180),(552,220),(555,300),(554,400),(550,456),(600,495),(650,543),(700,596),(737,660),(750,710),(737,742),(700,778),(640,803),(560,836),(470,850),(400,864),(340,874),(260,866),(180,842),(110,812),(50,770),(73,700),(98,640),(128,580),(168,538),(230,503),(296,466),(306,446),(283,432),(253,397),(238,350),(222,300),(208,260),(190,232),(146,206),(148,184),(183,155),(193,136),(158,112)],1000,'r/fibo.png',borda=10,contraste=1.2,meio=.5)
if which=='onda': corta('wiki/onda-m.jpg',[(0,342),(60,356),(125,348),(200,282),(240,232),(310,167),(390,117),(450,95),(540,83),(612,90),(664,116),(722,147),(760,180),(760,214),(750,238),(800,237),(850,260),(853,290),(890,316),(891,347),(870,352),(877,405),(857,416),(852,443),(808,443),(797,408),(760,388),(735,409),(698,403),(688,368),(650,354),(616,383),(599,430),(601,500),(624,570),(664,635),(704,683),(745,702),(790,736),(845,726),(830,697),(884,714),(946,646),(968,647),(1048,720),(1100,707),(1188,672),(1198,630),(1306,570),(1322,532),(1366,523),(1384,513),(1430,448),(1499,393),(1499,1007),(0,1007)],1500,'r/onda.png',suave=False,borda=11,contraste=1.35,meio=.46)
