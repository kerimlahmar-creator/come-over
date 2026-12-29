# puts the parts together into one page: python3 -I build.py out.html
import sys
s = open('page.html').read()
for k in ('core', 'threads', 'gpu', 'painter', 'tape', 'side', 'page'): s = s.replace('//' + k.upper() + '\n', open(k + '.js').read(), 1)
open(sys.argv[1], 'w').write(s)
