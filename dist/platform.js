"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PhynHomebridgePlatform = void 0;
exports.resetPlatformInstanceLoadedForTests = resetPlatformInstanceLoadedForTests;
const en_1 = require("./i18n/en");
const constants_1 = require("./constants");
const phyn_api_1 = require("./phyn-api");
const phyn_mqtt_1 = require("./phyn-mqtt");
const platformAccessory_1 = require("./platformAccessory");
const config_1 = require("./config");
const device_manager_1 = require("./device-manager");
// Global instance tracker to prevent duplicate plugin loads on config misconfigurations
let platformInstanceLoaded = false;
// Extract for test suite cleanup
function resetPlatformInstanceLoadedForTests() {
    platformInstanceLoaded = false;
}
class PhynHomebridgePlatform {
    log;
    api;
    Service;
    Characteristic;
    // Track registered accessories (keyed by UUID)
    accessories = [];
    // Strongly-typed cached map of our internal accessory handler objects, keyed by actual Device ID (not UUID)
    accessoryHandlers = new Map();
    config;
    apiClient;
    mqttClient;
    deviceManager;
    constructor(log, rawConfig, api) {
        this.log = log;
        this.api = api;
        if (platformInstanceLoaded) {
            this.log.error(en_1.messages.MSG_9);
            // Fast-fail config setup to prevent memory leaks and duplicate accessory mappings.
            this.Service = this.api.hap.Service;
            this.Characteristic = this.api.hap.Characteristic;
            this.config = { name: 'Phyn', email: '', password: '' };
            return;
        }
        platformInstanceLoaded = true;
        this.Service = this.api.hap.Service;
        this.Characteristic = this.api.hap.Characteristic;
        try {
            this.config = (0, config_1.parseConfig)(rawConfig);
        }
        catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            this.log.error(en_1.messages.MSG_10, msg);
            // Stub to prevent crashing Homebridge during setup
            this.config = { name: 'Phyn', email: '', password: '' };
            return;
        }
        if (this.config.email && this.config.password) {
            this.apiClient = new phyn_api_1.PhynApi(this.log, this.config);
            const clientId = `homebridge-phyn-${Date.now().toString(16)}`;
            this.mqttClient = new phyn_mqtt_1.PhynMqtt(this.log, clientId);
            this.deviceManager = new device_manager_1.DeviceManager(this.log, this.apiClient, this.mqttClient, this.accessoryHandlers);
            this.api.on('didFinishLaunching', () => {
                this.discoverDevices().catch((error) => {
                    const msg = error instanceof Error ? error.message : String(error);
                    this.log.error(en_1.messages.MSG_11, msg);
                });
            });
            this.api.on('shutdown', () => {
                this.log.debug(en_1.messages.MSG_12);
                this.deviceManager.shutdown();
            });
        }
        this.log.debug(en_1.messages.MSG_13, this.config.name);
    }
    /**
     * Required method: Invoked when Homebridge restores cached accessories from disk.
     */
    configureAccessory(accessory) {
        this.log.info(en_1.messages.MSG_14, accessory.displayName);
        this.accessories.push(accessory);
    }
    /**
     * Fetches the home topology from the Phyn API, resolves devices, and spins up Accessories.
     */
    async discoverDevices() {
        try {
            await this.apiClient.login();
            const homes = await this.apiClient.getHomes();
            const deviceIds = new Set();
            const mqttDeviceIds = new Set();
            const activeUuids = new Set();
            for (const home of homes) {
                for (const device of home.devices) {
                    const deviceConfig = this.config.devices?.find(d => d.deviceId === device.device_id);
                    if (deviceConfig && deviceConfig.enabled === false) {
                        this.log.info(`Skipping device as it is explicitly disabled in config: ${device.device_name} [ID: ${device.device_id}]`);
                        continue;
                    }
                    const uuid = this.api.hap.uuid.generate(device.device_id);
                    activeUuids.add(uuid);
                    const existingAccessory = this.accessories.find(a => a.UUID === uuid);
                    deviceIds.add(device.device_id);
                    // Only Phyn Plus models (PP1, PP2) support live streaming with MQTT.
                    // Attempting to subscribe to telemetry topics for unsupported endpoints
                    // terminate the active MQTT session without an explicit error payload.
                    if (this.config.enableMqtt && constants_1.SUPPORTED_MQTT_MODELS.includes(device.product_code)) {
                        mqttDeviceIds.add(device.device_id);
                    }
                    if (existingAccessory) {
                        this.log.info(`Restoring existing accessory: ${existingAccessory.displayName} [ID: ${device.device_id}]`);
                        existingAccessory.context.device = device;
                        const handler = new platformAccessory_1.PhynPlatformAccessory(this, existingAccessory);
                        this.accessoryHandlers.set(device.device_id, handler);
                    }
                    else {
                        const rawName = typeof device.device_name === 'string' ? device.device_name.trim() : '';
                        const fallbackBase = ['PP1', 'PP2', 'V2'].includes(String(device.product_code))
                            ? 'Phyn Plus'
                            : `Phyn ${device.product_code || 'Device'}`;
                        const displayName = rawName || `${fallbackBase} ${String(device.device_id).slice(-4)}`;
                        this.log.info(`Adding new accessory: ${displayName} [ID: ${device.device_id}]`);
                        const accessory = new this.api.platformAccessory(displayName, uuid);
                        accessory.context.device = device;
                        const handler = new platformAccessory_1.PhynPlatformAccessory(this, accessory);
                        this.accessoryHandlers.set(device.device_id, handler);
                        this.api.registerPlatformAccessories(constants_1.PLUGIN_NAME, constants_1.PLATFORM_NAME, [accessory]);
                    }
                }
            }
            // Remove cached accessories that are no longer paired to this Phyn account
            const orphanAccessories = this.accessories.filter(acc => !activeUuids.has(acc.UUID));
            if (orphanAccessories.length > 0) {
                this.log.info(`Removing ${orphanAccessories.length} stale accessories that are no longer paired to this Phyn account.`);
                this.api.unregisterPlatformAccessories(constants_1.PLUGIN_NAME, constants_1.PLATFORM_NAME, orphanAccessories);
            }
            if (deviceIds.size > 0) {
                this.startNetworking([...deviceIds], [...mqttDeviceIds]).catch((error) => {
                    const msg = error instanceof Error ? error.message : String(error);
                    this.log.warn(en_1.messages.MSG_15, msg);
                });
            }
        }
        catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            this.log.error(en_1.messages.MSG_16, msg);
        }
    }
    /**
     * Orchestrates the startup of network listeners and background polling via the DeviceManager.
     */
    async startNetworking(deviceIds, mqttDeviceIds) {
        try {
            if (mqttDeviceIds.length > 0) {
                const connData = await this.apiClient.getMqttConnectionDetails();
                this.mqttClient.connect(connData);
                this.mqttClient.subscribe(mqttDeviceIds);
            }
        }
        catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            this.log.warn(en_1.messages.MSG_17, msg);
        }
        this.deviceManager.startPolling(deviceIds);
    }
}
exports.PhynHomebridgePlatform = PhynHomebridgePlatform;
