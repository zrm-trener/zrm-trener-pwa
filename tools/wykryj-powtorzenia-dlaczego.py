#!/usr/bin/env python3
"""Wyszukuje powtórzenia w „Dlaczego”: wyjaśnienie dawki, pozycji i kroku.
Skrypt tylko czyta karty. Użycie:
  python3 tools/wykryj-powtorzenia-dlaczego.py [katalog-aplikacji] [plik-wyjściowy.md]
"""
import json, re, sys, collections
from pathlib import Path

root=Path(sys.argv[1] if len(sys.argv)>1 else Path(__file__).resolve().parent.parent)
out=Path(sys.argv[2]) if len(sys.argv)>2 else None

STOP=set("""a aby aż ale albo ani bez bo będzie być co czy dla do gdyż gdy gdzie i ich ile im inna inne innych
inny jest jeśli jeżeli już ją je jego jej jako jak każdy która które którego których który która której
lub ma mają może można na nad naj nie niż no o od oraz po pod podczas ponieważ przez przed przy
się się są ta tak także taką takie taki tam te tego tej ten teraz to tu tutaj tym tych u w we więc
właśnie z za ze że żeby oraz również zawsze tylko nawet więcej tu też""".split())

def clean(s):
    if not isinstance(s,str):return ''
    s=re.split(r'(?:^|\s)Źródł(?:o|a):',s,maxsplit=1)[0]
    s=re.sub(r'\[[^\]]*(?:PROPOZYCJA|DO POTWIERDZENIA|reviewNote)[^\]]*\]','',s,flags=re.I)
    return re.sub(r'\s+',' ',s).strip()

def sentences(s):
    s=clean(s)
    result=[]
    start=0
    abbr=re.compile(r'(?:^|[\s(])(?:i\.v\.|i\.o\.|i\.m\.|i\.n\.|s\.c\.|p\.o\.|mc\.|m\.c\.|ok\.|maks\.|min\.|pkt\.|np\.|tzw\.|godz\.|sek\.|min\.|[0-9]+\.)$',re.I)
    for m in re.finditer(r'[.!?;]\s+',s):
        before=s[start:m.start()+1]
        after=s[m.end():]
        if not after:continue
        if before.count('(')>before.count(')'):continue
        if abbr.search(before) and not after[0].isupper():continue
        if re.search(r'(?:^|\s)[0-9]+\.$',before):continue
        if m.group(0)[0]==';':
            result.append(before.strip());start=m.end();continue
        if after[0].isupper() or after[0].isdigit() or after[0]=='(':
            result.append(before.strip());start=m.end()
    if s[start:].strip():result.append(s[start:].strip())
    return result

def words(s):
    return re.findall(r'[0-9]+(?:[.,][0-9]+)?|[a-ząćęłńóśźżµμ]+',s.lower())

def stem(w):
    if any(c.isdigit() for c in w):return w
    if len(w)>5:return w[:5]
    if len(w)>3:return w[:max(3,len(w)-1)]
    return w

def content(s):
    return [stem(w) for w in words(s) if w not in STOP]

def compare(a,b):
    aw,bw=content(a),content(b)
    A,B=set(aw),set(bw)
    if len(A)<3 or len(B)<3:return 0.0,''
    shared=A&B
    # Nie łącz różnych fragmentów, których wartości liczbowe całkowicie się różnią.
    na={w for w in A if any(c.isdigit() for c in w)}
    nb={w for w in B if any(c.isdigit() for c in w)}
    if na and nb and not (na&nb):return 0.0,''
    if sum(not any(c.isdigit() for c in w) for w in shared)<2:return 0.0,''
    dice=2*len(shared)/(len(A)+len(B))
    contain=len(shared)/min(len(A),len(B))
    ab={tuple(aw[i:i+2]) for i in range(len(aw)-1)}
    bb={tuple(bw[i:i+2]) for i in range(len(bw)-1)}
    bigram=2*len(ab&bb)/(len(ab)+len(bb)) if ab and bb else 0
    def chars(s):
        t=' '.join(words(s))
        return {t[i:i+3] for i in range(max(0,len(t)-2))}
    ca,cb=chars(a),chars(b)
    tri=2*len(ca&cb)/(len(ca)+len(cb)) if ca and cb else 0
    ja,jb=' '.join(words(a)),' '.join(words(b))
    if ja==jb:return 1.0,'identyczne zdania'
    if (ja in jb or jb in ja) and len(shared)>=4:return 0.98,'jedno zdanie zawiera drugie'
    if dice>=0.62:return dice,'wspólne słowa'
    if len(shared)>=4 and contain>=0.80 and dice>=0.48:return contain*0.9,'większość słów krótszego zdania'
    if bigram>=0.50:return bigram,'wspólne pary słów'
    if tri>=0.68 and len(shared)>=3:return tri,'wspólne trigramy znaków'
    return 0.0,''

