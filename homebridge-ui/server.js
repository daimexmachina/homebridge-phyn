const { HomebridgePluginUiServer } = require('@homebridge/plugin-ui-utils');
const path = require('path');
let PhynAPI;
try {
  PhynAPI = require(path.join(__dirname, '../dist/phyn-api')).PhynApi;
} catch (e) {
  console.error('[Phyn UI] Failed to load PhynAPI:', e);
}

class PhynPluginUiServer extends HomebridgePluginUiServer {
  constructor() {
    super();

    // Mock logger for PhynAPI since it expects one
    this.logger = {
      info: (...args) => console.log('[Phyn UI] INFO:', ...args),
      warn: (...args) => console.log('[Phyn UI] WARN:', ...args),
      error: (...args) => console.error('[Phyn UI] ERROR:', ...args),
      debug: (...args) => console.log('[Phyn UI] DEBUG:', ...args),
    };

    this.onRequest('/getDevices', this.handleGetDevices.bind(this));
    this.onRequest('/ping', () => ({ status: 'pong' }));
    this.onRequest('/getDefaults', () => {
      try {
        const schema = require('../config.schema.json');
        const props = schema.schema.properties;
        return {
          name: props.name.default,
          email: props.email.default,
            password: props.password.default,
            enableValve: props.enableValve.default,
            enableLeakSensor: props.enableLeakSensor.default,
            enableTemperatureSensor: props.enableTemperatureSensor.default,
            enableHumiditySensor: props.enableHumiditySensor.default
          };
      } catch (e) {
        return {};
      }
    });

    if (!PhynAPI) {
      console.error('[Phyn UI] PhynAPI module is missing or failed to load. /getDevices will fail.');
    }

    console.log('[Phyn UI] Server initialized and ready.');
    this.ready();
  }

  async handleGetDevices(payload) {
    console.log('[Phyn UI] Handling /getDevices request');
    const { email, password } = payload;

    if (!email || !password) {
      throw new Error("Missing email or password");
    }

    if (!PhynAPI) {
      throw new Error("PhynAPI module failed to load. Check logs for details.");
    }

    try {
      const phynApi = new PhynAPI(this.logger, { email, password });
      // fetchDevices returns { [id]: { name: "..." }, ... }
      // const devicesMap = await phynApi.fetchDevices();
      const homes = await phynApi.getHomes();

      const devicesMap = {};
      if (Array.isArray(homes)) {
        homes.forEach(home => {
          if (home.devices) {
            home.devices.forEach(dev => {
              devicesMap[dev.device_id] = { name: dev.device_name, homeName: home.name, ...dev };
            });
          }
        });
      }
      const deviceIds = Object.keys(devicesMap);

      const results = [];

      for (const deviceId of deviceIds) {
        try {
          const state = await phynApi.getDeviceState(deviceId);
          results.push({
            id: deviceId,
            name: state.name || devicesMap[deviceId].name || 'Phyn Device',
            homeName: devicesMap[deviceId].homeName,
            product_code: state.product_code || devicesMap[deviceId].product_code,
            active: state.online_status?.v === 'online',
            online: state.online_status?.v === 'online'
          });
        } catch (e) {
          // Fallback if detail fetch fails
          results.push({
            id: deviceId,
            name: devicesMap[deviceId].name,
            error: e.message
          });
        }
      }

      return results;
    } catch (e) {
      this.logger.error("Failed to fetch devices:", e);
      throw new Error("Failed to connect to Phyn: " + e.message);
    }
  }
}

(() => {
  return new PhynPluginUiServer();
})();
