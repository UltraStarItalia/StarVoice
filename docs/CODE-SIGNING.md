# Code signing policy

I programmi di StarVoice per Windows vengono firmati per dimostrare che arrivano davvero da questo progetto e che nessuno li ha modificati.

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

> Stato: richiesta inviata a SignPath Foundation, in attesa di approvazione. Finché non è approvata, i file di Windows non sono firmati.

## Cosa viene firmato
- Solo i programmi costruiti da questo repository pubblico ([UltraStarItalia/StarVoice](https://github.com/UltraStarItalia/StarVoice)) con GitHub Actions (`.github/workflows/costruisci.yml`), a partire dal codice di una versione pubblicata (tag `v…`).
- I file firmati sono quelli di Windows: l'installatore `.exe`, il pacchetto `.msi` e il programma `StarVoice.exe` al loro interno.
- Nome del prodotto: **StarVoice**; versione: quella scritta in `src-tauri/tauri.conf.json`, uguale in tutti i file della stessa versione.
- Ogni richiesta di firma viene approvata a mano, una per una.

## Ruoli
- **Autori (committer)** e **revisori**: i [membri dell'organizzazione UltraStarItalia](https://github.com/orgs/UltraStarItalia/people). Le modifiche proposte da chi non è membro vengono controllate da un membro prima di entrare nel codice.
- **Chi approva le firme**: i [proprietari dell'organizzazione UltraStarItalia](https://github.com/orgs/UltraStarItalia/people?query=role%3Aowner).

Tutti usano l'autenticazione a due fattori, sia su GitHub sia su SignPath.

## Privacy
StarVoice non manda informazioni ad altri sistemi in rete, a meno che sia l'utente a chiederlo (per esempio guardare un video di YouTube o usare il telefono come microfono nella rete di casa). Dettagli nell'[informativa sulla privacy](PRIVACY.md).
