import bpy,sys,os,json,zlib,numpy as np; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from masks import *
A=sys.argv[sys.argv.index('--')+1:]; mode,OUT=A[0],A[1]; s=bpy.context.scene; arm=s.objects['Armature']; b=s.objects['output_unwrapped']; short=lambda k:k.split(':')[-1]
bones=[x.name for x in arm.data.bones]
def arr(c,a,k,d,t=np.float32): r=np.empty(len(c)*k*d//d,t); c.foreach_get(a,r); return r
def read(me):
    n=len(me.vertices); P=np.empty(n*3,np.float32); me.vertices.foreach_get('co',P); N=np.empty(n*3,np.float32); me.vertices.foreach_get('normal',N); return P.reshape(-1,3),N.reshape(-1,3)
if mode=='body':
    TRIS=int(A[2]); src=b.data; P0,N0=read(src)
    for m in list(b.modifiers): b.modifiers.remove(m)
    src.shade_smooth() if hasattr(src,'shade_smooth') else None
    # keep the detail where the eye goes: the head and hands lose the least
    vg=b.vertex_groups.new(name='keep'); face=[i for i in range(len(P0)) if P0[i,2]>1.56]; vg.add(face,1.0,'REPLACE')
    dm=b.modifiers.new('d','DECIMATE'); dm.ratio=TRIS/len(src.polygons); dm.vertex_group='keep'; dm.invert_vertex_group=True; dm.vertex_group_factor=float(A[3]) if len(A)>3 else 1.0; dm.use_collapse_triangulate=True
    dg=bpy.context.evaluated_depsgraph_get(); ev=b.evaluated_get(dg); me=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=dg)
    P,N=read(me); n=len(P); me.calc_loop_triangles(); T=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('vertices',T); T=T.reshape(-1,3)
    # normals from the full model, so the small one still shades like it
    from mathutils.kdtree import KDTree
    kd=KDTree(len(P0)); [kd.insert(p,i) for i,p in enumerate(P0)]; kd.balance()
    Nn=np.zeros_like(P)
    for i,p in enumerate(P):
        for co,j,d in kd.find_n(p,3):
            if N0[j]@N[i]>.2: Nn[i]+=N0[j]/(d+1e-4)
    bad=np.linalg.norm(Nn,axis=1)<1e-6; Nn[bad]=N[bad]; Nn/=np.linalg.norm(Nn,axis=1,keepdims=True)
    gi={g.index:g.name for g in b.vertex_groups}; idx=np.zeros((n,4),np.uint8); wt=np.zeros((n,4)); W={}
    for v in me.vertices:
        g=sorted(((x.weight,gi[x.group]) for x in v.groups if gi[x.group] in bones and x.weight>0),reverse=True)[:4]; t=sum(q for q,_ in g) or 1
        for k,(q,nm) in enumerate(g): idx[v.index,k]=bones.index(nm); wt[v.index,k]=q/t; W.setdefault(short(nm),np.zeros(n))[v.index]=q/t
        if not g: wt[v.index,0]=1
    B={short(x.name):(np.array(x.head_local),np.array(x.tail_local)) for x in arm.data.bones}
    M,F=paint(P,Nn,W,B); print('P verts',n,'tris',len(T),'fib',np.abs(F).max())
    bind=np.stack([np.array(x.matrix_local.inverted()).astype(np.float32) for x in arm.data.bones])   # row-major 4x4
    q=np.round(wt*255).astype(int); q[:,0]+=255-q.sum(1)
    head=json.dumps({'verts':n,'tris':len(T),'bones':[short(k) for k in bones],'muscles':NAMES,'fiber':32}).encode()
    raw=len(head).to_bytes(4,'little')+head+bind.astype('<f4').tobytes()+np.round(P/2*32767).astype('<i2').tobytes()+np.round(Nn*127).astype('i1').tobytes()+idx.tobytes()+q.astype(np.uint8).tobytes()+np.round(np.clip(F/32,-1,1)*32767).astype('<i2').tobytes()+np.round(M*255).astype(np.uint8).tobytes()+T.astype('<u2' if n<65536 else '<u4').tobytes()
    c=zlib.compressobj(9,zlib.DEFLATED,-15); d=c.compress(raw)+c.flush(); open(OUT,'wb').write(d); print('P raw',len(raw),'packed',len(d)); np.savez(OUT+'.npz',P=P,N=Nn,T=T,M=M,F=F,idx=idx,wt=wt,bind=bind)
else:
    # one motion: every bone's place in the world for each of the 72 frames, plus where the bar or dumbbells are
    from mathutils import Vector
    fr=[];eq=[]; objs=[o for o in s.objects if o.name in('Shaft','Left Handle','Right Handle')]; prev=None
    objs.sort(key=lambda o:o.name)
    for f in range(1,73):
        s.frame_set(f); row=[]
        for k,nm in enumerate(bones):
            l,r,sc=(arm.matrix_world@arm.pose.bones[nm].matrix).decompose()
            if prev and r.dot(prev[k])<0: r=-r
            row.append((r.x,r.y,r.z,r.w,l.x/2.4,l.y/2.4,l.z/2.4)); 
        prev=[__import__('mathutils').Quaternion((q[3],q[0],q[1],q[2])) for q in row]
        fr.append(row); e=[]
        for o in objs:
            c=sum((o.matrix_world@Vector(p) for p in o.bound_box),Vector())/8; e+=list(c)
            dims=[ (o.matrix_world@Vector(o.bound_box[i])-o.matrix_world@Vector(o.bound_box[0])) for i in(1,3,4)]; ax=max(dims,key=lambda v:v.length).normalized(); e+=list(ax)
        eq.append(e)
    X=np.array(fr,np.float32); E=np.array(eq,np.float32); print('P',OUT,X.shape,E.shape,'max',np.abs(X).max()); assert np.abs(X).max()<=1.0001
    X=np.clip(X,-1,1); head=json.dumps({'frames':72,'fps':24,'gear':[o.name for o in objs],'scale':round(sc.x,4),'reach':2.4}).encode()
    I=np.round(X*32767).astype('<i2'); D=np.concatenate([I[:1],np.diff(I.astype(np.int32),axis=0).astype('<i2')]) # small steps pack far better
    raw=len(head).to_bytes(4,'little')+head+np.ascontiguousarray(D.transpose(1,2,0)).tobytes()+E.astype('<f4').tobytes(); c=zlib.compressobj(9,zlib.DEFLATED,-15); d=c.compress(raw)+c.flush(); open(OUT,'wb').write(d); print('P packed',len(d)); np.savez(OUT+'.npz',X=X,E=E)
