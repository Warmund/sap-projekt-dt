# Patchnotes Sanktionsregister

## 21.12.2026: Export je Sanktionsliste

Grundlage: Notizen aus der Abstimmung mit SAP Export Control am 18.12.2026 (Listenzuordnung je Kunde mit Filter und Export nach Liste).

- **Neu: Export aller Listen.** Administration → Sanktionslisten → „Als Excel exportieren“. Die Datei hat zwei Blätter: „Sanktionslisten“ (Kürzel, Bezeichnung, Regulator, Beschreibung, Zahl der Kunden) und „Kunden je Liste“ (eine Zeile je Liste und Kunde mit ETS, Referenz, „Auf der Liste seit“, GTS-Sperre und Status). Ist die Suche gefüllt, werden nur die gefundenen Listen exportiert.
- **Neu: Export einer Liste.** In jeder Zeile lädt das Excel-Symbol die Kunden genau dieser Liste herunter (Blätter „Kunden je Liste“, „Stammdaten“ und, falls vorhanden, „Cloud-Tenants“), z. B. `Sanktionsliste_CMIC_2026-12-21.xlsx`. Listen ohne Kunden haben das Symbol ausgegraut.
- **Neu: Kunden einer Liste anzeigen.** Ein Klick auf die Kundenzahl öffnet das Register mit Filter auf diese Liste.
- **Geändert:** Der Export im Register nimmt wie bisher die gefilterte Auswahl. Ist nach einer Liste gefiltert, steht sie im Dateinamen (`Stammdaten_CMIC_….xlsx`).
- **Hinweis:** Es zählen nur Kunden, die aktuell auf der Liste stehen. Wer von einer Liste genommen wurde, erscheint dort nicht mehr; der Verlauf bleibt im Blatt „Einstufungsverlauf“ des Register-Exports.
- **Technisch:** keine Migration. Unit-Tests für die neuen Excel-Blätter.

## 21.12.2026: I7P Control Table Board als Aufgabe der SCG

Grundlage: Notizen aus der Abstimmung mit SAP Export Control am 18.12.2026. Die I7P Control Table wird in der Realität von Hand gepflegt.

- **Geändert:** Das I7P Control Table Board (RCSC) ist kein eigener, automatisch erledigter Schritt mehr. Es gehört jetzt zur SCG, neben IRDP-Flag und BCP-Ticket, und wird wie diese einzeln bestätigt.
- **Sperrablauf:** Kunde öffnen → Tab Sperrablauf. Die Schritte heißen jetzt 3 S-User, 4 ServiceNow/SHN, 5 Benachrichtigung, 6 SCG (IRDP-Flag, BCP-Ticket, I7P Control Table Board), 7 Cloud-Sperre je LoB. SCG ist erst erledigt, wenn alle drei bestätigt sind; erst danach startet die Cloud-Sperre.
- **Partner Teams:** Unter „SCG“ erscheint je Kunde zusätzlich die Aufgabe „I7P Control Table Board in RCSC von Hand pflegen“. Die Gruppe SCG darf sie bestätigen.
- **Bestehende Fälle:** Wo I7P vor dieser Änderung automatisch abgeschlossen wurde, bleibt die Rückmeldung gültig. Neu freigegebene Fälle bestätigt die SCG von Hand.
- **Technisch:** keine Datenbank-Migration (der Schrittschlüssel `rcsc` bleibt). Unit- und Integrationstests angepasst.

## 18.12.2026: SAP-Feedback zu Sanktionslisten, Einstufung und Cloud-Nachweisen

Grundlage: Notizen aus der Abstimmung mit SAP Export Control am 18.12.2026.

