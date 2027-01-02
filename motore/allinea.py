"""StarVoice - mette ogni sillaba del testo al momento giusto sulla voce.

Usa l'aligner di Tune Studio (il modello MMS di Meta addestrato sul canto, CC BY-NC 4.0, uso non commerciale):
per ogni pezzetto di 20 ms dice quanto è probabile ogni lettera. Qui si cerca il percorso migliore che
attraversa tutte le lettere del testo, in ordine (allineamento forzato CTC, algoritmo di Viterbi).
Prima di ogni parola c'è un "jolly" che assorbe quello che si sente ma non è nel testo (respiri, cori, "yeah").
Idea del jolly: progetto ctc-forced-aligner. Codice scritto da zero per StarVoice.
"""
import json
import re
import unicodedata

import numpy as np

SR = 16000
CAMPIONI_FRAME = 320          # un frame ogni 20 ms
SEC_FRAME = CAMPIONI_FRAME / SR
FINESTRA_SEC = 30             # il modello lavora su 30 secondi ...
CONTESTO_SEC = 2              # ... con 2 secondi in più per parte, che poi si buttano

SILENZIO_SOTTO_FORTE_DB = 30.0
SILENZIO_MINIMO_DB = -50.0
MARGINE_FRAME = 3
CODA_SOTTO_PICCO_DB = 9.0     # la vocale tenuta finisce quando il volume scende così sotto il punto più forte della parola
CODA_ZITTO_FRAME = 4          # ... per almeno 80 ms (l'eco e il riverbero non contano come voce)
QUASI_IMPOSSIBILE = -1e4

_ECCEZIONI = {'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ø': 'o', 'đ': 'd', 'ł': 'l', 'þ': 'th', 'ð': 'd'}
_E_CANTATA = {'it': 'e', 'en': 'and', 'es': 'y', 'fr': 'et', 'de': 'und', 'pt': 'e', 'nl': 'en', 'pl': 'i', 'ro': 'si',
              'sv': 'och', 'no': 'og', 'da': 'og', 'fi': 'ja', 'cs': 'a', 'hu': 'és', 'hr': 'i', 'tr': 've', 'ru': 'i', 'uk': 'i'}


class NonAllineabile(Exception):
    pass


# ------------------------------------------------------------------ testo
def carica_vocabolario(percorso):
    """Dal vocab.json del modello: {lettera: indice} solo per le lettere, e l'indice del "vuoto"."""
    with open(percorso, encoding='utf-8') as f:
        voc = json.load(f)
    vuoto = voc.get('<blank>', voc.get('<pad>', 0))
    lettere = {k: v for k, v in voc.items() if len(k) == 1 and (k.isalpha() or k == "'")}
    return lettere, vuoto, max(voc.values()) + 1


def numeri_in_parole(testo, lingua):
    if not re.search(r'\d', testo):
        return testo
    try:
        from num2words import num2words
    except Exception:
        return testo

    def una(m):
        n = int(m.group())
        modo = 'year' if len(m.group()) == 4 and 1100 <= n <= 2099 else 'cardinal'
        for l in (lingua or 'en', 'en'):
            try:
                return ' ' + num2words(n, lang=l, to=modo) + ' '
            except Exception:
                continue
        return m.group()
    return re.sub(r'\d+', una, testo)


def romanizza(testo, lingua, lettere):
    """Le lettere che il modello conosce (a-z e apostrofo), senza accenti. 'Perché' -> 'perche'."""
    testo = numeri_in_parole(testo, lingua).replace('&', ' ' + _E_CANTATA.get(lingua, 'and') + ' ')
    import scritture
    testo = scritture.translittera(testo)      # cirillico, greco, kana, hangul -> lettere latine
    out = []
    for c in unicodedata.normalize('NFKC', testo).lower():
        if c in '’‘ʼ`´':
            c = "'"
        c = _ECCEZIONI.get(c, c)
        for b in unicodedata.normalize('NFKD', c):
            if b in lettere:
                out.append(b)
    return ''.join(out)


# ------------------------------------------------------------------ audio
def emissioni(sessione, audio, avanza=None):
    """Probabilità (logaritmo) di ogni lettera per ogni frame di 20 ms: matrice frame x classi."""
    fin = FINESTRA_SEC * SR
    ctx = CONTESTO_SEC * SR
    totale = max(1, int(np.ceil(len(audio) / CAMPIONI_FRAME)))
    lung = int(np.ceil(len(audio) / fin)) * fin
    pad = np.concatenate([np.zeros(ctx, np.float32), audio.astype(np.float32),
                          np.zeros(lung - len(audio) + ctx, np.float32)])
    tieni, salta = fin // CAMPIONI_FRAME, ctx // CAMPIONI_FRAME
    nome_in = sessione.get_inputs()[0].name
    uscite = [o.name for o in sessione.get_outputs()]
    nome_out = 'logits' if 'logits' in uscite else uscite[0]
    pezzi, n = [], lung // fin
    for k in range(n):
        x = pad[k * fin:k * fin + fin + 2 * ctx]
        lg = sessione.run([nome_out], {nome_in: x[None]})[0][0].astype(np.float32)
        lg = lg - lg.max(axis=1, keepdims=True)
        lp = lg - np.log(np.exp(lg).sum(axis=1, keepdims=True))
        pezzi.append(lp[salta:salta + tieni])
        if avanza:
            avanza(100.0 * (k + 1) / n)
    e = np.concatenate(pezzi)[:totale]
    if len(e) < totale:
        e = np.concatenate([e, np.full((totale - len(e), e.shape[1]), QUASI_IMPOSSIBILE, np.float32)])
    return e


