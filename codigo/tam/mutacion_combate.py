# Mutación del motor en el COMBATE (asalto, §11) para validar el modelo independiente (audit15_asalto.js + audit22_asalto_robusto.js).
# Cada mutante estropea una regla del asalto; debe ser detectado por al menos uno de los dos modelos. Uso: python3 mutacion_combate.py (dentro de tam/)
import subprocess,json,os,tempfile,shutil
HERE=os.path.dirname(os.path.abspath(__file__)); E=open(os.path.join(HERE,'engine.js'),encoding='utf8').read()
tmp=tempfile.mkdtemp()
for f in ['data.json','audit15_asalto.js','audit22_asalto_robusto.js']: shutil.copy(os.path.join(HERE,f),tmp)
M={
'resultado_mas':("const result = aStr - pen - dStr - cStr;","const result = aStr - pen - dStr - cStr + 1;"),
'sin_penalizacion':("const result = aStr - pen - dStr - cStr;","const result = aStr - dStr - cStr;"),
'sin_contraataque':("const result = aStr - pen - dStr - cStr;","const result = aStr - pen - dStr;"),
'gana_en_empate':("const attWins = result > 0;","const attWins = result >= 0;"),
'reduccion_atacante':("let aRed = DL.length, dRed = AL.length;","let aRed = DL.length + 1, dRed = AL.length;"),
'reduccion_defensor':("let aRed = DL.length, dRed = AL.length;","let aRed = DL.length, dRed = AL.length + 1;"),
'sin_caballeria_ca':("aRed += CA.filter(p => !p.dead && p.t === 'C').length;",""),
'derrota_total':("if (-result >= curAS) aRed += AL.length === 1 ? 1 : 2;","if (-result >= curAS) aRed += 1;"),
'contra_fuerza1':("const cOpts = D.filter(p => !p.dead && !dLead.includes(p.id) && p.s >= 2 && p.t !== 'A' && !(obstruct && p.t === 'C'))","const cOpts = D.filter(p => !p.dead && !dLead.includes(p.id) && p.s >= 1 && p.t !== 'A' && !(obstruct && p.t === 'C'))"),
'contra_con_artilleria':("const cOpts = D.filter(p => !p.dead && !dLead.includes(p.id) && p.s >= 2 && p.t !== 'A' && !(obstruct && p.t === 'C'))","const cOpts = D.filter(p => !p.dead && !dLead.includes(p.id) && p.s >= 2 && !(obstruct && p.t === 'C'))"),
'contra_ancha':("const maxC = wide ? 2 : 1;","const maxC = 2;"),
'contra_obstruccion':("const cOpts = D.filter(p => !p.dead && !dLead.includes(p.id) && p.s >= 2 && p.t !== 'A' && !(obstruct && p.t === 'C'))","const cOpts = D.filter(p => !p.dead && !dLead.includes(p.id) && p.s >= 2 && p.t !== 'A')"),
'contra_reparto':("const per = CA.map(() => Math.floor(n / CA.length));","const per = CA.map(() => Math.ceil(n / CA.length));"),
'sin_veto':("this.T.noAcross[key] = true;\n      const n = DL","\n      const n = DL"),
'sin_noroad':("this.T.noRoad[Ld] = true;\n      this.ev({ type: 'move' });\n      await this.continuation(surv","\n      this.ev({ type: 'move' });\n      await this.continuation(surv"),
'moral_perdedor':("await this.loseMorale(opp, dTot + defMoraleLoss, 'asalto');","await this.loseMorale(opp, dTot, 'asalto');"),
'moral_atacante':("await this.loseMorale(side, aTot + atkMoraleDeferred, 'asalto');","await this.loseMorale(side, aTot, 'asalto');"),
'continuacion_si_pierde':("      const n = DL.filter(p => !p.dead || true).length + CA.length;","      const n = DL.filter(p => !p.dead || true).length + CA.length + 1;"),
}
res={}
for n,(o,w) in M.items():
    c=E.count(o)
    if c!=1: print(n,'NO APLICABLE',c); res[n]='NO APLICABLE'; continue
    open(os.path.join(tmp,'engine.js'),'w',encoding='utf8').write(E.replace(o,w))
    det=[]
    for f,a in [('audit15_asalto.js',['1500','5']),('audit22_asalto_robusto.js',['200','5'])]:
        try: r=subprocess.run(['node',f]+a,cwd=tmp,capture_output=True,text=True,timeout=600); bad=r.returncode!=0
        except subprocess.TimeoutExpired: bad=True
        if bad: det.append(f.split('_')[0])
    res[n]='detectado por '+'+'.join(det) if det else 'SUPERVIVIENTE'; print(n,res[n],flush=True)
json.dump(res,open(os.path.join(HERE,'mut_combate_resultados.json'),'w'),indent=1,ensure_ascii=False)
print('detectados %d/%d'%(sum(1 for v in res.values() if v.startswith('detectado')),len(res)))
