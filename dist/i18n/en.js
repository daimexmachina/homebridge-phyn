"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.messages = void 0;
exports.messages = {
    "MSG_1": "Password required for initial login",
    "MSG_2": "Logging in via Cognito SRP...",
    "MSG_3": "Successfully logged in to Phyn API",
    "MSG_4": "No valid token available for MQTT details request",
    "MSG_5": "Invalid MQTT endpoint received from API",
    "MSG_6": "Refreshing auth token...",
    "MSG_7": "Token refreshed successfully",
    "MSG_8": "Failed to refresh token, falling back to full login:",
    "MSG_9": "Phyn Platform is already loaded. Please verify your config.json does not contain duplicate platforms for Phyn.",
    "MSG_10": "Configuration invalid. Please update config.json:",
    "MSG_11": "Fatal error during initialization:",
    "MSG_12": "Shutting down DeviceManager...",
    "MSG_13": "Finished initializing platform:",
    "MSG_14": "Loading accessory from cache:",
    "MSG_15": "Failed to establish real-time connection to Phyn. Device updates will fall back to periodic polling.",
    "MSG_16": "Discovery phase failed. Plugin will not operate correctly:",
    "MSG_17": "Failed to start MQTT, falling back to HTTP polling solely:",
    "MSG_18": "Failed to command valve over API:",
    "MSG_19": "Malformed payload received: expected state object with valid sensor properties",
    "MSG_20": "MQTT Connected to real-time streams",
    "MSG_21": "MQTT Connection Error:",
    "MSG_22": "MQTT Connection gracefully closed",
    "MSG_23": "Failed to subscribe to live updates:",
    "MSG_24": "Successfully subscribed to device topics",
    "MSG_25": "MQTT Connection dropped. Relying on fallback polling until reconnect.",
    "MSG_26": "Skipping poll cycle; previous cycle still active"
};
