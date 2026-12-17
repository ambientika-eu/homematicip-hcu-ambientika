🌐 [EN](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english) · [DE](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md) · [IT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.it.md) · **FR** · [ES](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.es.md) · [NL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.nl.md) · [PL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pl.md) · [PT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pt.md) · [SV](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sv.md) · [DA](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.da.md) · [CS](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.cs.md) · [SL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sl.md)

# Ambientika pour Homematic IP (HCU1)

Plugin pour la Homematic IP Home Control Unit (HmIP-HCU1). Il amène les unités de ventilation **Ambientika SMART** et **OFFICE** dans l'application Homematic IP, sans ordinateur supplémentaire. Développé et maintenu par **Südwind GmbH** (SUEDWIND S.R.L.), Appiano, Tyrol du Sud, le fabricant d'Ambientika.

> **État :** la version 1.1.0 est la première version publique. Elle est vérifiée avec une reproduction de la HCU construite d'après la documentation de la Connect API d'eQ-3. Merci de signaler vos expériences avec des installations réelles sous forme d'[issue](https://github.com/ambientika-eu/homematicip-hcu-ambientika/issues) ou à info@ambientika.eu.

## Ce qui apparaît dans l'application Homematic IP

Homematic IP n'a pas de type d'appareil pour les ventilateurs. Tout ce qui se règle sur l'unité est donc un interrupteur à part ; les interrupteurs d'une unité se comportent comme des boutons radio.

- **‹nom› ventilation :** marche = l'unité fonctionne dans son dernier mode, arrêt = mode Off
- **Un interrupteur par mode de fonctionnement** choisi dans HCUweb (par défaut : Nuit, Absent, Extraction 20 min, Smart)
- **Vitesse 1 / 2 / 3 :** vitesse fixe du ventilateur ; arrêt laisse l'unité choisir de nouveau la vitesse elle-même
- **‹nom› climat ambiant :** température et humidité (moyenne sur 30 minutes)
- **Filtres :** lorsqu'un Master signale que les filtres sont à nettoyer, un message apparaît dans l'application Homematic IP ; « Oui » remet à zéro l'indication des filtres.

**Unités couplées :** un Slave fonctionne avec le Master de sa zone. Réglez le mode de fonctionnement sur le Master.

## Prérequis

- Homematic IP Home Control Unit (HmIP-HCU1) avec le firmware 1.4.7 ou plus récent
- Les unités sont **configurées dans l'application Ambientika** et y fonctionnent.
- **Mode développeur de la HCU :** selon eQ-3, vos propres plugins ne s'installent qu'en mode développeur. Selon la documentation de la Connect API, il ne peut plus être désactivé une fois qu'un client Connect API a été créé.

## Installation

1. Téléchargez le fichier `homematicip-hcu-ambientika-x.y.z.tar.gz` sous [Releases](https://github.com/ambientika-eu/homematicip-hcu-ambientika/releases).
2. Ouvrez HCUweb dans le navigateur : `https://hcu1-XXXX.local` (XXXX = les quatre derniers chiffres du SGTIN sous la HCU).
3. Activez le mode développeur sur la page **Entwicklermodus / Developer mode** et installez le plugin à partir du fichier sur la page **Plugins**.
4. Ouvrez le plugin **Ambientika**, saisissez l'adresse e-mail et le mot de passe de l'application Ambientika et enregistrez.
5. Les appareils apparaissent dans la **boîte de réception** de l'application Homematic IP. Attribuez-les-y aux pièces.

## Avec ou sans cloud

Les unités sont lues et commandées via le cloud Ambientika, avec le même compte que l'application Ambientika. Elles ont besoin de leur connexion Wi-Fi et une connexion Internet est nécessaire. Depuis la version 1.2.0, le plugin fonctionne aussi sans cloud : dans HCUweb (Plugins > Ambientika), saisissez dans le groupe « Without the cloud » l'adresse de votre broker MQTT, par exemple `192.168.1.10`. Le plugin lit et commande alors les unités via ce broker ; l'adresse e-mail et le mot de passe ne sont pas nécessaires.

Pour les utilisateurs avancés qui veulent être indépendants de nos serveurs, il y a l'[Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app) : dans son mode local, les unités communiquent directement avec votre serveur domestique, entièrement sans cloud. Pour cela, réglez `HA_DISCOVERY_PROFILE=addon` dans la Local App. Sans cloud, elle fonctionne avec Home Assistant, Apple Home ([homebridge-ambientika](https://github.com/ambientika-eu/ambientika-mqtt-bridge/tree/main/homebridge-plugin)), Matter (Google Home, Amazon Alexa, SmartThings), Homey, Homematic IP, ioBroker, Node-RED, Loxone, openHAB et KNX.

## En savoir plus

- Ceci est le guide abrégé. Tous les réglages, toutes les valeurs et le dépannage complet se trouvent dans le [guide en anglais](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english).
- **Plan avec le flux d'air :** l'[application web Ambientika](https://app.ambientika.it), gratuite, montre les unités sur votre propre plan et l'air qui circule entre elles. On s'y connecte avec le même compte Ambientika.
- Assistance : info@ambientika.eu · [www.ambientika.eu](https://www.ambientika.eu)

Ce n'est pas un plugin officiel d'eQ-3. Homematic IP est une marque d'eQ-3 AG.
