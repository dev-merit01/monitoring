"""Generate the two fictional Excel references. Requires XlsxWriter 3.2.9.
No input files, clock or network. Never copy live workbooks here.
"""
from datetime import datetime
from decimal import Decimal as D
from pathlib import Path
import xlsxwriter as xl
from xlsxwriter.utility import xl_col_to_name as col

OUT=Path(__file__).resolve().parents[1]/'fixtures'
OUT.mkdir(exist_ok=True)
Q=['Q1','Q2','Q3','Q4']
P=Q+['H1','FY']
SECTIONS=['A1','A2','B','C','D']
NAMES=['Outcomes','Key outputs','Service delivery','Resources','Cross-cutting']
CEO=[(0,'A2',12),(1,'A1',30),(2,'C',15),(3,'B',20),(4,'C',10),(5,'A2',8),(6,'D',5)]
BC=[(1,'A1',30),(0,'A2',12),(5,'A2',8),(7,'B',20),(7,'C',23),(6,'D',10)]
# Indicator, measure, unit, aggregation, direction, benchmark, annual allowance,
# milestones, reported quarters, accountable department, provenance.
ROWS=[
('OP1.6','Training programmes','Number','Sum','Higher',40,4,[10]*4,[8,12,None,None],'HR','Attendance register'),
('OC2.2','Audience reach','%','Latest','Higher',.8,.04,[.8]*4,[None]*4,'Research','Survey pending'),
('OP1.1','Licensing income','USD','Sum','Higher',40000,None,[10000]*4,[9000,11000,None,None],'Finance','Ledger'),
('OC2.3','Digital impressions','Number','Sum','Higher',400,40,[100]*4,[100,90,None,None],'Digital','Channel export'),
('IR-C31','Debt ratio','%','Latest','Lower',.5,.02,[.5]*4,[.48,.4,None,None],'Finance','Ratio statement'),
('OP2.3','Flagship programmes','Number','Sum','Higher',20,2,[5]*4,[None]*4,'Studio','Transmission log pending'),
('IR-D01','Community events','Number','Sum','Higher',8,0,[10,2,2,2],[None]*4,'Outreach','Event list pending'),
('GOV-03','Oversight reviews','Number','Sum','Higher',4,0,[1]*4,[None]*4,'Secretariat','Minutes pending')]
def make(name,sheets):
 global book,ws,H,T,S,F,N
 book=xl.Workbook(OUT/(name+'.xlsx'),{'strings_to_urls':False,'strings_to_formulas':False})
 book.set_properties({'title':'Demo Broadcasting Corporation • Fictional reference','author':'Fixture generator','created':datetime(2026,7,1)})
 H=book.add_format({'bold':1,'font_color':'#FFFFFF','bg_color':'#17465B','text_wrap':True,'valign':'vcenter'})
 T=book.add_format({'bold':1,'font_size':15,'font_color':'#163446','bg_color':'#DDEFF1','valign':'vcenter'})
 S=book.add_format({'font_color':'#163446','valign':'vcenter','text_wrap':1})
 F=book.add_format({'font_color':'#12566C','num_format':'#,##0.######','bg_color':'#F1F7F8'})
 N=book.add_format({'num_format':'0.00%','font_color':'#12566C'})
 ws={}
 for title in sheets:
  w=book.add_worksheet(title);ws[title]=w
  w.set_column(0,49,20);w.set_column(0,1,27);w.set_column(4,4,28)
  w.set_default_row(34);w.set_row(0,30)
  w.merge_range('A1:G1','DEMO   /   '+title.replace('_',' ')+'   /   Demo Broadcasting Corporation',T)
  w.merge_range('A2:G2','FICTIONAL  •  2026 Q2 review  •  Proposed rules only  •  This file cannot authorise a decision',S)
  w.freeze_panes({'Summary Dashboard':4,'CEO_Scorecard':6,'BC_Scorecard':6,'SP_Matrix':6}.get(title,7 if title.startswith('CEO Q') else 4),1)
  w.hide_gridlines(2);w.set_landscape();w.fit_to_pages(1,0)
def row(w,n,values):
 if isinstance(values,str):
  values=values.split('|');style=H;w.set_row(n-1,48)
 else: style=S
 for j,v in enumerate(values):
  if v is not None and v!='':w.write(n-1,j,v,style)
