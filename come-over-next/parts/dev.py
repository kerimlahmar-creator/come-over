s = open('dev.html').read()
for k, f in (('CORE', 'core.js'), ('THREADS', 'threads.js'), ('GPU', 'gpu.js'), ('PAINTER', 'painter.js')): s = s.replace('//' + k, open(f).read())
open('../out/dev.html', 'w').write(s)
