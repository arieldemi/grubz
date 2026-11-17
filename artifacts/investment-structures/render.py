#!/usr/bin/env python3
from __future__ import annotations

import json, math, subprocess, wave
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
ASSETS, FRAMES, OUTPUT = ROOT/'assets', ROOT/'frames', ROOT/'output'
W, H, FPS, DUR = 1920, 1080, 30, 60.499594
FONT = '/System/Library/Fonts/Avenir Next.ttc'
FONT_C = '/System/Library/Fonts/Avenir Next Condensed.ttc'
P = {'cream':'#F6F0E4','paper':'#FFFDF7','brown':'#3A2418','amber':'#E59B2F','green':'#2C7A63','red':'#B64B3C','blue':'#39738A','ink':'#211B18','muted':'#786E68'}

CAPTIONS = [
 (0.256,2.88,'GRUBZ needs €200,000 to scale.'),(3.243,6.037,'The investment structure changes what happens next.'),
 (6.315,9.515,'With equity, the investor receives 20% ownership.'),(9.643,13.834,'GRUBZ avoids fixed repayments, protecting cash flow—'),
 (13.883,16.768,'but gives up part of the company and its future value.'),
 (17.195,19.959,'With a term loan, GRUBZ keeps its ownership.'),(20.206,24.579,'Capital is repaid over five years at 8% annual interest.'),
 (24.814,28.838,'Payments are predictable, but remain due in weak months.'),
 (29.151,33.63,'With revenue share, the investor receives 8% of revenue'),(33.758,36.909,'until payments reach 1.5× the investment.'),
 (37.159,41.383,'Payments rise and fall with sales, avoiding dilution—'),(41.468,44.553,'but strong revenue can mean larger payments during expansion.'),
 (44.823,48.897,'Equity exchanges ownership for breathing room.'),(49.047,51.799,'A loan preserves ownership with fixed obligations.'),
 (52.076,55.052,'Revenue share links repayment directly to sales.'),(55.34,60.251,'Match the structure to cash flow, growth, and ownership goals.'),
]

def font(size, bold=False, condensed=False):
    return ImageFont.truetype(FONT_C if condensed else FONT, size=size, index=1 if bold else 0)

def ease(x):
    x=max(0,min(1,x)); return 1-(1-x)**3

def mix(a,b,t): return tuple(int(a[i]+(b[i]-a[i])*t) for i in range(3))

def hexrgb(v):
    v=v.lstrip('#'); return tuple(int(v[i:i+2],16) for i in (0,2,4))

def rounded(draw, box, r, fill, outline=None, width=1, shadow=False):
    if shadow:
        x0,y0,x1,y1=box; draw.rounded_rectangle((x0+12,y0+16,x1+12,y1+16),r,fill='#00000020')
    draw.rounded_rectangle(box,r,fill=fill,outline=outline,width=width)

def text_center(draw, xy, s, f, fill, anchor='mm', stroke=0, stroke_fill=None):
    draw.text(xy,s,font=f,fill=fill,anchor=anchor,stroke_width=stroke,stroke_fill=stroke_fill)

def paper_texture(img, t):
    # deterministic fine paper grain, kept subtle for compression.
    rng=np.random.default_rng(73)
    arr=np.asarray(img).astype(np.int16)
    noise=rng.normal(0,1.6,(H,W,1)).astype(np.int16)
    arr=np.clip(arr+noise,0,255).astype(np.uint8)
    return Image.fromarray(arr)

def caption(draw,t):
    active=next((c for c in CAPTIONS if c[0] <= t < c[1]),None)
    if not active:return
    s,e,txt=active; f=font(46,bold=True)
    maxw=1500; words=txt.split(); lines=[]; line=''
    for w in words:
        trial=(line+' '+w).strip()
        if draw.textlength(trial,font=f)>maxw and line: lines.append(line); line=w
        else: line=trial
    lines.append(line)
    lh=58; bw=max(draw.textlength(x,font=f) for x in lines)+80; bh=lh*len(lines)+42
    x0=(W-bw)/2; y0=H-155-bh
    rounded(draw,(x0,y0,x0+bw,y0+bh),24,'#211B18E8')
    for i,line in enumerate(lines): text_center(draw,(W/2,y0+34+i*lh),line,f,P['paper'],anchor='ma')

def title(draw, kicker, heading, sub=None):
    draw.text((120,88),kicker.upper(),font=font(26,True,True),fill=P['amber'])
    draw.text((120,130),heading,font=font(72,True,True),fill=P['brown'])
    if sub: draw.text((124,218),sub,font=font(31),fill=P['muted'])

def euro_token(draw,x,y,r=96,label='€200K',fill=None):
    fill=fill or P['amber']; draw.ellipse((x-r+10,y-r+14,x+r+10,y+r+14),fill='#2A181525')
    draw.ellipse((x-r,y-r,x+r,y+r),fill=fill,outline=P['brown'],width=7)
    text_center(draw,(x,y-4),label,font(46,True,True),P['brown'])

