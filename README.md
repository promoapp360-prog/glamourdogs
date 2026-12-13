# Fidelity Card digitale – Toelettatura Glamour Dogs

PWA mobile-first per la tessera fedeltà della **Toelettatura Glamour Dogs di Rizzi Debora** (Via Flavia 9, 34148 Trieste – P.IVA 01371540327).

- **Clienti** (`/`): inquadrano il QR in negozio, creano la tessera con nome, cognome, telefono e (facoltativo) nome del cane. Il numero di telefono è la chiave: se esiste già si entra subito. La sessione resta attiva per un anno.
  Popup guidato di installazione (Android: installazione nativa o menu ⋮; iPhone: passaggi Condividi → Aggiungi alla schermata Home; browser di Instagram/Facebook: come aprire in Safari/Chrome) e popup per attivare le notifiche dopo l'installazione.
  Tessera con timbri a zampa, QR personale, campanella notifiche, Web Push, orari con indicatore *Aperto ora / Chiuso* (fuso `Europe/Rome`), mappa, social e pulsante WhatsApp fisso.
- **Bacheca**: avvisi in evidenza in cima alla tessera (promozioni, chiusure, novità) gestiti da `/admin → Bacheca`: titolo, testo con variabili (`{nome}`, `{cane}`…), colore, date di inizio/fine facoltative, pulsante WhatsApp, ordine, mostra/nascondi e invio come notifica a tutti.
- **Avvisi al singolo cliente e appuntamenti**: dalla scheda cliente fissi data e ora dell'appuntamento, l'app propone subito la conferma (push + campanella o WhatsApp) e mostra i promemoria (giorno prima / X ore prima, automatici o manuali). Pulsante «Avviso» con messaggi pronti. Testi di promemoria e messaggi pronti si modificano in *Impostazioni → Testi degli avvisi*. Nel riquadro *Promemoria al cliente* c'è «Invia notifica adesso» e puoi programmare promemoria automatici 30 minuti / 1 ora / 2 ore / 3 ore / il giorno prima (anche più di uno).
- **Amministratrice** (`/admin`): ricerca clienti, scanner QR da fotocamera, `+1 / −1 / Riscatta premio`, storico movimenti, ultima visita, prossimo appuntamento, notifiche manuali (singolo / gruppo / tutti), 4 regole smart (assenti, vicini al premio, promemoria giorno prima, promemoria poche ore prima) in modalità manuale o automatica senza invii doppi, impostazioni complete dell'attività, logo, QR da stampare.

## Avvio su Replit

**Strada più veloce (un solo messaggio):** su replit.com apri l'**Agent**, incolla il testo di `REPLIT_AGENT_PROMPT.md` (contiene già il link del repo). L'Agent importa, crea il database e avvia: non deve scrivere codice.

**Oppure a mano (3 clic):**
1. *Create App → Import from GitHub* → `promoapp360-prog/glamourdogs`
2. Tool **Database** (icona cilindro) → crea PostgreSQL
3. **Run** — al primo avvio installa le dipendenze e crea da solo tabelle, impostazioni, chiavi push, segreto di sessione e dati di esempio. Se manca il database, la console lo dice chiaramente.

Area admin: `/admin` (link **Area gestionale** in fondo a ogni pagina) – password **`Promoapp`**. Per vederla e cambiarla dai Secrets di Replit aggiungi il Secret `ADMIN_PASSWORD`: a ogni modifica del Secret la password viene aggiornata al riavvio. Si può cambiare anche da *Impostazioni → Password area admin* (resta valida finché non modifichi il Secret).

**Pubblicazione:** *Deploy → Autoscale → Deploy* (comandi già configurati in `.replit`). Poi collega il dominio **glamourdogs.promoapp.it** in *Deploy → Settings → Link a domain* (record DNS indicati da Replit). Il QR del negozio e quello delle tessere puntano sempre a `https://glamourdogs.promoapp.it`, mai all'indirizzo Replit. Notifiche push, installazione e fotocamera funzionano solo in HTTPS sul dominio pubblicato.

### Secrets (tutti facoltativi)

