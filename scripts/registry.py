"""Build typed, source-addressed fixtures using the independent XLSX reader."""
import json,sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'tests'))
from phase1 import read_xlsx
book=read_xlsx(root/'fixtures'/'integrated.xlsx')
r,q,c,l=[book[k] for k in ('Indicator_Register','Quarterly_Return','Contract_Map','Ratings_Log')]
measures=[]
for n in range(5,13):
 d={k:r[f'{a}{n}'] for a,k in zip('ABCEFGKLQR T'.replace(' ',''),'id name level unit aggregation direction annual alv frequency dept source'.split())}
 d.update(targets=[r[f'{a}{n}'] for a in 'MNOP'],actuals=[q[f'{a}{n}'] for a in 'FGHI'],row=n,version=1,evidence=q[f'U{n}'],claim=q[f'R{n}'])
 measures.append(d)
lines=[]
for n in range(5,18):
 d={k:c[f'{a}{n}'] for a,k in zip('ABCDFHI','contract ref section group weight signed id'.split())}
 d.update(key=f"{d['contract']}|{d['ref']}",row=n,ratings={})
 for i in range(5,45):
  if l[f'A{i}'].startswith(d['key']+'|'):
   d['ratings'][l[f'C{i}']]={k:int(l[f'{a}{i}']) for a,k in zip('JKL',['self','consultant','agreed']) if l[f'{a}{i}'] is not None}
 lines.append(d)
(root/'packages/shared/registry.json').write_text(json.dumps(dict(measures=measures,lines=lines),indent=2,default=str)+'\n')
