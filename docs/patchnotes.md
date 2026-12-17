# Patchnotes Sanktionsregister

## 17.12.2026: Listenauswahl und Bedienung

- **Listennamen mit Vorschlägen:** Beim Ergänzen einer Liste (Kunde → Stammdaten → „Einstufung ändern oder Liste ergänzen“ → „Neue Liste ergänzen …“), beim Erfassen aus GTS (Neuer Datensatz) und beim Namen einer hochgeladenen Liste schlägt das Feld bekannte Listen vor: EU-Sanktionsliste, US-SDN-Liste, UK-Sanktionsliste, UN-Sanktionsliste, Schweizer Sanktionsliste (SECO) sowie alle Listen, die im Register schon vorkommen. Eigene Namen sind weiter möglich.
- **Keine ETS-Kategorie als Listenname:** Eingaben wie „ETS 4“ werden rot markiert und nicht gespeichert, auch der Server lehnt sie ab. Bestehende Listen mit solchen Namen lassen sich weiter umstufen oder entfernen.
- **Zurück-Pfeil:** Im Kopf eines Kunden steht links neben dem Namen ein Pfeil zurück zum Register.
- **Suche bleibt erhalten:** Suchbegriff, Filter und Sortierung im Register bleiben stehen, wenn man einen Kunden öffnet und zurückkommt.
- **Browser-Zurück funktioniert:** Jede Ansicht hat jetzt einen eigenen Eintrag im Browserverlauf. Der Zurück-Knopf des Browsers führt zur vorherigen Ansicht, statt die App zu verlassen.

## 17.12.2026: Kunde von einer Sanktionsliste entfernen

- **Neu:** Kunde öffnen → Tab Stammdaten → „Sanktionslisten und ETS-Kategorien“. Steht ein Kunde auf mehreren Listen, hat jede Zeile ein Papierkorb-Symbol. Nach einer Begründung (Pflicht, z. B. „Delisting laut Listenupdate vom …“) ist der Kunde nicht mehr auf dieser Liste.
- **Nachvollziehbar:** Nichts wird gelöscht. Im Einstufungsverlauf steht „Von <Liste> entfernt (zuletzt <ETS>)“ mit Begründung, im Audit-Trail „Von Sanktionsliste entfernt“, im Excel-Blatt Einstufungsverlauf „von der Liste entfernt“. Führend ist danach die Kategorie der zuletzt geänderten verbleibenden Liste.
- **Grenze:** Mindestens eine Liste bleibt. Die Aufhebung einer ganzen Sperre ist im Prototyp nicht abgebildet und mit SAP zu klären. Kommt der Kunde später wieder auf die Liste, zählt das als neue Aufnahme mit neuem Datum.
- **Technisch:** keine Datenbank-Migration; ein Entfernen ist im Verlauf an der Quelle „Entfernt: …“ erkennbar.

## 17.12.2026: Cloud-Tenants im Kunden erfassen, Fehlermeldungen sichtbar

- **Fehler:** Bei Cloud-Kunden ohne Tenant-Daten (z. B. ZimCorp) passierte bei „Erledigung bestätigen“ der Cloud-Sperre scheinbar nichts. Der Server lehnte die Bestätigung ab, die Meldung lag aber verdeckt hinter der Kopfzeile. Tenants ließen sich bisher nur per CSV-Import anlegen, sodass solche Fälle nie abgeschlossen werden konnten.
- **Neu:** Kunde öffnen → Tab Stammdaten → „Cloud: zu sperrende Tenants“. Export Control trägt Line of Business, Produkt und Tenant-ID ein (LoB-Ticket optional) und kann falsch erfasste Tenants wieder entfernen. Jede Änderung steht im Audit-Trail. Nach der Bestätigung der Cloud-Sperre lassen sich die Tenants nicht mehr ändern.
- **Partner Teams:** Fehlen die Tenants, erscheint statt „Erledigung bestätigen“ ein Hinweis, dass Export Control sie zuerst im Kunden einträgt.
- **Geändert:** Speicher- und Fehlermeldungen erscheinen jetzt oben über der Seite und sind nicht mehr verdeckt. Das gilt für alle Aktionen im Register.

## 17.12.2026: Eigene Sanktionsliste hochladen

- **Neu:** Im Listenimport (Administration → Listenimport) gibt es unter „Liste“ die Auswahl **„Eigene Datei hochladen …“**. Erlaubt sind Excel (.xlsx) und CSV (Komma oder Semikolon). Der Name der Liste ist Pflicht und wird mit dem Dateinamen vorbelegt.
- **Vorlage:** „Vorlage herunterladen“ liefert eine Excel-Datei mit den Spalten Name, Land, ETS-Kategorie (Pflicht) sowie BP-ID, ERP-ID, Region, Referenz (optional) und zwei erfundenen Beispielzeilen. Englische Überschriften und die Spalten aus dem SAP-Kundenexport (z. B. „Customer Name“, „CRM“, „ETS Category“) werden ebenfalls erkannt. „ETS 4“ wird als ETS4 gelesen.
- **Prüfung:** Zeilen ohne Name, Land oder gültige ETS-Kategorie und doppelte BP-IDs werden mit Zeilennummer angezeigt und nicht übernommen. Ohne BP-ID wird nur ein Kunde ergänzt, der schon im Register steht (Abgleich über den Namen); ein neuer Fall braucht eine BP-ID. Steht derselbe Kunde zweimal in der Datei, zählt nur der erste Eintrag.
- **Danach** wie bei der Demo-Liste: Vorschau, dann „Import übernehmen“. Der Server prüft die Einträge beim Übernehmen erneut. Im Verlauf steht als Quelle „Listenimport: <Name>, Datei <Dateiname>“.
- **Offen mit SAP:** In welchem Format liegen die Listen bei SAP vor, und welche Spalten gibt es?