| Nome | A cosa serve |
|---|---|
| `DATABASE_URL` | Impostato da Replit quando crei il database |
| `ADMIN_PASSWORD` | Password dell'area `/admin` (consigliato `Promoapp`). Se manca vale `Promoapp`. Quando cambi il valore e riavvii, la password si aggiorna |
| `SESSION_SECRET` | Firma dei cookie; se manca viene generato e salvato nel DB |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Chiavi Web Push; se mancano vengono generate e salvate nel DB |
| `CRON_SECRET` | Abilita `POST /api/cron/run` per le regole automatiche (vedi sotto) |
| `SEED_DEMO` | `false` per non creare i clienti di esempio |
| `PUBLIC_URL` | Indirizzo stampato nei QR code (default `https://glamourdogs.promoapp.it`) |

### Migrazioni del database
All'avvio l'app aggiorna da sola la struttura del database. Le migrazioni sono scritte in modo da non fallire se Replit ha già copiato colonne e tabelle nel database di produzione durante la pubblicazione.

### Regole automatiche e Autoscale

Il server controlla le regole automatiche ogni 10 minuti mentre è acceso. Con il deploy **Autoscale** il servizio va in pausa quando nessuno lo usa, quindi per avvisi puntuali:
imposta `CRON_SECRET` e crea un richiamo gratuito (es. cron-job.org) ogni 10–15 minuti verso
`https://glamourdogs.promoapp.it/api/cron/run?key=IL_TUO_CRON_SECRET` (metodo POST o GET).
Ogni cliente riceve un solo avviso per evento (stesso appuntamento, stessa assenza, stesso ciclo di tessera).

## Sviluppo locale

```bash
npm install
cp .env.example .env   # imposta DATABASE_URL
npm run dev            # http://localhost:5000
```

| Comando | Cosa fa |
|---|---|
| `npm run dev` | Server Express + Vite (una sola porta, 5000) |
| `npm run build` | Build client (`dist/public`) + server (`dist/index.js`) |
| `npm run start` | Avvio produzione |
| `npm run db:push` | Applica le migrazioni (eseguite comunque in automatico all'avvio) |
| `npm run seed` | Crea impostazioni e clienti demo se il DB è vuoto |
| `npm run check` | Controllo TypeScript |
| `npm test` | Test unitari (telefono, orari, ora legale, variabili) |
| `npx tsx tests/api.e2e.ts` | Test end-to-end dell'API su un server avviato (`BASE_URL`, `ADMIN_PIN`) |
| `npx tsx tests/push.e2e.ts` | Verifica reale dell'invio Web Push cifrato verso un finto push service (vedi intestazione del file) |
| `npm run db:generate` | Genera una nuova migrazione dopo aver modificato `shared/schema.ts` |

## Struttura

```
client/   React + Vite + Tailwind (PWA: public/sw.js, icone)
server/   Express: routes, sessioni (PostgreSQL), push, motore regole, seed
shared/   schema Drizzle, validazioni zod, orari/fuso, telefono, template messaggi
migrations/  SQL generato da drizzle-kit, applicato all'avvio
```

## Note di sicurezza

- Il numero di telefono funge da password come richiesto: comodo per i clienti, ma chi conosce il numero di un cliente può vederne la tessera (solo lettura, nessun dato sensibile oltre nome e timbri). Le modifiche ai punti sono possibili solo dall'area admin. L'accesso ha un limite di tentativi.
- Password admin salvata come hash bcrypt. Cookie `httpOnly`, `secure` in produzione.
- L'informativa privacy (`/privacy`) è un testo base: va verificata dal titolare.
- Dati demo: clienti con cognome "Demo" (numeri fittizi `+39 333 000 00xx`) e un avviso di ESEMPIO in bacheca. Eliminali dall'area admin prima dell'uso reale (oppure avvia con `SEED_DEMO=false`).

Realizzato da [PromoApp](https://promoapp.it).

## Agenda appuntamenti

Il gestionale si apre sull'**Agenda**: settimana, appuntamenti del giorno e il tasto «Prenota appuntamento»
(cliente → servizio → giorno e ora → conferma, poi il messaggio WhatsApp già scritto).

- **Servizi**: dieci già pronti, si cambiano in Altro → Servizi (nome, durata, prezzo facoltativo).
- **Più cani per cliente**: alla prenotazione si sceglie per quale cane.
- **Promemoria**: chi ha le notifiche attive lo riceve da solo; per gli altri l'Agenda mostra
  «promemoria da mandare» con il tasto WhatsApp.
- Dopo `npm run db:generate` eseguire sempre `python3 scripts/safe-migrations.py`
  (rende le migrazioni ripetibili: su Replit la pubblicazione può aver già copiato tabelle e colonne).
