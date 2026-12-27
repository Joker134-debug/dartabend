"""Nimmt alle Ansagen aus src/voice.js auf und packt sie nach src/stimme/ (stimme.bin: MP3-Stücke hintereinander, index.json: Anfang und Länge).

Stimme: Supertonic 3 von Supertone, mitgelieferte Stimme Nummer VOICE, computererzeugt, kein echter Mensch nachgeahmt.
Lizenz OpenRAIL-M: Ergebnisse dürfen frei verwendet werden, die App muss sie als computererzeugt kennzeichnen (steht in den Einstellungen).

Einmalig: pip install "sherpa-onnx<2" numpy scipy, dazu ffmpeg und das Modell
https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2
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
VOICE, STEPS, RATE = int(os.environ.get('VOICE', 9)), 16, 24000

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
SAY = {'Sir': 'Sör', 'Madhouse': 'Mädhaus', 'Welcome': 'Wellkam', 'welcome': 'wellkam', 'Irrenhaus': 'Irren-Haus', 'van Veen': 'van Fehn', 'Bullseye': 'Bullsai', 'Checkout': 'Tscheckaut', 'Gian': 'Dschian',
       'Georg': 'Gé-org', 'Marcel': 'Marßell', 'Louis': 'Luis', 'Sophie': 'Sofie', 'Theo': 'Teo',
       'einhundertacht': 'einhundert-acht', 'einhundertzehn': 'einhundert-zehn', 'einhundertelf': 'einhundert-elf'}


def start():
    global tts, so
    import sherpa_onnx as so
    f = lambda n: os.path.join(MODEL, n)
    tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=1, supertonic=so.OfflineTtsSupertonicModelConfig(
        duration_predictor=f('duration_predictor.int8.onnx'), text_encoder=f('text_encoder.int8.onnx'), vector_estimator=f('vector_estimator.int8.onnx'),
        vocoder=f('vocoder.int8.onnx'), tts_json=f('tts.json'), unicode_indexer=f('unicode_indexer.bin'), voice_style=f('voice.bin')))))


def polish(x, sr):
    """Stille abschneiden, dann der Klang: klare Höhen, sehr kurzer Raum und eine leise Verdopplung wie aus einem Lautsprecher im Zimmer."""
    loud = np.flatnonzero(np.abs(x) > .012 * np.abs(x).max())
    x = x[max(0, loud[0] - int(.015 * sr)):loud[-1] + int(.05 * sr)]
    x = sosfilt(butter(2, 85, 'high', fs=sr, output='sos'), x)
    x = x + .35 * sosfilt(butter(2, [2500, 7000], 'band', fs=sr, output='sos'), x)
    y = np.concatenate([x, np.zeros(int(.16 * sr))])
    wet = sosfilt(butter(2, [400, 5000], 'band', fs=sr, output='sos'), y)
    for ms, g in ((13, .20), (29, .13), (47, .09), (71, .06), (103, .035)):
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
    g = so.GenerationConfig()
    g.sid, g.num_steps, g.speed, g.extra = VOICE, STEPS, 1.0, {'lang': 'de'}
    r = tts.generate(spoken(text), g)
    pcm = (polish(np.array(r.samples), r.sample_rate) * 32767).clip(-32768, 32767).astype('<i2').tobytes()
    src = ['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(r.sample_rate), '-ac', '1', '-i', '-', '-ar', str(RATE)]
    if WAV:
        subprocess.run(src + ['-y', os.path.join(WAV, key + '.wav')], input=pcm, check=True)
    return key, subprocess.run(src + ['-c:a', 'libmp3lame', '-b:a', '40k', '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '0', '-f', 'mp3', '-'], input=pcm, check=True, capture_output=True).stdout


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
