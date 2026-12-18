-- Stammdaten der Sanktionslisten und Nachweise zu Sperrschritten (SAP-Termin 18.12.2026).

-- CreateTable
CREATE TABLE "RegisterSanctionList" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "regulator" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegisterSanctionList_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RegisterSanctionList_code_key" ON "RegisterSanctionList"("code");

-- CreateTable
CREATE TABLE "RegisterAttachment" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "step" "RegisterStepKey" NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'application/octet-stream',
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegisterAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RegisterAttachment_partnerId_step_idx" ON "RegisterAttachment"("partnerId", "step");

-- AddForeignKey
ALTER TABLE "RegisterAttachment" ADD CONSTRAINT "RegisterAttachment_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "RegisterPartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Beispiel-Listen aus dem Termin mit SAP.
INSERT INTO "RegisterSanctionList" ("id", "code", "name", "regulator", "description", "updatedAt") VALUES
    ('seed-list-acl', 'ACL', 'Australia Consolidated List', 'Australien', '', CURRENT_TIMESTAMP),
    ('seed-list-cmic', 'CMIC', 'Chinese Military Industrial Complex', 'US', '', CURRENT_TIMESTAMP),
    ('seed-list-ctl', 'CTL', 'Canada List', 'Kanada', '', CURRENT_TIMESTAMP),
    ('seed-list-erl', 'ERL', 'End-User Requiring License', 'US', 'Kürzel im Termin als „ERL“ bzw. „RRL“ verstanden, mit SAP bestätigen.', CURRENT_TIMESTAMP),
    ('seed-list-eoru', 'EORU', 'Executive Order Russia', 'US', '', CURRENT_TIMESTAMP),
    ('seed-list-eus', 'EUS', 'European Union Sanctions List', 'EU', '', CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

-- Alle Listen, die im Register schon vorkommen, damit bestehende Kunden weiter funktionieren.
-- Bezeichnung = bisheriger Name, Regulator bleibt leer und wird in der Administration nachgetragen.
INSERT INTO "RegisterSanctionList" ("id", "code", "name", "updatedAt")
SELECT 'migrated-' || md5(used.code), used.code, used.code, CURRENT_TIMESTAMP
FROM (
    SELECT DISTINCT trim("list") AS code FROM "RegisterClassification"
    UNION SELECT DISTINCT trim(unnest("sanctionsLists")) FROM "RegisterPartner"
    UNION SELECT DISTINCT trim("sanctionsList") FROM "RegisterPartner"
) AS used
WHERE used.code <> ''
  AND used.code <> 'Nicht angegeben (CSV)'
  AND used.code !~* '^\s*ets\s*-?\s*\d+\s*$'
ON CONFLICT ("code") DO NOTHING;
