# Deploy su Plesk (sito + ordini-api + database)

Tre pezzi, tutti sullo stesso Plesk:

| Pezzo | Cos'è | Dove |
| --- | --- | --- |
| Sito | app Node (Astro standalone) | dominio principale, es. `www.aldoprestera.it` |
| `ordini-api` | app Node (Express + Prisma) | sottodominio dedicato, es. `api.aldoprestera.it`: Plesk (Passenger) rende le app raggiungibili solo tramite un dominio. È protetta dal `ORDINI_API_TOKEN` (tutte le route tranne `/health`) |
| Database | MariaDB/MySQL di Plesk | database `aldop` |

Il bot WhatsApp (`whatsapp-bot/`) **non** si installa su Plesk (serve Chromium e un telefono collegato): senza di lui le comande partono comunque via email.

## Rilascio del 2026-12-19 (piccolo: prezzi, home e SEO)

Dopo quello del 16/12. **Cosa va online**: Margherita 5 € e Marinara 4 € (con le due senza glutine); home senza prezzi sulle pizze in evidenza; titoli e descrizioni con «Aversa», dati strutturati `Restaurant`, `robots.txt` e `sitemap.xml`; link «Ordina online» e «Prenota un tavolo» nel footer. **Nessuna migration, nessuna variabile nuova.**

1. Pacchetti: come nella sezione sotto (`npm run build` con le variabili vuote, poi `python scripts/pack-plesk.py`).
2. **API**: carica `ordini-api.zip`, **NPM install**, `run prisma:generate`, `run build`, **Restart App**, `/health`. (Serve solo per il seed nuovo: i prezzi non cambiano nel DB finché non fai il punto 3.)
3. **Menù**: `run db:menu-aggiorna` (prova). Devono risultare **solo 4 prezzi cambiati**: Margherita 4→5, Marinara 5→4 e le due senza glutine; nessun nuovo, nessun disattivato. Se è così: `run db:menu-aggiorna -- --applica`. Se vedi altro, fermati.
4. **Sito**: elimina `dist` (non `.data/` né `.env`), carica ed estrai `aldo-prestera-sito.zip`, **NPM install**, poi **Restart App** (senza riavvio `/ordina` e `/prenota` danno 500).
5. Prove: la home non mostra prezzi sulle tre pizze; `/ordina` mostra Margherita 5,00 e Marinara 4,00; `https://aldoprestera.it/robots.txt` e `/sitemap.xml` rispondono; vista sorgente della home con `application/ld+json`.
6. Poi: invia `https://aldoprestera.it/sitemap.xml` in Google Search Console e allinea la scheda Google Business Profile (indirizzo, telefono, orari).

## Rilascio del 2026-12-16 (aggiornamento del sito già online)

Questa sezione è per l'aggiornamento; le sezioni numerate più sotto servono per un'installazione da zero.

**Cosa va online** (rispetto al primo deploy del 2026-11-12): prenotazione tavoli (`/prenota`, sezione in home, pannello), orari prenotabili impostati da Aldo, sconti (pannello, `/ordina`, comanda), nuovi listini di fritti e bevande, menù a hamburger nel pannello.

### Prima di iniziare

- [x] **Email (SMTP)**: variabili del sito impostate (confermato il 2026-12-16).
- [ ] **Orario tranquillo**: aggiorna quando nessuno sta ordinando, perché le app si riavviano e per qualche minuto il sito non risponde. La mattina, prima delle 12:00, va bene.
- [x] **Backup del database** (phpMyAdmin → `aldop` → Esporta) in `backup/<data>/db/`.
- [x] **Copia delle cartelle** `/ordini-api-app` e `/sito-app` in `backup/<data>/plesk/`.

`backup/` e `deploy/` stanno nella radice della repo e **non** vanno su git (il dump contiene dati dei clienti).

### 1. Pacchetti (sul PC di sviluppo)

```bash
cd aldo-prestera
npm run build
python scripts/pack-plesk.py
```

In `deploy/<data>/` (radice della repo): `ordini-api.zip` e `aldo-prestera-sito.zip`.

### 2. Prima l'API (`/ordini-api-app`)

Va aggiornata **prima del sito**: il sito nuovo ha bisogno delle route nuove, quello vecchio funziona anche con l'API nuova.

