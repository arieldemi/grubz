#!/usr/bin/env python3
from __future__ import annotations

import math
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
OUT = ROOT / "output"
PREVIEWS = ROOT / "previews"
W, H, FPS = 1920, 1080, 30
DURATION = 108.14693877551021
FRAMES = math.ceil(DURATION * FPS)
FONT = "/Users/arieldemi/Library/Fonts/Inter-VariableFont_opsz,wght.ttf"

PAPER = (244, 237, 220)
INK = (31, 42, 46)
GREEN = (42, 128, 91)
GREEN_DARK = (25, 83, 61)
YELLOW = (244, 190, 73)
CORAL = (225, 102, 83)
BLUE = (58, 130, 176)
MUTED = (112, 112, 102)

CUES = [
    (0.30, 3.46, "Imagine a customer pays thirty euros for one order."),
    (3.80, 6.74, "Is that thirty euros profit? Not even close."),
    (7.13, 10.95, "Gross revenue is the amount paid before deductions."),
    (11.27, 15.98, "Net revenue is what remains after discounts, refunds, and VAT."),
    (16.51, 20.65, "VAT is zero here, but the distinction still matters."),
    (20.95, 24.05, "Now subtract the costs caused by the sale."),
    (24.42, 27.64, "Production COGS covers materials and production."),
    (27.96, 31.31, "Direct fulfillment covers packaging, handling, and delivery."),
    (31.68, 34.85, "Then subtract the payment-processing fee."),
    (35.17, 41.57, "What remains is unit contribution: money added to the business bucket."),
    (41.89, 50.30, "Contribution margin is the percentage of sales revenue that survives variable costs."),
    (50.36, 55.57, "Blended product COGS reflects the actual mix customers buy."),
    (55.82, 61.62, "Subtract variable order costs to get order contribution."),
    (61.95, 68.93, "Fixed overhead exists even when no orders arrive."),
    (69.29, 74.64, "Fixed overhead divided by contribution gives break-even order volume."),
    (74.92, 80.38, "CAC is what you spend to win a new customer."),
    (80.85, 87.00, "Contribution per acquired customer shows value after CAC and repeat purchases."),
    (87.31, 94.84, "Each GRUBZ order contributes about €12.70: a 48% margin."),
    (95.12, 101.84, "The business needs 79 monthly orders—about 29 more than today."),
    (102.25, 107.90, "Revenue came in. Contribution helps the business survive."),
]

def font(size: int):
    return ImageFont.truetype(FONT, size=size)

F_TITLE = font(76)
F_BIG = font(132)
F_HUGE = font(180)
F_LABEL = font(44)
F_SMALL = font(34)
F_CAP = font(42)

def ease(x):
    x = max(0.0, min(1.0, x))
    return 1 - (1 - x) ** 3

def progress(t, a, b):
    return ease((t - a) / max(0.001, b - a))

def text_center(draw, xy, text, fnt, fill=INK, anchor="mm", stroke=0, stroke_fill=None):
    draw.text(xy, text, font=fnt, fill=fill, anchor=anchor,
              stroke_width=stroke, stroke_fill=stroke_fill or fill)

def rounded_layer(base, box, fill, radius=28, shadow=14, outline=None, width=3):
    x0, y0, x1, y1 = map(int, box)
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(layer)
    sd.rounded_rectangle((x0+10, y0+12, x1+10, y1+12), radius, fill=(40, 35, 25, 55))
    layer = layer.filter(ImageFilter.GaussianBlur(shadow))
    base.alpha_composite(layer)
    d = ImageDraw.Draw(base)
    d.rounded_rectangle((x0, y0, x1, y1), radius, fill=fill, outline=outline, width=width)

def paper_bg(frame):
    rng = np.random.default_rng(7)
    noise = rng.normal(0, 2.2, (H, W, 1)).astype(np.int16)
    arr = np.empty((H, W, 3), dtype=np.int16)
    arr[:] = PAPER
    arr += noise
    arr = np.clip(arr, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, "RGB").convert("RGBA")

BG = paper_bg(0)

def token(img, x, y, value="€30", scale=1.0, color=YELLOW):
    r = int(120 * scale)
    rounded_layer(img, (x-r, y-r, x+r, y+r), color, radius=int(38*scale), shadow=10)
    d = ImageDraw.Draw(img)
    text_center(d, (x, y-4*scale), value, font(int(82*scale)), GREEN_DARK)

