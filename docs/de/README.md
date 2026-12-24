# CleanDash – deutsche Kurzanleitung

**Aufgeräumtes, fertiges Dashboard für Wandtablets.** Datenpunkte im ioBroker-Admin auswählen, Seite auf dem Tablet
öffnen, fertig. Hell und dunkel, mit Rückfrage vor dem Schalten.

**Stand 0.6.1.** Installation vorerst über GitHub (Admin → Adapter → GitHub-Symbol → *Benutzerdefiniert* →
`https://github.com/supremedk1985/CleanDash`), Voraussetzung ist der **web**-Adapter. Danach
`http://<ioBroker>:<Port des web-Adapters>/cleandash/index.html` öffnen.

Eingerichtet wird alles in den Instanzeinstellungen, im Code steht nichts über ein bestimmtes Haus:

- **Räume, Licht, Rollläden:** beliebige Datenpunkte je Raum und Lampe
- **Energie:** beliebige Datenpunkte (Solar, Akku, Haus, Netz), dazu optional der Verlauf aus Dateien
- **Wetter** (openweathermap), **Müllabfuhr** (trashschedule), **Spülmaschine** (homeconnect), **Einkaufslisten** (bring)
- **Weitere Kacheln:** Mähroboter (navimow), Saugroboter (roborock), 3D-Drucker (octoprint), Spritpreise
  (tankerkoenig), Luftentfeuchter (sonoff/Tasmota), Ruf-Knopf, Dokumente im Posteingang, Internetgeschwindigkeit,
  zweiter Roboter über ein eigenes Skript, Kamin (Pixel-Lagerfeuer, Rohrtemperatur, „Holz nachlegen“ — erscheint nur,
  solange das Feuer brennt), Küchen-Timer der Echo-Geräte (alexa2; großer Countdown, erscheint nur, solange ein Timer
  läuft), Fahrzeuge (sagt in Worten, wo sie sind: zu Hause, in oder bei einem Ort, fährt oder steht seit wann — aus der
  Datei eines eigenen Skripts, ohne Koordinaten), dazu Fundus (nur mit eigenem Server). Bleibt ein Feld leer, erscheint die
  Kachel nicht. Die Formate für Internetgeschwindigkeit, zweiten Roboter, Kamin und Fahrzeuge stehen in der englischen Anleitung unter [*Data formats*](../../README.md#data-formats).

**Antippen zeigt mehr** (seit 0.6.0): der Tonnenticker einen Kalender aller Abfuhrtermine der nächsten Wochen, die
Spülmaschine den letzten Lauf, Tür, Salz, Klarspüler und die Programme im Vergleich („fertig um …, wenn du jetzt
startest“), die Spritpreise alle Tankstellen mit Tagestief und Tageshoch, der 3D-Drucker das große Kamerabild mit Zeiten
und Temperaturen, die Internetgeschwindigkeit ihren Verlauf. Im Raumfenster öffnet ein Tipp auf die Temperatur den Verlauf
von Temperatur und Feuchte. Drei Dinge brauchen den **History-Adapter**, der die Werte aufzeichnet:

| Was | aufzuzeichnen |
|---|---|
| Verlauf eines Raums | Temperatur, Solltemperatur und Feuchte. Wird ein anderes Gerät aufgezeichnet als das angezeigte (bei Homematic IP das Wandthermostat statt der Raumgruppe), dieses in der Spalte *Verlauf von* eintragen |
| Letzte Läufe der Spülmaschine | `status.BSH_Common_Status_OperationState` und `programs.active.BSH_Common_Root_ActiveProgram` |
| Preisverlauf und günstigste Uhrzeit | `stations.<n>.e10.feed` und `stations.<n>.diesel.feed` (auf Wunsch auch `e5`) |

**Meldungen** liegen links über der Seite, die Kacheln verschieben sich nicht: Tonne rausstellen, Fenster offen bei
laufender Heizung, sauberes Geschirr in der Spülmaschine (bis die Tür aufgeht), Salz oder Klarspüler nachfüllen,
Spülmaschine mit Fehler, Mäher festgefahren, Station des Saugers braucht Wasser oder
einen leeren Beutel. Jede lässt sich für 5 Minuten wegdrücken („Snooze 5 Min.“), Aufgaben auch als „Erledigt“
abhaken. Beim nächsten Anlass meldet sie sich wieder.

**Kacheln anordnen, je Gerät:** in der Kachel *Infos & Diagnose* auf *Verschiebemodus starten*. Kacheln am Griff in eine
andere Spalte oder Reihenfolge ziehen oder mit dem Auge ausblenden; *Fertig* speichert die Anordnung in diesem
Browser. Küchentablet und Handy können so verschieden aussehen. *Zurücksetzen* stellt die Grundordnung wieder her.
