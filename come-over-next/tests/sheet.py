# sheet.py out.jpg [--crop w:h:x:y] [--cols n] files... : crops every picture the same way and lays them out in a grid
import sys, subprocess, os
a = sys.argv[1:]; out = a.pop(0); crop = '400:640:420:60'; cols = 4; scale = None
while a[0].startswith('--'):
    k, v = a.pop(0), a.pop(0)
    if k == '--crop': crop = v
    if k == '--cols': cols = int(v)
    if k == '--scale': scale = v
w, h = map(int, crop.split(':')[:2]); sc = ''
if scale: w, h = map(int, scale.split(':')); sc = f',scale={w}:{h}:flags=neighbor'
d = '/private/tmp/claude-501/s/983147393809/scratchpad/visit/seq/'; files = [f if '/' in f else d + f for f in a]; n = len(files); cmd = ['ffmpeg', '-v', 'error', '-y']
for f in files: cmd += ['-i', f]
f = ''.join(f'[{i}]crop={crop}{sc},setsar=1[v{i}];' for i in range(n))
f = f + ''.join(f'[v{i}]' for i in range(n)) + f'xstack=inputs={n}:fill=black:layout=' + '|'.join(f'{(i % cols) * w}_{(i // cols) * h}' for i in range(n)) if n > 1 else f'[0]crop={crop}{sc}'
subprocess.run(cmd + ['-filter_complex', f, '-q:v', '2', '-frames:v', '1', '/private/tmp/claude-501/s/983147393809/scratchpad/visit/out/' + out], check=True)
