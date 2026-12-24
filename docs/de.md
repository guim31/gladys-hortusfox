# HortusFox

Hol deine Pflanzen und Gartenaufgaben aus [HortusFox](https://www.hortusfox.com)
nach Gladys: welche Pflanzen Durst haben, welche Aufgaben fällig sind, an
jedem Standort in Haus und Garten. Ein Tippen auf dem Dashboard trägt eine
Bewässerung ein, eine Szene markiert den Garten als gegossen, wenn das
Bewässerungsventil schließt, eine andere erinnert dich an die Aufgaben des
Tages.

> **Feedback willkommen.** Diese Integration wurde mit einem echten HortusFox
> getestet (Docker-Image `ghcr.io/danielbrendel/hortusfox-web`, Version 6.4,
> Dezember 2026), aber noch nicht im Alltag. Wenn etwas nicht wie beschrieben
> funktioniert, sag es im [Gladys-Forum](https://community.gladysassistant.com)
> oder in den [Issues](https://github.com/guim31/gladys-hortusfox/issues).

## Was du brauchst

- Gladys Assistant 5.1.0 oder neuer.
- Ein **selbst gehostetes HortusFox**, von Gladys aus erreichbar.
- Einen **API-Schlüssel** des Arbeitsbereichs. In HortusFox als
  Administrator: **Admin** → Reiter **API** → einen Schlüssel hinzufügen und
  kopieren (32 Zeichen). Falls HortusFox danach fragt, aktiviere dort auch die
  API.

## Einrichtung

1. In Gladys **Integrationen** → **HortusFox** installieren.
2. Im Bildschirm **Konfiguration** ausfüllen:
   - **Adresse**: die Adresse von HortusFox, zum Beispiel
     `http://192.168.1.20:8080`, oder `https://pflanzen.example.org` hinter
     einem Reverse Proxy (ein Pfadpräfix wie `/hortusfox` bleibt erhalten);
   - **API-Schlüssel**: der in HortusFox erstellte Schlüssel.
3. Optionen:
   - **Gießen nach**: Eine Pflanze ist _zu gießen_, wenn ihre letzte
     Bewässerung so viele Tage zurückliegt, 1 bis 30 Tage (standardmäßig 7).
     HortusFox kennt keine Gießhäufigkeit pro Pflanze: Die Schwelle gilt für
     alle Pflanzen;
   - **Selbstsignierte Zertifikate akzeptieren**: für eine `https://`-Adresse
     mit selbstsigniertem Zertifikat, nur für deinen eigenen Server;
   - **Aktualisierungsintervall**: 1 bis 30 Minuten (standardmäßig 5).
     Mitternacht wird immer pünktlich berücksichtigt, egal welches Intervall;
   - **Sprache der Funktionsnamen**: die Namen der Funktionen beim Hinzufügen
     eines Geräts (standardmäßig Französisch).
4. Speichern, dann **Verbindung testen**: HortusFox wird gelesen und die Zahl
   der Pflanzen, Standorte und offenen Aufgaben angezeigt.
5. Im Reiter **Entdeckung** die gewünschten Geräte hinzufügen.

## Geräte

**HortusFox** (der Arbeitsbereich) hat vier Funktionen:

| Funktion                 | Was sie angibt                                                         |
| ------------------------ | ---------------------------------------------------------------------- |
| `Zu gießende Pflanzen`   | Pflanzen der aktiven Standorte, deren letzte Bewässerung alt genug ist |
| `Heute fällige Aufgaben` | offene Aufgaben, die heute fällig sind                                 |
| `Überfällige Aufgaben`   | offene Aufgaben, deren Fälligkeit vorbei ist                           |
| `Offene Aufgaben`        | alle nicht erledigten Aufgaben, mit oder ohne Fälligkeit               |

**HortusFox _Standort_**, eines pro aktivem Standort in HortusFox (Wohnzimmer,
Balkon, Gewächshaus…), hat drei:

| Funktion                     | Was sie angibt                                                  |
| ---------------------------- | --------------------------------------------------------------- |
| `Zu gießende Pflanzen`       | Pflanzen des Standorts, deren letzte Bewässerung alt genug ist  |
| `Pflanzen`                   | Pflanzen des Standorts (archivierte Pflanzen zählen nicht)      |
| `Älteste Bewässerung (Tage)` | Tage seit der Bewässerung der durstigsten Pflanze des Standorts |

Eine Pflanze **ohne Gießdatum** in HortusFox zählt als Pflanze, nie als _zu
gießen_: Gieß sie einmal (oder trag das Datum ein), um sie zu verfolgen. Tage
und „heute“ sind Kalendertage in der Zeitzone von Gladys. Die HortusFox-API
ordnet Aufgaben keinem Standort zu: Gezählt werden sie nur im Arbeitsbereich.

## Dashboard

Das Widget **Pflanzen und Aufgaben** zeigt zwei Kacheln (zu gießende
Pflanzen, fällige Aufgaben), die Liste der durstigsten Pflanzen mit ihren
Tagen ohne Wasser und ihrem Standort, dann die überfälligen und heutigen
Aufgaben, und bis zu vier Tasten: Ein Tippen auf eine Pflanze trägt jetzt eine
Bewässerung ein, ein Tippen auf eine Aufgabe markiert sie als erledigt. Wähle
in den Widget-Einstellungen ein Standortgerät, um nur dessen Pflanzen zu
sehen; Aufgaben und Tasten lassen sich dort auch ausblenden.

Die Zähler können wie jede Gerätefunktion auch aufs Dashboard.

## Szenen

### Auslöser

- **HortusFox-Pflanze zu gießen**: Eine Pflanze hat seit ihrer letzten
  Bewässerung das Gießintervall erreicht, einmal pro Bewässerung (wieder
  gegossen, wird sie erneut gemeldet, wenn sie austrocknet). Filter: der Standort (ein Standortgerät; das Gerät des HortusFox-Arbeitsbereichs passt zu keiner Pflanze), der Name der Pflanze. An die Aktionen
  weitergegeben: die Pflanze, ihre Nummer, ihr Standort, die Tage seit dem
  Gießen, das Datum dieser Bewässerung.
- **HortusFox-Aufgabe fällig**: Eine offene Aufgabe hat ihr Fälligkeitsdatum
  erreicht oder wurde bereits fällig erstellt, einmal pro Fälligkeit. Filter:
  der Titel der Aufgabe. Informationen: die Aufgabe, ihre Nummer, ihre
  Beschreibung, ihre Fälligkeit, ob sie überfällig ist.

Was beim ersten Start schon zu gießen oder fällig ist, ist bekannt, nicht neu:
Dafür wird nichts ausgelöst. Ein Neustart meldet nichts doppelt.

### Aktionen

- **HortusFox-Pflanze als gegossen markieren**: setzt die letzte Bewässerung
  einer Pflanze auf jetzt. Gib den **Namen** der Pflanze wie in HortusFox
  geschrieben an (Groß- und Kleinschreibung und Akzente egal) oder ihre
  **Nummer** (`#12`, die Nummer in der Adresse der Pflanzenseite). Das Feld
  akzeptiert Szenenvariablen. Ergebnisse: die Pflanze, ihre Nummer, ihr
  Standort.
- **HortusFox-Standort als gegossen markieren**: setzt die letzte Bewässerung
  aller Pflanzen eines Standortgeräts auf jetzt. Ergebnisse: der Standort, die
  Zahl der gegossenen Pflanzen.
- **HortusFox-Aufgabe als erledigt markieren**: hakt eine offene Aufgabe ab,
  wie ihr Kästchen in HortusFox. Wie dort plant HortusFox eine abgehakte wiederkehrende Aufgabe nicht mehr neu ein (ihre Wiederholung bleibt erhalten: Entferne den Haken in HortusFox, um sie wieder zu starten). Gib den **Titel** der Aufgabe oder ihre **Nummer** an.
  Ergebnisse: die Aufgabe, ihre Nummer.

### Szenenideen

- Wenn das Bewässerungsventil des Gartens schließt, **HortusFox-Standort als
  gegossen markieren** für den Garten ausführen.
- **HortusFox-Pflanze zu gießen**: eine Nachricht mit der Pflanze und ihrem
  Standort senden.
- Um 8 Uhr, wenn `Heute fällige Aufgaben` über 0 liegt, es auf dem
  Lautsprecher ansagen.
- Ein NFC-Tag an der Gießkanne führt **HortusFox-Pflanze als gegossen
  markieren** mit `Monstera` aus.

## Fehlerbehebung

- **„HortusFox antwortet nicht“**: Prüfe Adresse und Port vom Gladys-Rechner
  aus (die Adresse öffnet HortusFox im Browser).
- **„API-Schlüssel abgelehnt“**: Der Schlüssel wurde gelöscht, deaktiviert
  oder falsch eingegeben. Prüfe ihn in HortusFox (Admin, API).
- **„Keine HortusFox-API unter dieser Adresse“**: Die Adresse antwortet, aber
  nicht mit der HortusFox-API: Prüfe den Port.
- **„Die Adresse leitet um“**: Gib die `https://`-Adresse ein oder korrigiere
  das Pfadpräfix hinter einem Reverse Proxy (HortusFox leitet unbekannte Pfade
  auf seine Anmeldeseite um).
- **Eine Pflanze fehlt**: Pflanzen eines inaktiven Standorts und archivierte
  Pflanzen (Verlauf) lässt HortusFox weg.
- Protokolle: `LOG_LEVEL=debug` am Container zeigt jedes Lesen.

## Grenzen

- HortusFox wird alle 1 bis 30 Minuten gelesen (und um Mitternacht): Eine
  Änderung in HortusFox erscheint in Gladys innerhalb dieser Zeit.
- Die Integration liest Pflanzen, Standorte und Aufgaben, trägt
  Bewässerungen ein und hakt Aufgaben ab: Erstellt oder gelöscht wird nichts.
- Die Gießschwelle ist für alle Pflanzen gleich: HortusFox kennt keine
  Gießhäufigkeit pro Pflanze.
- HortusFox speichert Daten ohne Zeitzone: Die Integration liest sie in der
  Zeitzone von Gladys, die die von HortusFox sein sollte (`APP_TIMEZONE`).
- Jedes Lesen macht zwei Anfragen; einen Standort gießen macht eine pro
  Pflanze.
- Gladys speichert keine HortusFox-Daten außer
  `/data/hortusfox-state.json` (die schon an Szenen gemeldeten Pflanzen und
  Aufgaben).
- Nicht mit HortusFox verbunden.
