import sys,os,math; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import lapis,bpy
for nome in [n for n in ('verde','azul') if not os.path.exists(f'inteiro-{n}.webp')]:
    sc,ci,ba,co,cam=lapis.cena('cor',760,24,True); r=sc.render; r.resolution_x=760; r.resolution_y=2500; r.image_settings.quality=95
    vivo,fora=(ci,ba) if nome=='verde' else (ba,ci); bpy.data.objects.remove(fora); vivo.rotation_euler=(0,0,.35 if nome=='verde' else .8); vivo.location=(0,0,0)
    # enquadra 2500 px de altura na escala de 230 px por unidade; ponta 60 px acima da base
    alt=2500/230; co.location=(0,-60,alt/2-60/230); cam.sensor_height=36; cam.lens=36*60/alt; cam.dof.use_dof=False
    bpy.data.worlds['w'].node_tree.nodes['Background'].inputs[0].default_value=(.8,.86,.84,1); bpy.data.worlds['w'].node_tree.nodes['Background'].inputs[1].default_value=.55
    for o in list(bpy.data.objects):
        if o.type=='LIGHT': o.location.z+=4; o.scale=(1,2.2,1)
    r.filepath=os.path.abspath(f'inteiro-{nome}.webp'); bpy.ops.render.render(write_still=True); print('ok',nome,flush=True)
