import json,math,os,sys,statistics as S
T=json.load(open(os.path.join(os.path.dirname(os.path.abspath(sys.argv[0])),'tabela.json'),encoding='utf-8'))
JOGOS=['cyberpunk-2077','pubg','cs2','death-stranding','fortnite','warzone']
def cells(res):
  c={}
  for j in JOGOS:
    for card,v in T[j].items():
      if 'Vega' in card: continue
      x=v.get(res)
      if x: c[(j,card)]=math.log(x[0])
  return c
def fit(c,it=60):
  g={j for j,_ in c}; k={x for _,x in c}
  a={j:0.0 for j in g}; b={x:0.0 for x in k}
  for _ in range(it):
    for j in g:
      v=[c[(jj,x)]-b[x] for (jj,x) in c if jj==j]; a[j]=sum(v)/len(v)
    for x in k:
      v=[c[(j,xx)]-a[j] for (j,xx) in c if xx==x]; b[x]=sum(v)/len(v)
    m=sum(b.values())/len(b)
    for x in b: b[x]-=m
    for j in a: a[j]+=m
  return a,b
def stats(errs):
  ab=sorted(abs(e) for e in errs)
  n=len(ab)
  return dict(n=n,mediana=round(100*S.median(ab),1),p80=round(100*ab[int(.8*n)-1],1),p90=round(100*ab[int(.9*n)-1],1),
    dentro15=round(100*sum(e<=.15 for e in ab)/n),dentro25=round(100*sum(e<=.25 for e in ab)/n),
    vies=round(100*S.median(errs),1))
pct=lambda pred,real: math.exp(pred-real)-1
REF='GeForce RTX 3060 12 GB'
for res in ['1080p','1440p','4k']:
  c=cells(res)
  print('=====',res,'celulas',len(c))
  # A) indice sem o jogo alvo (leave-one-game-out) + ancora calibrada com outras placas do jogo
  eA=[];eB=[];eC=[];eD=[];porjogo={}
  for G in JOGOS:
    cg={k:v for k,v in c.items() if k[0]!=G}
    if not cg: continue
    a,b=fit(cg)
    alvo=[(k,v) for k,v in c.items() if k[0]==G and k[1] in b]
    for (j,X),real in alvo:
      outros=[c[(G,Y)]-b[Y] for (gg,Y) in c if gg==G and Y!=X and Y in b]
      if len(outros)<1: continue
      aG=S.median(outros)
      e=pct(aG+b[X],real); eA.append(e); porjogo.setdefault(G,[]).append(e)
      # B) ancora unica: so a RTX 3060 12GB medida no jogo
      if X!=REF and (G,REF) in c and REF in b:
        eB.append(pct(c[(G,REF)]-b[REF]+b[X],real))
      # C) indice so pelo Cyberpunk "medido pelo usuario" na propria placa X
      CY='cyberpunk-2077'
      if G!=CY and (CY,X) in c:
        oc=[c[(G,Y)]-c[(CY,Y)] for (gg,Y) in c if gg==G and Y!=X and (CY,Y) in c]
        if len(oc)>=3:
          pc=c[(CY,X)]+S.median(oc); eC.append(pct(pc,real))
          eD.append(pct((pc+aG+b[X])/2,real))
  print('A indice(outros jogos)+ancora calibrada:',stats(eA))
  print('B indice+ancora unica RTX3060:',stats(eB))
  print('C so Cyberpunk da propria placa:',stats(eC))
  print('D media A e C:',stats(eD))
  for G,v in porjogo.items(): print('   ',G,stats(v))
  # faixa: cobertura de +-p80 do A em LOO de celula
