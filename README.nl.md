🌐 [EN](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english) · [DE](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md) · [IT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.it.md) · [FR](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.fr.md) · [ES](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.es.md) · **NL** · [PL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pl.md) · [PT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pt.md) · [SV](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sv.md) · [DA](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.da.md) · [CS](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.cs.md) · [SL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sl.md)

# Ambientika voor Homematic IP (HCU1)

Plugin voor de Homematic IP Home Control Unit (HmIP-HCU1). Hij brengt de ventilatie-units **Ambientika SMART** en **OFFICE** in de Homematic IP-app, zonder extra computer. Ontwikkeld en onderhouden door **Südwind GmbH** (SUEDWIND S.R.L.), Eppan, Zuid-Tirol, de fabrikant van Ambientika.

> **Stand:** versie 1.1.0 is de eerste openbare versie. Ze is getest tegen een nabootsing van de HCU volgens de Connect API-documentatie van eQ-3. Meld ervaringen met echte installaties graag als [issue](https://github.com/ambientika-eu/homematicip-hcu-ambientika/issues) of aan info@ambientika.eu.

## Wat in de Homematic IP-app verschijnt

Homematic IP kent geen apparaattype voor ventilatoren. Daarom is alles wat op de unit kan worden ingesteld een eigen schakelaar; de schakelaars van een unit gedragen zich als keuzerondjes.

- **‹naam› ventilatie:** aan = de unit werkt in zijn laatste bedrijfsmodus, uit = bedrijfsmodus Off
- **Eén schakelaar per bedrijfsmodus** die in HCUweb is gekozen (standaard: Nacht, Afwezig, Afzuigen 20 min, Smart)
- **Stand 1 / 2 / 3:** vaste ventilatorstand; uit laat de unit de stand weer zelf kiezen
- **‹naam› ruimteklimaat:** temperatuur en luchtvochtigheid (gemiddelde over 30 minuten)
- **Filter:** meldt een Master dat de filters gereinigd moeten worden, dan verschijnt een melding in de Homematic IP-app; "Ja" zet de filterindicatie terug.

**Gekoppelde units:** een Slave werkt met de Master van zijn zone. Stel de bedrijfsmodus in op de Master.

## Voorwaarden

- Homematic IP Home Control Unit (HmIP-HCU1) met firmware 1.4.7 of nieuwer
- De units zijn **ingesteld in de Ambientika-app** en werken daar.
- **Ontwikkelaarsmodus van de HCU:** volgens eQ-3 kunnen eigen plugins alleen in de ontwikkelaarsmodus worden geïnstalleerd. Volgens de documentatie van de Connect API kan die niet meer worden uitgeschakeld zodra een Connect API-client is aangemaakt.

## Installatie

1. Download het bestand `homematicip-hcu-ambientika-x.y.z.tar.gz` onder [Releases](https://github.com/ambientika-eu/homematicip-hcu-ambientika/releases).
2. Open HCUweb in de browser: `https://hcu1-XXXX.local` (XXXX = de laatste vier cijfers van de SGTIN aan de onderkant van de HCU).
3. Activeer de ontwikkelaarsmodus op de pagina **Entwicklermodus / Developer mode** en installeer de plugin vanuit het bestand op de pagina **Plugins**.
4. Open de plugin **Ambientika**, vul het e-mailadres en wachtwoord van de Ambientika-app in en sla op.
5. De apparaten verschijnen in het **postvak IN** van de Homematic IP-app. Wijs ze daar aan ruimtes toe.

## Met of zonder cloud

De units worden via de Ambientika-cloud uitgelezen en bestuurd, met hetzelfde account als de Ambientika-app. Ze hebben hun wifiverbinding nodig, en een internetverbinding is vereist. Sinds versie 1.2.0 werkt de plugin ook zonder cloud: vul in HCUweb (Plugins > Ambientika) in de groep “Without the cloud” het adres van uw MQTT-broker in, bijvoorbeeld `192.168.1.10`. De plugin leest en bedient de units dan via die broker; e-mailadres en wachtwoord zijn niet nodig.

Voor gevorderde gebruikers die onafhankelijk van onze servers willen zijn, is er de [Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app): in de lokale modus communiceren de units rechtstreeks met uw thuisserver, volledig zonder cloud. Stel daarvoor in de Local App `HA_DISCOVERY_PROFILE=addon` in. Zonder cloud werkt ze met Home Assistant, Apple Home ([homebridge-ambientika](https://github.com/ambientika-eu/ambientika-mqtt-bridge/tree/main/homebridge-plugin)), Matter (Google Home, Amazon Alexa, SmartThings), Homey, Homematic IP, ioBroker, Node-RED, Loxone, openHAB en KNX.

## Meer

- Dit is de korte handleiding. Alle instellingen, waarden en de volledige probleemoplossing staan in de [Engelse handleiding](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english).
- **Plattegrond met luchtstroom:** de gratis [Ambientika-webapp](https://app.ambientika.it) toont de units op uw eigen plattegrond en de lucht die ertussen stroomt. U meldt zich aan met hetzelfde Ambientika-account.
- Ondersteuning: info@ambientika.eu · [www.ambientika.eu](https://www.ambientika.eu)

Geen officiële plugin van eQ-3. Homematic IP is een merk van eQ-3 AG.
