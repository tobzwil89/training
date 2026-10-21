# Blood & Guts Training

Offline-fähiges Trainingstagebuch als Web-App. Keine Abhängigkeiten, kein Build-Schritt: Der Ordner wird so, wie er ist, hochgeladen.

## Dateien

| Datei | Zweck |
|---|---|
| `index.html` | Oberfläche und Styles |
| `app.js` | Logik: Eingabe, Speichern, Verlauf, Diagramme, Export |
| `data.js` | Trainingsplan (Übungen, Sätze, Ziele) und deine übernommenen Einträge vom 15. und 21.10. |
| `sw.js` | Service Worker, damit die App ohne Netz im Studio läuft |
| `manifest.webmanifest`, `icon-*.png` | App-Icon und Vollbild auf dem Home-Bildschirm |
| `img/` | Übungsbilder (gemeinfrei, free-exercise-db) |
| `CNAME` | Domain für GitHub Pages: `training.tobiaszwilling.me` |

## Veröffentlichen mit GitHub Pages (ca. 15 Minuten)

1. Auf GitHub ein neues Repository anlegen, z. B. `training`. Öffentlich, sonst kostet Pages Geld.
2. Den gesamten Inhalt dieses Ordners hochladen (Add file → Upload files, alles hineinziehen, Commit).
3. Im Repository: Settings → Pages → Source: „Deploy from a branch“, Branch `main`, Ordner `/ (root)`. Speichern.
4. Bei deinem Domain-Anbieter einen DNS-Eintrag anlegen:
   - Typ: `CNAME`
   - Name/Host: `training`
   - Ziel: `DEIN-GITHUB-NAME.github.io`
5. Zurück in Settings → Pages: Bei „Custom domain“ steht `training.tobiaszwilling.me` (kommt aus der CNAME-Datei). Warten, bis der DNS-Check grün ist, dann „Enforce HTTPS“ aktivieren. Das kann bis zu einer Stunde dauern.

Ohne eigene Domain: CNAME-Datei löschen, die App läuft dann unter `DEIN-GITHUB-NAME.github.io/training`.

Hinweis: Das Repository ist öffentlich. Deine Trainingsdaten liegen nicht darin, sie bleiben auf deinem Handy. Nur die zwei übernommenen Trainings stehen in `data.js`.

## Auf dem iPhone installieren

1. Die Adresse in **Safari** öffnen (nicht Chrome).
2. Teilen → „Zum Home-Bildschirm“.
3. Ab dann immer über das Icon öffnen. Nur so laufen App und Daten im Vollbild und bleiben dauerhaft gespeichert.

## Daten

- Gespeichert wird lokal auf dem Gerät, bei jedem Tastendruck.
- Unter **Verlauf → Sicherung** exportierst du alles als JSON-Datei (z. B. nach iCloud Drive) und importierst sie bei Bedarf wieder, etwa auf einem neuen Handy.
- Achtung: Safari-Daten löschen oder die App vom Home-Bildschirm entfernen löscht auch die Trainingsdaten. Deshalb ab und zu exportieren.

## Änderungen ausrollen

Dateien im Repository ersetzen und in `sw.js` die Versionsnummer in `CACHE` hochzählen (z. B. `bg-v2-2`). Beim nächsten Öffnen mit Netz lädt die App die neue Version.
