# Mutación del motor para validar audit28_huecos_reglamento.js: cada mutante debe ser detectado por alguna comprobación G##.
# Uso: python3 mutacion_huecos.py   (ejecutar dentro de tam/)
import subprocess,json,os,tempfile,shutil
HERE=os.path.dirname(os.path.abspath(__file__)); E=open(os.path.join(HERE,'engine.js'),encoding='utf8').read()
tmp=tempfile.mkdtemp(); shutil.copy(os.path.join(HERE,'data.json'),tmp); shutil.copy(os.path.join(HERE,'audit28_huecos_reglamento.js'),tmp)
M={
'g01_rev':("this.ev({ type: 'move' }); return { ok: true }; // la artillería","p.rev = false; this.ev({ type: 'move' }); return { ok: true }; // la artillería"),
'g02_pos':("if (p.loc != null) { if (p.pos != null) return res; start = p.loc; }","if (p.loc != null) { start = p.loc; }"),
'g03_trafico':("async offRoadMarch(ids, dest, contPlan) {","async offRoadMarch(ids, dest, contPlan) { this.T.cross['9999'] = { n: 1, max: 1, dir: 'x' };"),
'g04_misma_pos':("if (ps.some(p => p.loc !== loc || p.pos !== pos)) return","if (ps.some(p => p.loc !== loc)) return"),
'g05_obstruccion':("if (this.has(a.key, Ld, 'O') && !ps.some(p => p.t === 'I')) continue;","if (this.has(a.key, La, 'O') && !ps.some(p => p.t === 'I')) continue;"),
'g07_noRoad':("this.T.noRoad[Ld] = true;",""),
'g08_oculta':("    for (const p of this.s.pieces) p.rev = false;\n    // morale: loser","    // morale: loser"),
'g11_rev_road':("if (opt.road) for (const p of ps) p.rev = true;",""),
'g12_org':("p.loc = dest.M; p.pos = null; p.bomb = null; p.rev = false;","p.loc = dest.M; p.pos = null; p.bomb = null; p.rev = false; p.org = true;"),
'g05c_inf':("inf.rev = true; this.logm('Se muestra","inf.rev = false; this.logm('Se muestra"),
}
M.update({
'g06_veto':("this.T.noAcross[key] = true;\n      const n = DL","\n      const n = DL"),
'g09_orden':("type: 'defLeaders'","type: 'defLeadersX'"),
'g10_refuerzos':("    const T = this.T;\n    if (T.side === 'F') {\n      for (const loc of new Set(this.onMap('F')","    const T = this.T; if (this.s.pieces.some(p => p.hold && p.side === T.side && !p.dead)) return 'x';\n    if (T.side === 'F') {\n      for (const loc of new Set(this.onMap('F')"),
'g15_sin_continuar':("            rec(to, nextStep, { ent: false, id: cd.c }, { cc: cd.comp.cc }, m, st);\n            continue;\n          }\n          if (locked.has(to)) continue;","            continue;\n          }\n          if (locked.has(to)) continue;"),
'g15_sigue_tras_perder':("ended = true; lostAtk = true; break;","ended = true; lostAtk = false; continue;"),
'g15_sin_revalida':("if (attacked && !st.ent) {","if (false && attacked && !st.ent) {"),
'g15_sin_marca_cruce':("T.roadAtk[st.c] = true; attacked = true;","attacked = true;"),
'g15_sin_pregunta':("if (st0 !== lastStep && keys.length > 1) {","if (false && st0 !== lastStep && keys.length > 1) {"),
'g15_resp_invalida':("if (keys.includes(v0)) key = v0; }","key = v0; }"),
'g15_cont_siempre_road':("if (!endsWonAtk) {","if (true) {"),
'g15_cont_tras_perder':("&& !lostAtk) {","&& true) {"),
'g15_final_pregunta':("let key = atkKey && keys.includes(atkKey) && st0 === lastStep ? atkKey : keys[0];","let key = keys[0];"),
'g07b_offroad':("if (this.occ(M, opp) || locked.has(M)) continue;\n        if (this.T.noAcross[a.key])","if (this.occ(M, opp) || locked.has(M) || this.T.noRoad[M]) continue;\n        if (this.T.noAcross[a.key])"),
})

res={}
for n,(o,w) in M.items():
    c=E.count(o)
    if c!=1: print(n,'NO APLICABLE',c); res[n]='NO APLICABLE'; continue
    open(os.path.join(tmp,'engine.js'),'w',encoding='utf8').write(E.replace(o,w))
    r=subprocess.run(['node','audit28_huecos_reglamento.js'],cwd=tmp,capture_output=True,text=True)
    try: d=json.loads(r.stdout); res[n]='DETECTADO' if d['fallos'] else 'NO DETECTADO'; print(n,res[n],[x['id'] for x in d['detalle']])
    except Exception as e: res[n]='DETECTADO'; print(n,'DETECTADO (fallo de ejecución)')
print(json.dumps({'mutantes':len(res),'detectados':sum(1 for v in res.values() if v=='DETECTADO')}))
