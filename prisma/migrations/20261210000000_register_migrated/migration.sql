-- Bestandsfälle: vor Einführung des Tools gesperrte Kunden, ohne Vier-Augen-Freigabe und ohne Sperrschritte.
-- Rein additive Änderung: bestehende Datensätze bleiben unverändert.
ALTER TYPE "RegisterDecision" ADD VALUE 'migrated';
