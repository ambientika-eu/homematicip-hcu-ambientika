🌐 [EN](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english) · [DE](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md) · [IT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.it.md) · [FR](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.fr.md) · [ES](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.es.md) · [NL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.nl.md) · [PL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pl.md) · [PT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pt.md) · **SV** · [DA](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.da.md) · [CS](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.cs.md) · [SL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sl.md)

# Ambientika för Homematic IP (HCU1)

Plugin för Homematic IP Home Control Unit (HmIP-HCU1). Det tar ventilationsaggregaten **Ambientika SMART** och **OFFICE** till Homematic IP-appen, utan extra dator. Utvecklad och underhållen av **Südwind GmbH** (SUEDWIND S.R.L.), Eppan, Sydtyrolen, tillverkaren av Ambientika.

> **Status:** version 1.1.0 är den första offentliga versionen. Den är testad mot en efterbildning av HCU byggd efter eQ-3:s dokumentation av Connect API. Rapportera gärna erfarenheter från verkliga anläggningar som ett [issue](https://github.com/ambientika-eu/homematicip-hcu-ambientika/issues) eller till info@ambientika.eu.

## Det här visas i Homematic IP-appen

Homematic IP har ingen enhetstyp för fläktar. Därför är allt som kan ställas in på aggregatet en egen brytare; brytarna för ett aggregat beter sig som alternativknappar.

- **‹namn› ventilation:** på = aggregatet går i sitt senaste driftläge, av = driftläget Off
- **En brytare per driftläge** som har valts i HCUweb (standard: Natt, Borta, Frånluft 20 min, Smart)
- **Steg 1 / 2 / 3:** fast fläktsteg; av låter aggregatet välja steg självt igen
- **‹namn› rumsklimat:** temperatur och luftfuktighet (medelvärde över 30 minuter)
- **Filter:** när en Master meddelar att filtren ska rengöras visas ett meddelande i Homematic IP-appen; ”Ja” återställer filterindikeringen.

**Kopplade aggregat:** en Slave arbetar tillsammans med zonens Master. Ställ in driftläget på Mastern.

## Förutsättningar

- Homematic IP Home Control Unit (HmIP-HCU1) med firmware 1.4.7 eller senare
- Aggregaten är **konfigurerade i Ambientika-appen** och fungerar där.
- **Utvecklarläge på HCU:** enligt eQ-3 kan egna plugin bara installeras i utvecklarläge. Enligt dokumentationen av Connect API kan det inte stängas av igen när en Connect API-klient väl har skapats.

## Installation

1. Ladda ner filen `homematicip-hcu-ambientika-x.y.z.tar.gz` under [Releases](https://github.com/ambientika-eu/homematicip-hcu-ambientika/releases).
2. Öppna HCUweb i webbläsaren: `https://hcu1-XXXX.local` (XXXX = de fyra sista siffrorna i SGTIN på undersidan av HCU).
3. Aktivera utvecklarläget på sidan **Entwicklermodus / Developer mode** och installera pluginet från filen på sidan **Plugins**.
4. Öppna pluginet **Ambientika**, ange e-postadress och lösenord för Ambientika-appen och spara.
5. Enheterna visas i **inkorgen** i Homematic IP-appen. Tilldela dem rum där.

## Med eller utan moln

Aggregaten läses och styrs via Ambientikas moln, med samma konto som Ambientika-appen. De behöver sin Wi-Fi-anslutning, och en internetanslutning krävs. Från version 1.2.0 fungerar pluginet även utan moln: i HCUweb (Plugins > Ambientika) anger du adressen till din MQTT-broker i gruppen ”Without the cloud”, till exempel `192.168.1.10`. Pluginet läser och styr då aggregaten via den brokern; e-postadress och lösenord behövs inte.

För avancerade användare som vill vara oberoende av våra servrar finns [Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app): i lokalt läge kommunicerar aggregaten direkt med din hemserver, helt utan moln. Ställ in `HA_DISCOVERY_PROFILE=addon` i Local App för detta. Utan moln fungerar den med Home Assistant, Apple Home ([homebridge-ambientika](https://github.com/ambientika-eu/ambientika-mqtt-bridge/tree/main/homebridge-plugin)), Matter (Google Home, Amazon Alexa, SmartThings), Homey, Homematic IP, ioBroker, Node-RED, Loxone, openHAB och KNX.

## Mer

- Det här är den korta guiden. Alla inställningar, värden och den fullständiga felsökningen finns i den [engelska guiden](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english).
- **Planritning med luftflöde:** den kostnadsfria [Ambientika-webbappen](https://app.ambientika.it) visar aggregaten på din egen planritning och luften som rör sig mellan dem. Du loggar in med samma Ambientika-konto.
- Support: info@ambientika.eu · [www.ambientika.eu](https://www.ambientika.eu)

Inget officiellt plugin från eQ-3. Homematic IP är ett varumärke som tillhör eQ-3 AG.