def fx(w,cell,formula,v,pct=False):
 w.write_formula(cell,'='+formula,N if pct else F,'' if v is None else float(v) if type(v) is D else v)
def score(sumwr,rated):
 return D(sumwr)/rated if rated else None
def qname(n):return 'CEO Q'+str(n)+' 2026'
make('ceo',['Summary Dashboard']+[qname(j) for j in range(1,5)]+['Instructions'])
w=ws['Instructions']
for n,(field,guide) in enumerate([('Indicator','Match by CEO contract reference and quarter.'),('Rating','Integer 1–6. Weight × Agreed rating ÷ 100. A missing agreement leaves the contribution blank.'),('Source claims','Retain every reported highlight separately. Q2 contains an intentional disagreement.')],3):
 row(w,n,[None,field,guide]);w.set_column(2,2,75)
w=ws['Summary Dashboard']
row(w,4,'|Section|Weight|Q1 Score|Q1 Wtd|Q2 Score|Q2 Wtd|Q3 Score|Q3 Wtd|Q4 Score|Q4 Wtd')
for n,(section,name,weight) in enumerate(zip(SECTIONS,NAMES,[30,20,20,25,5]),5):row(w,n,[section,name,weight])
row(w,10,['Overall as reported',None,100,2.52,None,3.20])
w.merge_range('A34:F34','Q2 highlights report 3.30 / 6. Check the Q2 line calculations.',S)
for q in range(4):
 w=ws[qname(q+1)]
 row(w,7,f'#|KPI / Indicator|Unit|Wt (%)|Annual Target|Q{q+1} Target|Primary Dept|Additional Depts|Q Actual|Self-Rating (1–6)|Consultant Rating (1–6)|Agreed Rating (1–6)|Weighted Score|Status|Evidence / Comments')
 total=0
 for i,(k,sec,wt) in enumerate(CEO):
  n=i+9;id,name,unit,ag,d,annual,alv,milestones,actuals,dept,src=ROWS[k]
  agreed=[[2,1,3,4,4,2,2],[None,1,5,3,5,3,1],[None]*7,[None]*7][q][i]
  selfrating=5 if q==1 and i in (0,3) else agreed
  row(w,n,[i+1,name,unit,wt,annual,milestones[q],dept,'Planning',actuals[q],selfrating,agreed,agreed,None,None,src])
  if agreed:total+=wt*agreed
  fx(w,'M'+str(n),f'IF(ISNUMBER(L{n}),D{n}*L{n}/100,"")',D(wt*agreed)/100 if agreed else None)
  fx(w,'N'+str(n),f'IF(ISNUMBER(L{n}),"Rated","Pending")','Rated' if agreed else 'Pending')
 row(w,65,['Overall contribution'])
 fx(w,'D65','IF(COUNT(M9:M15),SUM(M9:M15),"")',D(total)/100 if total else None)
 row(w,68,['Quarter highlights','Review of training evidence required' if q==1 else 'Review training volume' if not q else 'Pending period'])
book.close()

