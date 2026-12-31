"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseConfig = parseConfig;
const constants_1 = require("./constants");
/**
 * Validates and sanitizes the Homebridge raw configuration object.
 * Returns a guaranteed valid PhynConfig or throws a clear error.
 */
function parseConfig(config) {
    if (!config.email) {
        throw new Error('Configuration missing required field: "email"');
    }
    if (!config.password) {
        throw new Error('Configuration missing required field: "password"');
    }
    const result = {
        name: typeof config.name === 'string' ? config.name : 'Phyn',
        email: String(config.email),
        password: String(config.password),
        enableValve: config.enableValve !== false,
        enableLeakSensor: config.enableLeakSensor !== false,
        enableTemperatureSensor: config.enableTemperatureSensor !== false,
        enableHumiditySensor: config.enableHumiditySensor !== false,
        enableMqtt: config.enableMqtt !== false,
        pollingInterval: typeof config.pollingInterval === 'number' ? Math.max(config.pollingInterval, 30000) : constants_1.DEFAULT_POLLING_INTERVAL,
        temperatureUnit: config.temperatureUnit === 'C' ? 'C' : 'F',
        devices: [],
    };
    if (Array.isArray(config.devices)) {
        result.devices = config.devices.map(device => {
            if (typeof device !== 'object' || device === null) {
                return null;
            }
            if (typeof device.deviceId !== 'string' || device.deviceId.trim() === '')
                return null;
            return {
                deviceId: device.deviceId.trim(),
                enabled: device.enabled !== false,
                enableValve: device.enableValve !== false,
                enableLeakSensor: device.enableLeakSensor !== false,
                enableTemperatureSensor: device.enableTemperatureSensor !== false,
                enableHumiditySensor: device.enableHumiditySensor !== false,
            };
        }).filter((d) => d !== null);
    }
    return result;
}