1. Carica `ordini-api.zip` ed estrailo sovrascrivendo. Non toccare `.env` e le variabili.
2. **NPM install**.
3. Da «Run script», uno alla volta (nel campo **non** si scrive `npm`, lo aggiunge Plesk):
   - `run prisma:generate`
   - `run build`
   - `run db:deploy` — applica le migration mancanti. Dal dump del 2026-12-16 risultano già applicate fino a `20261210100000_orari_prenotazioni`: è attesa solo `20261216100013_sconti_prodotto`, che aggiunge solo colonne.
4. **Restart App**, poi apri `https://api.aldoprestera.it/health`.

### 3. Menù: **saltare**

**Non lanciare `db:menu-aggiorna -- --applica`.** Dal dump del 2026-12-16 il menù online ha già prezzi e prodotti giusti, e in più ha 55 descrizioni (ingredienti) e la pizza «Zucca a modo mio» che nel seed non ci sono: applicando andrebbero persi. La prova del comando **non elenca** le descrizioni che cambierebbe.

### 4. Poi il sito (`/sito-app`)

1. Elimina la cartella `dist` (**non** `.data/` né `.env`).
2. Carica ed estrai `aldo-prestera-sito.zip`.
3. **NPM install**, poi **Restart App**.

### 5. Prove sul sito vero

- [ ] Home: la fascia «Vieni a cena da noi» porta a `/prenota`.
- [ ] `/gestione` → **Orari**: controllare con Aldo settimana, intervallo e anticipo **prima** di annunciare le prenotazioni (la migration carica la settimana di partenza).
- [ ] Prenotazione di prova: compare nel pannello, si conferma, arriva l'email.
- [ ] `/gestione` → **Sconti**: sconta un prodotto, controlla su `/ordina` il prezzo rosso col listino barrato (il menù si aggiorna entro 60 secondi), poi togli lo sconto.
- [ ] Ordine di prova con un prodotto scontato: la comanda mostra listino, prezzo pagato e sconto. Poi rifiutalo o annullalo.
- [ ] Pannello sul telefono di Aldo: suono, schermo acceso, menù a hamburger.

### Se qualcosa va storto

Rimetti le copie delle due cartelle e riavvia le app (nell'API: `run prisma:generate`, `run build`). Il database può restare com'è: le modifiche sono solo aggiunte e il codice vecchio le ignora. Il backup serve se si è rovinato il menù (tabella `prodotto`).

### Limiti noti di questa versione

- La sezione «Le nostre pizze» in home ha prezzi fissi (`src/data/menu.ts`), diversi dal listino, e non mostra gli sconti.
- Se uno sconto cambia o scade mentre un cliente sta ordinando, non c'è un avviso: l'ordine prende il prezzo valido al momento dell'invio.
- I motivi di rifiuto delle prenotazioni e il testo della fascia in home sono da confermare con Aldo.

## 1. Preparare i pacchetti (sul PC di sviluppo)

```bash
cd aldo-prestera
npm run build
python scripts/pack-plesk.py
```

Crea in `deploy/<data>/` (radice della repo):
- `aldo-prestera-sito.zip` (`dist/` + `package.json` + lockfile)
- `ordini-api.zip` (sorgenti, `prisma/`, `scripts/`, `package.json` + lockfile)

Niente `.env` vero e niente `node_modules` negli zip: si creano/installano sul server. Ogni zip contiene il suo `.env.example` (valori fittizi, elenco delle variabili): serve da promemoria per compilare le variabili nel pannello Node.js. In alternativa lo si copia in `.env` nella cartella dell'app e lo si compila (l'API lo legge da sola; per il sito è meglio il pannello). Il `ORDINI_API_TOKEN` fittizio dell'esempio **va sempre sostituito** con una stringa casuale, uguale in sito e API. Zip creati con Python (barre normali): non usare `Compress-Archive`.

## 2. Database (Plesk → Database)

1. Crea il database `aldop` (collation `utf8mb4_unicode_ci`) con un utente dedicato e una password robusta.
2. Annota la stringa: `mysql://UTENTE:PASSWORD@localhost:3306/aldop` (caratteri speciali nella password vanno codificati URL).

## 3. ordini-api (Plesk → Node.js, nuova app)

Crea prima il sottodominio `api.aldoprestera.it` (Plesk → Siti web e domini → Aggiungi sottodominio) e attiva HTTPS anche su di lui.

1. Estrai `ordini-api.zip` nella cartella dell'app.
2. Impostazioni Node.js: versione **≥ 22.12**, modalità **production**, document root = cartella dell'app, file di avvio **`app.cjs`** (ponte che carica `dist/server.js`: Passenger non gestisce bene i moduli ES con `await` di primo livello).
3. Variabili d'ambiente (nel pannello Node.js):
   - `NODE_ENV=production`
   - `DATABASE_URL=mysql://UTENTE:PASSWORD@localhost:3306/aldop`
   - `ORDINI_API_TOKEN=` stringa casuale ≥ 16 caratteri (la stessa va nel sito)
