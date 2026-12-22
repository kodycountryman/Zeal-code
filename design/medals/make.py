import math, re
pal = open('theme/palette.ts').read()
def c(n): return re.search(r'\b%s:\s*[\'"](#[0-9A-Fa-f]{6})' % n, pal).group(1)
T = {'Gold':('gold200','gold500','gold700','gold50'), 'Silver':('silver50','silver500','slate500',None), 'Bronze':('bronze300','bronze600','bronze800','peach50')}
SHIELD = 'M-52-56H52Q58-56 58-50V6C58 38 32 58 0 70C-32 58-58 38-58 6V-50Q-58-56-52-56Z'
def shape(k, s, extra):
    if k == 'coin': return f'<circle r="{62*s:.1f}" {extra}/>'
    return f'<path transform="scale({s})" d="{SHIELD}" {extra}/>'
out = ['<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900" viewBox="0 0 900 900"><rect width="900" height="900" fill="#000"/>']
for row,(kind,label) in enumerate([('coin','Running'),('shield','Workouts')]):
    out.append(f'<text x="450" y="{70+row*420}" fill="#fff" font-family="Helvetica" font-size="26" text-anchor="middle">{label}</text>')
    for i,(tier,(a,b,r,g)) in enumerate(T.items()):
        a,b,r = c(a),c(b),c(r); g = c(g) if g else '#FFFFFF'; u=f'{kind}{tier}'
        out.append(f'<defs><linearGradient id="{u}f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient><linearGradient id="{u}i" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient></defs>')
        out.append(f'<g transform="translate({170+i*280} {225+row*420}) scale(1.75)">')
        out.append(shape(kind,1.0,f'fill="{r}"') + shape(kind,.94,f'fill="url(#{u}f)"') + shape(kind,.80,f'fill="url(#{u}i)"') + shape(kind,.73,f'fill="none" stroke="{g}" stroke-opacity=".55" stroke-width="1.5"'))
        def flake(dy,col,op):
            s=f'<g transform="translate(0 {-7+dy})" stroke="{col}" stroke-opacity="{op}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="none">'
            for k in range(6): s+=f'<path transform="rotate({k*60})" d="M0 0V-26M-6.5-24 0-17.5 6.5-24M-4.5-13.5 0-9 4.5-13.5"/>'
            return s+f'<circle r="3" fill="{col}"/></g>'
        out.append(flake(1.6,r,.6)+flake(0,g,1))
        out.append(f'<text y="34" fill="{r}" font-family="Helvetica" font-weight="bold" font-size="10" letter-spacing="1.2" text-anchor="middle">JAN 2027</text>')
        out.append(f'<text y="33" fill="{g}" font-family="Helvetica" font-weight="bold" font-size="10" letter-spacing="1.2" text-anchor="middle">JAN 2027</text></g>')
        out.append(f'<text x="{170+i*280}" y="{385+row*420}" fill="#9a9a9e" font-family="Helvetica" font-size="20" text-anchor="middle">{tier}</text>')
open('design/medals/january-2027.svg','w').write(''.join(out)+'</svg>')
