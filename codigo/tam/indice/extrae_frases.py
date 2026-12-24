import re,hashlib,json,sys,glob,subprocess,tempfile,os
PDF=sys.argv[1]; OUT=sys.argv[2]
tmp=tempfile.mkdtemp()
for pg in range(1,13): subprocess.run(['pdftotext','-f',str(pg),'-l',str(pg),'-raw',PDF,tmp+'/p%d.txt'%pg],check=True)
secs=[]; out=[]; sec=None
for pg in range(1,13):
    t=open(tmp+f'/p{pg}.txt',encoding='utf8').read().split('\n')
    lines=[l for l in t if l.strip() and not re.fullmatch(r'\s*\d{1,2}\s*',l)]
    # headings
    buf=[]
    def flush():
        global buf
        if not buf: return
        txt=' '.join(buf); buf=[]
        txt=re.sub(r'(\w)- (\w)',lambda m:m.group(1)+m.group(2) if m.group(2).islower() else m.group(1)+'-'+m.group(2),txt)
        parts=re.split(r'(?<=[.!?])["”)]?\s+(?=[A-Z•(“"‘\d])|\s*•\s+',txt)
        for s in parts:
            s=(s or '').strip()
            if len(s)<12: continue
            out.append({'page':pg,'sec':sec,'text':s})
    for l in lines:
        m=re.fullmatch(r'(\d{1,2})\s+([A-Z][A-Za-z\- ’\']{2,45})',l.strip())
        if m and int(m.group(1))<=23 and not l.strip().endswith('.'):
            flush(); sec=m.group(1)+' '+m.group(2); continue
        if l.strip() in ('Marengo Trivia','Other considerations','Design Notes'):
            flush(); sec=l.strip(); continue
        if l.startswith('•'): flush()
        buf.append(l.strip())
    flush()
for i,o in enumerate(out):
    n=re.sub(r'[^a-z0-9]+',' ',o['text'].lower()).strip()
    o['h']=hashlib.sha1(n.encode()).hexdigest()[:12]; o['i']=i
json.dump([{'i':o['i'],'page':o['page'],'sec':o['sec'],'h':o['h'],'p':' '.join(o['text'].split()[:8])} for o in out],open(OUT,'w'),ensure_ascii=False)
from collections import Counter
print(len(out),Counter(o['sec'] for o in out).most_common(30))