def volume_db(audio):
    n = max(1, int(np.ceil(len(audio) / CAMPIONI_FRAME)))
    x = np.pad(audio.astype(np.float32), (0, n * CAMPIONI_FRAME - len(audio)))
    rms = np.sqrt(np.mean(x.reshape(n, CAMPIONI_FRAME) ** 2, axis=1))
    return 20 * np.log10(rms + 1e-9)


def frame_con_voce(db):
    forte = np.percentile(db, 95) if len(db) else 0
    voce = db >= max(SILENZIO_MINIMO_DB, forte - SILENZIO_SOTTO_FORTE_DB)
    if MARGINE_FRAME:
        voce = np.convolve(voce.astype(float), np.ones(2 * MARGINE_FRAME + 1), mode='same') > 0
    return voce


# ------------------------------------------------------------------ Viterbi
def percorso_migliore(lp, bersagli, vuoto):
    """Lo stato (0 = vuoto prima del primo, 2k+1 = bersaglio k, 2k+2 = vuoto dopo) per ogni frame.
    lp: frame x classi (logaritmi). Si può restare nello stesso stato, passare al successivo,
    o saltare un vuoto se le due lettere sono diverse."""
    T, N = lp.shape[0], len(bersagli)
    if N == 0:
        raise NonAllineabile('Non c\'è testo da allineare.')
    doppie = sum(1 for i in range(1, N) if bersagli[i] == bersagli[i - 1])
    if T < N + doppie:
        raise NonAllineabile('Il testo è troppo lungo per questa canzone.')
    S = 2 * N + 1
    etichetta = np.full(S, vuoto, dtype=np.int64)
    etichetta[1::2] = bersagli
    salto = np.zeros(S, dtype=bool)
    salto[3::2] = etichetta[3::2] != etichetta[1:-2:2]
    meno_inf = np.float32(-np.inf)
    punti = np.full(S, meno_inf, dtype=np.float32)
    punti[0] = lp[0, vuoto]
    punti[1] = lp[0, etichetta[1]]
    indietro = np.zeros((T, S), dtype=np.uint8)
    for t in range(1, T):
        resta = punti
        avanti = np.empty_like(punti); avanti[0] = meno_inf; avanti[1:] = punti[:-1]
        due = np.full_like(punti, meno_inf); due[2:] = punti[:-2]; due[~salto] = meno_inf
        scelte = np.stack([resta, avanti, due])
        m = np.argmax(scelte, axis=0)
        indietro[t] = m
        punti = scelte[m, np.arange(S)] + lp[t, etichetta]
    s = S - 1 if punti[S - 1] >= punti[S - 2] else S - 2
    if not np.isfinite(punti[s]):
        raise NonAllineabile('Il testo non entra nella voce.')
    stati = np.empty(T, dtype=np.int64)
    for t in range(T - 1, -1, -1):
        stati[t] = s
        s -= int(indietro[t, s])
    return stati


