# Prompt per l'Agent di Replit

Copia e incolla questo testo nell'Agent di Replit (va bene anche come primo messaggio di un nuovo progetto):

---

Importa il repository GitHub https://github.com/promoapp360-prog/glamourdogs ed eseguilo così com'è.
È un progetto già completo e testato (Node.js + Express + React + PostgreSQL): **non riscrivere, non rifattorizzare, non cambiare stack, file di configurazione o struttura delle cartelle.**

Fai solo questo:
1. Crea il database PostgreSQL di Replit (deve esistere la variabile `DATABASE_URL`).
2. Aggiungi nei Secrets `ADMIN_PASSWORD` con valore `Promoapp` (è la password dell'area /admin).
3. Premi Run (il comando è già in `.replit`: installa le dipendenze e avvia sulla porta 5000). Migrazioni, impostazioni, chiavi push e dati di esempio si creano da soli al primo avvio. Non servono altri Secrets.
4. Verifica che `/api/health` risponda `{"ok":true}`, che `/` mostri la tessera e `/admin` chieda la password.
5. Pubblica con Deploy **Autoscale** usando i comandi già presenti in `.replit`.

Se qualcosa non parte, mostrami l'errore esatto invece di modificare il codice.
