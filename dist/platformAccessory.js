"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PhynPlatformAccessory = void 0;
const en_1 = require("./i18n/en");
const validators_1 = require("./validators");
const errors_1 = require("./errors");
class PhynPlatformAccessory {
    platform;
    accessory;
    valveService;
    leakService;
    tempService;
    humidityService;
    deviceConfig;
    constructor(platform, accessory) {
        this.platform = platform;
        this.accessory = accessory;
        this.deviceConfig = accessory.context.device;
        this.setupValveService();
        this.setupLeakService();
        this.setupSensorServices();
        this.accessory.getService(this.platform.Service.AccessoryInformation)
            .setCharacteristic(this.platform.Characteristic.Manufacturer, 'Phyn')
            .setCharacteristic(this.platform.Characteristic.Model, String(this.deviceConfig.product_code || 'Unknown'))
            .setCharacteristic(this.platform.Characteristic.SerialNumber, String(this.deviceConfig.serial || 'Unknown'));
    }
    isFeatureEnabled(featureName) {
        // Check device-specific overrides
        if (this.platform.config.devices && Array.isArray(this.platform.config.devices)) {
            const devCfg = this.platform.config.devices.find(d => d.deviceId === String(this.deviceConfig.device_id));
            if (devCfg && typeof devCfg[featureName] === 'boolean') {
                return devCfg[featureName];
            }
        }
        // Fallback to global config, default to true
        if (typeof this.platform.config[featureName] === 'boolean') {
            return this.platform.config[featureName];
        }
        return true;
    }
    /**
     * Hydrates the Valve service if toggled on in config.
     */
    setupValveService() {
        const isPhynPlus = ['PP1', 'PP2', 'V2'].includes(String(this.deviceConfig.product_code));
        if (this.isFeatureEnabled('enableValve') && isPhynPlus) {
            this.valveService = this.accessory.getService(this.platform.Service.Valve)
                || this.accessory.addService(this.platform.Service.Valve);
            const fallbackName = typeof this.deviceConfig.device_name === 'string' && this.deviceConfig.device_name.trim().length > 0
                ? this.deviceConfig.device_name
                : 'Phyn';
            this.valveService.setCharacteristic(this.platform.Characteristic.Name, fallbackName);
            this.valveService.setCharacteristic(this.platform.Characteristic.ValveType, this.platform.Characteristic.ValveType.GENERIC_VALVE);
            this.valveService.getCharacteristic(this.platform.Characteristic.Active)
                .onSet(this.setValveActive.bind(this));
        }
        else {
            const svc = this.accessory.getService(this.platform.Service.Valve);
            if (svc)
                this.accessory.removeService(svc);
        }
    }
    /**
     * Hydrates the Leak Sensor service if toggled on in config.
     */
    setupLeakService() {
        if (this.isFeatureEnabled('enableLeakSensor')) {
            this.leakService = this.accessory.getService(this.platform.Service.LeakSensor)
                || this.accessory.addService(this.platform.Service.LeakSensor);
        }
        else {
            const svc = this.accessory.getService(this.platform.Service.LeakSensor);
            if (svc)
                this.accessory.removeService(svc);
        }
    }
    /**
     * Hydrates Temp/Humidity sensors, aggressively culling them if disabled in config cache.
     */
    setupSensorServices() {
        if (this.isFeatureEnabled('enableTemperatureSensor')) {
            this.tempService = this.accessory.getService(this.platform.Service.TemperatureSensor)
                || this.accessory.addService(this.platform.Service.TemperatureSensor);
        }
        else {
            const svc = this.accessory.getService(this.platform.Service.TemperatureSensor);
            if (svc)
                this.accessory.removeService(svc);
        }
        const supportsHumidity = !['PP1', 'PP2', 'V2'].includes(String(this.deviceConfig.product_code)) && !['SWA1', 'PC1'].includes(String(this.deviceConfig.product_code));
        if (this.isFeatureEnabled('enableHumiditySensor') && supportsHumidity) {
            this.humidityService = this.accessory.getService(this.platform.Service.HumiditySensor)
                || this.accessory.addService(this.platform.Service.HumiditySensor);
        }
        else {
            const svc = this.accessory.getService(this.platform.Service.HumiditySensor);
            if (svc)
                this.accessory.removeService(svc);
        }
    }
    /**
     * Triggered when a user flips the switch in the Apple Home app.
     */
    async setValveActive(value) {
        const desiredState = value === this.platform.Characteristic.Active.ACTIVE ? 'Open' : 'Close';
        this.platform.log.info(`Setting valve state to ${desiredState} for ${this.accessory.displayName}`);
        try {
            if (!this.deviceConfig.device_id) {
                throw new Error('Device missing ID context');
            }
            await this.platform.apiClient.setValveState(String(this.deviceConfig.device_id), desiredState);
            if (this.valveService) {
                const isOpen = desiredState === 'Open';
                this.valveService.updateCharacteristic(this.platform.Characteristic.Active, isOpen ? 1 : 0);
                this.valveService.updateCharacteristic(this.platform.Characteristic.InUse, isOpen ? 1 : 0);
            }
        }
        catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            this.platform.log.error(en_1.messages.MSG_18, msg);
            // HAP Requires us to throw an explicit Communication Failure if a set-command dies
            throw new this.platform.api.hap.HapStatusError(-70402 /* this.platform.api.hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE */);
        }
    }
    /**
     * Unified sink for incoming data payloads from HTTP Polling or MQTT connections.
     */
    updateState(payload) {
        if (!(0, validators_1.isValidDeviceState)(payload)) {
            throw new errors_1.PhynValidationError(en_1.messages.MSG_19);
        }
        const state = payload;
        // --- VALVE STATE ---
        if (this.valveService && state.sov_status) {
            // Map 'Partial' state to Open per expected API behaviour.
            // InUse mirrors the valve state; the HTTP state endpoint's flow field is an
            // aggregate ({mean,max,min,ts}) that can be many hours stale and has no .v.
            const isOpen = state.sov_status.v === 'Open' || state.sov_status.v === 'Partial';
            this.valveService.updateCharacteristic(this.platform.Characteristic.Active, isOpen ? 1 : 0);
            this.valveService.updateCharacteristic(this.platform.Characteristic.InUse, isOpen ? 1 : 0);
        }
        // --- LEAK STATE ---  // Map leak characteristic alerts via dedicated Phyn API events instead of real-time flow properties to prevent false-positives.
        // --- SENSORS ---
        if (this.tempService && state.temperature) {
            // PhynMqttUpdate temperature is {v, ts}, PhynDeviceStateResponse is {v, mean, ts}
            const val = 'mean' in state.temperature && state.temperature.mean !== undefined
                ? state.temperature.mean
                : state.temperature.v;
            if (typeof val === 'number') {
                const unit = this.platform.config.temperatureUnit || 'F';
                const celsius = unit === 'F' ? (val - 32) * 5 / 9 : val;
                this.tempService.updateCharacteristic(this.platform.Characteristic.CurrentTemperature, celsius);
            }
        }
        if (this.humidityService && state.humidity) {
            const val = 'mean' in state.humidity && state.humidity.mean !== undefined
                ? state.humidity.mean
                : state.humidity.v;
            if (typeof val === 'number') {
                this.humidityService.updateCharacteristic(this.platform.Characteristic.CurrentRelativeHumidity, val);
            }
        }
    }
    /**
     * Pushes a SERVICE_COMMUNICATION_FAILURE to all HomeKit services to trigger the "No Response" UI.
     * Used when polling fails or the device drops offline.
     */
    markOffline() {
        const comError = new this.platform.api.hap.HapStatusError(-70402 /* this.platform.api.hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE */);
        if (this.valveService) {
            this.valveService.updateCharacteristic(this.platform.Characteristic.Active, comError);
        }
        if (this.leakService) {
            this.leakService.updateCharacteristic(this.platform.Characteristic.ContactSensorState, comError);
        }
        if (this.tempService) {
            this.tempService.updateCharacteristic(this.platform.Characteristic.CurrentTemperature, comError);
        }
        if (this.humidityService) {
            this.humidityService.updateCharacteristic(this.platform.Characteristic.CurrentRelativeHumidity, comError);
        }
    }
}
exports.PhynPlatformAccessory = PhynPlatformAccessory;