def opening(draw,t):
    title(draw,'GRUBZ scale plan','One need. Three structures.','The same €200,000 creates three different futures.')
    p=ease((t-0.2)/0.8); euro_token(draw,960,500+60*(1-p),110)
    if t>3.1:
        q=ease((t-3.1)/0.55)
        labels=[('EQUITY',P['green'],480),('TERM LOAN',P['blue'],960),('REVENUE SHARE',P['red'],1440)]
        for name,col,x in labels:
            draw.line((960,625,x,760),fill=col,width=10)
            rounded(draw,(x-185,730-q*15,x+185,850-q*15),28,P['paper'],outline=col,width=5,shadow=True)
            text_center(draw,(x,790-q*15),name,font(36,True,True),col)

def equity(draw,t):
    title(draw,'1 / 3','Equity investment','Capital becomes ownership.')
    x,y=660,570; euro_token(draw,x,y,105)
    q=ease((t-6.5)/0.7); cx=1240
    draw.ellipse((cx-210,360,cx+210,780),fill=P['paper'],outline=P['green'],width=12)
    # 20% wedge visibly peels out of the company circle.
    draw.pieslice((cx-210,360,cx+210,780),-90,-18,fill=P['green'])
    text_center(draw,(cx,565),'80%',font(72,True,True),P['brown'])
    text_center(draw,(cx+120,410),'20%',font(42,True,True),P['paper'])
    draw.line((x+115,y,cx-220,y),fill=P['amber'],width=12)
    draw.polygon([(cx-215,y),(cx-250,y-22),(cx-250,y+22)],fill=P['amber'])
    if t>9.4:
        rounded(draw,(510,800,1410,900),24,'#E5F1EC',outline=P['green'],width=3)
        text_center(draw,(960,850),'NO FIXED REPAYMENT  •  OWNERSHIP IS SHARED',font(31,True,True),P['green'])

def loan(draw,t):
    title(draw,'2 / 3','Term loan','Ownership stays. The payment clock starts.')
    euro_token(draw,420,540,96,fill=P['blue'])
    draw.line((535,540,780,540),fill=P['blue'],width=10); draw.polygon([(790,540),(750,515),(750,565)],fill=P['blue'])
    rounded(draw,(810,370,1590,710),34,P['paper'],outline=P['blue'],width=6,shadow=True)
    text_center(draw,(1200,430),'5 YEARS  •  8% INTEREST',font(39,True,True),P['blue'])
    start=20.2; count=max(0,min(5,int((t-start)/0.65)+1))
    for i in range(5):
        x=900+i*137; col=P['amber'] if i<count else '#DED6CA'
        draw.rounded_rectangle((x,525,x+88,625),18,fill=col)
        text_center(draw,(x+44,575),str(i+1),font(33,True,True),P['brown'] if i<count else P['muted'])
    if t>24.7:
        draw.line((880,770,1515,770),fill=P['red'],width=8)
        text_center(draw,(1200,820),'FIXED PAYMENT — EVEN IN A WEAK MONTH',font(31,True,True),P['red'])

def revenue(draw,t):
    title(draw,'3 / 3','Revenue-share financing','Repayment flexes with monthly sales.')
    left,top,right,bottom=280,355,1590,760
    draw.line((left,bottom,right,bottom),fill=P['brown'],width=5); draw.line((left,top,left,bottom),fill=P['brown'],width=5)
    pts=[]
    for i in range(13):
        x=left+i*(right-left)/12; val=[.18,.3,.24,.43,.52,.45,.63,.77,.68,.83,.92,.86,1.0][i]
        y=bottom-val*(bottom-top-45); pts.append((x,y))
    q=ease((t-29.3)/1.2); n=max(2,int(2+(len(pts)-2)*q))
    draw.line(pts[:n],fill=P['green'],width=13,joint='curve')
    share=[(x,bottom-(bottom-y)*.34) for x,y in pts]
    draw.line(share[:n],fill=P['amber'],width=10,joint='curve')
    text_center(draw,(520,400),'MONTHLY SALES',font(30,True,True),P['green'])
    text_center(draw,(520,470),'8% PAYMENT',font(30,True,True),P['amber'])
    if t>33.6:
        capy=330; draw.line((1020,capy,1590,capy),fill=P['red'],width=6)
        text_center(draw,(1305,295),'STOPS AT 1.5× CAP',font(30,True,True),P['red'])

def compare(draw,t):
    title(draw,'The trade-off','What changes after the money arrives?')
    cards=[('EQUITY','20% ownership','No fixed payment',P['green']),('TERM LOAN','Keep ownership','Fixed obligation',P['blue']),('REVENUE SHARE','Keep ownership','Payment follows sales',P['red'])]
    for i,(name,a,b,col) in enumerate(cards):
        x=220+i*560; delay=45.0+i*2.6; q=ease((t-delay)/.5)
        rounded(draw,(x,330+(1-q)*40,x+480,760+(1-q)*40),36,P['paper'],outline=col,width=7,shadow=True)
        text_center(draw,(x+240,405),name,font(37,True,True),col)
        text_center(draw,(x+240,530),a,font(39,True),P['brown'])
        draw.line((x+90,590,x+390,590),fill='#DDD2C3',width=3)
        text_center(draw,(x+240,675),b,font(31,True),P['muted'])

