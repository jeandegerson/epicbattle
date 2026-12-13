"""Render the game's shawms and tabor cue (Python, NumPy, and FFmpeg).
No samples or recordings are used. Pitches/durations follow the public-domain
transcription at https://commons.wikimedia.org/wiki/File:LhommeArme2.mid.
From the repository root: python tools/render-victory.py
"""
import subprocess
from pathlib import Path
import numpy as np

RATE, PULSE = 32000, .220
AIR = np.random.default_rng(284525)
# (onset in pulses, MIDI note number, duration in pulses); 3 pulses to a bar.
MELODY = [
    (0, 67, 2), (2, 67, 1), (3, 72, 2), (5, 72, 1), (6, 70, 1), (7, 69, 2),
    (9, 67, 3), (12, 74, 1), (13, 74, 1), (14, 67, 1), (16, 74, 1), (17, 74, 1),
    (18, 74, 1), (19, 72, 2), (21, 70, 1), (22, 69, 2), (24, 67, 3), (27, 74, 1),
    (28, 74, 1), (29, 74, 1), (30, 67, 3), (33, 79, 2), (35, 79, 1), (36, 77, 2),
    (38, 77, 1), (39, 79, 2), (41, 79, 1), (42, 74, 3), (45, 79, 2), (47, 79, 1),
    (48, 77, 2), (50, 77, 1), (51, 79, 2), (53, 79, 1), (54, 74, 2), (56, 79, 1),
    (57, 81, 2), (59, 79, 1), (60, 77, 1), (61, 76, 2), (63, 74, 3), (69, 67, 2),
    (71, 67, 1), (72, 72, 2), (74, 72, 1), (75, 70, 1), (76, 69, 2), (78, 67, 3),
    (81, 74, 1), (82, 74, 1), (83, 67, 1), (85, 74, 1), (86, 74, 1), (87, 74, 1),
    (88, 72, 2), (90, 70, 1), (91, 69, 2), (93, 67, 3),
]
LEAD_IN = .080
mix = np.zeros((int((LEAD_IN + 96 * PULSE + .8) * RATE), 2))

def place(signal, sec, pan, amp=1):
    start = round(sec * RATE)
    signal = signal[:len(mix)-start]
    mix[start:start+len(signal)] += (
        signal[:, None] * amp * np.sqrt([(1-pan)/2, (1+pan)/2])
    )

def shawm(midi, duration, reed, last=False):
    # A bright conical-bore sound: both even and odd partials, double-reed
    # formants, a tongued onset and small independent breath/pitch changes.
    t = np.arange(int((duration+.07)*RATE)) / RATE
    vib_phase = AIR.uniform(0, 6.28)
    f = 440 * 2 ** ((midi-69)/12)
    drift = AIR.uniform(-6, 7)
    vibrato = (1-np.exp(-t/.23)) * (6+reed) * np.sin(2*np.pi*5.3*t+vib_phase)
    cents = drift + vibrato - 23*np.exp(-t/.018) + 2.4*np.sin(2*np.pi*1.45*t+vib_phase)
    phase = 2*np.pi*np.cumsum(f*2**(cents/1200))/RATE
    signal = np.zeros_like(t)
    for h in range(1, min(25, int(8000/f))):
        hz = h*f
        peak = 1 + 2.0*np.exp(-((hz-1230-reed*26)/590)**2) + 1.24*np.exp(-((hz-2850)/880)**2)
        partial = peak * (1 if h % 2 else .78) / h**.94
        bloom = 1 - min(.65, h*.040)*np.exp(-t/.033)
        signal += partial * bloom * np.sin(h*phase + .12*h**1.15 + reed*.019*h)
    jaw = (1-np.exp(-t/(.013+reed*.0015)))
    pressure = (.95+.038*np.sin(2*np.pi*3.2*t+vib_phase))*(1-.16*np.minimum(1,t/max(.1,duration)))
    release = np.exp(-np.maximum(0,t-duration)/(.031 if last else .019))
    grit = AIR.normal(0,.11,len(t))
    noise = np.convolve(grit,[.2,.28,0,-.28,-.2],mode='same')
    return (.65*np.tanh(signal*.86) + noise*(.22+1.2*np.exp(-t/.025))) * jaw*pressure*release

def tabor(heavy):
    t = np.arange(round(.33*RATE))/RATE
    skin = sum((a*np.exp(-t/k)*np.sin(2*np.pi*(f*t+(.42*np.log1p(t*31)))))
               for a,f,k in [(1,103 if heavy else 176,.077),(.25,248,.036),(.11,390,.023)])
    air = AIR.normal(0,1,len(t))
    wire = np.convolve(air, [.27,.21,0,-.21,-.27], mode='same')
    return (skin*.45 + wire*np.exp(-t/(.05 if heavy else .032))*.67)*np.minimum(1,t/.002)

for i,(onset,note,length) in enumerate(MELODY):
    final=i==len(MELODY)-1
    sec = LEAD_IN + onset*PULSE + (0 if i==0 else AIR.uniform(-.006,.009))
    held = length*PULSE - (.046 if length==1 else .052)
    amp = (.71 if onset%3==0 else .59) + AIR.uniform(-.025,.025)
    place(shawm(note,held,0,final),sec,-.26,amp)
    place(shawm(note,held*.96,2,final),sec+.012,.28,amp*.48)
    # A lower reed doubles phrase pillars instead of adding modern chords.
    if length>1 and (onset%3==0 or 67<=onset<=96):
        lower = note-12 if note in (67,72,74,79) else (62 if 33<=onset<67 else 55)
        place(shawm(lower,held*.91,3,final),sec+.016,.10,.175 if final else .105)

for bar in range(32):
    sec=LEAD_IN+bar*3*PULSE
    strong = bar%4==0 or bar in (10,11,22,23,31)
    place(tabor(True),sec,.06,.37 if strong else .22)
    if bar in (3,7,10,14,18,21,23,27,30):
        for off,amp in [(1.46,.16),(1.74,.18),(2,.245)]:
            place(tabor(False),sec+off*PULSE,-.23,amp)
    elif bar!=31:
        place(tabor(False),sec+2*PULSE+AIR.uniform(-.01,.01),-.22,.13 if bar%2 else .19)

# Small stone-yard reflections, with high frequencies rolling off in the tail.
dry=mix.copy()
for delay,level,flip in [(23,.11,True),(43,.095,False),(61,.068,True),
                         (87,.054,False),(119,.043,True),(157,.028,False),
                         (181,.021,True),(229,.015,False),(282,.009,True)]:
    n=round(delay/1000*RATE)
    part=dry[:-n,::-1] if flip else dry[:-n]
    mix[n:]+=part*level
mix=np.tanh(mix*1.13)
mix[:round(.024*RATE)]*=np.linspace(0,1,round(.024*RATE))[:,None]
mix[-round(.24*RATE):]*=np.linspace(1,0,round(.24*RATE))[:,None]
mix *= .84 / (np.max(np.abs(mix)) or 1)
output=Path(__file__).resolve().parents[1]/'art'/'lhomme-arme-victory.mp3'
subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(RATE),'-ac','2',
                '-i','-','-c:a','libmp3lame','-b:a','56k','-metadata','title=L’Homme armé — Conquest',
                str(output)],input=np.int16(mix*32767).tobytes(),check=True)
