"""Nimmt alle Ansagen aus src/voice.js auf und packt sie nach src/stimme/ (stimme.bin: MP3-Stücke hintereinander, index.json: Anfang und Länge).

Stimme: Thorsten-Voice "emotional" als Piper-Modell. Thorsten Müller hat seine Aufnahmen selbst dafür freigegeben (CC0).
Das Grundmodell, auf dem Piper aufbaut, wurde mit englischen Lessac-Aufnahmen vortrainiert: vor einer bezahlten Fassung deren Bedingungen prüfen.
Die App weist in den Einstellungen darauf hin, dass die Stimme computererzeugt ist.

Einmalig: pip install "sherpa-onnx<2" numpy scipy, dazu ffmpeg und das Modell
https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-de_DE-thorsten_emotional-medium.tar.bz2
Aufruf: python tools/stimme.py ORDNER_DES_MODELLS [ORDNER_FUER_WAV]
Nur einen Teil neu aufnehmen: ONLY='^q10|^@flo$' davor setzen (Muster für die Schlüssel). Fehlende kommen immer dazu, der Rest bleibt.
"""
import json, os, re, subprocess, sys
from multiprocessing import Pool
import numpy as np
from scipy.signal import butter, sosfilt

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MODEL = sys.argv[1]
WAV = sys.argv[2] if len(sys.argv) > 2 else None
RATE, SPEED = 22050, float(os.environ.get('SPEED', 1.0))
# Gefühl je Ansage: Nummern der Sprecher im Modell. Was hier fehlt, klingt amüsiert.
AMUSED, ANGRY, NEUTRAL, SURPRISED = 0, 1, 4, 6
MOOD = {ANGRY: 'bust bust2 idle xbust botwin', SURPRISED: 'c180 top bigout pass hermgood hermwin'}
MOOD = {k: m for m, ks in MOOD.items() for k in ks.split()}

ONES = 'null ein zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn'.split()
TENS = ' zehn zwanzig dreißig vierzig fünfzig sechzig siebzig achtzig neunzig'.split(' ')


def words(n, last=True):
    if n >= 100:
        return 'einhundert' + (words(n - 100) if n > 100 else '')
    if n < 20:
        return 'eins' if n == 1 and last else ONES[n]
    return (ONES[n % 10] + 'und' if n % 10 else '') + TENS[n // 10]


def spoken(text):
    text = re.sub(r'\d+', lambda m: words(int(m.group())), text)
    for a, b in SAY.items():
        text = re.sub(r'\b' + a + r'\b', b, text)
    return text[0].upper() + text[1:]


# Aussprache, wo die Stimme sonst danebenliegt. Alle Aufnahmen vor dem Veröffentlichen anhören oder mit einer Spracherkennung gegenprüfen:
# "Hier trifft Littler" klang zum Beispiel wie ein ganz anderer Name.
SAY = {'Triple': 'Trippel', 'Madhouse': 'Mädhaus', 'Welcome': 'Wellkam', 'welcome': 'wellkam', 'van Veen': 'van Fehn', 'Bullseye': 'Bullsai', 'Bull': 'Bullsai',
       'Checkout': 'Tscheckaut', 'Gian': 'Dschian', 'High Noon': 'Hai Nuhn', 'High Five': 'Hai Faif', 'Tops': 'Tobbs', 'Game on': 'Gäim onn', 'Ally Pally': 'Älli Pälli',
       'Rene': 'René', 'Marc': 'Mark', 'Mike': 'Maik', 'Louis': 'Luis', 'Yannick': 'Jannik', 'Volker': 'Folker', 'Uwe': 'Uhwe', 'Sven': 'Swen', 'Jana': 'Jahna', 'Alex': 'Alleks'}


def start():
    global tts, so
    import sherpa_onnx as so
    f = lambda n: os.path.join(MODEL, n)
    tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=1, vits=so.OfflineTtsVitsModelConfig(
        model=f('de_DE-thorsten_emotional-medium.onnx'), tokens=f('tokens.txt'), data_dir=f('espeak-ng-data')))))


def polish(x, sr):
    """Stille abschneiden, dann der Klang: klare Höhen und ein Hauch Raum."""
    loud = np.flatnonzero(np.abs(x) > .006 * np.abs(x).max())
    x = x[max(0, loud[0] - int(.06 * sr)):loud[-1] + int(.05 * sr)]
    x = sosfilt(butter(2, 85, 'high', fs=sr, output='sos'), x)
    x = x + .35 * sosfilt(butter(2, [2500, 7000], 'band', fs=sr, output='sos'), x)
    y = np.concatenate([x, np.zeros(int(.16 * sr))])
    wet = sosfilt(butter(2, [400, 5000], 'band', fs=sr, output='sos'), y)
    for ms, g in ((23, .08), (41, .05), (67, .03)):
        d = int(ms * sr / 1000)
        y[d:] += g * wet[:-d]
    active = np.abs(x) > .05 * np.abs(x).max()
    y = y * .13 / np.sqrt(np.mean(x[active] ** 2))
    y = np.tanh(y * 1.1) / 1.1
    n = int(.03 * sr)
    y[-n:] *= np.linspace(1, 0, n)
    return y


def record(job):
    key, text = job
    mood = NEUTRAL if key[0] == '@' else MOOD.get(key.split('.')[0], AMUSED)  # Namen einzeln sind neutral am deutlichsten
    r = tts.generate(spoken(text), sid=mood, speed=SPEED * (.88 if mood == NEUTRAL else 1))
    pcm = (polish(np.array(r.samples), r.sample_rate) * 32767).clip(-32768, 32767).astype('<i2').tobytes()
    src = ['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(r.sample_rate), '-ac', '1', '-i', '-', '-ar', str(RATE)]
    if WAV:
        subprocess.run(src + ['-y', os.path.join(WAV, key + '.wav')], input=pcm, check=True)
    return key, subprocess.run(src + ['-c:a', 'libmp3lame', '-b:a', '32k', '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '0', '-f', 'mp3', '-'], input=pcm, check=True, capture_output=True).stdout


if __name__ == '__main__':
    code = "const B=require('./src/bot.js');console.log(JSON.stringify(require('./src/voice.js').script(B.FUN.concat(B.TOP).map(b=>b.name))))"
    jobs = json.loads(subprocess.run(['node', '-e', code], cwd=ROOT, check=True, capture_output=True, text=True).stdout)
    out = lambda f: os.path.join(ROOT, 'src/stimme', f)
    only, done = os.environ.get('ONLY'), {}
    if only:
        with open(out('index.json'), encoding='utf-8') as f, open(out('stimme.bin'), 'rb') as b:
            old = b.read()
            done = {k: old[p:p + n] for k, (p, n) in json.load(f).items() if k in jobs and not re.search(only, k)}
    todo = [j for j in jobs.items() if j[0] not in done]
    with Pool(os.cpu_count(), start) as pool:
        done.update(pool.map(record, todo, chunksize=4))
    index, data = {}, b''
    for k in jobs:
        index[k] = [len(data), len(done[k])]
        data += done[k]
    os.makedirs(out(''), exist_ok=True)
    with open(out('stimme.bin'), 'wb') as f:
        f.write(data)
    with open(out('index.json'), 'w', encoding='utf-8') as f:
        json.dump(index, f, ensure_ascii=False, separators=(',', ':'))
    print(len(todo), 'aufgenommen,', len(jobs), 'Ansagen,', len(data) // 1024, 'KB')