# ------------------------------------------------------------------ dal percorso ai tempi
def allinea(righe, lp, audio, lettere, vuoto, n_classi):
    """righe: [{'lingua':.., 'parole':[{'w':.., 'sillabe':[..]}]}]. Aggiunge 's','e' (secondi) a ogni parola e
    'tempi' [(s, e)] per sillaba, e 'conf' (0-1). lp: le emissioni del modello."""
    parole = [p for r in righe for p in r['parole']]
    for r in righe:
        for p in r['parole']:
            p['lettere'] = [romanizza(x, r.get('lingua', 'en'), lettere) for x in p['sillabe']]
    con_lettere = sum(1 for p in parole if ''.join(p['lettere']))
    if con_lettere < 0.6 * max(1, len(parole)):
        raise NonAllineabile('Questa scrittura non si può allineare (solo alfabeto latino).')
    JOLLY = n_classi
    lp = np.asarray(lp, dtype=np.float32)
    db = volume_db(audio)
    voce = frame_con_voce(db)
    T = min(len(lp), len(voce))
    lp = lp[:T].copy()
    voce = voce[:T]
    # niente lettere dove la voce tace
    colonne = [i for i in range(lp.shape[1]) if i != vuoto]
    lp[np.ix_(~voce, colonne)] = QUASI_IMPOSSIBILE
    lp = np.concatenate([lp, np.zeros((T, 1), np.float32)], axis=1)

    bersagli, padrone = [], []
    for ip, p in enumerate(parole):
        tutte = ''.join(p['lettere'])
        if not tutte:
            continue
        bersagli.append(JOLLY); padrone.append(None)
        for il, c in enumerate(tutte):
            bersagli.append(lettere[c]); padrone.append((ip, il))
    bersagli.append(JOLLY); padrone.append(None)
    stati = percorso_migliore(lp, bersagli, vuoto)

    frame_lettera = {}
    for t, s in enumerate(stati):
        if s % 2 == 1:
            k = (s - 1) // 2
            a = frame_lettera.get(k)
            frame_lettera[k] = (t, t) if a is None else (a[0], t)
    eti = np.asarray(bersagli)
    usate = np.where(stati % 2 == 1, eti[np.clip((stati - 1) // 2, 0, len(bersagli) - 1)], vuoto)
    punteggio = lp[np.arange(T), usate]

    per_parola = {}
    for k, pad in enumerate(padrone):
        if pad is None:
            continue
        a, b = frame_lettera[k]
        per_parola.setdefault(pad[0], []).append((a, b))
    for ip, p in enumerate(parole):
        sp = per_parola.get(ip)
        if not sp:
            p['s'] = None
            continue
        p['f_lettere'] = sp
        p['s'] = sp[0][0] * SEC_FRAME
        p['e'] = (sp[-1][1] + 1) * SEC_FRAME
        p['conf'] = float(np.exp(np.mean(punteggio[sp[0][0]:sp[-1][1] + 1])))

    # parole senza lettere ("&" non cantato, simboli): subito dopo la precedente
    for ip, p in enumerate(parole):
        if p['s'] is None:
            prima = next((q['e'] for q in reversed(parole[:ip]) if q.get('s') is not None), 0.0)
            dopo = next((q['s'] for q in parole[ip + 1:] if q.get('s') is not None), prima + 0.2)
            p['s'], p['e'], p['conf'], p['f_lettere'] = prima, max(prima + 0.05, min(prima + 0.15, dopo)), 0.0, []

    # la prima e l'ultima parola di una riga a volte finiscono lontane, su un respiro: le riavvicino
    for r in righe:
        pr = r['parole']
        if len(pr) >= 2:
            a, b = pr[0], pr[1]
            if b['s'] - a['e'] > 0.8:
                a['s'], a['e'], a['f_lettere'] = max(a['e'], b['s'] - 0.3), b['s'], []
            z, y = pr[-1], pr[-2]
            if z['s'] - y['e'] > 0.8:
                z['s'] = y['e']
                z['e'] = max(z['s'] + 0.3, min(z['e'], z['s'] + 2.0))
                z['f_lettere'] = []

    # la fine di una parola: le lettere durano un attimo, la vocale cantata dura finché c'è voce.
    # "Voce" qui vuol dire vicino al volume della parola stessa: la coda del riverbero (che nella voce
    # separata resta) è molto più bassa e non deve allungare l'ultima parola della riga fino alla riga dopo.
    dbv = db[:T]
    for ip, p in enumerate(parole):
        dopo = parole[ip + 1]['s'] if ip + 1 < len(parole) else T * SEC_FRAME
        f0 = max(0, min(T - 1, int(p['s'] / SEC_FRAME)))
        f = max(f0, min(T, int(p['e'] / SEC_FRAME)))
        lim = int(dopo / SEC_FRAME)
        picco = float(dbv[f0:max(f0 + 1, f)].max())
        soglia = max(SILENZIO_MINIMO_DB, picco - CODA_SOTTO_PICCO_DB)
        zitto = 0
        while f < lim and f < T:
            zitto = zitto + 1 if dbv[f] < soglia else 0
            if zitto >= CODA_ZITTO_FRAME:
                f -= zitto - 1
                break
            f += 1
        p['e'] = max(p['e'], min(dopo - 0.02, f * SEC_FRAME))

    # tempi delle sillabe: ognuna inizia con la sua prima lettera e finisce dove inizia la successiva
    for p in parole:
        n = len(p['sillabe'])
        if n == 1:
            p['tempi'] = [(p['s'], p['e'])]
            continue
        inizi, i_lett = [], 0
        for k, lett in enumerate(p['lettere']):
            if k == 0:
                inizi.append(p['s'])
            elif p['f_lettere'] and lett and i_lett < len(p['f_lettere']):
                inizi.append(max(p['f_lettere'][i_lett][0] * SEC_FRAME, inizi[-1] + 0.02))
            else:
                fatte = sum(len(x) for x in p['lettere'][:k])
                tot = max(1, len(''.join(p['lettere'])))
                inizi.append(max(p['s'] + (p['e'] - p['s']) * fatte / tot, inizi[-1] + 0.02))
            i_lett += len(lett)
        fini = inizi[1:] + [p['e']]
        p['tempi'] = [(a, max(b, a + 0.04)) for a, b in zip(inizi, fini)]

    # in ordine e senza sovrapporsi
    prec = None
    for p in parole:
        if prec is not None and p['s'] < prec['e']:
            prec['e'] = max(prec['s'] + 0.04, p['s'])
            t = prec['tempi']
            t[-1] = (t[-1][0], max(t[-1][0] + 0.02, min(t[-1][1], p['s'])))
        prec = p
    return righe