make('integrated','Guide Dashboard Dept_Gap_Matrix Measurement_Gaps SP_Matrix CEO_Scorecard BC_Scorecard Quarterly_Return Ratings_Log Narrative_Log Indicator_Register Contract_Map Error_Log Source_Log Settings Calc Q3_Training_Detail September_Ministry'.split())
w=ws['Guide'];w.set_column(1,1,80)
for n,entry in enumerate([['Purpose','Record one result and reuse it across eligible frameworks.'],['Review','Verification requires a separate, dated decision.'],['Working basis','Agreed, Consultant, Self, then System. Historical replay at Q2.']],4):row(w,n,entry)
w=ws['Settings']
row(w,3,'Setting|Value|Note')
for n,entry in enumerate([['Reporting quarter',2,'Historical YTD through Q2'],['Rating 5',1.1,'Proposed'],['Rating 6',1.3,'Proposed'],['Default ALV',.1,'Of absolute annual target']],4):row(w,n,entry)
row(w,11,'Units|Aggregation|Direction|Verified|CEO periods|BC periods|Narrative type|Status|Assessment')
row(w,12,['Number','Sum','Higher','Pending','Q2','H1','Challenge','Open','Verified'])
reg=ws['Indicator_Register'];qr=ws['Quarterly_Return'];c=ws['Calc']
row(reg,4,'Indicator ID|Indicator|Level|Programme / outcome|Unit|Aggregation|Direction|Baseline|Baseline year|2030 / 5-year target|2026 annual target|Allowable variance (ALV)|Q1 target|Q2 target|Q3 target|Q4 target|Measurement frequency|Responsible department|Supporting departments|Means of verification|CEO contract rows|BC contract rows|Used in|No. of frameworks|Phasing check|Target source / data notes')
row(qr,4,'Indicator ID|Indicator|Responsible department|Unit|Aggregation|Q1 actual|Q2 actual|Q3 actual|Q4 actual|Full-year forecast|YTD status (auto)|Evidence reference (latest quarter)|Verified by M&E|Variance explanation|Corrective action / Q4 recovery plan|Data notes (migration: values as originally reported)|Q1 performance comment|Q2 performance comment|Q3 performance comment|Q4 performance comment|M&E evidence assessment|M&E assessment note')
row(c,4,'Indicator ID|Indicator|Level|Unit|Aggregation|Direction|Annual target|Effective ALV|'+'|'.join(P*4)+'|YTD target|YTD actual|YTD ALV|YTD rating|% of YTD target|% of annual target|YTD status|Off-track seq|Group|Shared seq|Revenue flag|H1 complete|FY complete|YTD complete')
def num(x):return D(str(x)) if x is not None else None
def rating(t,a,d,l):
 if a is None:return None
 if d=='Lower':
  return 6 if a<=t*D('.7') else 5 if a<=t*D('.9') else 4 if a<=t else 3 if a-t<=l else 2
 return 1 if a<=0 else 6 if a>=t*D('1.3') else 5 if a>=t*D('1.1') else 4 if a>=t else 3 if t-a<=l else 2
