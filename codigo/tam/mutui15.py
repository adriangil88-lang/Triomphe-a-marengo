import subprocess,sys,os
src=open('/home/claude/out/tam_offline.html').read()
M=[('sin-limite',"if(left<0)nx-=left;if(top<0)ny-=top;if(left+r.width>W)nx-=left+r.width-W;if(top+r.height>H)ny-=top+r.height-H;","" ),
('sin-reinicio',"c.style.transform='';c.dataset.dx=0;c.dataset.dy=0;","" ),
('sin-arrastre',"document.addEventListener('pointerdown',e=>{const t=e.target;","document.addEventListener('pointerdown',e=>{return;const t=e.target;"),
('sin-touch-action',".ov .card h2,.ov .card>:first-child{touch-action:none;",".ov .card h2,.ov .card>:first-child{"),
('altura-200',".ov .card{max-width:560px;width:100%;max-height:90vh;overflow:auto}",".ov .card{max-width:560px;width:100%;max-height:200vh;overflow:auto}"),
('sin-scroll',".ov .card{max-width:560px;width:100%;max-height:90vh;overflow:auto}",".ov .card{max-width:560px;width:100%;max-height:90vh;overflow:visible}"),
('mov-doble',"c.style.transform='translate('+nx+'px,'+ny+'px)'","c.style.transform='translate('+nx*2+'px,'+ny+'px)'"),
('ancho-fijo',".ov .card{max-width:560px;width:100%;",".ov .card{max-width:560px;min-width:600px;width:100%;"),
('desborda-body',"#modal{z-index:50}","#modal{z-index:50}body{min-width:500px}"),
]
os.makedirs('/tmp/p47',exist_ok=True);res={}
for n,a,b in M:
    assert src.count(a)>=1,(n,'no encontrado'); s=src.replace(a,b,1); f='/tmp/p47/m_%s.html'%n; open(f,'w').write(s)
    r=subprocess.run(['node','uiventanas.js',f],capture_output=True,text=True,timeout=900); res[n]='detectado' if r.returncode!=0 else 'SUPERVIVIENTE'; print(n,res[n],flush=True)
import json;json.dump(res,open('mut15_resultados.json','w'),indent=1)
