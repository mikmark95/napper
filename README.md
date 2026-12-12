# Ninna

**[Apri Ninna su GitHub Pages](https://mikmark95.github.io/napper/)**

Ninna è un diario open source per registrare il sonno, i pasti e i cambi pannolino dei neonati. È pensato per il telefono e si può installare dalla schermata Home.

- **Sonno** con timer di addormentamento e risveglio, distinzione tra sonnellino e notte e conteggio delle sessioni a cavallo della mezzanotte.
- **Pasti** con timer di allattamento a sinistra o destra, indicazione dell’ultimo lato, biberon in millilitri e alimenti solidi.
- **Pannolini** bagnati, sporchi, misti o asciutti.
- **Storico** per data, filtri per attività, inserimento retroattivo, correzioni e note. Ogni bebè può avere un profilo.
- **Tendenze** a 7, 14 e 30 giorni e stime degli orari di sonno, pasto e cambio.
- **Dati locali** con backup JSON ripristinabile e CSV per fogli di calcolo. L’app funziona offline dopo il primo caricamento completo.

## Dati e stime

Il browser salva il diario localmente. Il sito pubblico ospita il codice dell’applicazione.

Su Chrome per Android e sui browser desktop compatibili, apri **Impostazioni → Sincronizza cartella** e autorizza una cartella dedicata nei documenti. Ninna aggiorna il file `ninna-diario.json` dopo ogni modifica, anche offline, mentre l’app è aperta e il permesso è attivo. Dopo aver cancellato i dati del browser, apri di nuovo **Sincronizza cartella** e seleziona la stessa cartella. Ninna cerca la copia valida più recente, comprese le esportazioni manuali di Ninna. Se serve, **Scegli cartella** permette di cambiare cartella o ricollegarla. Il browser memorizza il riferimento alla cartella in IndexedDB. Il diario nella cartella rimane un normale file JSON.

Su iPhone e sui browser privi di accesso in scrittura alle cartelle, usa **Impostazioni → Salva copia** per esportare il file. **Importa backup** accetta sia le copie JSON sia quelle TXT. Se il ripristino sostituisce un diario locale esistente, Ninna chiede conferma.

Le stime usano la mediana di almeno tre intervalli validi fra le attività registrate nei 14 giorni precedenti, fino a 12 intervalli. Per il sonno, l’intervallo parte dall’ultimo risveglio. Per pasti e cambi, parte dall’inizio dell’ultima registrazione. Sono stime descrittive per organizzare il diario.

## Sviluppo e pubblicazione

Richiede Python 3 per il server locale e Node.js 24 per i controlli. L’app gira nel browser senza installare dipendenze.

```sh
python3 -m http.server 8000 --directory site
node --test
```

L’indirizzo locale è [localhost:8000](http://localhost:8000). Il workflow GitHub Actions esegue i test e pubblica `site/` su GitHub Pages dai push su `main`. Su un fork, attiva GitHub Actions come sorgente in **Settings → Pages**, poi avvia il workflow **Pubblica Ninna** o fai un push su `main`.

## Ispirazione

- [Napper](https://napper.app/en/) per le stime del sonno dalla routine registrata.
- [Huckleberry](https://huckleberrycare.com/product/tracking) per la registrazione rapida delle attività e i riepiloghi.
- [Baby Tracker di Nighp](https://play.google.com/store/apps/details?id=com.nighp.babytracker_android) per il timer di allattamento e l’ultimo lato utilizzato.

Licenza MIT. Vedi [LICENSE](LICENSE).

Il quadrante utilizza [Timepicker UI](https://timepicker-ui.vercel.app/) 4.7.0. Il modulo, il CSS e la licenza MIT della distribuzione npm sono inclusi in `site/vendor/timepicker-ui/`.
