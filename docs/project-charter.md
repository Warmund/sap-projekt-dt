# Project Charter

**Project Name:** Workflow und Datenbank für sanktionierte Geschäftspartner (SAP SE, Export Control)

**Author:** Projektteam der Frankfurt University of Applied Sciences

**Status:** Arbeitsstand, 21.12.2026

## Change log

| Author | Date | Change | Version |
| --- | --- | --- | --- |
| Agent | 21.12.2026 | Export je Sanktionsliste: Unter Administration → Sanktionslisten Excel-Export aller Listen mit ihren Kunden und je Liste; die Kundenzahl öffnet die nach Liste gefilterte Kundenübersicht. Der Register-Export nimmt die gefilterte Auswahl und nennt die Liste im Dateinamen. | 5.37 |
| Agent | 21.12.2026 | I7P Control Table Board (RCSC) nach Abstimmung mit SAP vom 18.12.2026 als manuelle Aufgabe der SCG neben IRDP-Flag und BCP-Ticket; kein eigener automatischer Schritt mehr. Sperrfolge in 3.x angepasst. | 5.36 |
| Agent | 18.12.2026 | SAP-Feedback vom 18.12.2026 umgesetzt: Stammdaten der Sanktionslisten (Kürzel, Bezeichnung, Regulator, Beschreibung) mit Auswahl statt Freitext; eine ETS-Kategorie je Kunde, die Liste nennt den Grund; jede Umstufung bei „Sanktioniert ohne Sperre“ und „Abgelehnt“ geht erneut zur Vier-Augen-Freigabe; Nachweis-Upload zur Cloud-Sperre; Register-Filter nach LoB und Cloud-Produkt. Annahmen und Risiko zur führenden Kategorie und zum Neustart ohne Freigabe ersetzt. | 5.35 |
| Agent | 17.12.2026 | Listennamen mit Vorschlägen bekannter Sanktionslisten; ETS-Kategorien als Listenname werden abgelehnt. Zurück-Pfeil im Kunden, Suche und Filter im Register bleiben erhalten, Browser-Zurück wechselt zwischen Ansichten. | 5.34 |
| Agent | 17.12.2026 | Kunde lässt sich mit Pflicht-Begründung von einer Sanktionsliste nehmen (Delisting). Der Verlauf bleibt vollständig, mindestens eine Liste bleibt; die Aufhebung einer ganzen Sperre ist offen und mit SAP zu klären. | 5.33 |
| Agent | 17.12.2026 | Cloud-Tenants lassen sich im Kunden erfassen und entfernen, bis die Cloud-Sperre bestätigt ist (Audit-Eintrag je Änderung). Ohne Tenants zeigt Partner Teams einen Hinweis statt der Bestätigung. Fehlermeldungen im Register werden über der Kopfzeile angezeigt statt verdeckt. | 5.32 |
| Agent | 17.12.2026 | Listenimport um eigene Dateien erweitert: Upload von Excel oder CSV mit Vorlage (Pflicht: Name, Land, ETS-Kategorie), Zeilenprüfung und Vorschau. Neue Fälle nur mit BP-ID; ohne BP-ID werden nur bekannte Kunden über den Namen ergänzt. Format der SAP-Listen ist mit SAP zu klären. | 5.31 |
| Agent | 17.12.2026 | Darstellungsfehler der Online-Demo seit Next.js 16.5.1 behoben: Produktions-Build mit webpack statt Turbopack (`next build --webpack`), weil Turbopack die UI5-Themenparameter nicht in die Komponenten bringt. E2E-Test prüft die Stile der Navigation. | 5.30 |
| Agent | 16.12.2026 | SAP-Feedback umgesetzt: Je Sanktionsliste eine eigene ETS-Kategorie mit Einstufungsverlauf ([Issue #63](https://github.com/Warmund/sap-projekt-dt/issues/63)). Bei „Sanktioniert ohne Sperre“ oder „Abgelehnt“ starten die Sperrschritte nach einer Umstufung auf Wunsch direkt, ohne erneute Vier-Augen-Freigabe ([Issue #62](https://github.com/Warmund/sap-projekt-dt/issues/62), Entscheidung des Teams, mit SAP zu bestätigen). Listenimport mit fiktiver Demo-Liste, Vorschau und Übernahme. Abschluss der Sperre wird im Audit-Trail festgehalten, mit E-Mail-Entwurf zur Abschlussinformation ([Issue #37](https://github.com/Warmund/sap-projekt-dt/issues/37)). Patchnotes in `docs/patchnotes.md`. | 5.29 |
| Agent | 10.12.2026 | Vier-Augen-Freigabe für Wind-down-Fälle direkt nach der Erfassung bestätigt. Ab dem erfassten Startdatum wird der freigegebene Fall als Sperraufgabe an den bestehenden Tab „Partner Teams“ übergeben. [Issue #61](https://github.com/Warmund/sap-projekt-dt/issues/61) | 5.28 |
| Agent | 10.12.2026 | Anforderung von SAP zur Wind-down-Periode in [Issue #61](https://github.com/Warmund/sap-projekt-dt/issues/61) konkretisiert. Die Erfassung ist sofort möglich, der Sperrablauf beginnt frühestens mit Fristablauf. Der Zeitpunkt der Vier-Augen-Freigabe ist offen. | 5.27 |
| Agent | 10.12.2026 | Rückmeldungen von SAP (E-Mail vom 29.11. und 02.12.2026) umgesetzt: S-User-Sperre ist ein manueller, paralleler Schritt mit E-Mail-Entwurf an das Embargo-Team (Platzhalteradresse). Vier-Augen-Freigabe kann per E-Mail-Entwurf an alle anderen Export-Control-Nutzer angefragt werden. ETS-Kategorie und weitere Sanktionslisten lassen sich ohne Vier-Augen-Freigabe nachtragen. Bestandsfälle erhalten den Status „Migriert“ ohne Freigabe und ohne Sperrschritte. Wind-down-Perioden und echte Benachrichtigungen bleiben offen. | 5.25 |
| Agent | 04.12.2026 | Projektstatus für jedes Issue verbindlich gemacht und zeitnahes Schließen nach Lieferung des Kernumfangs vereinbart. | 5.24 |
| Agent | 04.12.2026 | Push-Workflow um Playwright-E2E-Tests mit isolierter PostgreSQL-Datenbank und synthetischen Testdaten ergänzt. UI5-Ausnahme beim Wechsel zur Login-Seite als offenen Befund erfasst ([#58](https://github.com/Warmund/sap-projekt-dt/issues/58)). | 5.23 |
| Agent | 01.12.2026 | Technische Deployment-Ansicht mit Demo-Hosting und vorgesehenen SAP-Anbindungen ergänzt. | 5.22 |
| Agent | 01.12.2026 | C4-Codesicht für die Ableitung des Fallstatus aus Freigabe und Sperrschritten ergänzt. | 5.21 |
| Agent | 01.12.2026 | Container der Sollarchitektur und Komponenten der Registeranwendung in einer separaten C4-Datei dokumentiert. | 5.20 |
| Agent | 01.12.2026 | C4-Systemkontext als Sollarchitektur mit externen Datenquellen und Zielsystemen festgelegt. | 5.19 |
| Agent | 01.12.2026 | C4 als Modell für die Architekturdiagramme gewählt und den Systemkontext des MVP in Draw.io ergänzt. | 5.18 |
| Agent | 26.11.2026 | GitHub-Issue für jede größere Umsetzung und Schließen aller erledigten Issues vereinbart. | 5.17 |
| Agent | 20.11.2026 | Aus GTS übernommene Sanktionslisten können vor dem Anlegen manuell angepasst werden. | 5.16 |
| Agent | 20.11.2026 | Kundenansicht in Sperrablauf und Stammdaten aufgeteilt. Tags lassen sich bei der Erfassung und in den Stammdaten auswählen und anlegen. | 5.15 |
| Agent | 20.11.2026 | Verwaltbare Tags für Kunden eingeführt und mehrere Sanktionslisten je Geschäftspartner vorgesehen | 5.14 |
| Agent | 20.11.2026 | SR als SuccessRoom benannt und als reine Kundeninformation in Vorschau und Register angezeigt | 5.13 |
| Agent | 20.11.2026 | Erfassung neuer GTS-Fälle auf Business Partner ID mit schreibgeschützter Vorschau der simulierten Quelldaten umgestellt | 5.12 |
| Agent | 20.11.2026 | Ladeansicht für den Start ergänzt und aktuelle Registeransicht samt ausgewähltem Fall beim Neuladen beibehalten | 5.11 |
| Agent | 20.11.2026 | Drei Berechtigungsgruppen eingeführt. Export Kontrolle kann verwalten und bearbeiten, Display only liest, SCG bestätigt nur IRDP und BCP. | 5.10 |
| Agent | 20.11.2026 | Partner Teams hat wieder eine Auswahl zwischen SCG und Cloud. SCG ist erst nach separater Bestätigung von IRDP und BCP abgeschlossen. | 5.9 |
| Agent | 20.11.2026 | Partner Teams bietet eine Auswahl zwischen SCG und Cloud-Sperre je LoB. Die Anzeige verwendet die Kurzbezeichnung SCG. | 5.8 |
| Agent | 20.11.2026 | Automatischer Abschluss im Register nach Freigabe. Nur SCG und Cloud-Sperre je LoB bleiben manuell bei den Partner Teams. SCG ist erst nach separater Bestätigung von IRDP und BCP abgeschlossen. | 5.7 |
| Agent | 20.11.2026 | ServiceNow in Schritt 4 für offene Support-Tickets aufgenommen und den späteren separaten ServiceNow-Schritt entfernt | 5.6 |
| Agent | 20.11.2026 | Sammelentwürfe für offene Kundenbenachrichtigungen in die Sidebar verschoben, mit Empfängerauswahl und manueller Versandbestätigung | 5.5 |
| Agent | 20.11.2026 | Einheitliche Sperrfolge nach Freigabe mit automatischem Demo-Abschluss für S-User, SHN, RCSC, IRDP, ServiceNow, BCP und Cloud als letztem Schritt | 5.3 |
| Agent | 19.11.2026 | Deutsch und Englisch für die Oberfläche ergänzt. Die Sprache wird in den Einstellungen gewählt und im Browser gespeichert. | 5.2 |
| Agent | 19.11.2026 | Register um auf- und absteigende Sortierung für Kunden, Land, ETS, Sanktionsliste, Cloud, Sperrdatum und Status ergänzt | 5.1 |
| Agent | 19.11.2026 | Register um aufklappbare Filter für Land, ETS, Sanktionsliste, Cloud, GTS-Sperrdatum und Status ergänzt | 5.0 |
| Agent | 19.11.2026 | Vercel-Installationsbefehl versuchsweise auf npm install --no-audit --no-fund umgestellt. Build-Zeit nach dem Wechsel noch zu messen. | 4.9 |
| Agent | 19.11.2026 | Registeransicht auf Suche und Ergebnistabelle reduziert. Erfassung erfolgt über Administration. | 4.8 |
| Agent | 19.11.2026 | „Neuer Datensatz“ in die Sidebar-Gruppe „Administration“ verschoben | 4.7 |
| Agent | 19.11.2026 | Frühere Sidebar wiederhergestellt und Administration ins Profilmenü verschoben | 4.6 |
| Agent | 19.11.2026 | Mobile Registeraktionen umplatziert, Aktionslinks als Buttons ausgezeichnet und Schrittfolge pro Fall mit Sperre nach Entscheidung umgesetzt | 4.5 |
| Agent | 19.11.2026 | UI-Audit dokumentiert Risiken bei mobilen Aktionen, Link-Semantik und der fachlichen Workflow-Steuerung | 4.4 |
| Agent | 19.11.2026 | Node.js für Entwicklung und CI auf das Sicherheitsrelease 24.22.3 angehoben und als Mindestversion hinterlegt | 4.3 |
| Agent | 19.11.2026 | Sidebar nach Arbeitsablauf geordnet und Administration mit Tabs für Sperrfälle, Cloud-Tenants, Länder-Kontakte und Nutzer ergänzt | 4.2 |
| Agent | 19.11.2026 | Home und persönliche Todo-App vollständig entfernt; Dashboard ersetzt Home als oberster Navigationseintrag und Ziel des Logo-Klicks, fachliche Sperraufgaben bleiben im Register | 4.1 |
| Agent | 17.11.2026 | Register-Dashboard als Startansicht angebunden: Kundenbestand unabhängig von Freigabe, historische Jahres-/Monatsauswertung, Aktualisieren und Kacheln mit passenden Registerfiltern | 4.0 |
| Agent | 17.11.2026 | Datenabgleich aller 50 CSV-Zeilen, wiederholbarer Import, Datenbank- und Browser-Tests erfolgreich; vorhandene Next.js-Sicherheitswarnung als offenes technisches Risiko aufgenommen | 3.9 |
| Agent | 17.11.2026 | Kundenregister in bestehender Neon-Datenbank angelegt und 50 Kunden aus bereitgestellter Test-CSV importiert; persistente Registeransichten, Freigaben, Aufgaben und Audit angebunden, fehlende Fachangaben bleiben offen | 3.8 |
| Agent | 13.11.2026 | Vercel meldet GitHub-Repository als öffentlich; frühere Hobby-Beschränkung für private Repositories ist damit für den aktuellen Stand nicht einschlägig | 3.7 |
| Agent | 13.11.2026 | Separate Deployment-Action entfernt und bestehende Vercel-GitHub-Integration reaktiviert; Typecheck/Lint bleibt, Hobby-Autorenbeschränkung besteht fort | 3.6 |
| Agent | 12.11.2026 | Vercel blockiert das CLI-Deployment von Pauls Merge wegen fehlender Autorenberechtigung; Owner-Token allein genügt nicht, nächster Lauf wartet hinter blockiertem Deployment | 3.5 |
| Agent | 12.11.2026 | Automatische Vercel-Git-Deployments über vercel.json deaktiviert; GitHub Actions bleibt der Deployment-Weg, um doppelte Deployments zu vermeiden | 3.4 |
| Agent | 12.11.2026 | Deployment-Action auf jeden Push erweitert: main nach Production, andere Branches als Preview; VERCEL_TOKEN laut Nutzer hinterlegt | 3.3 |
| Agent | 12.11.2026 | Vercel-Projekt per CLI verknüpft und beide Projekt-IDs als GitHub-Secrets hinterlegt; Token-Erstellung durch fehlende Berechtigung der CLI-Anmeldung blockiert | 3.2 |
| Agent | 12.11.2026 | Production-Deployment über GitHub Actions mit Vercel-Token des Projektinhabers vorbereitet; Build in GitHub, Upload als Prebuilt-Artefakt, Secrets und Hobby-Eignung noch zu verifizieren | 3.1 |
| Agent | 30.10.2026 | Die bestehenden vier Demo-Zugänge erhalten vorläufig die technische Admin-Rolle | 3.0 |
| Agent | 30.10.2026 | Technische Admin-Rolle für Nutzerverwaltung mit Nutzerliste und Anlage weiterer Zugänge beschlossen | 2.9 |
| Agent | 30.10.2026 | Next.js- und TypeScript-ESLint-Regeln als ergänzende Prüfung in der GitHub Action festgelegt | 2.8 |
| Agent | 30.10.2026 | GitHub Action für Typecheck bei Push auf main vorgesehen; Vercel-Deployment bleibt unabhängig vom Prüfergebnis | 2.7 |
| Agent | 30.10.2026 | Todo-Demo und Dynamic-Page-Inhalt auf Nutzerwunsch entfernt; oberer Anwendungsbalken bleibt bestehen | 2.6 |
| Agent | 30.10.2026 | Startseite als Fiori Dynamic Page mit persönlicher Todo-Demo, Statusfiltern, Prioritäten und Fortschritt gestaltet; Aufgaben bleiben pro Projektzugang im lokalen Browser, ohne gemeinsame Aufgaben-Datenbank | 2.5 |
| Agent | 30.10.2026 | Login-Gestaltung an SAP-Vorlage angelehnt: SAP-Logo, responsive Anmeldekarte und deaktivierter SSO-Button als Platzhalter; keine SSO-Anbindung im MVP | 2.4 |
| Agent | 30.10.2026 | Neon-Datenbank mit Vercel und lokaler Entwicklung verbunden; Better-Auth-Migration angewendet | 2.3 |
| Agent | 30.10.2026 | Neon-PostgreSQL-Ressource im kostenlosen Tarif eingerichtet; Verbindung und Auth-Migration werden vorbereitet | 2.2 |
| Agent | 30.10.2026 | Better-Auth-Anmeldung und PostgreSQL-Migration vorbereitet; Datenbankeinrichtung und vollständiger Login-Test stehen aus | 2.1 |
| Agent | 30.10.2026 | Better Auth als Authentifizierungsbibliothek für die individuelle Demo-Anmeldung festgelegt | 2.0 |
| Agent | 30.10.2026 | Benutzername und Passwort als Anmeldeverfahren für individuelle Demo-Zugänge festgelegt | 1.9 |
| Agent | 30.10.2026 | Individuelle App-Anmeldung mit Authentifizierungsbibliothek und SAP-nah gestaltetem Login als MVP-Richtung festgehalten; konkrete Bibliothek und Rollen bleiben offen | 1.8 |
| Agent | 16.10.2026 | Template auf das SAP-Projekt angepasst und Projektnamen gesetzt | 0.2 |
| Agent | 23.10.2026 | Technische Randbedingungen, lokalen Docker-Betrieb und Mock-Daten statt GTS-API ergänzt | 0.3 |
| Agent | 23.10.2026 | Nichtziel ergänzt: kein echter E-Mail-Versand im MVP | 0.4 |
| Agent | 25.10.2026 | Meetingrhythmus und Einschränkung für externe Systemabfragen aus dem SAP-Kick-off aufgenommen | 0.5 |
| Agent | 27.10.2026 | Charter anhand aller Mitschriften und Jettes vorgeschlagener Deliverables und Timeline vollständig konsolidiert | 0.6 |
| Agent | 27.10.2026 | Bearbeitbares Architekturdiagramm als Bestandteil der Solution-Design-Dokumentation ergänzt | 0.7 |
| Agent | 29.10.2026 | Vercel Web Analytics für Seitenaufrufe im zentralen Anwendungslayout aufgenommen | 1.7 |
| Agent | 29.10.2026 | Technisches Grundgerüst um UI5-ShellBar mit dem Namen SAP-Project-DT ergänzt; Inhaltsfläche bleibt leer | 1.6 |
| Agent | 29.10.2026 | Issue #51: Next.js-Grundgerüst mit UI5 vorbereitet; Startseite auf Nutzerwunsch vollständig ohne sichtbare Inhalte | 1.5 |
| Agent | 29.10.2026 | Architektur-Spec #50 in vier abhängige Umsetzungstickets #51–#54 aufgeteilt und GitHub-Projekt 2 (sap-project-infra) zugeordnet | 1.4 |
| Agent | 29.10.2026 | Eine gemeinsame Datenbank für Entwicklung und Demo zur Vereinfachung festgelegt; Architektur-Spec vorbereitet | 1.3 |
| Agent | 29.10.2026 | Demo-Zugang ohne Vercel-Konto und automatisches Deployment vom Hauptbranch festgelegt | 1.2 |
| Agent | 29.10.2026 | SAP-Zugriff auf die Demo, getrennte gemeinsame Entwicklungsdatenbank und möglichst kostenlosen Datenbanktarif festgelegt | 1.1 |
| Agent | 29.10.2026 | Demo-Zugriff für ausgewählte Personen und möglichst kostenloser Vercel-Tarif als Architekturziele ergänzt | 1.0 |
| Agent | 29.10.2026 | Vercel und externes PostgreSQL als geplante Demo-Infrastruktur statt Docker Compose festgelegt | 0.9 |
| Agent | 29.10.2026 | Requirements-Backlog als GitHub-Issues und PI-/Sprint-Planung im GitHub-Projekt festgelegt; fachliche Abstimmungsfragen erhalten ein eigenes Label | 0.8 |

## 1 Project Purpose or Justification

SAP Export Control prüft Geschäftspartner gegen relevante Sanktionslisten. Wird ein Geschäftspartner gesperrt, müssen abhängig von Produkten und Verträgen mehrere interne Folgeaktivitäten ausgeführt werden. Die heutige Koordination über E-Mails und getrennte Excel-Dateien verursacht Medienbrüche, unklare Zuständigkeiten, eingeschränkte Transparenz und Risiken für die Datenqualität.

Das Projekt konzipiert und entwickelt einen demonstrierbaren Stand-alone-MVP, der den Workflow der Folgeaktivitäten und ein zentrales Register für sanktionierte Geschäftspartner verbindet. Der MVP soll die fachliche Idee sichtbar und testbar machen und als Grundlage für die Diskussion einer späteren SAP-integrierten Lösung dienen.

### 1.1 Project Statement of Work

Das Projekt umfasst zwei fachliche Säulen:

1. workflowartige Kommunikation zwischen Export Control und beteiligten Teams mit Aufgaben, Benachrichtigungen, Rückmeldungen sowie Transparenz über offene und erledigte Schritte;
2. eine zentrale Datenbank für sanktionierte Geschäftspartner mit Sperrdatum, Sperrgrund, Status, Zuständigkeiten, Suche und Dashboard.

Key Deliverables:

- mit SAP abgestimmtes Processflow-Diagramm;
- Solution Design einschließlich konzeptioneller SAP-Zielanbindung;
- priorisierter Product Backlog;
- implementierte Workflow-Lösung und Datenbank mit synthetischen Mock-Daten;
- Statistik beziehungsweise Dashboard;
- Testfälle, Testergebnisse und dokumentierte Korrekturen;
- technische Dokumentation und Endanwenderdokumentation.

Der MVP verwendet keine echte SAP-GTS-Verbindung und keine echten SAP-, Kunden-, Sanktions- oder personenbezogenen Daten. Eine spätere Integration wird lediglich konzeptionell beschrieben.

### 1.2 Measurable Project Objectives and Related Success Criteria

Das Projekt gilt als erfolgreich, wenn:

- der Processflow die automatischen und manuellen Schritte, Benachrichtigungen, Rückmeldungen, gegebenenfalls erforderliche Vier-Augen-Prüfungen und die Abschlussinformation beschreibt;
- das Solution Design den festgelegten Technologie-Stack, den Stand-alone-MVP und die für eine spätere SAP-Umgebung benötigten Integrationen dokumentiert;
- Workflow und Datenbank mit synthetischen Mock-Daten demonstrierbar implementiert sind;
- offene und erledigte Folgeaktivitäten nachvollziehbar angezeigt und bearbeitet werden können;
- das Dashboard die noch mit SAP zu vereinbarenden Kennzahlen ausgibt; als Beispiele wurden Zeitraum, Sperrgrund und Land genannt;
- definierte Testfälle durchgeführt und ihre Ergebnisse dokumentiert sind;
- technische Dokumentation und Endanwenderdokumentation zum Projektabschluss vorliegen.

Quantitative Zielwerte für Zeitersparnis, Datenqualität oder Kostenreduktion sind bislang nicht vereinbart.

### 1.3 Other Success Criteria

- Die [Container- und Komponentenansichten](architektur-soll-ebene-2-3.drawio) zeigen den Aufbau des Registers und vertiefen die Registeranwendung.
- Die [Codesicht der Workflow-Regeln](architektur-soll-ebene-4.drawio) erläutert, wie sich aus den einzelnen Sperrschritten der Fallstatus ergibt.
- Die [technische Architektur](technische-architektur.svg) zeigt die Laufzeitumgebungen, Datenverbindungen und vorgesehenen SAP-Anbindungen.

- Der [C4-Systemkontext der Sollarchitektur](architektur-mvp.drawio) zeigt Fachrollen, externe Datenquellen und die vorgesehenen Schnittstellen für Sperrmaßnahmen, Identität und Benachrichtigungen. Die konkreten Quellsysteme für Tenant- und Kontaktdaten sind mit SAP zu klären.

- Der MVP vermittelt ein SAP-nahes und für die Abschlusspräsentation verständliches Zielbild.
- Export Control und beteiligte Teams können Zuständigkeiten und Bearbeitungsstände nachvollziehen.
- Nicht implementierte produktive Integrationen sind klar von der demonstrierten Lösung abgegrenzt.
- Offene fachliche Entscheidungen werden transparent dokumentiert und nicht durch unbelegte Annahmen ersetzt.
- SAP erhält bei der Abschlusspräsentation Gelegenheit zu Feedback.

## 2 Assumptions and Constraints

- Die gemeinsame Umsetzung ist ein schneller, demonstrierbarer MVP beziehungsweise POC, keine produktive SAP-Lösung.
- Neue GTS-Fälle werden über die Business Partner ID gesucht. Das Register zeigt die Quelldaten vor dem Anlegen zur Vier-Augen-Freigabe an. Aus GTS übernommene Sanktionslisten können dabei manuell angepasst werden. Der MVP simuliert den Abruf mit zwei Testfällen. SuccessRoom ist ein verwaltbares Tag und ändert weder Freigabe noch Sperrschritte. Export Kontrolle kann Tags bei der Erfassung und im Reiter Stammdaten der Kundenansicht anlegen und zuordnen. Der Sperrablauf hat einen eigenen Reiter. Geschäftspartner können mehreren Sanktionslisten angehören. Die spätere Anbindung an SAP GTS wird im Solution Design betrachtet.
- Es werden ausschließlich synthetische Mock-Daten verwendet.
- Der technische Stack ist Next.js 16 mit TypeScript, UI5 Web Components for React, Prisma 7 und PostgreSQL 18.
- Die Internet-Demo soll dem Projektteam und ausgewählten SAP-Ansprechpersonen zugänglich sein; Vercel soll möglichst im kostenlosen Tarif genutzt werden. Ein Vercel-Konto darf für Besucher nicht erforderlich sein; die konkrete Zugriffsschutzlösung ist offen. Änderungen am Hauptbranch sollen automatisch deployt werden.
- Die Oberfläche des MVP ist auf Deutsch und Englisch verfügbar. Die Sprachwahl gilt pro Browser und ist auch vor der Anmeldung verfügbar.
- Für den MVP ist eine individuelle App-Anmeldung mit Benutzername und Passwort, Better Auth und einer SAP-nah gestalteten Login-Oberfläche mit SAP-Logo und responsiver Anmeldekarte vorgesehen. Ein deaktivierter SSO-Button dient als sichtbarer Platzhalter ohne Funktion. Echtes SAP-SSO bleibt eine spätere Integrationsmöglichkeit.
- Home und die persönliche Todo-App sind entfernt. Das Register-Dashboard ist Startansicht und oberster Navigationseintrag; ein Klick auf das Logo führt ebenfalls dorthin. Fachliche Sperrschritte bleiben Bestandteil des Registers.
- GitHub Actions prüft TypeScript, ESLint und die Browserabläufe mit Playwright bei jedem Branch-Push. Der Playwright-Job startet den Next.js-Produktionsbuild mit einer eigenen PostgreSQL-Datenbank und synthetischen Importdaten. Deployments erfolgen unabhängig davon über die bestehende Vercel-GitHub-Integration mit `Warmund/sap-projekt-dt`: `main` nach Production, andere Branches als Preview. Die separate Deployment-Action wurde entfernt und `git.deploymentEnabled` wieder aktiviert. Die dafür zuvor angelegten GitHub-Secrets werden nicht mehr benötigt.
- Alle angemeldeten Nutzer können das Register und die Nutzerliste lesen. Die Gruppe Export Kontrolle darf Daten, Prozessschritte und Zugänge verwalten. Display only hat ausschließlich Lesezugriff. SCG (Support Compliance Group) kann zusätzlich IRDP, BCP und das I7P Control Table Board unter Partner Teams bestätigen.
- Bestehende technische Admin-Zugänge behalten ihre Rechte als Export Kontrolle. Bisherigen Standardzugängen wird Display only zugeordnet.
- Die Demo wird direkt auf Vercel mit extern verwaltetem PostgreSQL geplant. Eine Neon-Ressource im kostenlosen Tarif wurde mit dem Vercel-Projekt `project-dt-sap` und der lokalen Entwicklung verbunden; die Better-Auth-Migration wurde angewendet. Entwicklung und Demo nutzen eine einzige gemeinsame Datenbank; Schemaänderungen und Resets werden im Team abgestimmt.
- Das Sanktionsregister wird seit 17.11.2026 in derselben Neon-Datenbank wie die Anmeldung gespeichert. Die bereitgestellte Kunden-Test-CSV liefert 50 Datensätze mit 13 Spalten. CRM wird für die bestehende BP-ID-Ansicht verwendet; diese fachliche Zuordnung bleibt zu bestätigen. Nicht enthaltene Freigaben, Tenant-IDs, konkrete Sanktionslisten und verantwortliche Personen werden nicht erfunden. Der Import setzt keine Aufgabenerledigung voraus. Mapping und Importnachweise stehen in `docs/kundenimport.md`.
- Die Administration ist über das Profilmenü erreichbar und bündelt geplante Datenprodukte für GTS-Sperrfälle und Cloud-Tenants. Die Pflege der Länder-Kontakte bleibt bis zur Klärung von Quelle und Zugriff manuell. Änderungen an Zugängen sind der Gruppe Export Kontrolle vorbehalten.
- Das Dashboard ist die Startansicht nach der Anmeldung. Bestandskennzahlen berücksichtigen alle Kunden, Workflowkennzahlen ausschließlich tatsächlich freigegebene Schritte. Historische Sperrdaten werden nach Jahr beziehungsweise Monat ausgewertet; Kacheln öffnen die passende Registerauswahl. Andere Nutzeränderungen können mit „Daten aktualisieren“ nachgeladen werden. Beim Neuladen im Browser bleibt die geöffnete Ansicht einschließlich eines ausgewählten Falls erhalten.
- Vier-Augen-Prüfung neuer Registereinträge und Versionsprüfung bei konkurrierenden Änderungen werden serverseitig durchgesetzt. Der Server prüft die Gruppenberechtigung für jede Registeränderung.
- Wind-down-Fälle können sofort erfasst und im Vier-Augen-Prinzip freigegeben werden. Vor dem erfassten Startdatum bleiben die Sperrschritte zurückgestellt. Ab diesem Datum erscheinen die fälligen Aufgaben für freigegebene Fälle im Tab „Partner Teams“. Maßgeblich ist der Kalendertag in Europe/Berlin. [Issue #61](https://github.com/Warmund/sap-projekt-dt/issues/61)
- Es gilt eine feste Folge nach der Vier-Augen-Freigabe: S-User (automatischer Abschluss im MVP), offene Support-Tickets in ServiceNow prüfen und schließen, danach SHN aktivieren, Benachrichtigung, SCG mit IRDP-Flag im Launchpad, BCP-Ticket und I7P Control Table Board in RCSC (von Hand gepflegt, laut SAP am 18.12.2026) und zuletzt Cloud-Sperre je LoB für Cloud-Kunden. Nur SCG und Cloud-Sperre je LoB bleiben manuell bei den Partner Teams. SCG ist erst nach separater Bestätigung von IRDP, BCP und I7P abgeschlossen. Das Register schließt alle anderen Schritte nach Freigabe automatisch ab. Partner Teams bietet eine Auswahl zwischen SCG und Cloud-Sperre je LoB. Die tatsächliche Ausführung in externen Systemen bleibt außerhalb der Demo.
- Ein Geschäftspartner kann auf mehreren Sanktionslisten stehen, hat aber genau eine ETS-Kategorie; sie kommt aus SAP GTS (mit SAP am 18.12.2026 bestätigt). Die Liste nennt den Grund einer Einstufung. Jede Aufnahme auf eine Liste und jede Änderung der Kategorie wird im Einstufungsverlauf mit Zeitpunkt, Person, Quelle und Liste gespeichert.
- Die Sanktionslisten (bei SAP gut 80, selten Änderungen) werden als Stammdaten mit Kürzel, Bezeichnung, Regulator und Beschreibung gepflegt. Kunden werden nur Listen aus den Stammdaten zugeordnet; eine Schnittstelle zum Abgleich der Listen mit SAP GTS ist nicht Bestandteil des MVP. Je Liste lassen sich die zugeordneten Kunden anzeigen und als Excel exportieren.
- Weitere Sanktionslisten werden über einen Listenimport mit Vorschau abgeglichen. Bekannte Kunden erhalten die Liste mit ihrer Kategorie, neue Treffer kommen zur Vier-Augen-Freigabe ins Register. Im MVP steht dafür eine fiktive Demo-Liste zur Verfügung; in der Zielarchitektur liefert das Screening in SAP GTS die Zuordnung zur Business Partner ID.
- Export Control kann einen Kunden mit Begründung von einer Liste nehmen; der Eintrag bleibt im Einstufungsverlauf. Mindestens eine Liste bleibt bestehen, weil die Aufhebung einer Sperre (Entsperren in GTS, S-User, Cloud) noch nicht fachlich geklärt ist. Diese Grenze ist eine Annahme des Teams.
- Neben der Demo-Liste kann Export Control eigene Listen als Excel- oder CSV-Datei hochladen (Vorlage mit Pflichtspalten Name, Land, ETS-Kategorie). Ohne BP-ID werden nur bereits erfasste Kunden über den Namen ergänzt; das tatsächliche Format der SAP-Listen ist noch offen.
- Ändert sich die ETS-Kategorie eines Kunden mit „Sanktioniert ohne Sperre“ oder „Abgelehnt“, geht der Fall erneut zur Vier-Augen-Freigabe, unabhängig vom Grund (SAP, 18.12.2026). Die frühere Entscheidung bleibt im Audit-Trail. Bei laufender oder abgeschlossener Sperre wird die Umstufung nur festgehalten.
- Zur Cloud-Sperre können Tickets oder Bestätigungen der LoBs als Datei (höchstens 3 MB) im Register abgelegt werden. Die Ablage erfolgt im MVP in der Datenbank; ein Dokumentenmanagementsystem ist nicht angebunden.
- Eine Sperre gilt als abgeschlossen, wenn alle Sperrschritte und die Benachrichtigung bestätigt sind. Der Abschluss wird im Audit-Trail festgehalten; die Abschlussinformation an die Beteiligten erfolgt als E-Mail-Entwurf.
- Unter „Benachrichtigungen“ können mehrere Kunden mit Freigabe und ausstehendem E-Mail-Versand und Empfänger aus einer festen Liste für einen gemeinsamen E-Mail-Entwurf ausgewählt werden. Der Versand erfolgt außerhalb des MVP im eigenen E-Mail-Programm. Die manuelle Versandbestätigung entfernt die Kunden aus der offenen E-Mail-Liste.
- Kubernetes, SAP BTP, Microservices, Hochverfügbarkeit, Backups und Betriebsmonitoring sind nicht Bestandteil des MVP. Vercel Web Analytics wird für Seitenaufrufe eingebunden.
- Externe Systemabfragen sind laut Kick-off nur zulässig, wenn Informationen nicht auf SAP zurückgeführt werden können; die konkrete Auslegung muss SAP noch klären.
- Jettes Timeline ist eine Planungsbaseline und ausdrücklich nicht als unveränderlicher harter Terminplan zu verstehen.
- Das voraussichtliche Projektende Ende Januar 2027 muss noch bestätigt werden.

## 3 Business Case

Das Vorhaben adressiert eine organisatorische und regulatorische Notwendigkeit. Sanktionierte Geschäftspartner dürfen abhängig vom jeweiligen Fall nicht weiter beliefert oder vertraglich bedient werden. Die erforderlichen Folgeaktivitäten betreffen mehrere Teams, werden heute aber überwiegend per E-Mail und über getrennte Excel-Dateien koordiniert.

Ein zentrales Register mit Workflowunterstützung soll:

- den Bearbeitungsstand transparent machen;
- Zuständigkeiten und offene Aufgaben sichtbar halten;
- Medienbrüche und manuelle Abstimmung reduzieren;
- die Aktualität und Vollständigkeit der Informationen verbessern;
- Account Executives und beteiligte Teams auskunftsfähiger machen;
- eine spätere Automatisierung und SAP-Integration fachlich vorbereiten.

Schätzungen zu monetärem Nutzen, Projektkosten und späteren Betriebskosten liegen noch nicht vor. Für öffentliches Demo-Hosting wurden in einer Recherche je nach Anbieter kostenlose bis kostenpflichtige Varianten untersucht; eine Entscheidung wurde nicht getroffen.

## 4 High-level Risks

| Risiko | Auswirkung |
| --- | --- |
| Processflow, Automatisierungsgrad und Vier-Augen-Prinzip sind noch nicht abgestimmt | Unvollständige oder falsche Workflowimplementierung |
| Beteiligte Teams und Empfängergruppen sind nicht vollständig bekannt | Lücken in Aufgabenverteilung und Kommunikation |
| ETS-Kategorien, Statuswerte und Berechtigungen sind noch nicht spezifiziert | Nacharbeit an Datenmodell, UI und Autorisierung |
| Änderungen oder Resets der gemeinsamen Datenbank beeinträchtigen die Demo | Entwicklungsarbeiten und Vorführungen müssen abgestimmt werden |
| MVP und spätere GTS-Zielarchitektur werden verwechselt | Falsche Erwartungen an Funktionsumfang und Integrationsgrad |
| Ausgangsdaten aus mehreren Excel-Dateien sind nicht zuverlässig | Schwache Datenqualität und unklare fachliche Regeln |
| Umgang mit SAP-stämmigen Informationen in externen Systemen ist nicht geklärt | Datenschutz-, Vertraulichkeits- und Freigaberisiko |
| Hostingentscheidung steht aus | Späte technische Anpassungen, Kosten oder Betriebsaufwand |
| Patchstand der von Vercel verwalteten Node.js-24-Runtime noch nicht verifiziert | Sicherheitskorrekturen in Produktion nach dem nächsten Deployment anhand der Runtime-Version prüfen |
| Build meldet bekannte Sicherheitslücke der installierten Next.js-Version 16.4.3 | Sicherheitsupdate der Framework-Version prüfen und gesondert durchführen |
| Beim Wechsel zur Login-Seite nach der Abmeldung trat im Browser-Test eine UI5-Label-Ausnahme auf | Die Abmeldung greift. Ursache der Ausnahme beim Seitenwechsel bleibt zu prüfen. |
| CRM-ID aus CSV ist noch nicht fachlich als GTS-BP-ID bestätigt; Freigaben, konkrete Listen und Tenant-Daten fehlen | Zuordnung und fehlende Informationen mit SAP prüfen; importierte Fälle bleiben zur Prüfung, Cloud-Abschluss ohne Tenants ist gesperrt; Export Control kann Tenants bis zur Anbindung einer Quelle manuell im Kunden erfassen |
| Repository wird von Vercel als öffentlich gemeldet; spätere Umstellung auf privat würde die Hobby-Autorenbeschränkung wieder relevant machen | Sichtbarkeit bewusst verwalten; ausschließlich synthetische Mock-Daten und keine Secrets im Repository |
| Softwareentwicklung hat noch nicht begonnen | Terminrisiko für Implementierung, Test und Dokumentation bis Ende Januar |
| Die vollständige Liste der gut 80 Sanktionslisten liegt noch nicht vor; einzelne Kürzel sind unsicher (ERL oder RRL) | Liste bei SAP anfordern und einmalig unter Administration → Sanktionslisten erfassen; das Kürzel ist änderbar, solange kein Kunde die Liste hat |
| Nachweise liegen als Dateien in der gemeinsamen Datenbank und erhöhen deren Größe | Größe je Datei auf 3 MB begrenzt; für den Betrieb wäre eine Dateiablage oder ein Dokumentenmanagementsystem vorzusehen |
| Projektende und Abnahmerollen sind nicht bestätigt | Unsicherheit bei Planung und formaler Abnahme |

## 5 Stakeholders and Governance

### 5.1 Project Sponsor

Der Project Sponsor ist noch nicht benannt. SAP SE, Export Control ist Projektpartner und primärer fachlicher Nutznießer.

### 5.2 Project Owner

Der für IT-Themen verantwortliche Project Owner ist noch nicht benannt. Für eine spätere produktive Lösung müssen SAP-GTS-, Integrations-, Security-, Datenschutz- und Betriebsverantwortliche eingebunden werden.

### 5.3 Project Manager(s)

Die Projektleitung und eine mögliche Trennung zwischen fachlicher und technischer Projektleitung sind noch nicht dokumentiert.

### 5.4 Other Relevant Stakeholders

- SAP-Kontakte: Jette Bork-W., Tobias Bahr und Nina S. Hahn;
- Export Control;
- betroffene Fach-, Produkt- und Cloud-Teams;
- Teams für S-User beziehungsweise Service-Portal-Zugänge;
- Account Executives;
- Data Quality; in einer Mitschrift wird Natascha genannt, genaue Rolle und Nachname sind offen;
- SAP GTS und später zu beteiligende IT-/Integrationsteams;
- Projektteam der Frankfurt University of Applied Sciences;
- sanktionierte Geschäftspartner als indirekt Betroffene.

### 5.5 Project Governance

- Das Projektteam trifft sich jeden zweiten Freitag vor Ort bei SAP.
- In den dazwischenliegenden Wochen findet ein Online-Termin statt.
- Der Processflow wird gemeinsam mit SAP erarbeitet.
- Jette hat einen Donnerstags-Call zur Detailabstimmung und eine Präsentation am darauffolgenden Freitag angekündigt; konkrete Daten sind nicht dokumentiert.
- Die Abschlusspräsentation findet bei SAP mit anschließender Feedbackrunde statt.
- Projektentscheidungen und Änderungen werden in einem Entscheidungslog dokumentiert.
- Freigabegremium, formale Abnahme und Rollenverteilung sind noch zu klären.

## 6 High Level Milestone Plan

Die folgende Timeline wurde von Jette als unverbindlicher Vorschlag und Anhaltspunkt übermittelt. Die Jahreszahlen ergeben sich aus dem Projektstart im Oktober 2026.

| Project Phase | Start | End |
| --- | --- | --- |
| Initialization und SAP-Kick-off | 23.10.2026 | 23.10.2026 |
| Prozessklärung und Processflow | Noch festzulegen | Mitte November 2026 |
| Solution Design und Product Backlog | Noch festzulegen | Anfang Dezember 2026 |
| Implementierung von Workflow und Datenbank | Noch festzulegen | Ende Januar 2027 |
| Tests und Korrekturen | Noch festzulegen | Ende Januar 2027 |
| Statistik und Dashboard | Noch festzulegen | Ende Januar 2027 |
| Technische und Endanwenderdokumentation | Noch festzulegen | Voraussichtlich Ende Januar 2027 |
| Abschlusspräsentation und Feedback | Noch festzulegen | Voraussichtlich Ende Januar 2027 |

## 7 Project Team

### 7.1 Organization Chart

Eine verbindliche Organisation und Berichtsstruktur ist noch nicht dokumentiert. Fachlich arbeitet das Hochschul-Projektteam mit SAP Export Control zusammen. Eine Mitschrift nennt Lisa und Max als Projektmitarbeitende; die Zuordnung und vollständige Teamliste sind noch zu bestätigen.

### 7.2 Pre-assigned Resources

Belastbare FTE-Angaben und Einsatzzeiträume liegen nicht vor.

| Name/Gruppe | Organisation | Rolle | Zeitraum | FTE |
| --- | --- | --- | --- | --- |
| Projektteam | Frankfurt University of Applied Sciences | Konzeption und Umsetzung | Oktober 2026 bis voraussichtlich Januar 2027 | Noch offen |
| Jette Bork-W., Tobias Bahr, Nina S. Hahn | SAP SE | Fachliche Kontakte | Projektlaufzeit | Noch offen |
| Lisa und Max | Noch zu bestätigen | Laut Mitschrift Projektmitarbeitende | Noch zu bestätigen | Noch offen |

## 8 Other Agreements

- Zentrale konsolidierte Informationsbasis ist `docs/projektkonzept.md`.
- GitHub Issues im Repository `patrick-pag/sap-projekt-dt` dienen als Issue- und Spezifikationsablage.
- Jede größere Umsetzung wird vor Beginn in einem GitHub-Issue erfasst. Der Status im GitHub-Projekt folgt dem Arbeitsstand. Sobald der Kernumfang geliefert und der Großteil der Arbeit erledigt ist, wird das Issue geschlossen und auf **Done** gesetzt. Offene Restpunkte werden im Abschluss oder als Folge-Issue festgehalten. Details stehen in [der Anleitung zum Issue-Tracker](agents/issue-tracker.md).
- Das GitHub-Projekt `patrick-pag/projects/1` ist die operative PI-/Sprint-Planung: PI 1 enthält die sechs Sprints SPR-01 bis SPR-06. Einträge, die in SAP-Calls fachlich geklärt werden müssen, tragen das Label `fachliche-frage`.
- Ausführliche technische Planung bleibt in `docs/infrastructure.md` dokumentiert.
- Hostingoptionen und Preisstände sind in `docs/research/hosting-mvp-2026-10-25.md` dokumentiert.
- Anforderungen, die weder aus SAP-Input noch aus vorhandenen Projektquellen hervorgehen, bleiben offen und werden nicht erfunden.

## 9 Project authorization

Diese Charter beschreibt und legitimiert den derzeit bekannten Arbeitsumfang des Projekts „Workflow und Datenbank für sanktionierte Geschäftspartner“. Eine formale Autorisierung durch benannte Sponsor-, Owner- und Projektleitungsrollen ist noch ausstehend.

Die Umsetzung erfolgt auf Grundlage des abgestimmten Processflows, des Solution Designs und des Product Backlogs. Anwendbare SAP- beziehungsweise Hochschulrichtlinien, Budget, Ressourcenplanung, Qualitätsgrenzen und formale Abnahmebedingungen sind noch zu klären.

| Role | Name | Date | Signature |
| --- | --- | --- | --- |
| Project Sponsor | Noch nicht benannt | Offen | Offen |
| Project Owner | Noch nicht benannt | Offen | Offen |
| Project Manager (IT) | Noch nicht benannt | Offen | Offen |
| Product Owner (BU) | Noch nicht benannt | Offen | Offen |