- **Neu: Stammdaten der Sanktionslisten** (Navigation: Administration → Sanktionslisten, auch als Tab unter Administration). Je Liste Kürzel, Bezeichnung, Regulator und optional eine Beschreibung, mit Suche. SAP hat gut 80 Listen, Änderungen kommen etwa einmal im Quartal vor; neue Listen werden hier von Hand angelegt. Das Kürzel lässt sich nur ändern und die Liste nur löschen, solange kein Kunde sie hat. Die Migration legt die sechs Beispiel-Listen aus der Abstimmung an (ACL, CMIC, CTL, ERL, EORU, EUS) und übernimmt alle Listen, die im Register schon vorkommen (Regulator dort „[nicht gepflegt]“, bitte nachtragen).
- **Geändert: Listen nur noch aus den Stammdaten.** Beim Ergänzen einer Liste, beim Erfassen aus GTS und beim Listenimport („Sanktionsliste (Stammdaten)“) gibt es ein Suchfeld statt Freitext: Tippen filtert nach Kürzel, Bezeichnung oder Regulator, übernommen wird nur eine Liste aus den Vorschlägen. Der Server lehnt Listen ab, die nicht in den Stammdaten stehen. Bestehende Zuordnungen bleiben nutzbar. Die Demo-Liste im Listenimport legt ihren Stammdateneintrag beim Import selbst an.
- **Geändert: eine ETS-Kategorie je Kunde.** Laut SAP kommt die Kategorie aus GTS und gilt für den ganzen Kunden; die Liste ist der Grund. Kopfzeile, Register, Filter, Dashboard, E-Mails und Excel zeigen eine Kategorie. Kunde öffnen → Tab Stammdaten → „Einstufung ändern oder Liste ergänzen“: ETS-Kategorie des Kunden setzen und die Liste wählen, wegen der umgestuft wird, oder nur eine Liste ergänzen (Kategorie bleibt). Das Entfernen von einer Liste ändert die Kategorie nicht mehr. Der Einstufungsverlauf zeigt „ETS-Kategorie ETS5 → ETS4 wegen CMIC“.
- **Geändert: Vier-Augen-Freigabe nach Umstufung.** Bei „Sanktioniert ohne Sperre“ und „Abgelehnt“ schickt jede Änderung der ETS-Kategorie den Fall zurück auf „Zur Freigabe“, auch beim Listenimport. Die frühere Entscheidung bleibt im Audit-Trail („Nach Umstufung erneut zur Vier-Augen-Freigabe, bisher …“). Das Häkchen „Sperrschritte direkt starten“ entfällt. Bei laufender oder abgeschlossener Sperre wird eine Umstufung nur festgehalten.
- **Neu: Nachweis zur Cloud-Sperre.** In Partner Teams (Cloud-Sperre je LoB) und im Kunden (Tab Sperrablauf, Schritt Cloud-Sperre) lassen sich Ticket oder Bestätigung der LoB hochladen, sobald der Schritt läuft: PDF, Bild, E-Mail (.msg, .eml), Text, Word, Excel, CSV, höchstens 3 MB. Download nur angemeldet, immer als Datei. Bis zur Bestätigung der Cloud-Sperre lassen sich Nachweise wieder entfernen, danach nicht mehr. Jeder Upload steht im Audit-Trail.
- **Neu: Filter nach Line of Business und Cloud-Produkt** im Register. Die Registersuche findet jetzt auch LoB und Produkt der Tenants.
- **Technisch:** Neue Tabellen `RegisterSanctionList` und `RegisterAttachment` (Datei als `bytea` in der Datenbank), Migration `20261218000000_sanction_lists_and_attachments`. Vor dem Deployment auf die gemeinsame Datenbank anwenden: `npx prisma migrate deploy` (dazu die kleine Migration `20261218120000_sanction_list_erl_description`). Server Actions nehmen bis 4 MB an (`next.config.ts`). Download über `/api/register/attachments/<id>`. Unit- und Integrationstests für Stammdaten, Umstufung und Nachweise.
- **Offen mit SAP:** Kürzel „ERL“ oder „RRL“ (End-User Requiring License)? Vollständige Liste der gut 80 Sanktionslisten. Soll die Person, die umstuft, den Fall danach selbst freigeben dürfen? Im Prototyp gilt die Vier-Augen-Prüfung weiter gegen die Person, die den Fall angelegt hat.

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
