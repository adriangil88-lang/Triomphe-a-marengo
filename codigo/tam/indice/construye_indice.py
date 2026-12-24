# Construye indice_reglas.json: cada frase del reglamento con su estado y las pruebas (ancla = fichero#etiqueta) que la vigilan.
# El mapa frase→prueba es JUICIO DEL AUDITOR a partir de la cabecera de cada oráculo; audit_indice_reglas.js comprueba que el mapa sea coherente (anclas existentes, etiquetas presentes,
# todas las frases con estado, reglamento sin cambios) pero NO que el juicio sea correcto: ese límite está declarado dentro del oráculo.
import json,sys,re
ex=json.load(open(sys.argv[1])); OUT=sys.argv[2]
A={'I1':'audit25_inicio_indices.js#I1','I2':'audit25_inicio_indices.js#I2','I3':'audit25_inicio_indices.js#I3',
 'P':'audit16_refuerzos.js#P','B':'audit16_refuerzos.js#B','R':'audit16_refuerzos.js#R','D':'audit16_refuerzos.js#D',
 'road':'audit10_carreteras.js','off':'audit11_marcha.js','road_atk':'audit20_ataque_carretera.js','cont_suelta':'audit21_continuacion_suelta.js',
 'a3':'audit3.js','a4':'audit4.js','meta':'audit6_meta.js','leak':'audit6_leak.js','vista':'audit6_vista.js',
 'scen3':'scen3.js','scen6':'scen6.js','scen7':'scen7.js','scen8':'scen8.js','scen9':'scen9.js'}
for p,f in [('M','audit13_turno.js'),]:
    for k in range(1,8): A['T%d'%k]=f+'#M%d'%k
for k in range(1,5): A['O%d'%k]='audit23_moral_final.js#M%d'%k
for k in range(1,5): A['G%d'%k]=None
for k in ['L1','R1','B1','C1','V1','W1','W2','W3','W4']: A['m'+k]='audit14_maniobra.js#'+k
for k in ['S1','S2','S3','S4','R1','R2','R3','M1','C1']: A['s'+k]='audit15_asalto.js#'+k
for k in range(1,5): A['c%d'%k]='audit17_continuacion.js#C%d'%k
for k in range(1,10): A['r%d'%k]='audit18_retirada.js#R%d'%k
for k in range(1,6): A['b%d'%k]='audit12_bombardeo.js#B%d'%k
for k in range(1,4): A['n%d'%k]='audit24_nombres_direccion.js#N%d'%k
for k in range(1,6): A['p%d'%k]='audit20_ataque_carretera.js#P%d'%k
for k in range(1,4): A['d%d'%k]='audit22_asalto_robusto.js#D%d'%k
for k in range(1,16): A['h%d'%k]='audit35_ayuda.js#R%d'%k
for g in ['G01','G02','G03','G04','G05','G06','G07','G08','G09','G10','G11','G12','G13','G15']: A[g]='audit28_huecos_reglamento.js#'+g
def exp(spec):
    out=[]
    for a in spec.split():
        if a not in A or A[a] is None: raise SystemExit('ancla desconocida '+a)
        out.append(A[a])
    return out
M={}  # i -> (estado, anclas|motivo|espejo)
def C(rng,anc):          # cubierta
    for i in rng: M[i]=('cubierta',exp(anc))
def N(rng,why):          # no normativa
    for i in rng: M[i]=('no_normativa',why)
def E(rng,anc=''):       # ejemplo
    for i in rng: M[i]=('ejemplo',exp(anc) if anc else [])
def X(i,tg):             # espejo de otras frases
    M[i]=('espejo',tg)
def H(i,why):            # hueco conocido
    M[i]=('hueco_conocido',why)
