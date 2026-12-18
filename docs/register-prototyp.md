# Register-Prototyp (UI mit Mock-Daten)

**Stand:** 17.11.2026 · Grundlage: SAP-Call vom 06.11.2026, SAP-Folien „Blocked BP Register Requirements“, Pocket Guide ETS-Kategorien (Stand Juli 2026)

## Was enthalten ist

Neue Navigationsgruppe „Sanktionsregister“ in der bestehenden Shell mit sechs Ansichten:

| Ansicht | Inhalt |
| --- | --- |
| Dashboard | Kachel „Zur Freigabe“ statt E-Mail-Hinweis, offene Sperrschritte, Cloud-Tenants, fällige Länder-Kontakte, Kennzahlen nach Monat, Sanktionsliste, Land, ETS und Schrittart |
| Register | Ergebnistabelle mit Suche über Name, BP-ID, ERP-ID und Tenant-ID. Aufklappbare Filter für Land, ETS, Sanktionsliste, Cloud, GTS-Sperrdatum und Status. Die Zeilen öffnen die Fall-Details. |
| Neuer Datensatz | Simulierter GTS-Abruf per Business Partner ID mit Vorschau, einschließlich SuccessRoom (SR) als Information |
| Detail | Vier-Augen-Freigabe mit drei Ausgängen (freigeben, sanktioniert ohne Sperre, ablehnen), Sperrschritte mit Status, Tenants, Empfänger der Benachrichtigung, E-Mail-Entwurf mit Platzhaltern, Audit-Trail |
| Nachbarabteilung | Eingeschränkte Sicht je Team, nur eigene Schritte bestätigen, „Keine Tickets vorhanden“ |
| Länder-Kontakte | General Director, Legal Head, Commercial Director je Region, manuelle Pflege, Prüfintervall 7 Tage |

## Technische Umsetzung

- Fachlogik ohne React in `lib/register/` (`types.ts`, `workflow.ts`, `mock-data.ts`).
- UI unter `app/_register/` (privater Ordner, keine eigene Route), eingebunden in `app/shell.tsx`.
- Seit 17.11.2026 liest `RegisterProvider` die Registerdaten aus PostgreSQL; Änderungen werden über authentifizierte Server Actions gespeichert. Ein Neuladen setzt den Bestand nicht zurück.
- 50 Kunden aus der bereitgestellten Test-CSV ersetzen die bisherigen Kunden-Mock-Daten. Kontakte sind zunächst leer, fehlende Tenant- und Freigabedaten werden nicht erfunden. Details: [Kundenimport](kundenimport.md).

## Annahmen und offene Punkte (mit SAP klären)

1. Reihenfolge der Sperrschritte: SAP-Folien setzen S-User an den Anfang, im Call hieß es Tickets, dann Remote, dann S-User und Cloud parallel. Kernfrage: Lassen sich Tickets noch schließen, wenn der S-User schon gesperrt ist? Im Detail pro Fall vor der Entscheidung wählbar (Variante A und B). A ist der Standard. Nach der Entscheidung verwenden alle Ansichten und der Server die gespeicherte Variante. Bei Altfällen deutet eine Ticket-Rückmeldung vor der S-User-Rückmeldung auf B hin.
2. Soll die Cloud-Sperre zuerst kommen?
3. Aus welchem SAP-System kommen Cloud-Status und Tenants?
4. Abgelehnte Datensätze: nur Audit-Trail oder eigene Liste?
5. Prüfintervall der Länder-Kontakte (Annahme: wöchentlich).

## Nächste Schritte

Die Migration und der CSV-Import sind angewendet. Mit SAP sind insbesondere die CRM-/BP-ID-Zuordnung, fehlende Tenant- und Verantwortlichkeitsdaten sowie fachliche Rollen und die verbindliche Schrittfolge abzustimmen.

## Dashboard-Anbindung (17.11.2026)