oracle={};status=[]
for k,(id,name,unit,ag,d,annual,alv,targets,actuals,dept,src) in enumerate(ROWS):
 n=k+5
 level='SP Output' if id.startswith('OP') else 'SP Outcome' if id.startswith('OC') else 'Board Governance' if k==7 else 'IRBM'
 ca,cb=[sum(1 for x in contract if x[0]==k) for contract in (CEO,BC)]
 links=([ 'SP' ] if level.startswith('SP') else [])+(['CEO'] if ca else [])+(['BC'] if cb else [])
 row(reg,n,[id,name,level,'Service strategy',unit,ag,d,annual,2025,annual,annual,alv,*targets,'Annual survey' if k==1 else 'Quarterly',dept,'Planning',src,ca,cb,', '.join(links),len(links),None,'Proposed'])
 fx(reg,'Y'+str(n),f'IF(IF(F{n}="Sum",SUM(M{n}:P{n}),P{n})=K{n},"OK","Check")','Check' if k==6 else 'OK')
 row(qr,n,[id,name,dept,unit,ag,*actuals,annual,None,src,'Pending','Disputed count' if k==0 else None,'Reconcile attendance' if k==0 else None,'Fictional source','Prior quarter','12 sessions reported' if k==0 else src,None,None,'Verified' if k==2 else 'Partly supported' if k==0 else 'Not reported' if actuals[1] is None else 'Unverified','Await sign-off'])
 l=num(alv) if alv is not None else num(annual)/10
 row(c,n,[id,name,level,unit,ag,d,annual])
 fx(c,f'H{n}',f'IF(ISNUMBER(Indicator_Register!L{n}),Indicator_Register!L{n},ABS(G{n})*Settings!B7)',l)
 for j,p in enumerate(P):
  t,a,u,r=[col(i+j)+str(n) for i in (8,14,20,26)]
  if j<4:
   tv,av=num(targets[j]),num(actuals[j])
   fx(c,t,'Indicator_Register!'+col(12+j)+str(n),tv)
   addr='Quarterly_Return!'+col(5+j)+str(n)
   fx(c,a,f'IF(ISNUMBER({addr}),{addr},"")',av)
  else:
   end=2 if j==4 else 4
   tv=num(annual if j==5 else sum(targets[:end]) if ag=='Sum' else targets[1])
   values=[num(x) for x in actuals[:end] if x is not None]
   av=(sum(values) if ag=='Sum' else values[-1]) if values else None
   fx(c,t,f'G{n}' if j==5 else f'SUM(I{n}:J{n})' if ag=='Sum' else f'J{n}',tv)
   rng=f'O{n}:{"P" if j==4 else "R"}{n}'
   expr=f'SUM({rng})' if ag=='Sum' else f'LOOKUP(2,1/ISNUMBER({rng}),{rng})'
   fx(c,a,f'IF(COUNT({rng}),{expr},"")',av)
  lv=l/(4 if j<4 else 2 if j==4 else 1) if ag=='Sum' else l
  fx(c,u,f'H{n}/'+str((4 if j<4 else 2 if j==4 else 1) if ag=='Sum' else 1),lv)
  complete=(j<4 or (actuals[3] is not None if j==5 else all(x is not None for x in actuals[:2]) if ag=='Sum' else actuals[1] is not None))
  rv=rating(tv,av,d,lv) if complete else None
  guard=f'ISNUMBER({a})' if j<4 else f'AND(ISNUMBER({a}),{"AR" if j==4 else "AS"}{n})'
  expr=(f'IF({a}<={t}*(2-Settings!B6),6,IF({a}<={t}*(2-Settings!B5),5,IF({a}<={t},4,IF({a}-{t}<={u},3,2))))' if d=='Lower' else f'IF({a}<=0,1,IF({a}>={t}*Settings!B6,6,IF({a}>={t}*Settings!B5,5,IF({a}>={t},4,IF({t}-{a}<={u},3,2)))))')
  fx(c,r,f'IF({guard},{expr},"")',rv)
  oracle[k,p]=tv,av,lv,rv
  if j>=4:
   fx(c,('AR' if j==4 else 'AS')+str(n),f'ISNUMBER(R{n})' if j==5 else f'COUNT(O{n}:P{n})=2' if ag=='Sum' else f'ISNUMBER(P{n})',complete)
 tv,av,lv,rv=oracle[k,'H1']
 for dest,src1,val in zip(['AG','AH','AI','AJ','AT'],['M','S','Y','AE','AR'],[tv,av,lv,rv,rv is not None]):fx(c,dest+str(n),src1+str(n),val)
 for dest,source,divisor in [('AK','AG',tv),('AL','G',num(annual))]:fx(c,dest+str(n),f'IF(ISNUMBER(AH{n}),AH{n}/{source}{n},"")',None if av is None else av/divisor,True)
 st='Not reported' if rv is None else 'Achieved' if rv>=4 else 'Within ALV' if rv==3 else 'Off-track'
 status.append(st)
 fx(c,f'AM{n}',f'IF(NOT(ISNUMBER(AH{n})),"Not reported",IF(NOT(AT{n}),"Incomplete",IF(AJ{n}>=4,"Achieved",IF(AJ{n}=3,"Within ALV","Off-track"))))',st)
 fx(qr,f'K{n}',f'Calc!AM{n}',st)