def best(a,b):
    result=(0.0,'', '', '')
    for x in sentences(a):
        for y in sentences(b):
            score,why=compare(x,y)
            if score>result[0]:result=(score,why,x,y)
    return result

def first(obj,*keys):
    for k in keys:
        if isinstance(obj,dict) and isinstance(obj.get(k),str) and clean(obj[k]):
            return k,obj[k]
    return None,None

index=json.loads((root/'scenarios/index.json').read_text())['scenarios']
rows=[]
for m in index:
    if not re.match(r'^[0-9]{2}-',m['file']):continue
    card='K'+m['file'][:2]
    sc=json.loads((root/'scenarios'/m['file']).read_text())
    for nid,n in sc.get('nodes',{}).items():
        steps=[]
        for k,v in n.items():
            if k in ('explanation','explanationByVariant','explanations','debrief','correctExplanation','feedback'):
                if isinstance(v,str) and clean(v):steps.append((k,v))
                elif isinstance(v,dict):
                    for sub,sv in v.items():
                        if isinstance(sv,str) and clean(sv):steps.append((k+'.'+sub,sv))
        for group in ('items','options','actions','elements','devices','flowBands'):
            arr=n.get(group)
            if not isinstance(arr,list):continue
            for i,it in enumerate(arr):
                if not isinstance(it,dict):continue
                iid=str(it.get('id',i))
                label=it.get('name') or it.get('label') or it.get('title') or ''
                if not isinstance(label,str):label=''
                ip=f'{group}.{i}'
                ik,itext=first(it,'explanation','feedback','debrief')
                pairs=[]
                if itext:
                    for sk,sv in steps:pairs.append((iid,ip+'.'+ik,itext,sk,sv))
                doses=(it.get('doseStep') or {}).get('options') or []
                for j,d in enumerate(doses):
                    if not isinstance(d,dict):continue
                    dk,dt=first(d,'explanation','feedback','debrief')
                    if not dt:continue
                    dp=f'{ip}.doseStep.options.{j}.{dk}'
                    opt=iid+'/'+str(d.get('id',j))
                    if itext:pairs.append((opt,dp,dt,ip+'.'+ik,itext))
                    for sk,sv in steps:pairs.append((opt,dp,dt,sk,sv))
                for opt,p1,t1,p2,t2 in pairs:
                    score,why,x,y=best(t1,t2)
                    if score:
                        rows.append(dict(card=card,step=nid,option=opt,label=label,field1=p1,text1=x,field2=p2,text2=y,score=round(score,3),reason=why))

cell=lambda v:str(v).replace('|','/').replace('\n',' ')
L=[
 '# Lista dla House’a — powtórzenia w „Dlaczego” (0.8.5-91)','',
 f'Liczba pozycji: {len(rows)}. Porównano wyjaśnienia dawek, pozycji i kroków we wszystkich 12 aktualnych kartach.',
 'Porównywane są pojedyncze zdania bez dopisanych źródeł. Wykrycie: identyczne lub zawarte zdanie, co najmniej 62% podobieństwa zbiorów słów (Dice, po usunięciu słów pomocniczych i skróceniu końcówek), co najmniej 80% słów krótszego zdania przy Dice od 48%, co najmniej 50% wspólnych par słów albo 68% trigramów znaków.',
 'Dokładne powtórzenia mogą być już usuwane przez silnik; lista opisuje treść samych kart.','']
L += ['| Nr | Karta | Krok | Opcja | Fragment 1 | Fragment 2 | Podobieństwo |','|---:|---|---|---|---|---|---:|']
q=chr(96)
for i,r in enumerate(rows,1):
    opt=r['option']+((' — '+r['label'][:80]) if r['label'] else '')
    cols=[str(i),r['card'],cell(r['step']),cell(opt),cell(r['text1'])+' ('+q+r['field1']+q+')',cell(r['text2'])+' ('+q+r['field2']+q+')',str(round(r['score']*100))+'%']
    L.append('| '+' | '.join(cols)+' |')
text='\n'.join(L)+'\n'
if out:
    out.write_text(text)
    out.with_suffix('.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
else:print(text)
print('Liczba pozycji:',len(rows))
print(dict(sorted(collections.Counter(r['card'] for r in rows).items())))
