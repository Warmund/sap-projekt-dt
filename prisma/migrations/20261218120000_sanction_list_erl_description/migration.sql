-- Beschreibung der Beispiel-Liste ERL vereinheitlichen (nur, solange sie nicht in der Administration bearbeitet wurde).
UPDATE "RegisterSanctionList"
SET "description" = 'Kürzel in den Notizen nicht eindeutig (ERL oder RRL), mit SAP bestätigen.', "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'seed-list-erl' AND "updatedAt" = "createdAt";