maps=ws['Contract_Map'];log=ws['Ratings_Log']
row(maps,4,'Contract|Ref|Section|Section name|KPI as contracted|Weight (as contracted)|Contract annual target (as signed)|Contract target (numeric)|Indicator ID|Register 2026 target|Target check|Shared within same contract?|Notes')
row(maps,79,'Contract|Section|Stated section weight|Sum of KPI weights|Check')
row(log,4,'Key|Contract|Period|Ref|KPI as contracted|Indicator ID|Section|Weight|System rating (proposed)|Self rating|Consultant rating|Agreed rating|Final rating|Rating basis|Weighted score|Rated weight|Review flag|Indicator measured in period?|Weighted score (measured only)|Rated weight (measured only)')
cn=ln=5
for who,contract,periods,chosen,foot in [('CEO',CEO,Q,'Q2',80),('BC',BC,P[4:],'H1',86)]:
 w=ws[who+'_Scorecard'];row(w,4,['Period',chosen])
 row(w,6,'Section|Section name|Contract weight|Rated weight|Coverage|Weighted score|Section score (/6)')
 row(w,15,'Ref|KPI as contracted|Indicator ID|Responsible department|Weight|Annual target|Period target|Period actual|System rating|Self|Consultant|Agreed|Final rating|Weighted score|Rating basis|Review flag|Shared with|Performance claimed for the period (what was done)|M&E evidence assessment')
 refs=[];summ=[]
 for i,(k,sec,wt) in enumerate(contract):
  ref=i+1 if who=='CEO' else f'{sec}.{i+1}'
  refs.append(ref)
  id,name,unit,ag,d,annual,alv,targets,actuals,dept,src=ROWS[k]
  benchmark=45000 if k==2 else annual
  row(maps,cn,[who,ref,sec,NAMES[SECTIONS.index(sec)],name,wt,str(benchmark),benchmark,id,None,None,'Yes' if k==7 else 'No','Preserve both lines' if k==7 else 'Fictional agreement'])
  fx(maps,f'J{cn}',f'Indicator_Register!K{k+5}',annual)
  fx(maps,f'K{cn}',f'IF(H{cn}=J{cn},"Match","Differs")','Match' if benchmark==annual else 'Differs')
  cn+=1
 for p in periods:
  for i,(k,sec,wt) in enumerate(contract):
   id,name,unit,ag,d,annual,alv,targets,actuals,dept,src=ROWS[k]
   ref=refs[i];n=ln;ln+=1;idx=P.index(p)
   tv,av,lv,system=oracle[k,p]
   sr=cr=ar=None
   if p=='Q2':
    sr=[5,None,4,5,5,None,None][i]
    cr=[None,None,5,None,4,None,None][i]
    ar=5 if k==4 else None
   if p=='H1':sr=5 if k==0 else 3 if k==5 else None
   if p=='Q1' and k==0:sr=cr=ar=2
   final,basis=next(((a,b) for a,b in zip([ar,cr,sr,system],['Agreed','Consultant','Self','System (provisional)']) if a is not None),(None,'Not rated'))
   flag='Review' if sr and system and abs(sr-system)>=2 else None
   weighted=D(final*wt)/100 if final else None
   rw=wt if final else 0
   row(log,n,[f'{who}|{ref}|{p}',who,p,ref,name,id,sec,wt,None,sr,cr,ar])
   fx(log,f'I{n}',f'Calc!{col(26+idx)}{k+5}',system)
   fx(log,f'M{n}',f'IF(ISNUMBER(L{n}),L{n},IF(ISNUMBER(K{n}),K{n},IF(ISNUMBER(J{n}),J{n},IF(ISNUMBER(I{n}),I{n},""))))',final)
   fx(log,f'N{n}',f'IF(ISNUMBER(L{n}),"Agreed",IF(ISNUMBER(K{n}),"Consultant",IF(ISNUMBER(J{n}),"Self",IF(ISNUMBER(I{n}),"System (provisional)","Not rated"))))',basis)
   fx(log,f'O{n}',f'IF(ISNUMBER(M{n}),H{n}*M{n}/100,"")',weighted)
   fx(log,f'P{n}',f'IF(ISNUMBER(M{n}),H{n},0)',rw)
   fx(log,f'Q{n}',f'IF(AND(ISNUMBER(I{n}),ISNUMBER(J{n})),IF(ABS(J{n}-I{n})>=2,"Review",""),"")',flag)
   fx(log,f'R{n}',f'IF(ISNUMBER(Calc!{col(14+idx)}{k+5}),"Yes","No")','Yes' if av is not None else 'No')
   fx(log,f'S{n}',f'IF(R{n}="Yes",O{n},"")',weighted if av is not None else None)
   fx(log,f'T{n}',f'IF(R{n}="Yes",P{n},0)',rw if av is not None else 0)
   if p!=chosen:continue
   z=i+17
   row(w,z,[ref,name,id,dept,wt,annual,tv,av,None,sr,cr,ar,None,None,None,None,'Plan' if k in [0,1,2,3,5] else 'Corporate',src,'No H1 assessment' if who=='BC' else None])
   if who=='CEO':
    assessment='Verified' if k==2 else 'Partly supported' if k==0 else 'Not reported' if actuals[1] is None else 'Unverified'
    fx(w,f'S{z}',f'Quarterly_Return!U{k+5}',assessment)
   for to,fr,val in zip('IMNOP','IMONQ',[system,final,weighted,basis,flag]):fx(w,to+str(z),'Ratings_Log!'+fr+str(n),val)
   summ.append((sec,z,wt,rw,weighted or 0))
 for j,section in enumerate(SECTIONS+['Total']):
  data=[s for s in summ if s[0]==section or j==5]
  n=j+7;sn=foot+j
  def add(column):return 'SUM('+','.join(f'{column}{s[1]}' for s in data)+')'
  weight=sum(s[2] for s in data);rated=sum(s[3] for s in data);wr=sum(s[4] for s in data)
  row(w,n,[section,(NAMES+['Overall'])[j]])
  fx(w,f'C{n}',add('E'),weight)
  fx(w,f'D{n}','+'.join(f'IF(ISNUMBER(M{z}),E{z},0)' for _,z,*rest in data),rated)
  fx(w,f'E{n}',f'D{n}/C{n}',D(rated)/weight,True)
  fx(w,f'F{n}',add('N'),wr)
  fx(w,f'G{n}',f'IF(D{n}>0,F{n}*100/D{n},"")',score(wr*100,rated))
  nominal=[30,20,20,25,5,100][j]
  row(maps,sn,[who,section,nominal])
  fx(maps,f'D{sn}',f'{who}_Scorecard!C{n}',weight)
  fx(maps,f'E{sn}',f'IF(C{sn}=D{sn},"OK","Differs")','OK' if weight==nominal else 'Differs')
 if who=='CEO':ceo_score=score(wr*100,rated);ceo_coverage=D(rated)/weight

