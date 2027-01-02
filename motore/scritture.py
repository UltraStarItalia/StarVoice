"""StarVoice - lingue con altri alfabeti: cirillico, greco, giapponese, cinese, coreano.

- dividi_parole: le parole del testo; il giapponese e il cinese non mettono spazi, quindi ogni carattere
  (o kana con i suoi kana piccoli) diventa una "parola" attaccata alla precedente, senza spazio nel .txt.
- sillabe_asiatiche: una sillaba per carattere (cinese, kana giapponesi) o per blocco coreano.
- translittera: lettere latine per l'aligner delle sillabe (che conosce solo a-z): cirillico, greco,
  kana (rōmaji) e hangul. I kanji e gli hanzi non si possono leggere senza dizionario: restano fuori,
  e se sono troppi l'aligner lascia i tempi a Whisper.
Scritto da zero per StarVoice.
"""
import re
import unicodedata

PICCOLI = set('ゃゅょぁぃぅぇぉゎャュョァィゥェォヮー〜っッ')   # si cantano attaccati al kana prima


def e_cjk(c):
    o = ord(c)
    return (0x3040 <= o <= 0x30FF or 0x3400 <= o <= 0x4DBF or 0x4E00 <= o <= 0x9FFF or 0xF900 <= o <= 0xFAFF
            or 0x31F0 <= o <= 0x31FF or 0xFF66 <= o <= 0xFF9F)


def e_hangul(c):
    return 0xAC00 <= ord(c) <= 0xD7A3


def ha_cjk(t):
    return any(e_cjk(c) for c in t)


def _unita(parola):
    """Una parola scritta senza spazi ("愛してる") -> ["愛", "し", "て", "る"]; i pezzi latini restano interi,
    la punteggiatura resta attaccata al pezzo prima."""
    out = []
    for c in parola:
        if e_cjk(c) and not (c in PICCOLI and out):
            out.append(c)
        elif out and (c in PICCOLI or not c.isalnum() or not ha_cjk(out[-1][-1:]) and not e_cjk(c) and out[-1][-1:].isalnum()):
            out[-1] += c
        elif out and not e_cjk(c) and not ha_cjk(out[-1]):
            out[-1] += c
        else:
            out.append(c)
    return out or [parola]


def dividi_parole(testo):
    """[(parola, attaccata)]: attaccata = nel .txt non va lo spazio dopo (dentro una parola giapponese o cinese)."""
    out = []
    for w in testo.split():
        if ha_cjk(w):
            pezzi = _unita(w)
            out.extend((p, i < len(pezzi) - 1) for i, p in enumerate(pezzi))
        else:
            out.append((w, False))
    return out


def espandi_parole_whisper(parole_w):
    """Le parole di Whisper con caratteri giapponesi o cinesi divise come il testo, con i tempi in parti uguali."""
    out = []
    for p in parole_w:
        if not ha_cjk(p['w']):
            out.append(p)
            continue
        pezzi = _unita(p['w'])
        d = (p['e'] - p['s']) / max(1, len(pezzi))
        for i, q in enumerate(pezzi):
            x = dict(p)
            x.update(w=q, s=p['s'] + d * i, e=p['s'] + d * (i + 1))
            out.append(x)
    return out


def sillabe_asiatiche(corpo):
    """None se la parola non è asiatica; altrimenti le sillabe (una per carattere o blocco coreano)."""
    if ha_cjk(corpo):
        return _unita(corpo)
    if any(e_hangul(c) for c in corpo):
        out = []
        for c in corpo:
            if e_hangul(c) or not out:
                out.append(c)
            else:
                out[-1] += c
        return out
    return None


# ------------------------------------------------------------------ lettere latine per l'aligner
CIRILLICO = dict(zip('абвгдежзийклмнопрстуфхцчшщъыьэюяёієїґў',
                     ['a', 'b', 'v', 'g', 'd', 'e', 'zh', 'z', 'i', 'y', 'k', 'l', 'm', 'n', 'o', 'p', 'r', 's', 't', 'u',
                      'f', 'kh', 'ts', 'ch', 'sh', 'shch', '', 'y', '', 'e', 'yu', 'ya', 'yo', 'i', 'ye', 'yi', 'g', 'u']))
GRECO = dict(zip('αβγδεζηθικλμνξοπρσςτυφχψω',
                 ['a', 'v', 'g', 'd', 'e', 'z', 'i', 'th', 'i', 'k', 'l', 'm', 'n', 'x', 'o', 'p', 'r', 's', 's', 't', 'i',
                  'f', 'ch', 'ps', 'o']))
_KANA = ('あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto '
         'なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya ゆyu よyo '
         'らra りri るru れre ろro わwa をo んn がga ぎgi ぐgu げge ごgo ざza じji ずzu ぜze ぞzo '
         'だda ぢji づzu でde どdo ばba びbi ぶbu べbe ぼbo ぱpa ぴpi ぷpu ぺpe ぽpo ゔvu '
         'ぁa ぃi ぅu ぇe ぉo ゃya ゅyu ょyo ゎwa')
KANA = {}
for voce in _KANA.split():
    KANA[voce[0]] = voce[1:]
    KANA[chr(ord(voce[0]) + 0x60)] = voce[1:]       # la stessa in katakana
_YOON = {'ゃ': 'a', 'ゅ': 'u', 'ょ': 'o'}
_INIZIALI = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h']
_VOCALI_K = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i']
_FINALI = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't']


def translittera(testo):
    """Lettere latine al posto di cirillico, greco, kana e hangul (il resto non cambia)."""
    t = unicodedata.normalize('NFC', testo.lower())
    out = []
    i = 0
    while i < len(t):
        c = t[i]
        if c in CIRILLICO:
            out.append(CIRILLICO[c])
        elif unicodedata.normalize('NFD', c)[0] in GRECO:
            out.append(GRECO[unicodedata.normalize('NFD', c)[0]])
        elif c in ('っ', 'ッ'):
            nxt = KANA.get(t[i + 1], '') if i + 1 < len(t) else ''
            out.append(nxt[:1] if nxt else '')
        elif c in ('ー', '〜'):
            out.append(out[-1][-1:] if out and out[-1] else '')
        elif c in KANA:
            r = KANA[c]
            n = t[i + 1] if i + 1 < len(t) else ''
            h = chr(ord(n) - 0x60) if n and 0x30A1 <= ord(n) <= 0x30F6 else n     # katakana -> hiragana
            if h in _YOON and r.endswith('i') and len(r) > 1:
                v = _YOON[h]
                r = (r[:-1] if r in ('shi', 'chi', 'ji') else r[:-1] + 'y') + v
                i += 1
            out.append(r)
        elif e_hangul(c):
            k = ord(c) - 0xAC00
            out.append(_INIZIALI[k // 588] + _VOCALI_K[(k % 588) // 28] + _FINALI[k % 28])
        else:
            out.append(c)
        i += 1
    return ''.join(out)
