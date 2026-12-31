# Homebridge Phyn

> **Patched fork** of [homebridge-phyn](https://www.npmjs.com/package/homebridge-phyn) `1.0.0`,
> originally by [Patrick Kettner (@patrickkettner)](https://github.com/patrickkettner).
> This snapshot includes two fixes: a fallback name for Phyn API devices with
> no `device_name`, and a valve `InUse` fix so Apple Home shows `Running`
> instead of `Starting`. See [FORK_NOTES.md](FORK_NOTES.md) and `patches/`.

A [Homebridge](https://homebridge.io) plugin for [Phyn](https://phyn.com) Smart Water Assistant and Phyn Plus devices. Exposes your water monitors to Apple Home with real-time state updates.

## Credits

Original `homebridge-phyn` package and code by Patrick Kettner
([@patrickkettner](https://github.com/patrickkettner)), published on npm as
[`homebridge-phyn`](https://www.npmjs.com/package/homebridge-phyn). This fork
adds the two fixes documented in [FORK_NOTES.md](FORK_NOTES.md).

## For Users

### Installation

Install this patched fork from GitHub rather than the npm registry — the
`homebridge-phyn` package on npm is the original unpatched 1.0.0 release.

In the Homebridge UI: **Plugins → Install** and enter the repository URL:

```
https://github.com/daimexmachina/homebridge-phyn
```

Or from the Homebridge storage directory (for example `/var/lib/homebridge`):

```bash
npm install github:daimexmachina/homebridge-phyn
```

Alternatively, if you already have `homebridge-phyn@1.0.0` installed from npm,
apply the two patches in `patches/` to its `dist/` files:

```bash
cd node_modules/homebridge-phyn
patch -p1 < /path/to/patches/homebridge-phyn-displayname-fix.patch
patch -p1 < /path/to/patches/homebridge-phyn-valve-inuse-fix.patch
```

Then restart Homebridge. See [FORK_NOTES.md](FORK_NOTES.md) for details.

### Configuration
We highly recommend configuring this plugin using the **[Homebridge Config UI X](https://github.com/oznu/homebridge-config-ui-x)** interface.

#### Credentials
The credentials required for this plugin are the exact same **Email Address** and **Password** you use to log into the official Phyn app on iOS or Android.

#### Discovering your Device ID
By default, the plugin will map all homes and devices to your Apple Home. If you wish to configure specific devices differently (such as disabling the valve control on one specific monitor), you must provide the **Device ID**. 

When the plugin starts up, it logs the ID of every device it discovers in the Homebridge console. Example: `Adding new accessory: Main Water Line [ID: 01234567-89ab-cdef-0123-456789abcdef]`. Copy this ID into the Config UI.

#### Manual Configuration (`config.json`)
```json
{
    "platforms": [
        {
            "platform": "PhynPlatform",
            "name": "Phyn",
            "email": "your_phyn_login@email.com",
            "password": "your_phyn_password",
            "temperatureUnit": "F",
            "enableValve": true,
            "enableLeakSensor": true,
            "enableTemperatureSensor": true,
            "enableHumiditySensor": true,
            "devices": [
                {
                    "deviceId": "01234567-89ab-cdef-0123-456789abcdef",
                    "enableValve": false,
                    "enableLeakSensor": true
                },
                {
                    "deviceId": "fedcba98-7654-3210-fedc-ba0987654321",
                    "enableValve": true
                }
            ]
        }
    ]
}
```