w=ws['SP_Matrix']
row(w,6,'Ref|Indicator|Unit|Baseline|5-year target|2026 target|ALV|Q1 target|Q1 actual|Q2 target|Q2 actual|Q3 target|Q3 actual|Q4 target|Q4 actual|YTD target|YTD actual|% of YTD target|% of annual target|Status|Responsible department|Also in|Evidence ref|Verified|Performance claimed – latest quarter reported (what was done)|M&E evidence assessment')
for n,k in enumerate([0,1,2,3,5],7):
 id,name,unit,ag,d,annual,alv,targets,actuals,dept,src=ROWS[k]
 t,a,l,r=oracle[k,'H1']
 row(w,n,[id,name,unit,annual,annual,annual,alv,*[x for pair in zip(targets,actuals) for x in pair],None,None,None,None,None,dept,'CEO, BC' if k in [0,1,5] else 'CEO',src,'Pending',src,None])
 assessment='Verified' if k==2 else 'Partly supported' if k==0 else 'Not reported' if actuals[1] is None else 'Unverified'
 fx(w,f'Z{n}',f'Quarterly_Return!U{k+5}',assessment)
 for dst,source,val in zip('PQRST',['AG','AH','AK','AL','AM'],[t,a,a/t if a is not None else None,a/num(annual) if a is not None else None,status[k]]):
  fx(w,dst+str(n),f'Calc!{source}{k+5}',val,dst in 'RS')
w=ws['Dashboard']
row(w,5,'Indicator group|Achieved|Within ALV|Off-track|Incomplete|Not reported|No target|Total|% on track (of fully reported)||||||Control|Value')
row(w,11,['All indicators'])
for i,st in enumerate(['Achieved','Within ALV','Off-track','Incomplete','Not reported','No target'],1):
 fx(w,col(i)+'11',f'COUNTIF(Calc!AM5:AM12,{col(i)}5)',status.count(st))
