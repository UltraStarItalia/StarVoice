# Formato dei file .txt — StarVoice txt 1.2

StarVoice legge e scrive i normali file .txt di UltraStar. In più gestisce alcune righe nuove.

| Formato | Che cos'è |
|---|---|
| UltraStar **1.0.0** | Il formato classico (UltraStar Deluxe, Vocaluxe, Performous…) |
| UltraStar **1.1.0** | Ultima versione ufficiale delle specifiche (github.com/UltraStar-Deluxe/format) |
| UltraStar **1.2.0** | Versione in preparazione: è ancora una bozza, non ufficiale |
| **StarVoice txt 1.2** | UltraStar 1.1.0 più le righe nuove qui sotto, prese dalla bozza 1.2.0 |

Il numero **1.2** non è inventato: segue quello della bozza ufficiale, che contiene già la riga `#VIDEOURL`. Così le canzoni create con StarVoice restano compatibili con gli altri programmi di oggi e con quelli che seguiranno la versione 1.2.0.

## Righe nuove

### `#VIDEOURL` — video online (dalla 0.6.0)

```
#VIDEOURL:https://www.youtube.com/watch?v=dQw4w9WgXcQ
```

- È il link di un video su YouTube. StarVoice lo mostra dietro le note **in diretta, senza scaricarlo**.
- Il video resta muto e segue l'audio della canzone (`#MP3` / `#AUDIO`). `#VIDEOGAP` vale anche per il video online.
- StarVoice accetta link di ogni tipo (`youtube.com/watch?v=`, `youtu.be/`, `shorts/`, `embed/`). Nel file scrive sempre la forma `https://www.youtube.com/watch?v=CODICE`.
- StarVoice riconosce anche la vecchia forma dei file di usdb: `#VIDEO:v=CODICE,co=...`.
- Gli altri programmi ignorano questa riga e usano `#VIDEO`, se c'è.

**Quale video usa StarVoice** (Impostazioni › Opzioni di gioco › Video da internet):

| Scelta | Cosa succede |
|---|---|
| Prima il video sul PC *(predefinita)* | Usa `#VIDEO` se il file esiste, altrimenti `#VIDEOURL` |
| Prima il video online | Usa `#VIDEOURL` se c'è, anche se hai il video sul PC |
| Mai online | Non usa mai internet: `#VIDEO` o lo sfondo |

**Limiti da sapere**

- Serve internet. Un video consuma circa 50–150 MB per canzone.
- Su alcuni video YouTube mostra la pubblicità. Durante la pubblicità il video si ferma e poi si rimette a tempo da solo.
- Chi carica un video può vietare di vederlo fuori da YouTube. In quel caso StarVoice lo dice e mostra lo sfondo.
- Se manca internet, StarVoice canta con lo sfondo (`#BACKGROUND` o la copertina).

**Dove si imposta**

- **Editor**: campo «🌐 Video YouTube» in alto. Se lo svuoti, la riga si toglie.
- **Crea canzone**: campo facoltativo «🌐 Video YouTube».
- A mano: aggiungi la riga `#VIDEOURL:` tra le intestazioni.

## `#VERSION`

Per ora StarVoice **non** scrive `#VERSION:1.2.0`. Alcuni programmi potrebbero rifiutare un file con una versione che non conoscono, e la 1.2.0 non è ancora ufficiale. Le righe nuove funzionano anche senza `#VERSION`, perché i programmi che non le conoscono le ignorano.
