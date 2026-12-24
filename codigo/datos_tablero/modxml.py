import re,json
x=open('/tmp/vm/buildFile.xml',encoding='utf8').read()
zs=list(re.finditer(r'<VASSAL\.build\.module\.map\.boardPicker\.board\.mapgrid\.Zone [^>]*?name="Local (\d+)" path="([^"]*)"',x))
out={}
for m in zs:
    i=m.start(); j=x.find('</VASSAL.build.module.map.boardPicker.board.mapgrid.Zone>',i)
    blk=x[i:j]
    props={}
    for pm in re.finditer(r'<VASSAL\.build\.module\.properties\.ZoneProperty description="([^"]*)" initialValue="([^"]*)"[^>]*name="([^"]*)"',blk):
        props[pm.group(3)]=(pm.group(1),pm.group(2))
    poly=[tuple(map(int,p.split(','))) for p in m.group(2).split(';')]
    out[int(m.group(1))]={'poly':poly,'props':props}
json.dump(out,open('modzones.json','w'))
print(len(out)); k=1; print(out[1]['props'].get('TaMApproachCount'), [ (n,v) for n,v in out[1]['props'].items()][:3])
# other global props / things
for m in re.finditer(r'name="(TaM[A-Za-z]+)"',x): pass
import collections
print(collections.Counter(re.findall(r'name="(TaM[A-Za-z]*?)\d*"',x)))