fx(w,'H11','SUM(B11:G11)',len(ROWS))
fx(w,'I11','(B11+C11)/SUM(B11:D11)',D(1),True)
row(w,14,'Section|Section name|Weight|Q1|Q2|Q3|Q4||Section|Section name|Weight (as contracted)|H1|FY')
row(w,20,['Total','CEO overall',100,None,None,None,None,None,'Total','Chair overall',103])
fx(w,'E20','CEO_Scorecard!G12',ceo_score);fx(w,'E21','CEO_Scorecard!E12',ceo_coverage,True)
fx(w,'L20','BC_Scorecard!G12',4.2);fx(w,'L21','BC_Scorecard!E12',D(20)/103,True)
fx(w,'L22','SUM(Ratings_Log!S33:S38)*100/SUM(Ratings_Log!T33:T38)',5)
w.write('B21','Rated coverage');w.write('J21','Rated coverage');w.write('J22','Measured score')
w.write('O6','Registered');fx(w,'P6','COUNTA(Indicator_Register!A5:A12)',8)
row(w,25,'Ref|Revenue stream|2026 target|YTD target|YTD actual|% of YTD target|% of annual|Status||Measure|Result|Basis|Assessment|Link / note')
row(w,26,['OP1.1','Licensing income',40000,20000,20000,1,.5,'Achieved',None,'Digital impressions',85,'Q2 alternate','Disputed','Quarterly claim 90'])
row(w,34,'ID|Indicator|Responsible department|Used in|YTD target|YTD actual|% of YTD target|Variance explanation|Corrective action|Performance claimed – latest quarter|M&E evidence assessment')
row(w,35,['OC2.2','Audience reach','Research','Plan, CEO, BC',.8,None,None,'No survey','Obtain report','No value','Not reported'])
row(w,63,'ID|Indicator|Used in|YTD target|YTD actual|YTD status')
row(w,64,['OP1.6','Training programmes','Plan, CEO, BC',20,20,'Achieved'])
basic={
'Dept_Gap_Matrix':('Department|Linked indicators|Achieved|Within ALV|Off-track|Incomplete / not reported|Key results (Jan–Jun 2026)|Actions completed (claimed)|Performance gaps|Recommended action|Evidence basis',['HR','OP1.6',1,0,0,0,'20 programmes','Training completed','Potential duplicates','Confirm count','Attendance log']),
'Measurement_Gaps':('Indicator ID|Measurement required|Indicator|Frequency|Responsible department|CEO contract weight|BC contract weight|Latest reported value (Q1–Q2)|Measurement status|M&E evidence assessment|Evidence of progress (claimed)|Action required|Due',['OC2.2','Survey','Audience reach','Annual','Research',30,30,None,'Not measured','Not reported','Draft instrument','Complete survey','Q4']),
'Narrative_Log':('No.|Quarter|Type|Indicator ID|Title|Description|Root cause|Risk level|Action / remedial measure|Owner|Due date|Status|Source|Used in|Consolidated from',[1,'Q2','Challenge','OP1.6','Duplicate check','Validate the cohort','Naming differences','High','Review register','HR','2026-07-14','Open','Roster','CEO, BC','HR return']),
'Error_Log':('No.|Priority|Category|Source|Location|Issue|Impact|Recommended action|Owner|Status',[1,'High','Source conflict','Monthly report','OC2.3','85 versus 90','Uncertain result','Reconcile dates','Digital','Open']),
'Source_Log':('No.|Document|Department|Period covered|Received|Status|Indicators fed / use|Notes',[1,'Attendance register','HR','Q2','2026-07-01','Included','OP1.6','Separate attendance from participation'])}
for title,(headers,vals) in basic.items():
 row(ws[title],4,headers);row(ws[title],5,vals)
w=ws['Source_Log']
row(w,6,[2,'Roster copy','HR','Q2','2026-07-02','Duplicate','OP1.6','Copy of 1'])
row(w,31,'|Department|Q1|Q2|Q3')
row(w,32,[None,'HR','Received','Received','Future'])
w=ws['Q3_Training_Detail']
row(w,5,'No.|Training programme|Attendees|Impact claimed|Gap addressed|Benefit claimed|Evidence status')
row(w,6,[1,'Q3 planned induction',None,'Planned','Scheduling','Readiness','Future'])
row(w,7,[2,'Q3 studio practice',None,'Planned','Recording','Readiness','Future'])
row(w,24,['Planned sessions',None,None,None,'Recorded attendance'])
fx(w,'D24','COUNTA(B6:B7)',2);fx(w,'F24','COUNT(C6:C7)',0)
row(w,28,[None,None,None,None,'Unique people','Unknown'])
w=ws['September_Ministry']
row(w,6,'Measure|September result|Monthly target / basis|Attainment|Assessment|Reporting note|Strategic link')
row(w,7,['Impressions',None,35,None,'Future','Q3 planning worksheet','OC2.3'])
row(w,15,['Prior Q2 comparison','Other source',85,'Quarterly return',90,'Difference'])
fx(w,'G15','C15-E15',-5)
row(w,20,'Project|Sep position|Constraint|Next milestone|Risk|Report basis|Strategic link')
row(w,21,['Sound suite','Planned','Approval','Commissioning','Medium','Plan','OP2.3'])
row(w,28,['Editorial context','Proposed coverage of arts events'])
book.close()
print('Fictional Q2 CEO score',ceo_score,'coverage',ceo_coverage)
