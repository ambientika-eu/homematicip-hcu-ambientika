🌐 [EN](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english) · [DE](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md) · [IT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.it.md) · [FR](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.fr.md) · [ES](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.es.md) · [NL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.nl.md) · [PL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pl.md) · [PT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pt.md) · [SV](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sv.md) · **DA** · [CS](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.cs.md) · [SL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sl.md)

# Ambientika til Homematic IP (HCU1)

Plugin til Homematic IP Home Control Unit (HmIP-HCU1). Det bringer ventilationsenhederne **Ambientika SMART** og **OFFICE** ind i Homematic IP-appen, uden ekstra computer. Udviklet og vedligeholdt af **Südwind GmbH** (SUEDWIND S.R.L.), Eppan, Sydtyrol, producenten af Ambientika.

> **Status:** version 1.1.0 er den første offentlige version. Den er testet mod en efterligning af HCU'en bygget efter eQ-3's dokumentation af Connect API. Meld gerne erfaringer med rigtige anlæg som et [issue](https://github.com/ambientika-eu/homematicip-hcu-ambientika/issues) eller til info@ambientika.eu.

## Det vises i Homematic IP-appen

Homematic IP har ingen enhedstype til ventilatorer. Derfor er alt, hvad der kan indstilles på enheden, en kontakt for sig; kontakterne for en enhed opfører sig som alternativknapper.

- **‹navn› ventilation:** tændt = enheden kører i sin seneste driftstilstand, slukket = driftstilstanden Off
- **Én kontakt pr. driftstilstand**, som er valgt i HCUweb (standard: Nat, Fraværende, Udsugning 20 min, Smart)
- **Trin 1 / 2 / 3:** fast ventilatortrin; slukket lader enheden vælge trinnet selv igen
- **‹navn› rumklima:** temperatur og luftfugtighed (gennemsnit over 30 minutter)
- **Filter:** når en Master melder, at filtrene skal rengøres, vises en meddelelse i Homematic IP-appen; "Ja" nulstiller filterindikatoren.

**Koblede enheder:** en Slave kører sammen med zonens Master. Indstil driftstilstanden på Masteren.

## Forudsætninger

- Homematic IP Home Control Unit (HmIP-HCU1) med firmware 1.4.7 eller nyere
- Enhederne er **sat op i Ambientika-appen** og virker der.
- **Udviklertilstand på HCU'en:** ifølge eQ-3 kan egne plugins kun installeres i udviklertilstand. Ifølge dokumentationen af Connect API kan den ikke slås fra igen, når der først er oprettet en Connect API-klient.

## Installation

1. Hent filen `homematicip-hcu-ambientika-x.y.z.tar.gz` under [Releases](https://github.com/ambientika-eu/homematicip-hcu-ambientika/releases).
2. Åbn HCUweb i browseren: `https://hcu1-XXXX.local` (XXXX = de sidste fire cifre i SGTIN på undersiden af HCU'en).
3. Aktivér udviklertilstanden på siden **Entwicklermodus / Developer mode**, og installer pluginet fra filen på siden **Plugins**.
4. Åbn pluginet **Ambientika**, angiv e-mailadresse og adgangskode til Ambientika-appen, og gem.
5. Enhederne vises i **indbakken** i Homematic IP-appen. Tildel dem til rum dér.

## Med eller uden cloud

Enhederne læses og styres via Ambientika-clouden, med samme konto som Ambientika-appen. De skal have deres Wi-Fi-forbindelse, og der kræves en internetforbindelse. Fra version 1.2.0 virker pluginet også uden cloud: i HCUweb (Plugins > Ambientika) angiver du adressen på din MQTT-broker i gruppen »Without the cloud«, for eksempel `192.168.1.10`. Pluginet læser og styrer så enhederne via den broker; e-mailadresse og adgangskode er ikke nødvendige.

Til avancerede brugere, der vil være uafhængige af vores servere, findes [Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app): i lokal tilstand kommunikerer enhederne direkte med din hjemmeserver, helt uden cloud. Indstil `HA_DISCOVERY_PROFILE=addon` i Local App til dette. Uden cloud virker den med Home Assistant, Apple Home ([homebridge-ambientika](https://github.com/ambientika-eu/ambientika-mqtt-bridge/tree/main/homebridge-plugin)), Matter (Google Home, Amazon Alexa, SmartThings), Homey, Homematic IP, ioBroker, Node-RED, Loxone, openHAB og KNX.

## Mere

- Dette er den korte vejledning. Alle indstillinger, værdier og den fulde fejlfinding står i den [engelske vejledning](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english).
- **Plantegning med luftstrøm:** den gratis [Ambientika-webapp](https://app.ambientika.it) viser enhederne på din egen plantegning og luften, der bevæger sig mellem dem. Du logger ind med den samme Ambientika-konto.
- Support: info@ambientika.eu · [www.ambientika.eu](https://www.ambientika.eu)

Ikke et officielt plugin fra eQ-3. Homematic IP er et varemærke tilhørende eQ-3 AG.
