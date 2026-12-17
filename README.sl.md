🌐 [EN](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english) · [DE](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md) · [IT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.it.md) · [FR](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.fr.md) · [ES](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.es.md) · [NL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.nl.md) · [PL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pl.md) · [PT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pt.md) · [SV](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sv.md) · [DA](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.da.md) · [CS](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.cs.md) · **SL**

# Ambientika za Homematic IP (HCU1)

Vtičnik za Homematic IP Home Control Unit (HmIP-HCU1). Prezračevalni napravi **Ambientika SMART** in **OFFICE** pripelje v aplikacijo Homematic IP, brez dodatnega računalnika. Razvija in vzdržuje **Südwind GmbH** (SUEDWIND S.R.L.), Eppan, Južna Tirolska, proizvajalec naprav Ambientika.

> **Stanje:** različica 1.1.0 je prva javna različica. Preverjena je s posnetkom enote HCU, zgrajenim po dokumentaciji Connect API podjetja eQ-3. Izkušnje z resničnimi sistemi prosimo sporočite kot [issue](https://github.com/ambientika-eu/homematicip-hcu-ambientika/issues) ali na info@ambientika.eu.

## Kaj se prikaže v aplikaciji Homematic IP

Homematic IP nima vrste naprave za ventilatorje. Zato je vse, kar je mogoče nastaviti na napravi, samostojno stikalo; stikala ene naprave se obnašajo kot izbirni gumbi.

- **‹ime› prezračevanje:** vklop = naprava deluje v svojem zadnjem načinu delovanja, izklop = način Off
- **Eno stikalo za vsak način delovanja**, izbran v HCUweb (privzeto: Noč, Odsoten, Odvod 20 min, Smart)
- **Stopnja 1 / 2 / 3:** stalna stopnja ventilatorja; izklop napravi znova prepusti izbiro stopnje
- **‹ime› klima prostora:** temperatura in vlažnost zraka (povprečje 30 minut)
- **Filtri:** ko Master sporoči, da je treba očistiti filtre, se v aplikaciji Homematic IP prikaže sporočilo; »Da« ponastavi prikaz filtrov.

**Povezane naprave:** Slave deluje z napravo Master svojega območja. Način delovanja nastavite na napravi Master.

## Pogoji

- Homematic IP Home Control Unit (HmIP-HCU1) s strojno programsko opremo 1.4.7 ali novejšo
- Naprave so **nastavljene v aplikaciji Ambientika** in tam delujejo.
- **Razvijalski način enote HCU:** po navedbah eQ-3 je lastne vtičnike mogoče namestiti samo v razvijalskem načinu. Po dokumentaciji Connect API ga ni več mogoče izklopiti, ko je enkrat ustvarjen odjemalec Connect API.

## Namestitev

1. Prenesite datoteko `homematicip-hcu-ambientika-x.y.z.tar.gz` pod [Releases](https://github.com/ambientika-eu/homematicip-hcu-ambientika/releases).
2. Odprite HCUweb v brskalniku: `https://hcu1-XXXX.local` (XXXX = zadnje štiri števke SGTIN na spodnji strani enote HCU).
3. Na strani **Entwicklermodus / Developer mode** vklopite razvijalski način in na strani **Plugins** namestite vtičnik iz datoteke.
4. Odprite vtičnik **Ambientika**, vnesite e-poštni naslov in geslo aplikacije Ambientika ter shranite.
5. Naprave se prikažejo v **nabiralniku** aplikacije Homematic IP. Tam jih dodelite prostorom.

## Z oblakom ali brez njega

Naprave se berejo in upravljajo prek oblaka Ambientika, z istim računom kot aplikacija Ambientika. Potrebujejo svojo povezavo Wi-Fi, potrebna je tudi internetna povezava. Od različice 1.2.0 vtičnik deluje tudi brez oblaka: v HCUweb (Plugins > Ambientika) v skupini »Without the cloud« vnesite naslov svojega posrednika MQTT, na primer `192.168.1.10`. Vtičnik nato naprave bere in upravlja prek tega posrednika; e-poštni naslov in geslo nista potrebna.

Za napredne uporabnike, ki želijo biti neodvisni od naših strežnikov, je na voljo [Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app): v lokalnem načinu naprave komunicirajo neposredno z vašim domačim strežnikom, povsem brez oblaka. V ta namen v Local App nastavite `HA_DISCOVERY_PROFILE=addon`. Brez oblaka deluje s Home Assistantom, Apple Home ([homebridge-ambientika](https://github.com/ambientika-eu/ambientika-mqtt-bridge/tree/main/homebridge-plugin)), Matter (Google Home, Amazon Alexa, SmartThings), Homey, Homematic IP, ioBrokerjem, Node-RED, Loxone, openHAB in KNX.

## Več

- To so kratka navodila. Vse nastavitve, vrednosti in celotno odpravljanje težav so v [angleških navodilih](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english).
- **Tloris s tokom zraka:** brezplačna [spletna aplikacija Ambientika](https://app.ambientika.it) prikazuje naprave na vašem tlorisu in zrak, ki se giblje med njimi. Prijavite se z istim računom Ambientika.
- Podpora: info@ambientika.eu · [www.ambientika.eu](https://www.ambientika.eu)

To ni uradni vtičnik podjetja eQ-3. Homematic IP je blagovna znamka podjetja eQ-3 AG.
