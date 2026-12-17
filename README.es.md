🌐 [EN](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english) · [DE](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md) · [IT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.it.md) · [FR](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.fr.md) · **ES** · [NL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.nl.md) · [PL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pl.md) · [PT](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.pt.md) · [SV](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sv.md) · [DA](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.da.md) · [CS](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.cs.md) · [SL](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.sl.md)

# Ambientika para Homematic IP (HCU1)

Plugin para la Homematic IP Home Control Unit (HmIP-HCU1). Lleva los equipos de ventilación **Ambientika SMART** y **OFFICE** a la app Homematic IP, sin un ordenador adicional. Desarrollado y mantenido por **Südwind GmbH** (SUEDWIND S.R.L.), Appiano, Tirol del Sur, el fabricante de Ambientika.

> **Estado:** la versión 1.1.0 es la primera versión pública. Está probada con una réplica de la HCU construida según la documentación de la Connect API de eQ-3. Le rogamos que comunique sus experiencias con instalaciones reales como [issue](https://github.com/ambientika-eu/homematicip-hcu-ambientika/issues) o a info@ambientika.eu.

## Qué aparece en la app Homematic IP

Homematic IP no tiene un tipo de dispositivo para ventiladores. Por eso todo lo que se puede ajustar en el equipo es un interruptor propio; los interruptores de un equipo se comportan como botones de opción.

- **‹nombre› ventilación:** encendido = el equipo funciona en su último modo, apagado = modo Off
- **Un interruptor por cada modo de funcionamiento** elegido en HCUweb (por defecto: Noche, Ausente, Extracción 20 min, Smart)
- **Velocidad 1 / 2 / 3:** velocidad fija del ventilador; apagado deja que el equipo vuelva a elegir la velocidad
- **‹nombre› clima ambiente:** temperatura y humedad (media de 30 minutos)
- **Filtros:** cuando un Master avisa de que hay que limpiar los filtros, aparece un mensaje en la app Homematic IP; «Sí» reinicia el indicador de los filtros.

**Equipos acoplados:** un Slave funciona con el Master de su zona. Ajuste el modo de funcionamiento en el Master.

## Requisitos

- Homematic IP Home Control Unit (HmIP-HCU1) con firmware 1.4.7 o posterior
- Los equipos están **configurados en la app Ambientika** y funcionan allí.
- **Modo de desarrollador de la HCU:** según eQ-3, los plugins propios solo se pueden instalar en modo de desarrollador. Según la documentación de la Connect API, ya no se puede desactivar una vez creado un cliente Connect API.

## Instalación

1. Descargue el archivo `homematicip-hcu-ambientika-x.y.z.tar.gz` en [Releases](https://github.com/ambientika-eu/homematicip-hcu-ambientika/releases).
2. Abra HCUweb en el navegador: `https://hcu1-XXXX.local` (XXXX = las cuatro últimas cifras del SGTIN de la parte inferior de la HCU).
3. Active el modo de desarrollador en la página **Entwicklermodus / Developer mode** e instale el plugin desde el archivo en la página **Plugins**.
4. Abra el plugin **Ambientika**, introduzca el correo electrónico y la contraseña de la app Ambientika y guarde.
5. Los dispositivos aparecen en la **bandeja de entrada** de la app Homematic IP. Asígnelos allí a las habitaciones.

## Con o sin nube

Los equipos se leen y se controlan a través de la nube de Ambientika, con la misma cuenta que la app Ambientika. Necesitan su conexión Wi-Fi y hace falta una conexión a Internet. Desde la versión 1.2.0 el plugin también funciona sin la nube: en HCUweb (Plugins > Ambientika), introduzca en el grupo «Without the cloud» la dirección de su broker MQTT, por ejemplo `192.168.1.10`. El plugin lee y controla los equipos a través de ese broker; la dirección de correo y la contraseña no son necesarias.

Para los usuarios avanzados que quieren ser independientes de nuestros servidores existe la [Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app): en su modo local los equipos se comunican directamente con su servidor doméstico, completamente sin la nube. Para ello, configure `HA_DISCOVERY_PROFILE=addon` en la Local App. Sin la nube funciona con Home Assistant, Apple Home ([homebridge-ambientika](https://github.com/ambientika-eu/ambientika-mqtt-bridge/tree/main/homebridge-plugin)), Matter (Google Home, Amazon Alexa, SmartThings), Homey, Homematic IP, ioBroker, Node-RED, Loxone, openHAB y KNX.

## Más

- Esta es la guía breve. Todos los ajustes, los valores y la solución de problemas completa están en la [guía en inglés](https://github.com/ambientika-eu/homematicip-hcu-ambientika/blob/main/README.md#english).
- **Plano con el flujo de aire:** la [aplicación web Ambientika](https://app.ambientika.it), gratuita, muestra los equipos en su propio plano y el aire que se mueve entre ellos. Se accede con la misma cuenta de Ambientika.
- Soporte: info@ambientika.eu · [www.ambientika.eu](https://www.ambientika.eu)

No es un plugin oficial de eQ-3. Homematic IP es una marca de eQ-3 AG.
