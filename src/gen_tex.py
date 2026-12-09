import json,base64,io
from PIL import Image
def parse(path):
    vs=[];vt=[];faces=[]
    for l in open(path,errors='ignore'):
        t=l.split()
        if not t: continue
        if t[0]=='v': vs.append(list(map(float,t[1:4])))
        elif t[0]=='vt': vt.append(list(map(float,t[1:3])))
        elif t[0]=='f': faces.append([tuple(int(x or 0) for x in (a.split('/')+['0','0'])[:2]) for a in t[1:]])
    key={};pos=[];uv=[];idx=[]
    for f in faces:
        ids=[]
        for (a,b) in f:
            k=(a,b)
            if k not in key:
                key[k]=len(pos)//3; pos+=vs[a-1]; uv+=(vt[b-1] if b else [0,0])
            ids.append(key[k])
        for i in range(1,len(ids)-1): idx+=[ids[0],ids[i],ids[i+1]]
    xs=pos[0::3];ys=pos[1::3];zs=pos[2::3]
    cx=(max(xs)+min(xs))/2;cy=(max(ys)+min(ys))/2;cz=(max(zs)+min(zs))/2;w=max(xs)-min(xs)
    for i in range(0,len(pos),3): pos[i]=round((pos[i]-cx)/w,4);pos[i+1]=round((pos[i+1]-cy)/w,4);pos[i+2]=round((pos[i+2]-cz)/w,4)
    return {'pos':pos,'uv':[round(u,4) for u in uv],'idx':idx}
meshes={'part':parse('assets/624f6cf6089cb0e4'),'design':parse('assets/d8467b38b367cc45'),'book':parse('assets/1b4a8520b9b4bd03'),'speech':parse('assets/46133928f4c51e6d'),'worker':parse('assets/0998391ed8d4c388')}
def jpg(path,size,q=82):
    im=Image.open(path).convert('RGB').resize((size,size),Image.LANCZOS); b=io.BytesIO(); im.save(b,'JPEG',quality=q); return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
tx=json.load(open('/home/claude/work/meshtex.json'))['assets/d8467b38b367cc45']
ptx={0:'4d440a2be586902d',1:'58572bb4b9e7bb25',2:'9ac4b3454144b43b',3:'605b2f754f7e2c58',4:'6c640a45d82c62b2',5:'f35458692cc23cbc'}
parts=[jpg('assets/'+ptx[i],128) for i in range(6)]
order=[-1,2,1,5,0,4,3]; groups={1:0,0:7,3:14,4:21,2:28}
des=[[None]*7 for _ in range(5)]
for m,g in groups.items():
    for k,p in enumerate(order): des[m][p+1]=jpg(tx[g+k],256)
col=['blue','orange','purple','yellow']
workers={'orange':'810f9b1219965e17','purple':'4630f38fa029422e','blue':'69e2fc0746a31812','yellow':'38296378bd94c635'}
disc={'orange':'66e0cfbddae59de0','blue':'23be08bf6faf7664','purple':'5bea51278f9ffd21','yellow':'a526cc21d068c1b6'}
T={'parts':parts,'designs':des,'back':jpg(tx[35],128),
 'workers':{k:jpg('assets/'+v,96) for k,v in workers.items()},
 'discs':{k:jpg('assets/'+v,64) for k,v in disc.items()},
 'book':jpg('assets/eb33b774192374e0',64),'speech':jpg('assets/cd17225acd3262fd',64),'voucher':jpg('assets/2b1731f947846ac8',96)}
out='window.KEV_MESH='+json.dumps(meshes,separators=(',',':'))+';window.KEV_TEX='+json.dumps(T,separators=(',',':'))+';'
open('web/tex.js','w').write(out);print(len(out)/1e6,'MB')
