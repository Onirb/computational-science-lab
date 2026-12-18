"""Galaxy Zoo 2 pilot. Run with the challenge directory and a fresh output directory."""
import sys, csv, hashlib, io, json, zipfile, time, platform, copy
from pathlib import Path
import numpy as np
import torch
from torch import nn
import PIL
from PIL import Image

root,out=map(Path,sys.argv[1:3])
out.mkdir(parents=True,exist_ok=False)
torch.set_num_threads(4)
torch.use_deterministic_algorithms(True)
seed=2916
rng=np.random.default_rng(seed)
target=root/'training_solutions_rev1/training_solutions_rev1.csv'
archive=root/'images_training_rev1.zip'
classes=['Lisa redonda','Lisa intermediária','Disco de perfil','Braços espirais']
pools=[[] for _ in classes]
history=[set() for _ in range(3)]
with target.open() as f:
    for row in csv.DictReader(f):
        uid=row['GalaxyID']
        def votes(k):return float(row['Class'+k])
        scores=[votes('7.1'),votes('7.2'),votes('2.1'),votes('4.1')]
        for j in range(4):
            if votes('1.1' if j<2 else '1.2')>.8:
                if j<3 and scores[j]>.4:history[j].add(uid)
                if scores[j]>.6:pools[j].append(uid)
print('eligible',list(map(len,pools)), 'original',list(map(len,history)),len(history[0]&history[1]),flush=True)
ids=[]; images=[]; labels=[]; seen=set()
with zipfile.ZipFile(archive) as z:
    for j,pool in enumerate(pools):
        for uid in rng.permutation(pool):
            raw=z.read('images_training_rev1/'+uid+'.jpg')
            # Fixed central field for the entire pilot, preserving RGB.
            with Image.open(io.BytesIO(raw)) as im:
                x=np.asarray(im.convert('RGB').crop((84,84,340,340)).resize((32,32),Image.Resampling.LANCZOS))
            h=hashlib.sha256(x.tobytes()).hexdigest()
            if h in seen or uid in ids:continue
            ids.append(str(uid));labels.append(j);images.append(x);seen.add(h)
            if len(ids)==1000*(j+1):break
assert len(seen)==len(set(ids))==4000 and np.bincount(labels).tolist()==[1000]*4
X=torch.tensor(np.stack(images)).permute(0,3,1,2).float()/255
Y=torch.tensor(labels)
ix=torch.arange(len(ids)).reshape(4,-1)
tr,va,te=[a.flatten() for a in (ix[:,:700],ix[:,700:850],ix[:,850:])]
with (out/'split.csv').open('w') as f:
    print('id,class,split',file=f)
    for split,indices in [('train',tr),('validation',va),('test',te)]:
        for i in indices.tolist():print(ids[i],labels[i],split,sep=',',file=f)
def metrics(logits,ref):
    cm=torch.bincount(ref*4+logits.argmax(1),minlength=16).reshape(4,4)
    f=2*cm.diag()/(cm.sum(0)+cm.sum(1)).clamp(min=1)
    return dict(f1=f.tolist(),macro=f.mean().item(),accuracy=(cm.diag().sum()/len(ref)).item(),matrix=cm.tolist())
def train(cfg):
    lr,drop,k,aug=cfg
    torch.manual_seed(seed)
    gen=torch.Generator().manual_seed(seed)
    net=nn.Sequential(nn.Conv2d(3,32,k),nn.ReLU(),nn.MaxPool2d(2),
        nn.Conv2d(32,64,k),nn.ReLU(),nn.MaxPool2d(2),nn.Flatten(),nn.Dropout(drop),
        nn.Linear(64*(5 if k==5 else 6)**2,128),nn.ReLU(),nn.Linear(128,4))
    opt=torch.optim.Adam(net.parameters(),lr=lr,weight_decay=1e-4)
    scores=[];best=-1
    for epoch in range(10):
        net.train()
        for batch in tr[torch.randperm(len(tr),generator=gen)].split(64):
            xx=X[batch]
            if aug:
                xx=torch.rot90(xx,int(torch.randint(4,()).item()),[2,3])
                if torch.rand(())<.5:xx=xx.flip(3)
            loss=nn.functional.cross_entropy(net(xx),Y[batch])
            opt.zero_grad();loss.backward();opt.step()
        net.eval()
        with torch.no_grad():score=metrics(net(X[va]),Y[va])['macro']
        scores.append(score)
        if score>best:best=score;state=copy.deepcopy(net.state_dict())
    net.load_state_dict(state)
    log=dict(cfg=cfg,validation=scores,best_epoch=scores.index(best)+1,best=best)
    print(log,flush=True)
    return net,log
