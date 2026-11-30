# Portal V2: Januar-Readiness

Stand: 30.11.2026. Ziel: geschützter Pilot Anfang Januar 2027; noch keine
Freigabe für einen Termin oder echte Nutzer.

| Stand | Umfang für Januar |
| --- | --- |
| **READY** | Lokale synthetische V2-Umgebung auf PostgreSQL 16. Testrollen, Kalendereinreichung, Prüfung, unverbindliche Vormerkung und interne Anfragebearbeitung sind im bestehenden Launcher erreichbar. |
| **NEEDS ACCEPTANCE** | Fachentscheidungen zu Firmen-Selbstbedienung, Zuständigkeit und freigegebenen Coachinformationen. Gesprochener NVDA-Nachweis separat offen. |
| **BLOCKED EXTERNALLY** | Bestätigte App-Adresse, dauerhaftes TLS/Erneuerung, Netzwerk/Proxy, SMTP und Zuständigkeiten. Unabhängig wiederherstellbares Off-VPS-Ziel und tatsächliche Restoreprobe; freigegebener isolierter Zielklon. |
| **NOT REQUIRED FOR JANUARY** | Verbindliche Buchung, Zahlungen, Rechnung, Newsletter, öffentliche Portalverlinkung und Masseneinladung. Keinen echten Coachimport aus Testprofilen ableiten. |

## Tatsächlicher Stand