def label_card(img, x, y, w, h, title, value=None, color=(255,252,242), accent=GREEN):
    rounded_layer(img, (x, y, x+w, y+h), color, 30, 10)
    d = ImageDraw.Draw(img)
    d.rectangle((x, y, x+18, y+h), fill=accent)
    d.text((x+48, y+34), title, font=F_LABEL, fill=INK)
    if value:
        d.text((x+w-38, y+h-34), value, font=F_BIG, fill=accent, anchor="rs")

def caption(img, t):
    cue = next((c for c in CUES if c[0] <= t < c[1]), None)
    if not cue:
        return
    text = cue[2]
    d = ImageDraw.Draw(img)
    maxw = 1420
    words, lines, cur = text.split(), [], ""
    for word in words:
        test = (cur + " " + word).strip()
        if d.textbbox((0,0), test, font=F_CAP)[2] <= maxw:
            cur = test
        else:
            lines.append(cur); cur = word
    if cur: lines.append(cur)
    lineh = 52
    h = len(lines)*lineh + 44
    y0 = H - 92 - h
    rounded_layer(img, (W//2-760, y0, W//2+760, y0+h), (24,31,33,232), 26, 8)
    for i, line in enumerate(lines):
        text_center(d, (W//2, y0+30+i*lineh), line, F_CAP, (255,255,250), anchor="ma")

def scene_open(img, t):
    d = ImageDraw.Draw(img)
    text_center(d, (W//2, 140), "IS €30 REALLY PROFIT?", F_TITLE, INK)
    y = 470 - 30*math.sin(min(t,3)*math.pi/3)
    token(img, W//2, y)
    if t > 3.7:
        p = progress(t, 3.7, 4.4)
        d.line((690, 390, 690+(540*p), 390+(190*p)), fill=CORAL, width=24)
        d.line((1230, 390, 1230-(540*p), 390+(190*p)), fill=CORAL, width=24)
    if t > 5.6:
        text_center(d, (W//2, 690), "NOT EVEN CLOSE", F_TITLE, CORAL)

def scene_revenue(img, t):
    d = ImageDraw.Draw(img)
    text_center(d, (W//2, 110), "GROSS → NET REVENUE", F_TITLE)
    token(img, 420, 440, "€30")
    d.line((570,440,1310,440), fill=INK, width=10)
    d.polygon([(1310,440),(1265,415),(1265,465)], fill=INK)
    deductions = [("DISCOUNTS", CORAL), ("REFUNDS", BLUE), ("VAT 0%", GREEN)]
    for i,(name,col) in enumerate(deductions):
        a = 10.8 + i*2.1
        p = progress(t,a,a+.55)
        y = 280+i*150
        x = int(920 + 420*p)
        rounded_layer(img,(x,y,x+360,y+100),col,24,7)
        text_center(d,(x+180,y+50),name,F_SMALL,(255,255,255))
    if t > 11:
        token(img, 1510, 440, "NET", .82, GREEN)
    if t > 16.5:
        text_center(d,(W//2,690),"VAT = 0%  •  THE LOGIC STILL MATTERS",F_LABEL,GREEN_DARK)

def scene_costs(img, t):
    d = ImageDraw.Draw(img)
    text_center(d,(W//2,105),"WHAT LEAVES EACH SALE?",F_TITLE)
    token(img, 320, 430, "SALE", .9)
    items=[("PRODUCTION COGS","materials + production",CORAL,24.0),
           ("FULFILLMENT","packaging + handling + delivery",BLUE,27.7),
           ("PAYMENT FEE","transaction processing",GREEN,31.4)]
    for i,(title,sub,col,a) in enumerate(items):
        p=progress(t,a,a+.55)
        x=560+i*430
        y=int(360+80*(1-p))
        rounded_layer(img,(x,y,x+360,y+210),col,30,10)
        text_center(d,(x+180,y+72),title,F_SMALL,(255,255,255))
        text_center(d,(x+180,y+140),sub,font(25),(255,255,255))
    d.line((435,430,540,430),fill=INK,width=8)

def scene_contribution(img,t):
    d=ImageDraw.Draw(img)
    text_center(d,(W//2,110),"WHAT REMAINS = CONTRIBUTION",F_TITLE)
    bucket=(560,300,1360,690)
    rounded_layer(img,bucket,(250,247,234),42,12,outline=GREEN_DARK,width=8)
    p=progress(t,35.2,40.8)
    fill_y=min(665, int(670-(330*p)))
    d.rounded_rectangle((585,fill_y,1335,665),32,fill=GREEN)
    text_center(d,(W//2,470),"€12.70",F_HUGE,(255,255,255))
    if t>41.8:
        q=progress(t,41.8,45.6)
        d.arc((1430,285,1760,615),180,180+360*q,fill=YELLOW,width=45)
        text_center(d,(1595,450),"48%",F_BIG,GREEN_DARK)
        text_center(d,(1595,565),"MARGIN",F_SMALL,MUTED)

def scene_order(img,t):
    d=ImageDraw.Draw(img)
    text_center(d,(W//2,105),"FROM PRODUCTS TO ONE ORDER",F_TITLE)
    colors=[YELLOW,CORAL,BLUE,GREEN]
    for i,col in enumerate(colors):
        x=260+i*240
        token(img,x,390,"ITEM",.55,col)
    d.line((1120,390,1370,390),fill=INK,width=10)
    d.polygon([(1370,390),(1320,360),(1320,420)],fill=INK)
    label_card(img,1400,280,400,250,"ORDER CONTRIBUTION","€12.70",(250,247,234),GREEN)
    if t>55.8:
        text_center(d,(W//2,660),"NET ORDER REVENUE − VARIABLE ORDER COSTS",F_LABEL,GREEN_DARK)

def scene_overhead(img,t):
    d=ImageDraw.Draw(img)
    text_center(d,(W//2,105),"CONTRIBUTION MUST COVER FIXED OVERHEAD",F_TITLE)
    d.line((260,670,1660,670),fill=INK,width=8)
    d.line((260,290,1660,290),fill=CORAL,width=10)
    text_center(d,(1680,290),"FIXED OVERHEAD",F_SMALL,CORAL,anchor="lm")
    count=79
    shown=int(count*progress(t,69.0,74.2)) if t>=69 else 0
    for i in range(shown):
        col=i%20; row=i//20
        x=290+col*64; y=635-row*72
        d.rounded_rectangle((x,y,x+46,y+52),10,fill=GREEN)
    if t<69:
        text_center(d,(W//2,480),"RENT  •  CORE SALARIES  •  OTHER FIXED COSTS",F_LABEL,MUTED)
    else:
        text_center(d,(W//2,790),"79 ORDERS = BREAK-EVEN",F_TITLE,GREEN_DARK)

def scene_cac(img,t):
    d=ImageDraw.Draw(img)
    text_center(d,(W//2,105),"WHAT DOES A NEW CUSTOMER CREATE?",F_TITLE)
    label_card(img,170,310,470,260,"CUSTOMER CONTRIBUTION","+ VALUE",(250,247,234),GREEN)
    d.line((680,440,900,440),fill=INK,width=10)
    d.polygon([(900,440),(850,410),(850,470)],fill=INK)
    label_card(img,930,310,360,260,"CAC","− COST",(255,243,238),CORAL)
    d.line((1330,440,1510,440),fill=INK,width=10)
    d.polygon([(1510,440),(1460,410),(1460,470)],fill=INK)
    rounded_layer(img,(1540,310,1810,570),GREEN,36,12)
    text_center(d,(1675,400),"NET",F_LABEL,(255,255,255))
    text_center(d,(1675,500),"VALUE",F_BIG,(255,255,255))
    if t>80.8:
        text_center(d,(W//2,720),"REPEAT PURCHASES CAN ADD MORE CONTRIBUTION",F_LABEL,GREEN_DARK)

def scene_bottom(img,t):
    d=ImageDraw.Draw(img)
    text_center(d,(W//2,100),"THE GRUBZ BOTTOM LINE",F_TITLE)
    label_card(img,160,250,720,300,"CONTRIBUTION / ORDER","€12.70",(250,247,234),GREEN)
    label_card(img,1040,250,720,300,"CONTRIBUTION MARGIN","48%",(250,247,234),BLUE)
    if t>95:
        y=715
        d.line((260,y,1660,y),fill=INK,width=20)
        x50=260+(1400*50/79)
        d.line((x50,y-75,x50,y+75),fill=YELLOW,width=20)
        d.line((1660,y-75,1660,y+75),fill=CORAL,width=20)
        text_center(d,(x50,y+125),"50 TODAY",F_LABEL,GREEN_DARK)
        text_center(d,(1660,y+125),"79 BREAK-EVEN",F_LABEL,CORAL)
        text_center(d,((x50+1660)/2,y-85),"29-ORDER GAP",F_LABEL,INK)

def scene_close(img,t):
    d=ImageDraw.Draw(img)
    text_center(d,(W//2,190),"REVENUE",F_BIG,BLUE)
    text_center(d,(W//2,300),"tells you what came in",F_LABEL,MUTED)
    d.line((W//2,375,W//2,515),fill=INK,width=10)
    d.polygon([(W//2,535),(W//2-28,490),(W//2+28,490)],fill=INK)
    text_center(d,(W//2,650),"CONTRIBUTION",F_BIG,GREEN)
    text_center(d,(W//2,765),"tells you what helps the business survive",F_LABEL,GREEN_DARK)

def render_frame(t):
    img=BG.copy()
    if t<7.0: scene_open(img,t)
    elif t<20.9: scene_revenue(img,t)
    elif t<35.0: scene_costs(img,t)
    elif t<50.35: scene_contribution(img,t)
    elif t<61.8: scene_order(img,t)
    elif t<74.8: scene_overhead(img,t)
    elif t<87.2: scene_cac(img,t)
    elif t<102.1: scene_bottom(img,t)
    else: scene_close(img,t)
    caption(img,t)
    return img.convert("RGB")

def write_srt():
    def ts(v):
        ms=int(round(v*1000)); h=ms//3600000; ms%=3600000; m=ms//60000; ms%=60000; s=ms//1000; ms%=1000
        return f"{h:02}:{m:02}:{s:02},{ms:03}"
    parts=[]
    for i,(a,b,txt) in enumerate(CUES,1):
        parts.append(f"{i}\n{ts(a)} --> {ts(b)}\n{txt}\n")
    (OUT/"product-economics-explainer.srt").write_text("\n".join(parts),encoding="utf-8")

def make_music():
    sr=48000
    n=int(DURATION*sr)
    t=np.arange(n)/sr
    audio=np.zeros(n,dtype=np.float32)
    chords=[(130.81,164.81,196.00),(146.83,174.61,220.00),(110.00,146.83,164.81),(98.00,130.81,164.81)]
    bar=4.0
    for bi,start in enumerate(np.arange(0,DURATION,bar)):
        freqs=chords[bi%len(chords)]
        a=int(start*sr); b=min(n,int((start+bar)*sr)); local=np.arange(b-a)/sr
        env=np.minimum(1,local/.8)*np.minimum(1,(bar-local)/1.0)
        tone=sum(np.sin(2*np.pi*f*local) for f in freqs)/len(freqs)
        audio[a:b]+=0.06*tone*env
    audio*=np.minimum(1,t/1.2)*np.minimum(1,(DURATION-t)/2.0)
    pcm=np.int16(np.clip(audio,-1,1)*32767)
    import wave
    with wave.open(str(ASSETS/"music.wav"),"wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())

def render():
    OUT.mkdir(exist_ok=True); PREVIEWS.mkdir(exist_ok=True)
    for sec,name in [(2.5,"style-opening.png"),(44.5,"style-mechanism.png"),(98.0,"style-payoff.png")]:
        render_frame(sec).save(PREVIEWS/name)
    write_srt(); make_music()
    silent=OUT/"picture.mp4"
    cmd=["ffmpeg","-nostdin","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-","-an","-c:v","libx264","-preset","medium","-crf","18","-pix_fmt","yuv420p",str(silent)]
    p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    assert p.stdin
    for i in range(FRAMES):
        p.stdin.write(render_frame(i/FPS).tobytes())
    p.stdin.close()
    if p.wait()!=0: raise RuntimeError("video render failed")
    mix=OUT/"mix.wav"
    subprocess.run(["ffmpeg","-nostdin","-v","error","-y","-i",str(ASSETS/"narration.wav"),"-i",str(ASSETS/"music.wav"),"-filter_complex","[0:a]aresample=48000,aformat=channel_layouts=stereo[voice];[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.22[bed];[voice][bed]amix=inputs=2:duration=first,alimiter=limit=0.84[m]","-map","[m]","-c:a","pcm_s24le",str(mix)],check=True)
    final=OUT/"product-economics-explainer.mp4"
    subprocess.run(["ffmpeg","-nostdin","-v","error","-y","-i",str(silent),"-i",str(mix),"-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","192k","-ar","48000","-movflags","+faststart",str(final)],check=True)

if __name__=="__main__":
    render()
