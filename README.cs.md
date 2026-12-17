🌐 [EN](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english) · [DE](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md) · [IT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.it.md) · [FR](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.fr.md) · [ES](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.es.md) · [NL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.nl.md) · [PL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pl.md) · [PT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pt.md) · [SV](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sv.md) · [DA](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.da.md) · **CS** · [SL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sl.md)

# Ambientika pro Homematic IP (HCU1)

Plugin pro Homematic IP Home Control Unit (HmIP-HCU1). Přivádí větrací jednotky **Ambientika SMART** a **OFFICE** do aplikace Homematic IP, bez dalšího počítače. Vyvíjí a spravuje **Südwind GmbH** (SUEDWIND S.R.L.), Eppan, Jižní Tyrolsko, výrobce Ambientika.

> **Stav:** verze 1.1.0 je první veřejná verze. Je ověřena proti napodobenině HCU postavené podle dokumentace Connect API společnosti eQ-3. Zkušenosti se skutečnými instalacemi prosím hlaste jako [issue](https://github.com/ambientika-eu/homematicip-hcu-ambientika/issues) nebo na info@ambientika.eu.

## Co se objeví v aplikaci Homematic IP

Homematic IP nemá typ zařízení pro ventilátory. Proto je vše, co lze na jednotce nastavit, samostatný spínač; spínače jedné jednotky se chovají jako přepínací tlačítka.

- **‹název› větrání:** zapnuto = jednotka běží ve svém posledním provozním režimu, vypnuto = režim Off
- **Jeden spínač pro každý provozní režim** zvolený v HCUweb (výchozí: Noc, Nepřítomnost, Odtah 20 min, Smart)
- **Stupeň 1 / 2 / 3:** pevný stupeň ventilátoru; vypnutí nechá jednotku volit stupeň opět samu
- **‹název› klima místnosti:** teplota a vlhkost (průměr za 30 minut)
- **Filtry:** když Master hlásí, že je třeba vyčistit filtry, objeví se v aplikaci Homematic IP zpráva; „Ano“ vynuluje indikaci filtrů.

**Spřažené jednotky:** Slave běží s Masterem své zóny. Provozní režim nastavujte na Masteru.

## Předpoklady

- Homematic IP Home Control Unit (HmIP-HCU1) s firmwarem 1.4.7 nebo novějším
- Jednotky jsou **nastavené v aplikaci Ambientika** a fungují v ní.
- **Vývojářský režim HCU:** podle eQ-3 lze vlastní pluginy instalovat jen ve vývojářském režimu. Podle dokumentace Connect API jej už nelze vypnout, jakmile byl vytvořen klient Connect API.

## Instalace

1. Stáhněte soubor `homematicip-hcu-ambientika-x.y.z.tar.gz` v [Releases](https://github.com/ambientika-eu/homematicip-hcu-ambientika/releases).
2. Otevřete HCUweb v prohlížeči: `https://hcu1-XXXX.local` (XXXX = poslední čtyři číslice SGTIN na spodní straně HCU).
3. Na stránce **Entwicklermodus / Developer mode** aktivujte vývojářský režim a na stránce **Plugins** nainstalujte plugin ze souboru.
4. Otevřete plugin **Ambientika**, zadejte e-mailovou adresu a heslo aplikace Ambientika a uložte.
5. Zařízení se objeví v **doručené poště** aplikace Homematic IP. Přiřaďte je tam místnostem.

## S cloudem nebo bez něj

Jednotky se čtou a ovládají přes cloud Ambientika, se stejným účtem jako aplikace Ambientika. Potřebují své připojení k Wi-Fi a je nutné připojení k internetu. Od verze 1.2.0 funguje plugin i bez cloudu: v HCUweb (Plugins > Ambientika) zadejte ve skupině „Without the cloud“ adresu svého MQTT brokeru, například `192.168.1.10`. Plugin pak jednotky čte a ovládá přes tento broker; e-mailová adresa a heslo nejsou potřeba.

Pro pokročilé uživatele, kteří chtějí být nezávislí na našich serverech, je tu [Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app): v lokálním režimu komunikují jednotky přímo s vaším domácím serverem, zcela bez cloudu. V Local App k tomu nastavte `HA_DISCOVERY_PROFILE=addon`. Bez cloudu funguje s Home Assistant, Apple Home ([homebridge-ambientika](https://github.com/ambientika-eu/ambientika-mqtt-bridge/tree/main/homebridge-plugin)), Matter (Google Home, Amazon Alexa, SmartThings), Homey, Homematic IP, ioBroker, Node-RED, Loxone, openHAB a KNX.

## Další

- Toto je stručný návod. Všechna nastavení, hodnoty a úplné řešení potíží najdete v [anglickém návodu](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english).
- **Půdorys s prouděním vzduchu:** bezplatná [webová aplikace Ambientika](https://app.ambientika.it) ukazuje jednotky na vašem vlastním půdorysu a vzduch, který mezi nimi proudí. Přihlašuje se stejným účtem Ambientika.
- Podpora: info@ambientika.eu · [www.ambientika.eu](https://www.ambientika.eu)

Nejde o oficiální plugin eQ-3. Homematic IP je ochranná známka eQ-3 AG.
