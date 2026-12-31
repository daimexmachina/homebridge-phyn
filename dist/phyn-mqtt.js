"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PhynMqtt = void 0;
const en_1 = require("./i18n/en");
const mqtt_1 = __importDefault(require("mqtt"));
const events_1 = require("events");
const errors_1 = require("./errors");
const constants_1 = require("./constants");
class PhynMqtt extends events_1.EventEmitter {
    log;
    clientId;
    client;
    deviceTopics = [];
    constructor(log, clientId) {
        super();
        this.log = log;
        this.clientId = clientId;
    }
    /**
     * Initiates an MQTT WSS connection. Destroys the old one if it existed.
     */
    connect(connectionData) {
        if (this.client) {
            this.client.end(true);
            this.client.removeAllListeners();
        }
        let parsedUrl;
        try {
            parsedUrl = new URL(connectionData.wss_url);
        }
        catch {
            throw new errors_1.PhynValidationError(`Malformed MQTT WebSocket URL received: ${connectionData.wss_url}`);
        }
        if (parsedUrl.protocol !== 'wss:') {
            throw new errors_1.PhynValidationError(`Invalid MQTT WebSocket protocol: expected wss:, received ${parsedUrl.protocol}`);
        }
        if (!/^[a-zA-Z0-9-]+\.iot\.us-east-1\.amazonaws\.com$/.test(parsedUrl.hostname)) {
            throw new errors_1.PhynSecurityError(`Invalid MQTT broker hostname specified by upstream: ${parsedUrl.hostname}`);
        }
        this.log.debug(`Connecting to AWS IoT: ${connectionData.wss_url.split('?')[0]}...`);
        const jitter = Math.floor(Math.random() * 500);
        this.client = mqtt_1.default.connect(connectionData.wss_url, {
            clean: true,
            clientId: this.clientId,
            protocol: 'wss',
            reconnectPeriod: constants_1.RECONNECT_INTERVAL + jitter,
            connectTimeout: 30 * 1000,
            keepalive: 60,
        });
        this.client.on('connect', () => {
            this.log.debug(en_1.messages.MSG_20);
            this.resubscribe();
            this.emit('connect');
        });
        this.client.on('message', (topic, payload) => {
            const parts = topic.split('/');
            const deviceId = parts[parts.length - 1];
            if (!deviceId)
                return;
            if (payload.length > 4096) {
                this.log.debug(`Dropping oversized MQTT payload (${payload.length} bytes) to prevent resource exhaustion`);
                return;
            }
            try {
                const messageString = payload.toString();
                const message = JSON.parse(messageString);
                this.emit('message', deviceId, message);
            }
            catch {
                this.log.debug(`Failed to parse MQTT payload on ${topic}. Dropping update.`);
            }
        });
        this.client.on('error', (err) => {
            this.log.error(en_1.messages.MSG_21, err.message);
            this.emit('error', new errors_1.PhynNetworkError(`MQTT Error: ${err.message}`));
        });
        this.client.on('close', () => {
            this.log.debug(en_1.messages.MSG_22);
            this.emit('close');
        });
    }
    /**
     * Resubscribes to active topics. Used internally after reconnects.
     */
    subscribe(deviceIds) {
        this.deviceTopics = deviceIds.map(id => `prd/app_subscriptions/${id}`);
        if (this.client?.connected) {
            this.resubscribe();
        }
    }
    /**
     * Teardown mechanism
     */
    disconnect() {
        if (this.client) {
            this.client.end();
            this.client = undefined;
        }
    }
    resubscribe() {
        if (!this.client || this.deviceTopics.length === 0)
            return;
        this.log.debug(`Subscribing to ${this.deviceTopics.length} real-time topics...`);
        this.client.subscribe(this.deviceTopics, (err) => {
            if (err) {
                this.log.error(en_1.messages.MSG_23, err.message);
            }
            else {
                this.log.debug(en_1.messages.MSG_24);
            }
        });
    }
}
exports.PhynMqtt = PhynMqtt;