Das Register-Dashboard ist die Startansicht. Bestandszahlen, Länder-/ETS-/Listenverteilungen und historische Sperrdaten verwenden alle gespeicherten Kunden, auch noch nicht freigegebene CSV-Fälle. Offene Sperrschritte zählen nur freigegebene laufende oder wartende Schritte. Fehlende Cloud-Tenant-Daten werden als eigene Kennzahl ausgewiesen. Die Zeitachse zeigt alle vorhandenen Jahre; die Jahresauswahl wechselt auf zwölf Monate des gewählten Jahres. Kennzahlen öffnen Registerfilter für Freigaben, offene Schritte, Cloud-Datenlücken und Fälle ohne Sperre. Die Übersicht benennt die Auswahl aus dem Dashboard und bietet die Rückkehr zu allen Kunden an. Kontakte sind ab sieben Tagen oder ohne Prüfdatum fällig.

Eigene Änderungen aktualisieren das Dashboard nach erfolgreicher Speicherung. „Daten aktualisieren“ lädt den aktuellen Datenbankstand anderer Sitzungen. Keine automatische Freigabe, kein Polling und keine neuen externen Systemanbindungen.

Verifikation: Logiktests für Bestands-/Workflowtrennung, historische Monats-/Jahreswerte, Filterziele und leere Daten; Typecheck und Build erfolgreich, ESLint ohne Fehler (vier vorhandene Warnungen). Browser-Test mit temporärem Login bestätigt Startansicht, Datenbank-Kennzahlen sowie SR-/Cloud-Filter und Navigation zum Register.

## Navigation (19.11.2026)

Dashboard ersetzt Home als oberster Navigationseintrag und als Ziel des Logo-Klicks. Die separate persönliche Todo-App einschließlich Komponenten, Browser-Speicherzugriff und CSS wurde entfernt. Die Nachbarabteilungsansicht und die fachlichen Sperrschritte bleiben erhalten.

## SAP-Rückmeldungen vom 29.11. und 02.12.2026 (10.12.2026)

- **S-User-Sperre:** Nach der Freigabe nicht mehr automatisch erledigt, sondern ein manueller Schritt von Export Control. Er läuft parallel zu den anderen Sperrschritten. In der Schrittkarte öffnet „E-Mail an Embargo-Team“ einen Entwurf an `embargo-team@example.com` (Platzhalter, echte Adresse von SAP offen); danach bestätigt Export Control die Sperre. Ältere Freigaben mit automatischem Demo-Eintrag bleiben erledigt.
- **Vier-Augen-Anfrage:** Bei Fällen „Zur Freigabe“ öffnet „Freigabe per E-Mail anfordern“ einen Entwurf an alle Nutzer der Gruppe Export Kontrolle außer der erfassenden Person, mit Link auf den Datensatz. Es wird nichts automatisch versendet.
- **Einstufung ändern:** Im Tab Stammdaten lassen sich eine neue ETS-Kategorie und weitere Sanktionslisten nachtragen (z. B. ETS3 → ETS4). Keine Vier-Augen-Freigabe, keine neuen Sperrschritte; die Änderung steht im Audit-Trail. Der CSV-Platzhalter „Nicht angegeben (CSV)“ wird durch die erste echte Liste ersetzt. Historie je Einstufung und erneutes Auslösen der Sperrschritte: seit 16.12.2026 umgesetzt, siehe unten.
- **Bestandsfälle:** Neuer Status „Migriert“ (Enum-Wert `migrated`, Migration `20261210000000_register_migrated`). Fälle „Zur Freigabe“ können über „Als Bestandsfall übernehmen (Migriert)“ ohne Vier-Augen-Freigabe übernommen werden; die Sperrschritte erscheinen als „Bestandsfall“ und laufen nicht. CSV-Import mit `--migriert` legt Kunden direkt als Bestandsfälle an. Neue Dashboard-Kachel und Registerfilter „Migrierte Bestandsfälle“.
- **Offen:** echte Benachrichtigungen (Versand, Empfängerlogik von SAP). Wind-down-Perioden und Historie der Einstufungen sind inzwischen umgesetzt.

