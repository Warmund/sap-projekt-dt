-- Einstufungsverlauf je Geschäftspartner und Sanktionsliste (Issue #63).
CREATE TABLE "RegisterClassification" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "by" TEXT NOT NULL,
    "list" TEXT NOT NULL,
    "ets" "EtsCategory" NOT NULL,
    "previousEts" "EtsCategory",
    "source" TEXT NOT NULL DEFAULT '',
    "reference" TEXT,
    "comment" TEXT,

    CONSTRAINT "RegisterClassification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RegisterClassification_partnerId_at_idx" ON "RegisterClassification"("partnerId", "at");

ALTER TABLE "RegisterClassification" ADD CONSTRAINT "RegisterClassification_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "RegisterPartner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bestehende Datensätze erhalten je Sanktionsliste einen ersten Eintrag mit der heutigen ETS-Kategorie.
-- Frühere Umstufungen stehen weiterhin nur im Audit-Trail.
INSERT INTO "RegisterClassification" ("id", "partnerId", "at", "by", "list", "ets", "source", "reference")
SELECT 'cls_' || md5(p."id" || '|' || l.list), p."id", p."gtsBlockedAt", p."enteredBy", l.list, p."ets", 'Bestand (Migration)',
       CASE WHEN l.list = p."sanctionsList" THEN NULLIF(p."listReference", '') END
FROM "RegisterPartner" p
CROSS JOIN LATERAL unnest(CASE WHEN cardinality(p."sanctionsLists") > 0 THEN p."sanctionsLists" ELSE ARRAY[p."sanctionsList"] END) AS l(list)
WHERE l.list <> '';
