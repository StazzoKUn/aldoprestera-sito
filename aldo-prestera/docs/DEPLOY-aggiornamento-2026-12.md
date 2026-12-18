# Deploy su Plesk: aggiornamento di dicembre 2026

Guida unica per portare online **tutto quello fatto dopo il deploy del 12/11/2026** (commit `6ac67a6`). Sostituisce `aldo-prestera/deploy/GUIDA-deploy-prenotazioni.md`, che copre solo le prenotazioni di novembre e non è nella repo.
Per la prima installazione vale `DEPLOY-plesk.md`; questa guida è per un'installazione già in funzione.

**Non fare il deploy finché non è pronto il pacchetto con il gioco «offline» di Aldo** (se arriva): conviene pubblicare tutto in un solo passaggio. I pacchetti `.zip` esistenti in `aldo-prestera/deploy/` sono **vecchi**: vanno rifatti (vedi sezione 1).

## Cosa cambia online

| Area | Novità |
| --- | --- |
| Prenotazioni | Tabelle e API per prenotare un tavolo; pagina `/prenota`, pagina di attesa `/prenotazione/<codice>`, link «Prenota» nel menu del sito e di `/ordina`. Email al cliente a ogni decisione. |
| Pannello `/gestione` | Voci **Prenotazioni** (conferma, rifiuta con motivo, annulla, promemoria tavolo) e **Orari** (impostazioni generali, settimana standard, eccezioni a calendario con i festivi italiani). |
| Orari prenotabili | Li imposta Aldo dal pannello (nel DB). L'API è l'unica fonte e rifiuta gli orari fuori regola. `reservationHours` in `site.ts` non esiste più. |
| Home e SEO | Prezzi tolti dalle pizze in evidenza della home; titoli e descrizioni con «Aversa» per home, `/ordina`, `/prenota`; dati strutturati `Restaurant`; `robots.txt` e `sitemap.xml`. |
| Menù | Margherita 5 € e Marinara 4 € (19/12). Listino pizze, fritti, bevande, birre e vini del 09/12 (PDF di Aldo); ingredienti per tutte le pizze (foto e PDF); «Zucca a modo mio»; Nutella e pizze al metro con descrizione. I prodotti usciti dal listino vengono **disattivati**, mai cancellati. |

## Migration da applicare (database)

In ordine, le applica `db:deploy` da sole (nessuna perdita di dati, solo tabelle nuove):

1. `20261125111052_prenotazioni`: tabella `prenotazione`.
2. `20261210100000_orari_prenotazioni`: impostazioni, orari settimanali ed eccezioni, con la settimana di partenza (lunedì e mercoledì solo cena; ultimo arrivo 16:00 a pranzo e 23:00 a cena).

**Nessuna nuova variabile d'ambiente** né per l'API né per il sito. Le variabili restano quelle di `DEPLOY-plesk.md` (sito: `ORDINI_API_URL`, `ORDINI_API_TOKEN`, `SMTP_*`, `ORDER_FROM`, `ORDER_TO`; API: `NODE_ENV=production`, `DATABASE_URL`, `ORDINI_API_TOKEN`).

## 0. Prima di iniziare

- [ ] Fallo **fuori dagli orari di apertura**: durante l'aggiornamento gli ordini possono non funzionare.
- [ ] Avvisa Aldo: dopo il deploy compaiono due voci nuove nel pannello.
- [ ] **Backup del database `aldop`**: Plesk → Database → Esporta dump, e scarica il file. In più, se vuoi un ritorno rapido per il menù, esporta la sola tabella `prodotto` da phpMyAdmin.
- [ ] Backup delle cartelle dell'app API e dell'app sito (comprimile da File Manager).
- [ ] Controlla le variabili del sito in Plesk (elenco sopra): devono essere **tutte compilate**. I pacchetti non contengono valori di riserva.
- [ ] `WA_BOT_URL` e `WA_BOT_TOKEN` vuote o assenti (niente WhatsApp su Plesk).

## 1. Rifare i pacchetti (sul PC di sviluppo)

Da **Git Bash**, nella cartella `aldo-prestera`, con il lavoro già committato e `git pull` fatto. Le variabili vuote impediscono di incorporare il `.env` locale (token compresi):

```bash
ORDINI_API_URL= ORDINI_API_TOKEN= SMTP_HOST= SMTP_PORT= SMTP_USER= SMTP_PASS= ORDER_FROM= ORDER_TO= WA_BOT_URL= WA_BOT_TOKEN= npm run build
python scripts/pack-plesk.py
```

Escono due pacchetti in `aldo-prestera/deploy/`:

- [aldo-prestera-sito.zip](../deploy/aldo-prestera-sito.zip): il sito (contiene `dist`).
- [ordini-api.zip](../deploy/ordini-api.zip): l'API (sorgenti, `prisma` con le migration, script del menù).

I collegamenti puntano ai file di quella cartella, ma finché non rifai i pacchetti con i comandi sopra contengono la versione **vecchia** (27/11/2026). Controlla che lo script stampi `integrità: ok` e `backslash: 0`.

Prima, in `ordini-api`: `npm run typecheck` deve passare. Nel sito `npm run build` include già `astro check`.

QR: `public/qr/` finisce nel pacchetto del sito e diventa pubblico su `https://aldoprestera.it/qr/…`. Se non lo vuoi online, sposta la cartella fuori dal progetto **prima** di fare la build.

## 2. API (prima l'API, poi il sito)

