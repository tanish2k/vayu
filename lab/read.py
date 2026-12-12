"""Read selected printed pages from the user's local edition. Never reprint in docs."""
import sys, re
book = open('lab/cache/book.txt').read().split('\f')
for a in sys.argv[1:]:
    span, _, pat = a.partition(':')
    s, _, e = span.partition('-')
    for i in range(int(s), int(e or s)+1):
        page=book[i-1+(13 if i<202 else 11)]
        lines=page.strip().splitlines()
        t=re.sub(r'\s+',' ',re.sub(r'-\n\s*','',page.strip()))
        if pat=='head': t=' '.join(t.split()[:13])
        elif pat: t=' '.join(x for x in re.split(r'(?<=[.?]) (?=[A-Z0-9])',t) if re.search(pat,x,re.I))
        if t: print(str(i),t)
