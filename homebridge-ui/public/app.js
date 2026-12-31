(async () => {
  let isHomebridgeEnabled = false;
  try { homebridge.showSpinner(); isHomebridgeEnabled = true; } catch (e) { }

  let currentConfig = [];
  let currentDevices = [];
  let pluginConfig = [];

  if (isHomebridgeEnabled) {
    try {
      pluginConfig = await homebridge.getPluginConfig();
    } catch (e) { }
  }

  if (pluginConfig.length) {
    currentConfig = pluginConfig;
    const cfg = pluginConfig[0];
    document.getElementById('email').value = cfg.email || '';
    document.getElementById('password').value = cfg.password || '';
    document.getElementById('pollingInterval').value = cfg.pollingInterval || '';
    document.getElementById('enableMqtt').checked = cfg.enableMqtt !== false;

    if (cfg.temperatureUnit === 'C') {
      document.getElementById('tempC').checked = true;
    } else {
      document.getElementById('tempF').checked = true;
    }

    if (cfg.email && cfg.password) {
      document.getElementById('verifyBtnText').textContent = 'Update Credentials';
      verifyLogin(false); // background verify
    }
  }

  if (isHomebridgeEnabled) { homebridge.hideSpinner(); }

  async function verifyLogin(showToasts = true) {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    if (!email || !password) {
      if (showToasts && isHomebridgeEnabled) homebridge.toast.error('Please enter email and password.');
      return false;
    }

    const btn = document.getElementById('verifyBtn');
    const spinner = document.getElementById('verifySpinner');
    const btnText = document.getElementById('verifyBtnText');
    const originalText = btnText ? btnText.textContent : 'Connect Phyn Account';

    if (btn) btn.disabled = true;
    if (spinner) spinner.classList.remove('hidden');
    if (btnText) btnText.textContent = 'Authenticating...';

    try {
      if (!isHomebridgeEnabled) throw new Error("Not in environment");
      const devices = await homebridge.request('/getDevices', { email, password });
      if (devices && devices.length >= 0) {
        currentDevices = devices;
        renderDevices(devices);
        document.getElementById('devicesSection').classList.remove('hidden');
        document.getElementById('advancedSection').classList.remove('hidden');
        if (showToasts) homebridge.toast.success(`Settings Saved. Found ${devices.length} devices.`);
        if (btnText) btnText.textContent = 'Update Credentials';
        await saveConfig();
        return true;
      }
    } catch (err) {
      if (showToasts && isHomebridgeEnabled) homebridge.toast.error(err.message, 'Login Failed');
      document.getElementById('devicesSection').classList.add('hidden');
      document.getElementById('advancedSection').classList.add('hidden');
      if (btnText) btnText.textContent = originalText;
    } finally {
      if (btn) btn.disabled = false;
      if (spinner) spinner.classList.add('hidden');
    }
    return false;
  };

  document.getElementById('verifyBtn').addEventListener('click', () => verifyLogin(true));

  function renderDevices(devices) {
    const container = document.getElementById('devicesList');
    container.innerHTML = '';

    const existingConfig = currentConfig.length ? currentConfig[0] : {};
    const savedDevices = existingConfig.devices || [];

    devices.forEach(dev => {
      const saved = savedDevices.find(d => d.deviceId === dev.id) || {};

      const deviceBlock = document.createElement('div');
      deviceBlock.style.marginBottom = '2rem';
      deviceBlock.style.paddingBottom = '1.5rem';
      deviceBlock.style.borderBottom = '1px solid var(--border-color)';

      const PRODUCT_MAPPINGS = {
        'PP1': 'Phyn Plus 1st Gen',
        'PP2': 'Phyn Plus 2nd Gen',
        'V2': 'Phyn Plus Pro v2',
        'SWA1': 'Phyn Smart Water Assistant',
        'PC1': 'Phyn Smart Water Assistant (Beta)',
        'PW1': 'Phyn Water Sensor'
      };

      const isPhynPlus = ['PP1', 'PP2', 'V2'].includes(String(dev.product_code));
      const isSmartWaterAssistant = ['SWA1', 'PC1'].includes(String(dev.product_code));
      const supportsHumidity = !isPhynPlus && !isSmartWaterAssistant;

      let productTypeString = PRODUCT_MAPPINGS[dev.product_code] || `Phyn Device (${dev.product_code || 'Unknown'})`;

      const masterToggleRow = document.createElement('label');
      masterToggleRow.className = 'toggle-row';
      masterToggleRow.style.marginBottom = '1.5rem';

      const isEnabled = saved.enabled !== false;

      masterToggleRow.innerHTML = `
                  <div style="flex: 1">
                    <h3 class="toggle-text-bold dark-mode-blue-text-wrapper" style="font-size: 1.125rem; margin-bottom: 0.25rem; color: var(--phyn-blue);">${dev.name}</h3>
                    <div style="font-size: 0.9rem; color: var(--text-secondary);">
                      <span style="font-weight: 600;">${productTypeString}</span> • ${dev.homeName || 'Home'}
                    </div>
                  </div>
                <div class="toggle-switch-container">
                  <input type="checkbox" id="enableDevice_${dev.id}" aria-label="Enable ${dev.name}" class="sr-only device-master-toggle" data-device-id="${dev.id}" ${isEnabled ? 'checked' : ''}>
                  <div class="toggle-track">
                    <div class="toggle-thumb"></div>
                  </div>
                </div>
              `;
      deviceBlock.appendChild(masterToggleRow);

      const featuresContainer = document.createElement('div');
      featuresContainer.id = `features_${dev.id}`;
      if (!isEnabled) {
        featuresContainer.classList.add('device-disabled');
      }
      deviceBlock.appendChild(featuresContainer);

      const features = [];
      if (isPhynPlus) {
        features.push({ id: 'enableValve', label: 'Enable Valve', desc: 'Expose the underlying valve control to open/close water.' });
      }
      features.push({ id: 'enableLeakSensor', label: 'Enable Leak Sensor', desc: 'Expose leak detection events to HomeKit.' });
      features.push({ id: 'enableTemperatureSensor', label: 'Enable Temperature', desc: 'Display water temperature.' });

      if (supportsHumidity) {
        features.push({ id: 'enableHumiditySensor', label: 'Enable Humidity', desc: 'Display ambient humidity.' });
      }

      features.forEach(f => {
        const row = document.createElement('label');
        row.className = 'toggle-row';
        row.style.marginBottom = '0.5rem';

        const isChecked = saved[f.id] !== false;

        row.innerHTML = `
              <div>
                <p class="toggle-text-bold">${f.label}</p>
                <p class="toggle-text-muted">${f.desc}</p>
              </div>
              <div class="toggle-switch-container">
                  <input type="checkbox" id="${f.id}_${dev.id}" aria-label="${f.label}" class="sr-only" ${isChecked ? 'checked' : ''}>
                  <div class="toggle-track">
                    <div class="toggle-thumb"></div>
                  </div>
              </div>
            `;
        featuresContainer.appendChild(row);

        const fInput = featuresContainer.querySelector(`#${f.id}_${dev.id}`);
        if (fInput) {
          fInput.addEventListener('change', () => saveConfig());
        }
      });

      const masterInput = deviceBlock.querySelector(`#enableDevice_${dev.id}`);
      masterInput.addEventListener('change', (e) => {
        if (e.target.checked) {
          featuresContainer.classList.remove('device-disabled');
        } else {
          featuresContainer.classList.add('device-disabled');
        }
        saveConfig();
      });

      container.appendChild(deviceBlock);
    });

    document.querySelectorAll('.device-setting').forEach(el => {
      el.addEventListener('change', () => { setTimeout(saveConfig, 100); });
    });
  }

  async function saveConfig() {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const pollingIntervalPayload = parseInt(document.getElementById('pollingInterval').value, 10);

    const existingData = currentConfig.length ? currentConfig[0] : {};

    let configDevices = [];
    if (currentDevices.length > 0) {
      currentDevices.forEach(dev => {
        const deviceConfig = {
          deviceId: dev.id,
          enabled: document.getElementById(`enableDevice_${dev.id}`).checked
        };

        // Conditionally read feature toggles based on whether they were rendered
        if (document.getElementById(`enableValve_${dev.id}`)) {
          deviceConfig.enableValve = document.getElementById(`enableValve_${dev.id}`).checked;
        }
        deviceConfig.enableLeakSensor = document.getElementById(`enableLeakSensor_${dev.id}`).checked;
        deviceConfig.enableTemperatureSensor = document.getElementById(`enableTemperatureSensor_${dev.id}`).checked;

        if (document.getElementById(`enableHumiditySensor_${dev.id}`)) {
          deviceConfig.enableHumiditySensor = document.getElementById(`enableHumiditySensor_${dev.id}`).checked;
        }
        configDevices.push(deviceConfig);
      });
    } else if (existingData.devices) {
      configDevices = existingData.devices;
    }

    const configRecord = {
      ...existingData,
      platform: 'Phyn',
      name: existingData.name || 'Phyn',
      email: email,
      password: password,
      enableMqtt: document.getElementById('enableMqtt').checked,
      temperatureUnit: (document.getElementById('tempC') && document.getElementById('tempC').checked) ? 'C' : 'F',
      devices: configDevices
    };

    if (!isNaN(pollingIntervalPayload)) {
      configRecord.pollingInterval = pollingIntervalPayload;
    }

    currentConfig = [configRecord];
    if (isHomebridgeEnabled) {
      await homebridge.updatePluginConfig(currentConfig);
    }
  }

  const advancedInputs = ['enableMqtt', 'tempC', 'tempF', 'pollingInterval'];
  advancedInputs.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('change', () => saveConfig());
    }
  });

  const togglePasswordBtn = document.getElementById('togglePasswordBtn');
  const passwordInput = document.getElementById('password');
  const eyeIcon = document.getElementById('eyeIcon');
  const eyeOffIcon = document.getElementById('eyeOffIcon');

  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener('click', () => {
      const isPassword = passwordInput.getAttribute('type') === 'password';
      passwordInput.setAttribute('type', isPassword ? 'text' : 'password');
      eyeIcon.style.display = isPassword ? 'none' : 'block';
      eyeOffIcon.style.display = isPassword ? 'block' : 'none';
    });
  }

  if (isHomebridgeEnabled && homebridge.serverEnv && (homebridge.serverEnv.theme === 'dark-mode' || homebridge.serverEnv.theme === 'dark-mode-blue')) {
    document.body.classList.add('dark');
  }
})();