1. Carica [ordini-api.zip](../deploy/ordini-api.zip) nella cartella dell'app API ed estrailo sovrascrivendo. **Non toccare `.env`.**
2. Node.js → **NPM install**.
3. «Run script» (nel campo **non** scrivere `npm`: lo aggiunge Plesk), uno alla volta, controllando che ognuno finisca senza errori:
   1. `run prisma:generate`
   2. `run build`
   3. `run db:deploy` → applica le migration mancanti. Se una delle due è già nel database (es. quella delle prenotazioni), non viene riapplicata: va bene così, l'importante è «All migrations have been successfully applied».
4. **Restart App**.
5. Apri `https://api.aldoprestera.it/health`: deve rispondere senza errori.

**Mai** `db:seed`, `db:migrate` o `admin:dev` in produzione.
Se `db:deploy` dà errore: fermati, non riavviare, non caricare il sito, conserva il messaggio.

## 3. Menù (sempre dopo il backup)

Lo script confronta il DB con `prisma/seed/prodotti-aldo-prestera.ts` (identifica i prodotti per SKU: categoria + nome).

1. **Prova, non scrive nulla**: `run db:menu-aggiorna`. Leggi l'elenco: prezzi cambiati, nuovi, disattivati.
2. Controlla che i **disattivati** siano solo prodotti usciti dal listino. Se vedi prodotti che Aldo vende ancora, fermati. La prova **non elenca le descrizioni** (ingredienti) che cambiano: `--applica` le aggiorna comunque, e sono modifiche volute. Prezzi da aspettarsi (19/12): Margherita 4→5 e Marinara 5→4, più le due versioni senza glutine.
3. **Applica**: `run db:menu-aggiorna -- --applica`.
4. Il sito rilegge il menù ogni 60 secondi: nessun deploy del sito per il solo menù.

Nota: la pizza «Zucca Modomia» viene sostituita da «Zucca a modo mio» (nuovo SKU, il vecchio si disattiva). Gli ordini passati non cambiano (le righe d'ordine salvano nome e prezzo).
Se il menù era già stato aggiornato in parte (pizze del 09/12), la prova mostrerà solo le differenze rimaste: è normale.

## 4. Sito

1. In File Manager rinomina la cartella `dist` attuale in `dist-old`.
2. Carica [aldo-prestera-sito.zip](../deploy/aldo-prestera-sito.zip) nella cartella dell'app sito ed estrailo sovrascrivendo. Non toccare `.data/` né le variabili.
3. Node.js → **NPM install**.
4. File di avvio: `app.cjs`. **Restart App** (obbligatorio: senza riavvio `/ordina` e `/prenota` danno errore 500 finché non si riavvia).

Dopo il deploy: invia `https://aldoprestera.it/sitemap.xml` in Google Search Console e controlla che la scheda Google Business Profile abbia gli stessi dati del sito (indirizzo, telefono, orari).

## 5. Prova online

Avvisa Aldo prima: richieste e ordini compaiono nel suo pannello.

- [ ] Home e `/ordina`: il menù si carica; nelle pizze si vedono gli ingredienti; non compaiono i prodotti disattivati.
- [ ] `/prenota`: giorni e orari corrispondono alla settimana standard del pannello; per oggi non compaiono orari già passati.
- [ ] Prenotazione vera con la tua email: arriva la pagina di attesa.
- [ ] `/gestione` da un **telefono vero**: login, «Inizia servizio», suono, la richiesta compare in «Prenotazioni».
- [ ] Conferma: la pagina del cliente si aggiorna da sola e **arriva l'email**.
- [ ] Rifiuto con motivo della stessa prenotazione: arriva la seconda email.
- [ ] «Orari» nel pannello: apri Settimana, Generali ed Eccezioni; cambia un'eccezione di prova (poi eliminala) e controlla che `/prenota` la mostri.
- [ ] Un ordine di prova: arriva la comanda, lo accetti, arriva l'email al cliente. Poi chiudilo.

Elimina o chiudi le prenotazioni e gli ordini di prova.

## Se qualcosa non va

| Sintomo | Controllo |
| --- | --- |
| `/prenota` dice «Non riusciamo a caricare gli orari» | API non riavviata dopo `prisma:generate` e `build`, oppure migration non applicate (`db:deploy`) |
| Menù vuoto o «servizio non disponibile» | `ORDINI_API_URL` e `ORDINI_API_TOKEN` nel sito; API riavviata; `/health` |
| Email non inviata / comande non ricevute | variabili `SMTP_*`, `ORDER_FROM`, `ORDER_TO`; log dell'app sito |
| Le azioni di `/gestione` vengono rifiutate | il sito si apre da `https://aldoprestera.it` (controllo `Origin`) |
| L'app non parte | log di Node.js in Plesk; versione ≥ 22.12; file di avvio `app.cjs` |

## Tornare indietro

- **Sito:** elimina la nuova `dist`, rinomina `dist-old` in `dist`, riavvia.
- **API:** ripristina i file dall'archivio fatto al punto 0, poi `run prisma:generate`, `run build`, riavvia.
- **Menù:** reimporta il dump della tabella `prodotto` da phpMyAdmin (i prodotti non vengono mai cancellati, quindi basta riattivare quelli vecchi se serve).
- **Database:** le migration aggiungono solo tabelle nuove, che il codice precedente ignora: di solito non serve ripristinare il dump completo.

## Dopo il deploy

- Aggiorna `CLAUDE.md` (radice): le sezioni «Prenotazione tavoli» e «Aggiornare il menù» dicono ancora «non ancora in produzione».
- Punto aperto: il campo «Ogni (minuti)» per turno **resta** (deciso il 11/12/2026).
