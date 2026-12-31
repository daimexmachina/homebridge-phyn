"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidDeviceState = isValidDeviceState;
/**
 * Validates that the payload received from the API or MQTT is a safe object
 * to blindly map into Characteristics. We use type predicates to avoid `any` downstream.
 */
function isValidDeviceState(payload) {
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
        return false;
    }
    const state = payload;
    if ('temperature' in state) {
        if (typeof state.temperature !== 'object' || state.temperature === null || Array.isArray(state.temperature)) {
            return false;
        }
        const temp = state.temperature;
        if (!Number.isFinite(temp.v) && !Number.isFinite(temp.mean)) {
            return false;
        }
    }
    if ('humidity' in state) {
        if (typeof state.humidity !== 'object' || state.humidity === null || Array.isArray(state.humidity)) {
            return false;
        }
        const hum = state.humidity;
        if (!Number.isFinite(hum.v) && !Number.isFinite(hum.mean)) {
            return false;
        }
    }
    if ('flow' in state) {
        if (typeof state.flow !== 'object' || state.flow === null || Array.isArray(state.flow)) {
            return false;
        }
        const flw = state.flow;
        if (!Number.isFinite(flw.v) && !Number.isFinite(flw.mean)) {
            return false;
        }
    }
    if ('sov_status' in state) {
        if (typeof state.sov_status !== 'object' || state.sov_status === null || Array.isArray(state.sov_status)) {
            return false;
        }
        const sov = state.sov_status;
        if (typeof sov.v !== 'string') {
            return false;
        }
    }
    return true;
}
