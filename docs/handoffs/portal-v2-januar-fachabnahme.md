# Portal V2: gemeinsame Fachabnahme für Januar

**Manuel und Frau Rappelt · etwa 40 Minuten · Stand 30.11.2026.**
Nur fiktive Daten. Diese Abnahme ersetzt keine Freigabe für echte Konten,
verbindliche Buchungen oder einen Start auf dem VPS.

## Einmal starten

Manuel öffnet eine normale lokale PowerShell. Docker Desktop muss im
Linux-Modus laufen; verwendet werden das vorhandene PostgreSQL-Image und der
vorhandene Firefox für den Test. In dieser PowerShell ausführen:

```powershell
Set-Location 'C:\Users\RödelManuel\Documents\IT\Firmendingsbums\Website\apps\webapp'
.\.venv\Scripts\python.exe scripts/run-cal2-local.py
```

Bei `V2_PLATFORM=READY` stehen Coach, Prüfer, Firma A, Firma B und
Administration bereit. Bei Firma A ist zusätzlich der Website-Einstieg
geöffnet. Kein Passwort, keine echten Kontaktdaten und keine Codes eingeben.
Die PowerShell bleibt offen. Fehlt das Startsignal, Fehler notieren und
nicht auf den VPS ausweichen. Nach der Sitzung beendet **Enter** in derselben
PowerShell die Demo; erwartet wird `CAL2_CLEANUP=PASS`.

## Fünf Prüfkarten

| Fall | Wer? | Was tun? | Was muss passieren? | PASS / FAIL / ANMERKUNG |
| --- | --- | --- | --- | --- |
| **A · Workshop vorbereiten** | Coach | Unter **Kalenderangebote** einen fiktiven Workshop für zwei zukünftige Tage erstellen. Entwurf speichern, noch einmal bearbeiten und zur Prüfung einreichen. | Der Status wechselt von **Entwurf** zu **Zur Prüfung eingereicht**. Der Workshop steht noch nicht im Kalender für Interessenten. Der Coach sieht nur seine Angebote. | |
| **B · Workshop prüfen** | Prüfer und Coach | Den Workshop in der Prüfliste öffnen, mit einem Hinweis **Änderungen anfordern**. Als Coach eine **Neue Revision** bearbeiten und einreichen. Als Prüfer veröffentlichen. | Hinweis, Status und neue Fassung sind nachvollziehbar. Erst nach der Veröffentlichung steht der Workshop an beiden Tagen im Kalender. | |
| **C · Plätze vormerken** | Firma A und Prüfer | In **Vormerkungen** den Workshop finden, zwei Plätze unverbindlich anfragen. Als Prüfer unter **Vormerkungen prüfen** eine Rückfrage stellen, als Firma A antworten und als Prüfer entscheiden. | Beide Seiten sehen ihren nächsten Schritt. Auch die positive Entscheidung ist **keine verbindliche Buchung**. Es wird nichts verschickt. | |
| **D · Zwei Firmen trennen** | Firma B | In **Vormerkungen** denselben Workshop finden und eine eigene Vormerkung stellen. Die eigene Übersicht und den Verlauf öffnen. | Firma B sieht nur die eigene Vormerkung und deren Verlauf, nie die Rückfrage, Antwort oder Kontaktdaten von Firma A. | |
| **E · Kundenanfrage bearbeiten** | Prüfer, Coach und Firma A | Unter **Anfragen** für Firma A einen fiktiven Bedarf erfassen. Zuständigkeit, Status und Wiedervorlage speichern. Eine interne und eine ausdrücklich für Coach A freigegebene Notiz ergänzen. Danach den Coach wechseln; bei Coach A die Liste neu öffnen. | Verlauf und Zuständigkeit sind klar. Firma A sieht ihren Status, aber keine internen Notizen. Coach A sieht zuerst nur die Freigabe und nach dem Wechsel keinen Zugriff mehr. Eine Anfrage belegt keine Plätze. | |

**Fehlernotiz:** Fall und Rolle · letzter Klick · erwartet · tatsächlich
passiert · zuständig · Termin für Nachprüfung. Keine Screenshots mit
Kennwörtern, Codes oder echten Daten.

**Am Ende entscheiden:** Wer übernimmt neue Anfragen und Wiedervorlagen?
Welche Aktionen darf ein Firmenkontakt im Januar selbst auslösen?
Welche Angaben müssen Coaches sehen dürfen? Welche Nachricht oder
Entscheidung darf ausdrücklich noch keine verbindliche Zusage sein?
Manuel und Frau Rappelt halten gemeinsam **PASS / Nacharbeit / offen**
für die Fachabnahme fest.

**Separat:** [NVDA-Kurzprüfung](portal-screenreader-smoke.md) für echte
Sprachausgabe. Datum, Browser und beobachtete Ansagen dokumentieren.
