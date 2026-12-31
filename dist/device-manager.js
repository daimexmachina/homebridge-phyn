"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeviceManager = void 0;
const en_1 = require("./i18n/en");
const constants_1 = require("./constants");
/**
 * DeviceManager handles the lifecycle of Phyn devices: Discovering,
 * maintaining Realtime MQTT connections, and falling back to HTTP Polling.
 * This separates networking coordination from HAP Accessory registration logic.
 */
class DeviceManager {
    log;
    api;
    mqtt;
    accessories;
    pollingInterval;
    isPolling = false;
    constructor(log, api, mqtt, accessories) {
        this.log = log;
        this.api = api;
        this.mqtt = mqtt;
        this.accessories = accessories;
        this.mqtt.on('message', this.handleMqttMessage.bind(this));
        this.mqtt.on('close', () => {
            this.log.warn(en_1.messages.MSG_25);
        });
    }
    /**
     * Starts periodic polling across all known devices.
     */
    startPolling(deviceIds) {
        if (this.pollingInterval)
            clearInterval(this.pollingInterval);
        this.pollDevices(deviceIds);
        this.pollingInterval = setInterval(() => {
            this.pollDevices(deviceIds);
        }, this.api.config.pollingInterval || constants_1.DEFAULT_POLLING_INTERVAL);
        this.pollingInterval.unref();
    }
    /**
     * Shuts down timeouts and MQTT connections completely.
     */
    stopPolling() {
        if (this.pollingInterval) {
            clearInterval(this.pollingInterval);
            this.pollingInterval = undefined;
        }
    }
    shutdown() {
        this.stopPolling();
        this.mqtt.disconnect();
    }
    /**
     * Polls all specific device IDs via HTTP sequentially and pushes state to cached accessories.
     */
    async pollDevices(deviceIds) {
        if (this.isPolling) {
            this.log.debug(en_1.messages.MSG_26);
            return;
        }
        this.isPolling = true;
        try {
            for (const id of deviceIds) {
                try {
                    const state = await this.api.getDeviceState(id);
                    const accessory = this.accessories.get(id);
                    if (accessory) {
                        accessory.updateState(state);
                    }
                }
                catch (error) {
                    const msg = error instanceof Error ? error.message : String(error);
                    this.log.warn(`Failed to poll device ${id}: ${msg}`);
                    const accessory = this.accessories.get(id);
                    if (accessory) {
                        accessory.markOffline();
                    }
                }
                await new Promise(r => setTimeout(r, 50));
            }
        }
        finally {
            this.isPolling = false;
        }
    }
    /**
     * Handles incoming MQTT payloads from the AWS IoT bus.
     */
    handleMqttMessage(deviceId, payload) {
        const accessory = this.accessories.get(deviceId);
        if (accessory) {
            accessory.updateState(payload);
        }
    }
}
exports.DeviceManager = DeviceManager;