def close(draw,t):
    title(draw,'Decision rule','Match the structure to the business.')
    labels=[('CASH FLOW',P['green']),('GROWTH PLAN',P['amber']),('OWNERSHIP GOALS',P['blue'])]
    for i,(s,col) in enumerate(labels):
        x=420+i*540; q=ease((t-(55.2+i*.55))/.45)
        draw.ellipse((x-100*q,470-100*q,x+100*q,470+100*q),fill=col)
        text_center(draw,(x,470),str(i+1),font(54,True,True),P['paper'])
        text_center(draw,(x,635),s,font(36,True,True),P['brown'])
    if t>58.8:
        text_center(draw,(960,805),'ILLUSTRATIVE PLANNING TERMS — SEEK PROFESSIONAL ADVICE',font(26,True,True),P['muted'])

def frame(t, with_caption=True):
    img=Image.new('RGB',(W,H),P['cream']); d=ImageDraw.Draw(img,'RGBA')
    # layered paper strips make the tactile direction visible.
    d.polygon([(0,0),(W,0),(W,160),(0,210)],fill='#FFF8EB')
    d.polygon([(0,H-150),(W,H-230),(W,H),(0,H)],fill='#EADFCB')
    if t<6.2: opening(d,t)
    elif t<17.05: equity(d,t)
    elif t<29.0: loan(d,t)
    elif t<44.7: revenue(d,t)
    elif t<55.2: compare(d,t)
    else: close(d,t)
    if with_caption: caption(d,t)
    return img

def make_music(path):
    sr=48000; n=int(DUR*sr); tt=np.arange(n)/sr; audio=np.zeros(n,dtype=np.float64)
    chords=[(110,164.81,220),(98,146.83,196),(130.81,164.81,261.63),(110,146.83,220)]
    for k,(a,b,c) in enumerate(chords):
        mask=(tt>=k*15)&(tt<min(DUR,(k+1)*15)); local=tt[mask]-k*15
        env=np.minimum(1,local/1.2)*np.minimum(1,(15-local)/1.2)
        audio[mask]=env*(np.sin(2*np.pi*a*local)+.55*np.sin(2*np.pi*b*local)+.32*np.sin(2*np.pi*c*local))
    # soft percussive ticks at chapter changes.
    for beat in [6.2,17.05,29.0,44.7,55.2]:
        i=int(beat*sr); m=min(int(.18*sr),n-i); x=np.arange(m)/sr
        audio[i:i+m]+=1.8*np.exp(-26*x)*np.sin(2*np.pi*480*x)
    audio*=.055; audio=np.clip(audio,-.3,.3)
    stereo=np.column_stack([audio,audio]); pcm=(stereo*32767).astype('<i2')
    with wave.open(str(path),'wb') as wf:
        wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(sr); wf.writeframes(pcm.tobytes())

def write_srt():
    def tc(v):
        ms=round(v*1000); return f'{ms//3600000:02}:{(ms//60000)%60:02}:{(ms//1000)%60:02},{ms%1000:03}'
    out=[]
    for i,(s,e,txt) in enumerate(CAPTIONS,1): out += [str(i),f'{tc(s)} --> {tc(e)}',txt,'']
    (ROOT/'captions.srt').write_text('\n'.join(out),encoding='utf-8')

def render_video():
    picture=OUTPUT/'picture.mp4'
    cmd=['ffmpeg','-nostdin','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
         '-an','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p',str(picture)]
    p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    for i in range(math.ceil(DUR*FPS)):
        p.stdin.write(frame(i/FPS).tobytes())
    p.stdin.close(); rc=p.wait()
    if rc: raise SystemExit(rc)
    make_music(ASSETS/'music.wav')
    # Dialogue remains 1.0x; the bed is ducked under it and the mix is normalized for web review.
    final=OUTPUT/'investment-structures.mp4'
    graph='[0:a]aresample=48000,aformat=channel_layouts=stereo,volume=1.0[voice];[1:a]aresample=48000,volume=0.32[bed];[voice][bed]amix=inputs=2:duration=first,volume=2.0,alimiter=limit=0.84[mix]'
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(ASSETS/'narration.wav'),'-i',str(ASSETS/'music.wav'),'-filter_complex',graph,'-map','[mix]','-c:a','pcm_f32le',str(OUTPUT/'mix.wav')],check=True)
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(picture),'-i',str(OUTPUT/'mix.wav'),'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart',str(final)],check=True)

if __name__=='__main__':
    import argparse
    ap=argparse.ArgumentParser(); ap.add_argument('--frames',action='store_true'); ap.add_argument('--render',action='store_true'); args=ap.parse_args()
    FRAMES.mkdir(exist_ok=True); OUTPUT.mkdir(exist_ok=True); write_srt()
    if args.frames or not args.render:
        for name,t in [('opening',4.7),('mechanism',38.8),('payoff',57.7)]: frame(t).save(FRAMES/f'{name}.png')
    if args.render: render_video()