- V2-Referenz: `e948e8c`; gegenüber dem vorherigen lokalen HEAD `b5880ce`
  lagen keine weiteren Portalquell- oder V2-Deployänderungen vor. Das
  [bisher geprüfte private ZIP](../handoffs/2026-11-22-v2-pilot-readiness.md#prüfungen-und-release)
  ist unverändert und hat SHA-256
  `ace1f89995bd187e2db4c12a4c252ebffd88ac3c542065e4ac148c62da04fc2e`.
  Es ist kein neues Paket aus dem Januar-Commit und keine Freigabe.
- Lokaler Befund: Windows reservierte `55433`. Die bestehende V2-Startlogik
  ermittelt einen freien privaten Loopback-Port, setzt ihn für den eigenen
  Docker-Container fest und überprüft Bindung und Zuordnung auch nach Restart.
  Kein Zugriff auf eine vorhandene Staging-URL, keine Änderung an SQL-Dateien.
- Portalbefund: Eine später eintreffende Themenliste konnte die Auswahl im
  offenen Kalenderentwurf löschen. Die Auswahl bleibt jetzt erhalten, solange
  das Thema weiter verfügbar ist. Entzogene Themen werden nicht übernommen.
- Live am 30.11. lesend per gepinntem SSH: V1.2 `5a555e9a9aae` und sechs Referenzdienste aktiv,
  PG16-Cluster online; API, Proxy und PostgreSQL auf Loopback, keine
  V2-Listener. Privater Zugriff um 19:08 MEZ mit gültiger Kette und
  Hostname: Portal und Kalender 200, anonyme Sitzung 401, jeweils
  `no-store`. Zertifikat lief um **19:09:39 MEZ** ab. Um 19:11 MEZ
  hat dieselbe strikte HTTPS-Prüfung den Zugang abgewiesen. Kein Bypass,
  keine Erneuerung, keine Anmeldung. Für die Fachabnahme lokal bleiben.
  Live-Migrationsledger ohne Operator nicht lesbar: letzter direkter
  Referenzbeleg `0001–0006`, 27 Tabellen; nicht als heute geprüft ausweisen.

## Prüfnachweise

**Integriert: 48/48 bestanden** in Firefox und dem eigenen PostgreSQL-16-
Container. Das Ledger enthält `0001` bis `0013`, gezählt wurden 50 Tabellen.

| Fall | Technischer Nachweis |
| --- | --- |
| A · Coach | MFA, eigener Arbeitsbereich, Entwurf und eingereichte Fassung nicht öffentlich. |
| B · Prüfung | Änderungsanforderung und erneute Einreichung; erst die freigegebene zweite Fassung ist öffentlich. Zugriff auf geschützte Anfragen endet nach Entzug der Prüferrolle auch bei offener Sitzung. |
| C · Firma A | Vormerkung, Rückfrage, Antwort und Entscheidung. Keine Buchung, kein Versand; konkurrierende Anfragen können den letzten Platz nur einmal belegen. |
| D · Firma B | Separate Browseransicht und eigene Vormerkung. Die API verweigert fremde Details, Änderungen und Antworten; keine fremden Verlaufs- oder Entwurfsdaten. |
| E · Anfrage | Erfassung im Browser; Zuständigkeit, Notizen und Wiedervorlage geprüft. Projektionen für Firma und Coach bleiben begrenzt. Nach Coach-Wechsel verfällt die bisherige Freigabe. Paralleles Speichern erkennt veralteten Stand. |

- **Launcher:** Fünf Rollenfenster und Website-Einstieg geöffnet;
  `V2_PLATFORM=READY`, Neustart mit `CAL2_RESTART=PASS` und eigene
  Container-/Volume-Bereinigung mit `CAL2_CLEANUP=PASS`.
- **Gezielt:** 154 Auth-, Runtime-, Kalender-, Reservierungs-, Anfrage- und
  Browserprüfungen bestanden. Ein Legacy-Porttest übersprang den vom
  Betriebssystem ausgeschlossenen Port. Drei zusätzliche Browserprüfungen
  für verzögerte Themenliste und Abbrechen waren grün.
- **Bedienbarkeit:** Stichprobe an den Portal-Styles: Primäraktion 5,18:1,
  fokussierte Aktion 4,81:1, Fokusring auf Weiß 7,02:1, Fehlermeldung
  6,73:1 und Kalenderstatus 11,59:1. Kein flächendeckender Kontrastnachweis.
  Tastatur- und Semantikprüfung einschließlich Pflichtfeldern; keine
  gehörte NVDA-Sprachausgabe.
- **Persistenz und Recovery:** Neustart mitten im blockierten Schreibvorgang,
  einmalige Wiederholung, Fälle und Audit nach Neustart wieder lesbar.
  Zusätzlich synthetischen Custom Dump geprüft und in die getrennte lokale
  Datenbank zurückgespielt: Daten, Schema, Rechte und Sequenzen identisch;
  geschützte Pilotkonfiguration bleibt auf eine synthetische Kohorte begrenzt.
  Temporärer Container und Volume entfernt. Kein unabhängiger Echt-Restore.

Lokale Prüflogs unter `release-artifacts/v2-january-readiness-20261130/`;
keine Anmeldedaten, Testartefakte oder fremde Website-Änderungen im Commit.

## Kontrollen bis zum Pilot

| Reihenfolge | Ergebnis für das nächste Gate |
| --- | --- |
| 1. Fachabnahme und EDV parallel | [Fünf Prüfkarten](../handoffs/portal-v2-januar-fachabnahme.md) plus gesprochener [NVDA-Nachweis](../handoffs/portal-screenreader-smoke.md); [fertiger EDV-Entwurf](portal-v2-januar-edv-entwurf.md), nicht versendet. |
| 2. Ruhigen Ist-Stand binden | Tatsächliches Ledger, Zielhost, bestätigte HTTPS-Adresse und aktuelle Referenzdatendigests. Bei Abweichung oder fehlendem sicheren Zugang Stop. |
| 3. Sichern und isoliert restoren | Bereits erprobtes [Off-VPS-Verfahren](vps-operational-readiness-2026-11-22.md#unabhängige-sicherung-und-klon) verwenden. Schutz, Integrität, Schema/Daten/Rechte/Sequenzen und startbare Runtime aus der unabhängigen Kopie belegen. Keine GPG-Neuanlage und kein Backup über unbestätigte Ablage. |
| 4. Klon migrieren | Separat freigegebener, synthetischer Klon; erwarteter Weg `0006 → 0013`, niemals die Referenzdatenbank. Vor Betrieb exakten Zielcommit, Paket- und Nachweishashes binden. |
| 5. Geschützt aktivieren | [Private V2-Checks](portal-v2-private-staging.md) für MFA, Rechte, Mandantentrennung, Kalender, Vormerkung, Anfrage und Neustart. Bei Fehler ausschließlich V2 stoppen, gesunden Referenzbetrieb prüfen; kein In-place-Restore oder Down-Migrate. |
| 6. Persönliche Zugänge erst nach eigenem Go | Bestätigte Identitäten, Rollen, Versand und nachvollziehbare Betriebsverantwortung; Echtbetrieb weiterhin getrennt. |

Kein VPS-Schreibzugriff, DNS-/Proxy- oder Zertifikatswechsel, SMTP-Versand,
Echtdaten, Kontenaktivierung oder Veröffentlichungen in diesem Sprint.