configs=[(.001,.2,5,False),(.001,.2,5,True),(.002,.35,3,True),(.001,.35,3,False)]
runs=[train(c) for c in configs]
winner=max(range(len(runs)),key=lambda i:runs[i][1]['best'])
report=dict(classes=classes,seed=seed,eligible=list(map(len,pools)),winner=winner,
            historical=list(map(len,history)),overlap=len(history[0]&history[1]),
            timestamp=time.strftime('%Y-%m-%dT%H:%M:%S%z'),python=platform.python_version(),
            torch=torch.__version__,numpy=np.__version__,pillow=PIL.__version__,
            trials=[l for n,l in runs])
for i in sorted({0,winner}):
    net,log=runs[i]
    with torch.no_grad():log['test']=metrics(net(X[te]),Y[te])
    print('test',i,log['test'],flush=True)
    torch.save(net.state_dict(),out/f'net{i}.pt')
net=runs[winner][0]
torch.manual_seed(seed)
def smooth(x,y):
    grad=0
    for _ in range(12):
        noisy=(x+torch.randn_like(x)*.04).clamp(0,1).requires_grad_()
        s=net(noisy).gather(1,y[:,None]).sum()
        grad=grad+torch.autograd.grad(s,noisy)[0]
    return (grad/12).abs().mean(1)
maps=[];stats=[]
axis=torch.arange(32)-15.5
radius=(axis[:,None]**2+axis**2).sqrt()
for j in range(4):
    idx=te[Y[te]==j];x=X[idx];y=Y[idx]
    with torch.no_grad():pred=net(x).softmax(1)
    g=smooth(x,y)
    mass=g/g.sum((1,2),keepdim=True).clamp(min=1e-12)
    sal=nn.functional.avg_pool2d(g[:,None],4,4).flatten(1)
    top=sal.argmax(1);random=torch.randint(64,(len(y),))
    def occlude(block):
        v=x.clone()
        for a,b in enumerate(block.tolist()):
            r,c=divmod(b,8)
            v[a,:,4*r:4*r+4,4*c:4*c+4]=x[a].mean((1,2))[:,None,None]
        with torch.no_grad():return pred[:,j]-net(v).softmax(1)[:,j]
    high=occlude(top);control=occlude(random)
    stats.append(dict(center=mass[:,radius<6].sum(1).mean().item(),peak=high.mean().item(),
                      random=control.mean().item(),positive=((high-control)>0).float().mean().item()))
    for a in range(12):
        maps.append(dict(id=ids[int(idx[a])],label=j,pred=pred[a].tolist(),
            rgb=images[int(idx[a])].flatten().tolist(),map=(255*g[a]/g[a].max().clamp(min=1e-12)).round().int().flatten().tolist(),
            drop=high[a].item(),control=control[a].item(),block=int(top[a])))
report['saliency']=stats
for f in [archive,target,Path(__file__),out/'split.csv']:
    with f.open('rb') as stream:report[f.name]=hashlib.file_digest(stream,'sha256').hexdigest()
(out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False,allow_nan=False),encoding='utf8')
(out/'examples.js').write_text('window.examples='+json.dumps(maps,allow_nan=False)+';',encoding='utf8')
print(stats)
