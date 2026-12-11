# Prompt per l'Agent di Replit

Copia e incolla questo testo nell'Agent al momento dell'import:

---

Questo progetto è già completo e testato: **non riscrivere, non rifattorizzare e non cambiare stack o struttura delle cartelle.** Fai solo questi passaggi:

1. Installa le dipendenze con `npm install`.
2. Crea/attiva il database PostgreSQL di Replit (deve esistere la variabile `DATABASE_URL`).
3. Non servono altri Secrets: chiavi push e segreto di sessione si generano da soli. Facoltativi: `ADMIN_PASSWORD` (default `Promoapp`), `CRON_SECRET`.
4. Avvia con `npm run dev` (il workflow Run è già configurato in `.replit`, porta 5000). Le migrazioni e i dati iniziali vengono applicati automaticamente al primo avvio.
5. Verifica che `GET /api/health` risponda `{"ok":true}` e che `/` mostri la pagina della tessera e `/admin` la richiesta password.
6. Per la pubblicazione usa Deploy **Autoscale** con i comandi già presenti in `.replit` (`npm run build` / `npm run start`).

Se qualcosa non parte, mostrami l'errore esatto invece di modificare il codice.
