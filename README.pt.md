🌐 [EN](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english) · [DE](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md) · [IT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.it.md) · [FR](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.fr.md) · [ES](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.es.md) · [NL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.nl.md) · [PL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pl.md) · **PT** · [SV](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sv.md) · [DA](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.da.md) · [CS](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.cs.md) · [SL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sl.md)

# Ambientika para Homematic IP (HCU1)

Plugin para a Homematic IP Home Control Unit (HmIP-HCU1). Leva as unidades de ventilação **Ambientika SMART** e **OFFICE** para a app Homematic IP, sem um computador adicional. Desenvolvido e mantido pela **Südwind GmbH** (SUEDWIND S.R.L.), Appiano, Tirol do Sul, o fabricante da Ambientika.

> **Estado:** a versão 1.1.0 é a primeira versão pública. Está testada com uma réplica da HCU construída segundo a documentação da Connect API da eQ-3. Pedimos que comunique experiências com instalações reais como [issue](https://github.com/ambientika-eu/homematicip-hcu-ambientika/issues) ou para info@ambientika.eu.

## O que aparece na app Homematic IP

O Homematic IP não tem um tipo de dispositivo para ventiladores. Por isso tudo o que se pode definir na unidade é um interruptor próprio; os interruptores de uma unidade comportam-se como botões de opção.

- **‹nome› ventilação:** ligado = a unidade funciona no seu último modo, desligado = modo Off
- **Um interruptor por cada modo de funcionamento** escolhido no HCUweb (por predefinição: Noite, Ausente, Extração 20 min, Smart)
- **Velocidade 1 / 2 / 3:** velocidade fixa do ventilador; desligado deixa a unidade voltar a escolher a velocidade
- **‹nome› clima ambiente:** temperatura e humidade (média de 30 minutos)
- **Filtros:** quando um Master comunica que os filtros têm de ser limpos, aparece uma mensagem na app Homematic IP; «Sim» repõe a indicação dos filtros.

**Unidades acopladas:** um Slave funciona com o Master da sua zona. Defina o modo de funcionamento no Master.

## Requisitos

- Homematic IP Home Control Unit (HmIP-HCU1) com firmware 1.4.7 ou posterior
- As unidades estão **configuradas na app Ambientika** e funcionam nela.
- **Modo de programador da HCU:** segundo a eQ-3, os plugins próprios só podem ser instalados em modo de programador. Segundo a documentação da Connect API, já não pode ser desativado depois de criado um cliente Connect API.

## Instalação

1. Descarregue o ficheiro `homematicip-hcu-ambientika-x.y.z.tar.gz` em [Releases](https://github.com/ambientika-eu/homematicip-hcu-ambientika/releases).
2. Abra o HCUweb no navegador: `https://hcu1-XXXX.local` (XXXX = os quatro últimos dígitos do SGTIN na parte inferior da HCU).
3. Ative o modo de programador na página **Entwicklermodus / Developer mode** e instale o plugin a partir do ficheiro na página **Plugins**.
4. Abra o plugin **Ambientika**, introduza o endereço de e-mail e a palavra-passe da app Ambientika e guarde.
5. Os dispositivos aparecem na **caixa de entrada** da app Homematic IP. Atribua-os aí às divisões.

## Com ou sem cloud

As unidades são lidas e controladas através da cloud Ambientika, com a mesma conta da app Ambientika. Precisam da sua ligação Wi-Fi e é necessária uma ligação à Internet. A partir da versão 1.2.0 o plugin também funciona sem cloud: no HCUweb (Plugins > Ambientika), introduza no grupo «Without the cloud» o endereço do seu broker MQTT, por exemplo `192.168.1.10`. O plugin lê e controla as unidades através desse broker; o endereço de e-mail e a palavra-passe não são necessários.

Para os utilizadores avançados que querem ser independentes dos nossos servidores existe a [Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app): no seu modo local as unidades comunicam diretamente com o seu servidor doméstico, totalmente sem cloud. Para isso, defina `HA_DISCOVERY_PROFILE=addon` na Local App. Sem cloud funciona com Home Assistant, Apple Home ([homebridge-ambientika](https://github.com/ambientika-eu/ambientika-mqtt-bridge/tree/main/homebridge-plugin)), Matter (Google Home, Amazon Alexa, SmartThings), Homey, Homematic IP, ioBroker, Node-RED, Loxone, openHAB e KNX.

## Mais

- Este é o guia resumido. Todas as definições, os valores e a resolução de problemas completa estão no [guia em inglês](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english).
- **Planta com o fluxo de ar:** a [aplicação web Ambientika](https://app.ambientika.it), gratuita, mostra as unidades na sua própria planta e o ar a circular entre elas. O acesso faz-se com a mesma conta Ambientika.
- Suporte: info@ambientika.eu · [www.ambientika.eu](https://www.ambientika.eu)

Não é um plugin oficial da eQ-3. Homematic IP é uma marca da eQ-3 AG.
