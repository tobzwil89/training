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
- Die App immer über das Icon auf dem Home-Bildschirm öffnen. In einem normalen Safari-Tab kann Safari die Daten nach 7 Tagen ohne Besuch löschen.

### Automatische Sicherung auf GitHub (einmal einrichten, ca. 5 Minuten)

1. Auf GitHub ein neues Repository anlegen, z. B. `training-daten`, und **Private** auswählen. Haken bei „Add a README“ ist egal.
2. Zugangstoken erstellen: GitHub → Profilbild → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token.
   - Name: z. B. „Training-App“
   - Expiration: so lang wie möglich (danach einfach neu erstellen und erneut verbinden)
   - Repository access: **Only select repositories** → `training-daten`
   - Permissions → Repository permissions → **Contents: Read and write** (alles andere bleibt aus)
   - Generate token, den Token kopieren (beginnt mit `github_pat_`)
3. In der App: Verlauf → Sicherung → Repository `tobzwil89/training-daten` und Token einfügen → Verbinden.

Ab dann sichert die App 20 Sekunden nach deiner letzten Eingabe und beim Schließen. Ohne Netz holt sie es nach. Auf einem neuen Handy einfach wieder verbinden, dann kommen alle Trainings zurück.

Der Token bleibt nur auf deinem Handy und kann ausschließlich dieses eine private Repository lesen und beschreiben. Er landet nicht in exportierten Dateien.

### Manuell

Unter **Verlauf → Sicherung** kannst du zusätzlich alles als JSON-Datei exportieren (z. B. nach iCloud Drive) und wieder importieren.

## Änderungen ausrollen

Dateien im Repository ersetzen und in `sw.js` die Versionsnummer in `CACHE` hochzählen (z. B. `bg-v2-2`). Beim nächsten Öffnen mit Netz lädt die App die neue Version.
