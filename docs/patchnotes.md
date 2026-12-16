# Patchnotes Sanktionsregister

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