## Abstimmung mit SAP am 18.12.2026: Listen-Stammdaten, eine ETS-Kategorie, Cloud-Nachweise

- **Stammdaten der Sanktionslisten:** Tabelle `RegisterSanctionList` (Kürzel `code` eindeutig, Bezeichnung, Regulator, Beschreibung). Beim Kunden steht weiter das Kürzel in `sanctionsLists` und `RegisterClassification.list`, deshalb ist das Kürzel nur änderbar, solange keine Zuordnung und kein Verlaufseintrag darauf zeigt. Pflege unter Administration → Sanktionslisten (`app/_register/sanction-lists.tsx`), Auswahl mit Suchfeld über `SanctionListSelect` (`app/_register/list-select.tsx`, UI5 ComboBox). Der Server prüft neue Zuordnungen gegen die Stammdaten (`requireKnownLists`).
- **Eine ETS-Kategorie je Kunde:** `classify()` setzt die Kategorie des Kunden; die Liste ist der Grund (Umstufung) oder wird ergänzt. `etsCategories()` liefert nur noch `[p.ets]`. Ältere Verlaufseinträge mit Kategorie je Liste bleiben lesbar. Der Abschnitt unten zu „ETS-Kategorie je Sanktionsliste“ ist damit überholt.
- **Vier-Augen-Freigabe nach Umstufung:** Bei `sanctionedNoBlock` und `declined` setzt eine neue Kategorie `decision` auf `pending` und leert `decidedBy`, `decidedAt` und `decisionComment`. Das ersetzt den direkten Neustart aus Issue #62 (Abschnitt unten). Ältere Fälle mit „Entfällt nach Umstufung“ werden weiter so angezeigt.
- **Nachweise:** Tabelle `RegisterAttachment` (Datei als `bytea`), Upload per Server Action `uploadAttachment`, Download über `app/api/register/attachments/[id]/route.ts`. Zurzeit nur für den Schritt `cloud` (`ATTACHMENT_STEPS`); weitere Schritte lassen sich dort ergänzen.

## SAP-Feedback vom Dezember: Einstufungen je Liste, Listenimport, Abschluss (16.12.2026)