4. **NPM install** dal pannello. Prisma e TypeScript (che servono a build e migrazioni) sono tra le dipendenze normali, quindi si installano anche in modalità production.
5. Da "Run script" (o dal terminale SSH nella cartella dell'app), in ordine:
   ```bash
   npm run prisma:generate
   npm run build
   npm run db:deploy      # applica le migration (prisma migrate deploy), non cancella nulla
   npm run db:menu        # solo la prima volta: carica il menù
   ```
6. **Menù iniziale**: `npm run db:menu` carica i 101 prodotti del menù di Aldo (solo prodotti, nessun dato di fantasia; si rifiuta se la tabella non è vuota, quindi è sicuro). **Mai `db:seed`** in produzione: crea clienti e ordini finti e il comando si rifiuta comunque con `NODE_ENV=production`.
7. **Account di Aldo** (senza SSH): nelle variabili d'ambiente dell'API aggiungi `ADMIN_USERNAME`, `ADMIN_NOME` e `ADMIN_PASSWORD` (min 10 caratteri). All'avvio l'API crea l'account (o ne aggiorna la password). **Per cambiare la password** basta modificare `ADMIN_PASSWORD` nel pannello e riavviare: le sessioni aperte si chiudono. In alternativa, con SSH: `npm run admin:crea` (chiede la password a schermo). Non usare `admin:dev` in produzione. Dopo il primo accesso puoi anche togliere `ADMIN_PASSWORD` dalle variabili: l'account resta.
8. Riavvia l'app e apri `https://api.aldoprestera.it/health`: deve rispondere senza errori.

## 4. Sito (Plesk → Node.js, app sul dominio)

1. Estrai `aldo-prestera-sito.zip` nella cartella dell'app (radice del dominio o quella indicata da Plesk).
2. Node.js **≥ 22.12**, modalità production, file di avvio **`app.cjs`** (ponte che carica `dist/server/entry.mjs`).
3. Variabili d'ambiente:
   - `ORDINI_API_URL=https://api.aldoprestera.it` (indirizzo dell'API)
   - `ORDINI_API_TOKEN=` **identico** a quello dell'API
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `ORDER_FROM`, `ORDER_TO` (email delle comande e dei clienti)
   - lascia vuoti `WA_BOT_URL` / `WA_BOT_TOKEN` (niente WhatsApp)
4. **NPM install** (basta anche `--omit=dev`), poi avvia l'app.
5. Attiva HTTPS (Let's Encrypt) e forza il redirect a HTTPS: il cookie di sessione di `/gestione` è `Secure` e funziona solo su HTTPS.
6. L'app scrive in `.data/` (contatori e slot): la cartella dell'app deve essere scrivibile dall'utente di Plesk.

## 5. Prova dopo la pubblicazione

1. Home e `/ordina`: il menù si carica (viene dal DB).
2. Un ordine vero: compare in `/gestione` (login con l'account creato), si accetta, la pagina del cliente si aggiorna, arriva l'email.
3. Le azioni di `/gestione` controllano l'`Origin`: in `astro.config.mjs` sono ammessi `https://www.aldoprestera.it` e `https://aldoprestera.it` (`security.allowedDomains`), così funzionano dietro il proxy di Plesk. Se un giorno cambia il dominio, va aggiornato lì (e `site` nello stesso file). Provato in locale simulando gli header del proxy, non su Plesk vero.

## Prima di pubblicare

- I dati reali (telefono, indirizzo, orari, P.IVA, social, mappa) e i testi di `/privacy` e `/cookie` sono già nel build (2026-11-12); i testi legali vanno comunque fatti rivedere.
- `ORDINI_API_TOKEN` di produzione diverso da quello di sviluppo.
- Il sito vive su `https://aldoprestera.it` (senza `www`, che non ha record DNS): `site` in `astro.config.mjs` serve ai link e al logo delle email.

## Aggiornamenti successivi

Dopo ogni modifica: `npm run build`, `python scripts/pack-plesk.py`, ricarica lo zip sull'app interessata (sovrascrivendo; **non** toccare `.env`/variabili né `.data/`), poi:
- sito: riavvia;
- API: `npm install` (se cambia il lockfile), `npm run prisma:generate`, `npm run build`, `npm run db:deploy` (se ci sono nuove migration), riavvia. **Mai** `db:seed`.
