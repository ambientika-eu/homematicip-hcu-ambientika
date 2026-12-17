# Changelog

## 1.2.0

- Without the cloud, for power users: the plugin can read and control the units through an MQTT broker instead of the Ambientika cloud - the broker of the [Ambientika Local App](https://github.com/ambientika-eu/ambientika-local-app) in local mode (`HA_DISCOVERY_PROFILE=addon`) or of the Ambientika MQTT Bridge. Set up in HCUweb (Plugins > Ambientika), group "Without the cloud": address of the broker, optionally its user name and password. E-mail address and password of the Ambientika app are then not needed.
- The connection to the broker is checked on saving; the status line shows whether the cloud or a broker is used. Emptying the address leads back to the cloud.
- Written with the net and tls modules of Node.js only (MQTT 3.1.1), so the plugin stays free of further packages.
- A configuration of version 1.1.0 is kept unchanged.

## 1.1.0

- Operating modes and fan speeds as switches of their own, because the Connect API has no device type for a fan: per Master one switch for each operating mode chosen in HCUweb (default: Smart, Night, Away, Extraction 20 min; all eleven modes can be chosen) and one for each fan speed (1, 2, 3). The switches of a unit follow each other like radio buttons.
- Switching a mode off leads back to normal operation (the last of Smart, Auto and manual heat recovery, with the fan speed fixed last), not to the mode before. Switching a fan speed off lets the unit choose its speed again.
- Every switch takes an on time; another command for the same unit ends it.
- After every control request the state of the switch is reported once more, so the Homematic IP app shows what the unit really does.
- Note "Clean the filters" in the Homematic IP app when a Master reports its filters as bad; "Yes" resets the filter counter of the unit. Can be switched off in HCUweb.
- A configuration of version 1.0.0 is kept; the new switches appear in the inbox of the Homematic IP app.

## 1.0.0

- First version for the Homematic IP Home Control Unit (Connect API 1.0.1).
- Per Master a switch "Lüftung" (on = last operating mode, off = Off, optional on time); per unit a climate sensor "Raumklima" (temperature, humidity, 30-minute means).
- Login in HCUweb (e-mail address and password of the Ambientika app), checked at once; status line and link to the instructions.
- Message in the Homematic IP app when the Ambientika cloud no longer accepts the login; removed again when the login works.
- Devices shown unreachable while the cloud or a unit does not answer; new units in the account are offered for inclusion.
