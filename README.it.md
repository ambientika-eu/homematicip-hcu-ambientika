🌐 [EN](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english) · [DE](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md) · **IT** · [FR](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.fr.md) · [ES](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.es.md) · [NL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.nl.md) · [PL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pl.md) · [PT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pt.md) · [SV](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sv.md) · [DA](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.da.md) · [CS](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.cs.md) · [SL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sl.md)

# Ambientika per Homematic IP (HCU1)

Plugin per la Homematic IP Home Control Unit (HmIP-HCU1). Porta le unità di ventilazione **Ambientika SMART** e **OFFICE** nell'app Homematic IP, senza un computer aggiuntivo. Sviluppato e mantenuto da **Südwind GmbH** (SUEDWIND S.R.L.), Appiano, Alto Adige, il produttore di Ambientika.

> **Stato:** la versione 1.1.0 è la prima versione pubblica. È verificata con una riproduzione della HCU costruita secondo la documentazione della Connect API di eQ-3. Vi preghiamo di segnalare le esperienze con impianti reali come [issue](https://github.com/ambientika-eu/homematicip-hcu-ambientika/issues) o a info@ambientika.eu.

## Cosa compare nell'app Homematic IP

Homematic IP non ha un tipo di dispositivo per i ventilatori. Perciò tutto ciò che si può impostare sull'unità è un interruttore a sé; gli interruttori di un'unità si comportano come pulsanti di opzione.

- **‹nome› ventilazione:** acceso = l'unità funziona nella sua ultima modalità, spento = modalità Off
- **Un interruttore per ogni modalità di funzionamento** scelta in HCUweb (predefinite: Notte, Assente, Espulsione 20 min, Smart)
- **Velocità 1 / 2 / 3:** velocità fissa del ventilatore; spento lascia di nuovo scegliere la velocità all'unità
- **‹nome› clima ambiente:** temperatura e umidità (media su 30 minuti)
- **Filtri:** quando un Master segnala che i filtri vanno puliti, nell'app Homematic IP compare un messaggio; «Sì» azzera l'indicazione dei filtri.

**Unità accoppiate:** uno Slave funziona con il Master della sua zona. Impostate la modalità di funzionamento sul Master.

## Requisiti

- Homematic IP Home Control Unit (HmIP-HCU1) con firmware 1.4.7 o successivo
- Le unità sono **configurate nell'app Ambientika** e lì funzionano.
- **Modalità sviluppatore della HCU:** secondo eQ-3 i plugin propri si possono installare solo in modalità sviluppatore. Secondo la documentazione della Connect API non si può più disattivare dopo che è stato creato un client Connect API.

## Installazione

1. Scaricate il file `homematicip-hcu-ambientika-x.y.z.tar.gz` da [Releases](https://github.com/ambientika-eu/homematicip-hcu-ambientika/releases).
2. Aprite HCUweb nel browser: `https://hcu1-XXXX.local` (XXXX = le ultime quattro cifre dell'SGTIN sul lato inferiore della HCU).
3. Attivate la modalità sviluppatore nella pagina **Entwicklermodus / Developer mode** e installate il plugin dal file nella pagina **Plugins**.
4. Aprite il plugin **Ambientika**, inserite indirizzo e-mail e password dell'app Ambientika e salvate.
5. I dispositivi compaiono nella **posta in arrivo** dell'app Homematic IP. Assegnateli lì alle stanze.

## Con o senza cloud

Le unità vengono lette e comandate tramite il cloud Ambientika, con lo stesso account dell'app Ambientika. Hanno bisogno della loro connessione Wi-Fi ed è necessaria una connessione a Internet. Dalla versione 1.2.0 il plugin funziona anche senza cloud: in HCUweb (Plugins > Ambientika) inserite nel gruppo «Senza cloud» l'indirizzo del vostro broker MQTT, ad esempio `192.168.1.10`. Il plugin legge e comanda le unità tramite questo broker; indirizzo e-mail e password non servono.

Per gli utenti esperti che vogliono essere indipendenti dai nostri server c'è la [Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app): nella sua modalità locale le unità comunicano direttamente con il vostro server di casa, completamente senza cloud. A tal fine impostate `HA_DISCOVERY_PROFILE=addon` nella Local App. Senza cloud funziona con Home Assistant, Apple Home ([homebridge-ambientika](https://github.com/ambientika-eu/ambientika-mqtt-bridge/tree/main/homebridge-plugin)), Matter (Google Home, Amazon Alexa, SmartThings), Homey, Homematic IP, ioBroker, Node-RED, Loxone, openHAB e KNX.

## Altro

- Questa è la guida breve. Tutte le impostazioni, i valori e la risoluzione dei problemi completa si trovano nella [guida in inglese](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english).
- **Planimetria con il flusso d'aria:** la [web app Ambientika](https://app.ambientika.it), gratuita, mostra le unità sulla vostra planimetria e l'aria che si muove tra di esse. Si accede con lo stesso account Ambientika.
- Assistenza: info@ambientika.eu · [www.ambientika.eu](https://www.ambientika.eu)

Non è un plugin ufficiale di eQ-3. Homematic IP è un marchio di eQ-3 AG.
