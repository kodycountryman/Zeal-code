# Muscle regions on the lifter, painted in the standing rest pose (metres, z up, facing -y).
import numpy as np
NAMES=['chest','frontDelts','sideDelts','rearDelts','biceps','triceps','forearms','abs','obliques','lowerBack','lats','upperBack','glutes','quads','hamstrings','calves','adductors']
def ss(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def band(x,a,b,e): return ss(x,a-e/2,a+e/2)*(1-ss(x,b-e/2,b+e/2))
def paint(P,Nn,W,B):
    n=len(P); x,y,z=P.T; ax=np.abs(x); fr=-Nn[:,1]; bk=Nn[:,1]; out={}
    g=lambda *k: sum((W.get(i,np.zeros(n)) for i in k),np.zeros(n))
    tor=np.clip(g('Hips','Spine','Spine1','Spine2','LeftShoulder','RightShoulder','Neck','LeftArm','RightArm'),0,1)
    fib=np.zeros((n,3))
    def seg(name):
        h,t=B[name]; d=t-h; L=np.linalg.norm(d); d=d/L; q=P-h; u=q@d/L; r=q-np.outer(q@d,d); r/=np.linalg.norm(r,axis=1,keepdims=True)+1e-9
        f=np.array([0,-1,0.]); f=f-d*(f@d); f/=np.linalg.norm(f); s=np.cross(d,f); lat=1 if h[0]>0 else -1
        if (s[0]>0)!=(lat>0): s=-s
        return u,r@f,r@s,np.arctan2(r@s,r@f)
    # torso
    low=1.245+.05*ss(ax,.09,.17)-.012*band(ax,.03,.09,.04); out['chest']=tor*ss(fr,.02,.4)*ss(z,low-.012,low+.016)*(1-ss(z,1.425+.02*(1-ss(ax,.02,.12)),1.46))*ss(ax,.004,.016)*(1-ss(ax,.15,.185))
    grid=1-.85*np.exp(-((np.mod(z-1.0,.068)-.034)/.008)**2*1.0)
    out['abs']=tor*ss(fr,.25,.6)*ss(z,.985,1.02)*(1-ss(z,1.225,1.25))*(1-ss(ax,.062,.08))*ss(ax,.003,.012)*(.35+.65*grid)
    out['obliques']=tor*(1-ss(bk,.25,.6))*ss(z,1.0,1.03)*(1-ss(z,1.2,1.25))*ss(ax,.075,.095)
    out['lowerBack']=tor*ss(bk,.2,.55)*ss(z,1.0,1.03)*(1-ss(z,1.17,1.23))*(1-ss(ax,.065,.09))*ss(ax,.004,.018)
    inner=.02+.11*(1-ss(z,1.1,1.2))+.055*ss(z,1.24,1.36)
    out['lats']=tor*ss(bk,-.15,.25)*ss(z,1.09,1.14)*(1-ss(z,1.34,1.4))*ss(ax,inner,inner+.025)*(1-ss(ax,.2,.23))
    half=.155*ss(z,1.2,1.42)*(1-.55*ss(z,1.47,1.57))
    out['upperBack']=np.clip(tor*(ss(bk,-.1,.3)*ss(z,1.2,1.25)*(1-ss(ax,half,half+.025))+ss(Nn[:,2],.2,.6)*band(z,1.44,1.56,.03)*ss(ax,.045,.065)*(1-ss(ax,.12,.15))),0,1)*ss(ax,.003,.01)*(1-ss(z,1.55,1.585))
    fib[:]=np.c_[x*22,z*9,y*9]
    r=out['lats']>.05; fib[r]=np.c_[(ax*8+z*14),(ax*3-z*2),y*2][r]
    r=out['chest']>.05; fib[r]=np.c_[(z*24-ax*8),ax*4,y*4][r]
    for k in('frontDelts','sideDelts','rearDelts','biceps','triceps','forearms','quads','hamstrings','calves','adductors','glutes'): out[k]=np.zeros(n)
    for S in('Left','Right'):
        u,f,o,an=seg(S+'Arm'); w=g(S+'Arm',S+'Shoulder')*(ax>.14); d=w*band(u,-.16,.5,.18)
        out['frontDelts']+=d*ss(f,.1,.6); out['sideDelts']+=d*ss(o,.05,.55)*(1-ss(np.abs(f),.55,.95)); out['rearDelts']+=d*ss(-f,.1,.6)
        w=g(S+'Arm'); out['biceps']+=w*band(u,.4,.98,.16)*ss(f,-.05,.5); out['triceps']+=w*band(u,.28,.97,.2)*ss(-f,-.1,.45)
        r=(w>.4)&(u>-.2); fib[r]=np.c_[np.cos(an)*6,np.sin(an)*6,u*1.8][r]
        u,f,o,an=seg(S+'ForeArm'); w=g(S+'ForeArm'); out['forearms']+=w*band(u,.02,.78,.25); r=w>.5; fib[r]=np.c_[np.cos(an)*5,np.sin(an)*5,u*1.8][r]
        u,f,o,an=seg(S+'UpLeg'); w=g(S+'UpLeg')
        out['quads']+=w*band(u,.1,.94,.2)*ss(f+.45*np.maximum(o,0),-.1,.5); out['hamstrings']+=w*band(u,.2,.97,.2)*ss(-f,-.05,.5); out['adductors']+=w*band(u,.04,.55,.2)*ss(-o,.35,.8)*(1-ss(np.abs(f),.6,.95))
        r=w>.4; fib[r]=np.c_[np.cos(an)*7,np.sin(an)*7,u*1.6][r]
        u,f,o,an=seg(S+'Leg'); w=g(S+'Leg'); out['calves']+=w*band(u,.04,.72,.2)*ss(-f,-.3,.35); r=w>.5; fib[r]=np.c_[np.cos(an)*7,np.sin(an)*7,u*1.6][r]
    gl=g('Hips','LeftUpLeg','RightUpLeg','Spine'); out['glutes']=np.clip(gl,0,1)*ss(bk,.0,.45)*ss(z,.83,.88)*(1-ss(z,1.01,1.05))*ss(ax,.003,.02)*(1-ss(ax,.16,.19))
    out['hamstrings']*=1-ss(z,.82,.87)
    return np.clip(np.stack([out[k] for k in NAMES],1),0,1),fib
