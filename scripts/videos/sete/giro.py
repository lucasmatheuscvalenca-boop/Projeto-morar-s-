import sys,os,time; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import lapis,bpy,math
sc,ci,ba,co,cam=lapis.cena('cor',1080,18,True); co.location.y=-21; cam.dof.focus_distance=20.4
sc.cycles.seed=7; sc.cycles.use_animated_seed=False; sc.render.threads_mode='FIXED'; sc.render.threads=int(sys.argv[3])
# só a coluna onde os lápis aparecem
r=sc.render; r.use_border=True; r.border_min_x=.2; r.border_max_x=.8; r.border_min_y=0; r.border_max_y=1; r.use_crop_to_border=True
ci.location.z=.05; ba.location.z=-.05
for i in range(int(sys.argv[1]),int(sys.argv[2])):
    f=os.path.abspath(f'giro/{i:03d}.webp')
    if os.path.exists(f): continue
    a=math.radians(.25*i); ci.rotation_euler.z=.12+a; ba.rotation_euler.z=-.25+a*.8
    r.filepath=f; t=time.time(); bpy.ops.render.render(write_still=True); print('q',i,round(time.time()-t,1),flush=True)
