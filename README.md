🌐 **DE** · [EN](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english) · [IT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.it.md) · [FR](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.fr.md) · [ES](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.es.md) · [NL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.nl.md) · [PL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pl.md) · [PT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pt.md) · [SV](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sv.md) · [DA](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.da.md) · [CS](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.cs.md) · [SL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sl.md)

# Ambientika für Homematic IP (HCU1)

Plugin für die Homematic IP Home Control Unit (HmIP-HCU1). Es bringt die Lüftungsgeräte **Ambientika SMART** und **OFFICE** direkt in die Homematic IP App, ohne zusätzlichen Rechner und ohne Home Assistant.

*English below.*

> **Stand:** Version 1.1.0 ist die erste öffentliche Version. Sie ist gegen eine Nachbildung der HCU nach der Connect-API-Dokumentation von eQ-3 geprüft. Erfahrungen mit echten Anlagen bitte als [Issue](https://github.com/ambientika-eu/homematicip-hcu-ambientika/issues) oder an info@ambientika.eu melden.

## Was in der Homematic IP App erscheint

Homematic IP kennt keinen Gerätetyp für Lüfter. Deshalb ist alles, was sich am Gerät einstellen lässt, ein eigener Schalter. Die Schalter eines Geräts verhalten sich wie Radiotasten: Schaltet man einen ein, gehen die anderen aus.

| Gerät | Typ in Homematic IP | Funktion |
| --- | --- | --- |
| **‹Name› Lüftung** | Schalter | Ein: das Gerät läuft wieder in seiner letzten Betriebsart (sonst Smart). Aus: Betriebsart Aus. |
| **‹Name› Lüftung Nacht**, **… Abwesend**, **… Abluft 20 min**, **… Smart** | Schalter | Ein: stellt diese Betriebsart ein. Aus: zurück zum Normalbetrieb (zuletzt Smart, Auto oder Manuell). |
| **‹Name› Lüftung Stufe 1 / 2 / 3** | Schalter | Ein: feste Lüfterstufe (Manuell mit Wärmerückgewinnung). Aus: das Gerät wählt die Stufe wieder selbst. |
| **‹Name› Raumklima** (jedes Gerät) | Klimasensor | Raumtemperatur und Luftfeuchte |

Jeder Schalter nimmt eine Einschaltdauer an: nach Ablauf geht er wieder aus. Welche Betriebsarten einen Schalter bekommen, wählt man in HCUweb beim Plugin. Zur Wahl stehen alle elf: Smart, Auto, Manuell, Nacht, Abwesend, Überwachung, Abluft 20 min, Abluft, Zuluft und die beiden Durchfluss-Richtungen.

Beispiele für Automationen in der Homematic IP App:

- Fenster geöffnet (Fensterkontakt) → „Lüftung“ aus, Fenster geschlossen → ein
- Abwesenheit → „Lüftung Abwesend“ ein, Rückkehr → aus
- 22 Uhr → „Lüftung Nacht“ ein, 7 Uhr → aus
- Taster im Bad → „Lüftung Abluft 20 min“ ein
- Kochen → „Lüftung Stufe 3“ ein für 30 Minuten

**Filter:** Meldet ein Master, dass die Filter zu reinigen sind, erscheint eine Meldung in der Homematic IP App. „Ja“ setzt die Filteranzeige des Geräts zurück.

Slave-Geräte laufen mit dem Master ihrer Zone und werden mit ihm eingestellt; sie erscheinen deshalb nur als Klimasensor. Temperatur und Feuchte sind Mittelwerte über 30 Minuten: Das Gerät wechselt etwa jede Minute die Luftrichtung, sein Sensor misst abwechselnd Raumluft und Außenluft.

**Nicht in Homematic IP:** Feuchteschwelle, Lichtsensor und Luftqualität. Dafür gibt es in der Connect API keinen passenden Typ; sie bleiben in der Ambientika App.

## Voraussetzungen

- Homematic IP Home Control Unit (HmIP-HCU1) mit Firmware 1.4.7 oder neuer
- Ambientika SMART oder OFFICE, eingerichtet in der Ambientika App
- Internetverbindung der HCU (das Plugin spricht wie die Ambientika App mit der Ambientika-Cloud)
- **Entwicklermodus der HCU:** Eigene Plugins lassen sich laut eQ-3 nur im Entwicklermodus installieren. Laut Dokumentation der Connect API lässt sich der Entwicklermodus nicht mehr abschalten, sobald ein Connect-API-Client angelegt wurde.

## Installation

1. Die Datei `homematicip-hcu-ambientika-x.y.z.tar.gz` unter [Releases](https://github.com/ambientika-eu/homematicip-hcu-ambientika/releases) herunterladen.
2. HCUweb im Browser öffnen: `https://hcu1-XXXX.local` (XXXX = die letzten vier Stellen der SGTIN auf der Unterseite der HCU).
3. Auf der Seite **Entwicklermodus** den Entwicklermodus aktivieren.
4. Auf der Seite **Plugins** das Plugin aus der Datei installieren.
5. Das Plugin **Ambientika** öffnen, E-Mail-Adresse und Passwort der Ambientika App eingeben und speichern. Das Plugin prüft die Anmeldung sofort.
6. Die Geräte erscheinen im **Posteingang** der Homematic IP App. Dort Räumen zuordnen und bei Bedarf umbenennen.

Wird das Passwort der Ambientika App später geändert, zeigt die Homematic IP App eine Meldung; dann in HCUweb das neue Passwort eingeben.

## Mit oder ohne Cloud

Die Geräte werden über die Ambientika Cloud gelesen und gesteuert, mit demselben Konto wie in der Ambientika App. Sie brauchen ihre WLAN-Verbindung, und eine Internetverbindung ist nötig. Seit Version 1.2.0 funktioniert das Plugin auch ohne Cloud: Tragen Sie in HCUweb (Plugins > Ambientika) in der Gruppe „Ohne Cloud“ die Adresse Ihres MQTT-Brokers ein, zum Beispiel `192.168.1.10`. Das Plugin liest und steuert die Geräte dann über diesen Broker; E-Mail-Adresse und Passwort werden nicht gebraucht.

Für Power-User, die unabhängig von unseren Servern sein wollen, gibt es die [Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app): In ihrem lokalen Modus sprechen die Geräte direkt mit Ihrem Heimserver, komplett ohne Cloud. Stellen Sie dafür in der Local App `HA_DISCOVERY_PROFILE=addon` ein. Ohne Cloud funktioniert sie mit Home Assistant, Apple Home ([homebridge-ambientika](https://github.com/ambientika-eu/ambientika-mqtt-bridge/tree/main/homebridge-plugin)), Matter (Google Home, Amazon Alexa, SmartThings), Homey, Homematic IP, ioBroker, Node-RED, Loxone, openHAB und KNX.

## Grundriss mit Luftströmung

[![Ambientika Web-App: die Luftströmung im eigenen Grundriss](https://app.ambientika.it/static/mk/webapp-hero-de-v195.jpg)](https://app.ambientika.it/demo?lang=de)

Die Homematic IP App schaltet die Geräte. Wie die Luft durch die Räume strömt, zeigt die kostenlose [Ambientika Web-App](https://app.ambientika.it): die Geräte im eigenen Grundriss, die Luft zwischen ihnen im Takt der Wärmerückgewinnung, dazu Verlauf, Meldungen und das NeuraCell-X-Cockpit für Radon und Taupunkt. Angemeldet wird mit demselben Ambientika-Konto.

Noch keine Geräte? Die [Demo](https://app.ambientika.it/demo?lang=de) und der [Lüftungsplaner](https://app.ambientika.it/planer?lang=de) mit eigenem Grundriss laufen ohne Anmeldung.

## Datenschutz

E-Mail-Adresse und Passwort bleiben auf der HCU (Ordner `/data` des Plugins, nur für das Plugin lesbar) und gehen nur an die Ambientika-Cloud, wie bei der Ambientika App.

---

## English

Plugin for the Homematic IP Home Control Unit (HmIP-HCU1). It brings the **Ambientika SMART** and **OFFICE** ventilation units into the Homematic IP app, without an extra computer.

Homematic IP has no device type for fans, so everything a unit can be set to is a switch of its own, and the switches of a unit follow each other like radio buttons. Per Master the app shows **‹name› ventilation** (on = last operating mode, off = Off), one switch per operating mode chosen in HCUweb (**… Night**, **… Away**, **… Extraction 20 min**, **… Smart** by default; on sets the mode, off goes back to normal operation) and **… Speed 1 / 2 / 3** (fixed fan speed; off lets the unit choose again). Every unit gets **‹name› room climate** (temperature and humidity, 30-minute means). Every switch takes an on time. When a Master reports that its filters need cleaning, a message appears in the Homematic IP app; "Yes" resets the filter indicator. Humidity threshold, light sensor and air quality stay in the Ambientika app.

Requirements: HCU1 with firmware 1.4.7 or later, units set up in the Ambientika app, internet access, and the **developer mode** of the HCU (needed by eQ-3 for plugins installed from a file; according to the Connect API documentation it cannot be switched off once a Connect API client exists).

Status: 1.1.0 is the first public version. It is tested against a stand-in of the HCU built after eQ-3's Connect API documentation; please report experience with real installations as an issue or to info@ambientika.eu.

Installation: download the `.tar.gz` from Releases, open HCUweb (`https://hcu1-XXXX.local`), activate the developer mode, install the plugin from the file on the Plugins page, open it and enter the e-mail address and password of the Ambientika app. The devices appear in the inbox of the Homematic IP app.

Floor plan with airflow: the free [Ambientika web app](https://app.ambientika.it) shows the units on your own floor plan with the air moving between them, history, alerts and the NeuraCell-X cockpit; it signs in with the same Ambientika account. [Demo](https://app.ambientika.it/demo?lang=en) and [ventilation planner](https://app.ambientika.it/planer?lang=en) work without sign-up.

With or without the cloud: the units are read and controlled through the Ambientika cloud, with the same account as the Ambientika app. They need their Wi-Fi connection, and an internet connection is required. Since version 1.2.0 the plugin also works without the cloud: in HCUweb (Plugins > Ambientika), enter the address of your MQTT broker in the group "Without the cloud", for example `192.168.1.10`. The plugin then reads and controls the units through that broker; e-mail address and password are not needed. For power users who want to be independent of our servers there is the [Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app): in its local mode the units talk directly to your home server, entirely without the cloud. Set `HA_DISCOVERY_PROFILE=addon` in the Local App for this. Without the cloud it works with Home Assistant, Apple Home ([homebridge-ambientika](https://github.com/ambientika-eu/ambientika-mqtt-bridge/tree/main/homebridge-plugin)), Matter (Google Home, Amazon Alexa, SmartThings), Homey, Homematic IP, ioBroker, Node-RED, Loxone, openHAB and KNX.

## Development

```
npm install
npm test                 # unit tests and the whole chain against stand-ins of the HCU and the cloud
node test/smoke-image.js # the files of a built image as a separate process
npm run package          # dist/homematicip-hcu-ambientika-<version>.tar.gz (ARM64, docker buildx)
```

Run against a real HCU from a computer (developer mode, Connect API WebSocket exposed, client token created as described in the Connect API documentation):

```
HCU_URL=wss://hcu1-XXXX.local:9001 HCU_TOKEN=<token> DATA_DIR=./data node index.js
```

The cloud client and the status logic (`lib/`) are the same as in the Homey app and the Matterbridge plugin of Südwind.

Built on the [Homematic IP Connect API](https://github.com/homematicip/connect-api) 1.0.1. Not an official plugin of eQ-3. Homematic IP is a trademark of eQ-3 AG.

© Südwind GmbH – [ambientika.eu](https://www.ambientika.eu) – MIT License
