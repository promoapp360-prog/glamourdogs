"""Rende le migrazioni ripetibili: su Replit la pubblicazione può aver già copiato tabelle e colonne
nel database di produzione. Eseguilo dopo ogni `npm run db:generate`."""
import glob, re
for p in sorted(glob.glob('migrations/*.sql')):
    s = open(p).read()
    s = re.sub(r'CREATE TABLE "', 'CREATE TABLE IF NOT EXISTS "', s)
    s = re.sub(r'CREATE UNIQUE INDEX "', 'CREATE UNIQUE INDEX IF NOT EXISTS "', s)
    s = re.sub(r'CREATE INDEX "', 'CREATE INDEX IF NOT EXISTS "', s)
    s = re.sub(r'ADD COLUMN "', 'ADD COLUMN IF NOT EXISTS "', s)
    s = re.sub(r'(?<!BEGIN )(ALTER TABLE "\w+" ADD CONSTRAINT [^;]+;)',
               lambda m: 'DO $$ BEGIN ' + m.group(1) + ' EXCEPTION WHEN duplicate_object THEN NULL; END $$;', s)
    open(p, 'w').write(s)
