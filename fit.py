"""Weighted Keplerian fits. Run with Python 3.11+ and NumPy."""
from pathlib import Path
import hashlib, json, sys
import numpy as np

ROOT = Path(__file__).resolve().parent
HASHES = ['c4ae0e567ea54b1ab8d3bbff72f157ef0911a0c4fee3c545ad8283ddc85b65c4',
          '87d5f382b138ddf39201855e34d0b3ac836f2f1cc8fed2bd1844c45395692ce7']

def fit(data, eccentric):
    date, y, sigma = data.T
    t = date - date.min()
    y, sigma = y*1000, sigma*1000
    lo, hi = (500,1000) if eccentric else (20,30)

    def evaluate(x, final=False):
        p, e, phase = x
        if not (lo <= p <= hi and 0 <= e <= .9):
            return np.inf
        m = 2*np.pi*(t/p-phase)
        E = m.copy()
        for _ in range(30):
            delta = (E-e*np.sin(E)-m)/(1-e*np.cos(E))
            E -= np.clip(delta,-1,1)
            if np.max(np.abs(delta)) < 1e-12:
                break
        if np.max(abs(E-e*np.sin(E)-m)) > 1e-10:
            raise ArithmeticError('Kepler')
        nu = np.arctan2(np.sqrt(1-e*e)*np.sin(E), np.cos(E)-e)
        design = np.column_stack([np.ones(len(t)),np.cos(nu)+e,np.sin(nu)])
        b = np.linalg.lstsq(design/sigma[:,None], y/sigma,rcond=None)[0]
        r = y-design@b
        chi = ((r/sigma)**2).sum()
        if not final:
            return chi
        return dict(P=p,e=e,q=phase%1,K=np.hypot(*b[1:]),w=np.arctan2(-b[2],b[1]),
                    gamma=b[0],epoch=date.min(),span=t.max(),n=len(y),
                    rms=np.sqrt(np.mean(r*r)),chi2red=chi/(len(y)-(6 if eccentric else 4)))

    # Screen orbital periods and phase, then refine independent starting points.
    grid = ([(p,e,q) for p in np.linspace(lo,hi,51) for e in (.2,.5,.8)
             for q in np.arange(16)/16] if eccentric else
            [(p,0.,0.) for p in np.linspace(lo,hi,501)])
    starts = sorted((evaluate(v),v) for v in grid)[:10]
    best = starts[0]
    for value, start in starts:
        x = np.array(start)
        step = np.array([5.,.04,.015] if eccentric else [.01,0.,0.])
        for _ in range(500):
            prev = value
            for j in range(3 if eccentric else 1):
                for sign in [-1,1]:
                    candidate = x.copy()
                    candidate[j] += sign*step[j]
                    score = evaluate(candidate)
                    if score < value:
                        x, value = candidate, score
            if value == prev:
                step /= 2
                if step[0] < 1e-7:
                    break
        if value < best[0]:
            best = value,x
    return evaluate(best[1],True)

if __name__ == '__main__':
    samples, models = [], []
    for i,digest in enumerate(HASHES,1):
        file = Path(sys.argv[1])/f'star{i}_radialvelocities.dat'
        if hashlib.sha256(file.read_bytes()).hexdigest()!=digest:
            raise ValueError(f'Unexpected SHA-256: {file.name}')
        data=np.loadtxt(file)
        if not np.all(np.isfinite(data)) or np.any(data[:,2]<=0):
            raise ValueError(file.name)
        model=fit(data,i==2)
        print(model)
        models.append(model)
        samples.append(data.tolist())
    for name, obj in [('models',models),('observations',samples)]:
        (ROOT/f'{name}.js').write_text('window.'+name+' = '+json.dumps(obj,indent=2,default=float)+';\n', encoding='utf8')

    html = (ROOT/'a03.html').read_text(encoding='utf8')
    (ROOT/'local.html').write_text(html.replace('<!-- local -->','<script src="observations.js"></script>'), encoding='utf8')
