import json,sys,os
D=sys.argv[1]
jogos=['cyberpunk-2077','pubg','cs2','death-stranding','fortnite','warzone','minecraft']
IG=('Vega',)
pop=['GeForce GTX 1650','GeForce GTX 1660 SUPER','GeForce RTX 2060','GeForce RTX 3050 8 GB','GeForce RTX 3060 12 GB','GeForce RTX 3060 Ti','GeForce RTX 4060','GeForce RTX 4060 Ti 8 GB','GeForce RTX 5060','Radeon RX 580','Radeon RX 6600','Radeon RX 6650 XT','Radeon RX 7600','Radeon RX 9060 XT 8 GB','Radeon RX 9060 XT 16 GB','Intel Arc B580']
out={}
for j in jogos:
  d=json.load(open(os.path.join(D,j+'.verificado.json'),encoding='utf-8'))
  st={}
  nplacas=len(d['placas']); vf={}
  for p in d['placas']:
    for r,v in p['resolucoes'].items():
      s=st.setdefault(r,{'firme':0,'est':0,'vazio':0})
      if not v: s['vazio']+=1
      elif v['nFontes']>=3: s['firme']+=1
      else: s['est']+=1
      if v:
        for f in v['fontes']:
          k=f.get('verificacao') or ''
          if not k:
            o=f.get('observacao') or ''
            k=o[1:o.index(']')].lower() if o.startswith('[') else '?'
          vf[k]=vf.get(k,0)+1
  print(j,nplacas,st,vf)
  out[j]={p['placa']:{r:(v['fpsMedio'],v['nFontes']) if v else None for r,v in p['resolucoes'].items()} for p in d['placas']}
print()
print('POPULARES')
for c in pop:
  row=[]
  for j in jogos:
    v=out[j].get(c)
    if v is None: row.append('??'); continue
    row.append('/'.join(('%d'%x[1]) if x else '-' for x in [v.get('1080p'),v.get('1440p'),v.get('4k')]))
  print(c.ljust(26),' '.join(x.ljust(6) for x in row))
json.dump(out,open(os.path.join(os.path.dirname(sys.argv[0]),'tabela.json'),'w',encoding='utf-8'),ensure_ascii=False)
