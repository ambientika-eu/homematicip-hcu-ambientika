🌐 [EN](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english) · [DE](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md) · [IT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.it.md) · [FR](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.fr.md) · [ES](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.es.md) · [NL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.nl.md) · **PL** · [PT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pt.md) · [SV](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sv.md) · [DA](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.da.md) · [CS](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.cs.md) · [SL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sl.md)

# Ambientika dla Homematic IP (HCU1)

Wtyczka dla Homematic IP Home Control Unit (HmIP-HCU1). Wprowadza urządzenia wentylacyjne **Ambientika SMART** i **OFFICE** do aplikacji Homematic IP, bez dodatkowego komputera. Opracowane i utrzymywane przez **Südwind GmbH** (SUEDWIND S.R.L.), Eppan, Południowy Tyrol, producenta Ambientika.

> **Stan:** wersja 1.1.0 jest pierwszą wersją publiczną. Została sprawdzona z odwzorowaniem HCU zbudowanym według dokumentacji Connect API firmy eQ-3. Doświadczenia z prawdziwymi instalacjami prosimy zgłaszać jako [issue](https://github.com/ambientika-eu/homematicip-hcu-ambientika/issues) lub na adres info@ambientika.eu.

## Co pojawia się w aplikacji Homematic IP

Homematic IP nie ma typu urządzenia dla wentylatorów. Dlatego wszystko, co można ustawić w urządzeniu, jest osobnym przełącznikiem; przełączniki jednego urządzenia zachowują się jak przyciski opcji.

- **‹nazwa› wentylacja:** włączony = urządzenie pracuje w ostatnim trybie pracy, wyłączony = tryb Off
- **Jeden przełącznik na każdy tryb pracy** wybrany w HCUweb (domyślnie: Noc, Nieobecność, Wywiew 20 min, Smart)
- **Bieg 1 / 2 / 3:** stały bieg wentylatora; wyłączenie pozwala urządzeniu znów samodzielnie wybierać bieg
- **‹nazwa› klimat pomieszczenia:** temperatura i wilgotność (średnia z 30 minut)
- **Filtry:** gdy Master zgłasza, że filtry wymagają czyszczenia, w aplikacji Homematic IP pojawia się komunikat; „Tak” resetuje wskaźnik filtrów.

**Urządzenia sprzężone:** Slave pracuje z Masterem swojej strefy. Tryb pracy ustawia się na Masterze.

## Wymagania

- Homematic IP Home Control Unit (HmIP-HCU1) z oprogramowaniem 1.4.7 lub nowszym
- Urządzenia są **skonfigurowane w aplikacji Ambientika** i tam działają.
- **Tryb programisty HCU:** według eQ-3 własne wtyczki można instalować tylko w trybie programisty. Według dokumentacji Connect API nie da się go już wyłączyć po utworzeniu klienta Connect API.

## Instalacja

1. Pobierz plik `homematicip-hcu-ambientika-x.y.z.tar.gz` z [Releases](https://github.com/ambientika-eu/homematicip-hcu-ambientika/releases).
2. Otwórz HCUweb w przeglądarce: `https://hcu1-XXXX.local` (XXXX = cztery ostatnie cyfry SGTIN na spodzie HCU).
3. Włącz tryb programisty na stronie **Entwicklermodus / Developer mode** i zainstaluj wtyczkę z pliku na stronie **Plugins**.
4. Otwórz wtyczkę **Ambientika**, wpisz adres e-mail i hasło aplikacji Ambientika i zapisz.
5. Urządzenia pojawią się w **skrzynce odbiorczej** aplikacji Homematic IP. Przypisz je tam do pomieszczeń.

## Z chmurą lub bez

Urządzenia są odczytywane i sterowane przez chmurę Ambientika, z tym samym kontem co aplikacja Ambientika. Potrzebują swojego połączenia Wi-Fi, a połączenie z internetem jest wymagane. Od wersji 1.2.0 wtyczka działa także bez chmury: w HCUweb (Plugins > Ambientika) wpisz w grupie „Without the cloud” adres swojego brokera MQTT, na przykład `192.168.1.10`. Wtyczka odczytuje urządzenia i steruje nimi przez ten broker; adres e-mail i hasło nie są potrzebne.

Dla zaawansowanych użytkowników, którzy chcą być niezależni od naszych serwerów, jest [Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app): w trybie lokalnym urządzenia komunikują się bezpośrednio z Twoim serwerem domowym, całkowicie bez chmury. W tym celu ustaw w Local App `HA_DISCOVERY_PROFILE=addon`. Bez chmury działa z Home Assistant, Apple Home ([homebridge-ambientika](https://github.com/ambientika-eu/ambientika-mqtt-bridge/tree/main/homebridge-plugin)), Matter (Google Home, Amazon Alexa, SmartThings), Homey, Homematic IP, ioBroker, Node-RED, Loxone, openHAB i KNX.

## Więcej

- To jest skrócona instrukcja. Wszystkie ustawienia, wartości i pełne rozwiązywanie problemów znajdują się w [instrukcji po angielsku](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english).
- **Rzut mieszkania z przepływem powietrza:** bezpłatna [aplikacja internetowa Ambientika](https://app.ambientika.it) pokazuje urządzenia na Twoim własnym rzucie i powietrze przepływające między nimi. Logowanie odbywa się tym samym kontem Ambientika.
- Wsparcie: info@ambientika.eu · [www.ambientika.eu](https://www.ambientika.eu)

To nie jest oficjalna wtyczka eQ-3. Homematic IP jest znakiem towarowym eQ-3 AG.