## 17.12.2026: Darstellung der Online-Demo repariert

- **Fehler:** Seit dem Update auf Next.js 16.5.1 (15.12.2026) fehlten in der Online-Demo die Stilparameter der SAP-Komponenten. Navigation, Knöpfe, Tabs, Auswahllisten, Hinweisleisten und Seitenköpfe waren dadurch ungestylt, Symbole standen im Text, Kopfzeilen hatten keinen Hintergrund. Lokal mit `npm run dev` trat der Fehler nicht auf.
- **Ursache:** Der Produktions-Build mit Turbopack lädt die gemeinsame UI5-Stilvorlage mehrfach. Die Themenparameter landen in einer anderen Instanz als der, die die Komponenten verwenden.
- **Lösung:** Der Produktions-Build läuft wieder mit webpack (`next build --webpack`). `npm run dev` bleibt bei Turbopack. Ein E2E-Test prüft jetzt, dass die Navigation ihre UI5-Stile hat.

## 16.12.2026: Einstufungen je Liste, Listenimport, Abschluss der Sperre

### Neu

- **Listenimport** (Navigation: Administration → Listenimport, auch über Administration → Sperrfälle → „Weitere Sanktionsliste importieren“). Demo-Liste „UK-Sanktionsliste (Demo)“ mit sechs erfundenen Einträgen. „Liste abgleichen“ zeigt eine Vorschau, erst „Import übernehmen“ speichert. Bekannte Kunden erhalten die Liste mit eigener ETS-Kategorie, neue Treffer kommen „Zur Freigabe“ ins Register. Unten auf der Seite stehen die bisherigen Importe.
- **ETS-Kategorie je Sanktionsliste** (Kunde öffnen → Tab Stammdaten → „Sanktionslisten und ETS-Kategorien“). Ein Kunde kann mehrere Kategorien haben, eine je Liste, mit Datum, Quelle und Referenz.
- **Einstufungsverlauf** (Tab Stammdaten, unten). Wann kam der Kunde auf welche Liste, wann hat sich die Kategorie wie geändert, durch wen und aus welcher Quelle. (#63)
- **Sperrschritte nach Umstufung direkt starten** (Tab Stammdaten → „Einstufung ändern oder Liste ergänzen“ und im Listenimport). Nur bei „Sanktioniert ohne Sperre“ oder „Abgelehnt“. Ohne erneute Vier-Augen-Freigabe, die frühere Entscheidung bleibt im Audit-Trail. (#62)
- **Abschluss der Sperre** (Tab Sperrablauf). Sobald alles erledigt ist, erscheint ein grüner Hinweis mit Abschlusszeitpunkt und dem E-Mail-Entwurf „Abschlussinformation per E-Mail“ an Export Control und SCG. Im Audit-Trail steht „Sperre abgeschlossen“. (#37, BL-034)

### Geändert

- „Einstufung ändern“ arbeitet jetzt je Liste: Liste wählen, Kategorie setzen oder neue Liste mit eigener Kategorie ergänzen.
- Kopfzeile des Kunden, Registertabelle, ETS-Filter, Dashboard („Sperren nach ETS-Kategorie“), E-Mail-Entwürfe und Excel-Export zeigen alle Kategorien eines Kunden statt nur einer.
- Der Schritt „Vier-Augen-Freigabe“ zeigt bei einem Neustart nach Umstufung „Entfällt nach Umstufung“ und wer die Sperrschritte gestartet hat.
- CSV-Import schreibt einen ersten Eintrag in den Einstufungsverlauf.

### Kleine Verbesserungen

- Dashboard-Kachel „Auf mehreren Sanktionslisten“, Klick öffnet die passende Registerauswahl.
- Registersuche findet auch Sanktionslisten und Listenreferenzen (z. B. „UK“ oder „DEMO-UK-0612“).
- Excel-Export (Register und Kunde) mit zusätzlichem Blatt „Einstufungsverlauf“.
- Knopf „Nächster Fall zur Freigabe (n)“ im Tab Sperrablauf, öffnet die älteste offene Freigabe.

### Technisch

- Neue Tabelle `RegisterClassification`, Migration `20261216000000_register_classifications` (legt für bestehende Kunden je Liste einen ersten Eintrag an). Vor dem Deployment auf die gemeinsame Datenbank anwenden: `npx prisma migrate deploy`.
- Unit- und Integrationstests für Einstufung, Neustart, Abschluss und Listenimport.

### Offen

- Wer wird wann informiert, echter Versand (#64), Adresse des Embargo-Teams (#65).
- Mit SAP bestätigen: Führend ist die Kategorie der jüngsten Änderung. Neustart nach Umstufung ohne erneute Vier-Augen-Freigabe.