- **ETS-Kategorie je Sanktionsliste (Issue #63):** Ein Kunde kann auf mehreren Listen stehen und hat je Liste eine eigene ETS-Kategorie. Neue Tabelle `RegisterClassification` speichert jede Aufnahme auf eine Liste und jede Änderung der Kategorie (Liste, ETS, vorherige ETS, Zeitpunkt, Person, Quelle, Referenz, Kommentar). Der Tab Stammdaten zeigt „Sanktionslisten und ETS-Kategorien“ (aktueller Stand je Liste) und den „Einstufungsverlauf“ (neueste zuerst). Kopfzeile, Register, Filter, Dashboard und Excel zeigen alle Kategorien. Die Spalte `ets` am Kunden bleibt als führende Kategorie erhalten: die Kategorie der jüngsten Änderung (Annahme, mit SAP bestätigen). Die Migration legt für bestehende Datensätze je Liste einen ersten Eintrag mit der heutigen Kategorie an; frühere Umstufungen stehen weiter nur im Audit-Trail.
- **Einstufung ändern oder Liste ergänzen:** Formular im Tab Stammdaten, jetzt je Liste: vorhandene Liste wählen und neue ETS-Kategorie setzen oder eine neue Liste mit eigener Kategorie ergänzen. Ohne Vier-Augen-Freigabe.
- **Sperrschritte nach Umstufung (Issue #62):** Bei Kunden mit „Sanktioniert ohne Sperre“ oder „Abgelehnt“ gibt es beim Umstufen und beim Listenimport das Häkchen „Sperrschritte direkt starten“. Laut Absprache starten die Sperrschritte ohne erneute Vier-Augen-Freigabe; die frühere Entscheidung bleibt im Audit-Trail, der Schritt Vier-Augen-Freigabe zeigt „Entfällt nach Umstufung“.
- **Listenimport:** Neue Seite unter Administration → „Listenimport“ (auch über Administration → Sperrfälle). Demo-Liste „UK-Sanktionsliste (Demo)“ mit sechs erfundenen Einträgen in `lib/register/lists.ts`. „Liste abgleichen“ zeigt eine Vorschau ohne zu speichern: bekannte Kunden (Abgleich über BP-ID, sonst Name) erhalten die Liste mit ihrer Kategorie, neue Treffer kommen „Zur Freigabe“ ins Register. Erst „Import übernehmen“ speichert; der Server gleicht dabei erneut gegen die Datenbank ab. Die Einträge 1000611 und 1000612 passen zu den simulierten GTS-Datensätzen unter „Neuer Datensatz“. In echt käme die Zuordnung zur BP-ID aus dem Screening in SAP GTS.
- **Abschluss der Sperre (BL-034, Issue #37):** Sobald alle Sperrschritte und die Benachrichtigung bestätigt sind, steht „Sperre abgeschlossen“ im Audit-Trail. Der Sperrablauf zeigt einen Hinweis mit Abschlusszeitpunkt und einen E-Mail-Entwurf „Abschlussinformation“ an Export Control und SCG.
- **Kleinere Verbesserungen:** Dashboard-Kachel „Auf mehreren Sanktionslisten“ mit passender Registerauswahl; Registersuche findet auch Sanktionslisten und Listenreferenzen; Excel-Export mit zusätzlichem Blatt „Einstufungsverlauf“; Knopf „Nächster Fall zur Freigabe“ in der Detailansicht (älteste offene Freigabe zuerst).
- **Offen:** echte Benachrichtigungen und Empfänger (Issue #64), Adresse des Embargo-Teams (Issue #65), Bestätigung durch SAP, welche Kategorie führend ist und ob der direkte Start ohne neue Vier-Augen-Freigabe so gewollt ist.

## Eigene Sanktionsliste hochladen (17.12.2026)

Im Listenimport lässt sich neben der Demo-Liste eine eigene Excel- oder CSV-Datei hochladen. Vorlage, erkannte Spalten und Prüfregeln stehen in `lib/register/list-upload.ts` und in `docs/patchnotes.md`. Die Datei wird im Browser gelesen (`read-excel-file`, erst beim Hochladen geladen), der Server prüft die Einträge beim Übernehmen mit denselben Regeln erneut. Offen: das tatsächliche Format der Listen bei SAP.

## Cloud-Tenants manuell erfassen (17.12.2026)

Solange keine Quelle für Tenant-Daten angebunden ist, pflegt Export Control die Tenants im Kunden (Tab Stammdaten). Befehle `addTenant` und `removeTenant` in `lib/register/repository.ts`, nur bis die Cloud-Sperre bestätigt ist, mit Audit-Eintrag. Partner Teams sehen ohne Tenants einen Hinweis statt der Bestätigung. Speicher- und Fehlermeldungen des Registers liegen in `.rg-floating-status` über dem Layout, vorher verdeckte die ShellBar sie.

## Kunde von einer Liste entfernen (17.12.2026)

`removeListing` in `lib/register/workflow.ts` schreibt einen Verlaufseintrag mit `removed: true`; `currentListings` lässt die Liste danach weg. In der Datenbank steht das als Quelle mit Präfix „Entfernt: “ (`encodeSource`/`decodeSource` in `lib/register/repository.ts`), damit keine Migration nötig ist. Der Server verlangt eine Begründung und lässt die letzte Liste stehen.