def SD(i,anc): M[i]=('sin_datos',exp(anc))
R=lambda a,b:range(a,b+1)
N([28,29,40,41,42],'componente'); C([30,31,32],'I2'); C([33],'leak vista n1'); C([34],'n1 d3 r9'); C([35],'mW2 sR2 b4 r2'); C([36],'a3'); E([37]); C([38],'r6 mW3'); N([39],'físico: sustitución de piezas')
C(R(43,47),'I1'); C(R(48,51),'I3'); N([52],'componente'); C(R(53,55),'I1'); C([56],'h7'); C([57],'h7 mB1'); C([58],'mB1'); C([59,60],'sR1'); C([61,62],'b1 sS3'); SD(63,'G13'); C([64,65],'mL1 sS1 h9'); C([66,67],'h8 I3 mL1 r5'); C([68,69],'road h3'); C([70,71],'P I2'); C([72,73],'T5 h15'); C([74,75,76],'n2 n3 r5'); N([77],'decorativo')
C([78,79],'I2 P'); C([80],'I2'); N([81,82],'componente'); C([83,84,85,87],'P'); N([86,88,89],'físico: sorteo con piezas')
C(R(90,94),'T5 O3'); C([95],'T6 T1 O4')
C(R(96,99),'a3'); C([100],'h1'); C([101,102],'h2 road b2'); C([103,104],'a3'); C([105],'off b1 scen9'); C([106,107],'D scen9'); C([108],'off mL1 sS2'); C([109],'road D')
C(R(110,116),'off'); C([117],'off h2'); C(R(118,120),'off')
C([121,122,123,124],'road'); C([125],'G02'); C([126,127],'road h3'); N([128,129],'explicación'); C([130,131],'I1'); C(R(132,136),'road'); E(R(137,141),'road'); C([142],'road'); C([143,144],'G03'); C([145,146],'p1 mL1'); C([147],'G15 road'); C([148],'p1'); C([149,150],'p2 road'); C([151],'G11'); C([152],'road p4')
C(R(153,159),'mL1'); C([160],'G05'); C([161],'G05'); N([162,163],'encabezado'); C([164,165],'mL1 meta'); C([166],'G04'); C([167,169,170],'mL1'); C([168],'p2'); C(R(171,174),'mR1'); C(R(175,179),'mB1'); N([180,181],'encabezado'); C([182,183],'mW1'); C([184,185,186],'mV1')
C([187,188],'b1'); C([189],'b2 b3'); C([190],'b2'); C(R(191,196),'b1'); C([197],'b5'); C([198],'b3 T7'); C([199],'b5'); N([200,201,203],'encabezado'); C([202],'b2'); C([204],'b3'); C([205,206,207],'b4'); C([208],'G01'); C([209],'b4')
C(R(210,214),'sS2'); C([215],'sS2 scen6'); C([216,217],'sS2 scen3'); C([218,219],'sC1 G06'); C([220],'G06'); C([221],'sC1 G07'); C([222],'G07'); C([223,224,225,226,227,228],'sS1'); C([229,230,231],'sS1 G09'); N([232],'encabezado'); C([233,234,235],'sS1 scen3'); C([236],'sS2 G09'); C([237,238],'sS2'); C([239,240,241,242,243,244,245,246],'sS2 scen3'); C([247],'sS2 d1'); N([248],'encabezado'); C(R(249,253),'sS3 d2'); C([254],'d3'); C([255],'sS3 d2'); N([256],'encabezado'); C(R(257,265),'sS4'); N([266,267],'nota/encabezado'); C(R(268,274),'sR1'); N([275],'encabezado'); C(R(276,280),'sR2'); N([281,282],'encabezado'); C(R(283,287),'sR3'); N([288,289],'encabezado'); C(R(290,292),'sC1'); C([293],'G08')
C([294,295,296],'c1'); C([297],'c3'); C([298,299],'c3 scen7'); C([300],'c1'); C([301],'c4'); C([302],'cont_suelta'); C([303,304],'c1'); C([305],'c3')
C([306,307,308],'r1 mW1'); N([309,310],'encabezado'); C([311],'r2'); C([312],'r1'); C([313],'r2'); C([314,315],'r3'); C([316],'r2'); C([317],'r3 mW2'); N([318],'encabezado'); C(R(319,323),'r5'); C([324,325],'r6'); C([326],'r9'); N([327],'componente')
N([328],'explicación histórica'); C([329],'D'); C([330],'P'); C([331],'D'); C([332],'D h11'); C([333],'D'); C([334],'G12'); C([335,336,337,338,339,340],'D'); C([341,342],'D scen9'); C([343],'D r8'); C([344],'D road'); C([345],'P')
C([346],'R'); C([347],'P'); C([348,349,350],'R'); C([351,352],'G10'); C([353],'R'); C([354],'B'); N([355],'explicación histórica'); C(R(356,359),'R scen8'); C([360],'R'); N([361],'componente')
C(R(362,367),'T6 O4'); N([368,369],'físico: barajar piezas')
C(R(370,372),'h13 I3'); C([373],'T3 h14'); C(R(374,376),'T6 O4'); N([377,378],'encabezado'); C([379,380],'mC1'); C([381],'sC1'); C([382,383],'mW4 r7'); N([384],'explicación'); C([385,386],'O2 r7'); C([387],'O2'); N([388,389],'encabezado'); C([390],'mW3 b4 r4 sM1'); C([391,392],'sM1'); C([393,394],'O1 r4'); C(R(395,400),'T1 T2 O3'); C(R(401,404),'T4 O3')
C([405],'T3 T5 O3 h15'); N(R(406,417),'créditos')
N([418,419,420,421,422],'créditos/título')
N([423],'encabezado')
X(424,[270]); X(425,[195,62]); X(426,[253]); X(427,[63]); X(428,[159]); X(429,[235,243,262]); X(430,[57]); X(431,[58]); X(432,[176,177,178,179]); N([433],'referencia'); X(434,[233,241,260]); X(435,[233,241,260]); X(436,[67]); N([437],'encabezado'); X(438,[127]); X(439,[145]); X(440,[300]); X(441,[348])
N([442],'encabezado'); X(443,[159]); X(444,[270,278]); X(445,[314,313]); X(446,[145]); X(447,[159]); X(448,[270,278,235]); X(449,[294]); X(450,[315,313]); X(451,[188]); X(452,[249]); X(453,[312]); X(454,[360])
N([455,456,457,458,459,460],'explicación'); X(461,[83,87]); X(462,[331]); X(463,[96,97,98,99,103]); X(464,[108]); X(465,[117]); X(466,[57,58,179]); X(467,[173]); C([468],'b1 b3'); N([469],'explicación'); X(470,[229,236]); X(471,[253]); N([472],'regla eliminada'); X(473,[257]); X(474,[276]); C([475],'sC1'); X(476,[221,222]); C([477],'c1'); X(478,[314,313]); X(479,[313]); X(480,[322]); X(481,[359]); X(482,[360]); X(483,[364]); N([484],'explicación'); X(485,[385]); X(486,[374]); X(487,[391]); X(488,[373]); X(489,[72])
out=[]
for o in ex:
    i=o['i']; sec=o['sec']
    if i in M: est,v=M[i]
    elif sec is None or sec in ('Design Notes','Marengo Trivia') or str(sec).startswith('1 '): est,v='no_normativa','historia/diseño/componentes'
    elif str(sec).startswith('23 ') or sec=='Other considerations': est,v='ejemplo',exp('a4')
    else: est,v=None,None
    e={'i':i,'p':o['page'],'s':sec,'h':o['h'],'t':o['p'],'estado':est}
    if est in('cubierta','ejemplo','sin_datos'): e['anclas']=v
    elif est=='no_normativa': e['motivo']=v
    elif est=='espejo': e['de']=v
    elif est=='hueco_conocido': e['id']=v
    out.append(e)
json.dump(out,open(OUT,'w'),ensure_ascii=False,indent=0)
from collections import Counter
print(Counter(e['estado'] for e in out))
print('sin estado:',[ (e['i'],e['t']) for e in out if e['estado'] is None][:60])
