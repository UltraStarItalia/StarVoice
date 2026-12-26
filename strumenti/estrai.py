# estrae le frasi italiane da tradurre: testi e attributi dell'HTML, stringhe del JavaScript
import re,glob,json,html
from html.parser import HTMLParser
frasi=set()
ATTR={'title','placeholder','data-desc','aria-label','data-aiuto'}
class P(HTMLParser):
    def __init__(s): super().__init__(); s.salta=0
    def handle_starttag(s,t,a):
        if t in('script','style','svg'): s.salta+=1
        for k,v in a:
            if k in ATTR and v and re.search('[A-Za-zÀ-ú]{2}',v): frasi.add(html.unescape(v).strip())
    def handle_endtag(s,t):
        if t in('script','style','svg'): s.salta-=1
    def handle_data(s,d):
        if s.salta: return
        d=' '.join(d.split())
        if re.search('[A-Za-zÀ-ú]{2}',d): frasi.add(d)
for f in glob.glob('ui/*.html'):
    if '/t-' in f: continue
    P().feed(open(f).read())
# JavaScript: stringhe tra apici con almeno una parola italiana "vera"
js=set()
for f in glob.glob('ui/js/*.js'):
    s=open(f).read()
    for m in re.finditer(r"'((?:[^'\\\n]|\\.)*)'",s):
        v=m.group(1).replace("\\'","'")
        if len(v)<2: continue
        if re.fullmatch(r'[#.\w\-\[\]=:" >*,()/]+',v) and not re.search(r'\s',v) and not re.search('[À-ú]',v): continue
        if v.startswith(('sv','<','http','data:','canto.html','editor.html','libreria.html','party.html','index.html','js/','#','.','[','rgba','#')) and not re.search(r'[a-zà-ú]{3} [a-zà-ú]{2}',v): continue
        if re.search(r'(px|deg|%|ms)\b',v) and len(v)<25: continue
        # pezzi di HTML: tengo i testi dentro
        if '<' in v:
            for t in re.split(r'<[^>]*>',v):
                t=' '.join(t.split())
                if re.search('[A-Za-zÀ-ú]{2}',t): js.add(t)
            continue
        if re.search('[A-Za-zÀ-ú]{3}',v): js.add(' '.join(v.split()))
tutte=sorted(frasi|js)
json.dump(tutte,open('strumenti/frasi.json','w'),ensure_ascii=False,indent=0)
print(len(frasi),len(js),len(tutte))
