"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PhynApi = void 0;
const en_1 = require("./i18n/en");
const amazon_cognito_identity_js_1 = require("amazon-cognito-identity-js");
const constants_1 = require("./constants");
const errors_1 = require("./errors");
class PhynApi {
    log;
    config;
    accessToken;
    idToken;
    refreshToken;
    tokenExpiry;
    cachedMqttHeaders;
    userPool;
    constructor(log, config) {
        this.log = log;
        this.config = config;
        this.userPool = new amazon_cognito_identity_js_1.CognitoUserPool({
            UserPoolId: constants_1.PHYN_USER_POOL_ID,
            ClientId: constants_1.PHYN_CLIENT_ID,
        });
    }
    /**
     * Authenticates against the AWS Cognito Identity Pool using SRP.
     * This handles the complex handshake securely over Cognito Identity JS.
     */
    async login() {
        if (!this.config.password) {
            throw new errors_1.PhynAuthError(en_1.messages.MSG_1);
        }
        this.log.debug(en_1.messages.MSG_2);
        const authenticationDetails = new amazon_cognito_identity_js_1.AuthenticationDetails({
            Username: this.config.email,
            Password: this.config.password,
        });
        const cognitoUser = new amazon_cognito_identity_js_1.CognitoUser({
            Username: this.config.email,
            Pool: this.userPool,
        });
        return new Promise((resolve, reject) => {
            cognitoUser.authenticateUser(authenticationDetails, {
                onSuccess: (result) => {
                    this.updateCredentials(result);
                    delete this.config.password;
                    this.log.info(en_1.messages.MSG_3);
                    resolve();
                },
                onFailure: (err) => {
                    const genericMsg = 'Authentication to Phyn failed. Check email/password.';
                    this.log.error(genericMsg, err);
                    reject(new errors_1.PhynAuthError(genericMsg));
                },
            });
        });
    }
    /**
     * Fetches the homes associated with the user account, including devices inside each home.
     */
    async getHomes() {
        await this.ensureAuthenticated();
        // NOTE: Phyn API strictly requires double-encoding the email address here
        const url = `https://${constants_1.PHYN_API_HOST}/homes?user_id=${encodeURIComponent(encodeURIComponent(this.config.email))}`;
        return this.fetchJson(url);
    }
    /**
     * Fetches the full historical state of a device by ID.
     */
    async getDeviceState(deviceId) {
        await this.ensureAuthenticated();
        const url = `https://${constants_1.PHYN_API_HOST}/devices/${deviceId}/state`;
        return this.fetchJson(url);
    }
    /**
     * Sets the physical valve state for the given device ID.
     */
    async setValveState(deviceId, state) {
        await this.ensureAuthenticated();
        const url = `https://${constants_1.PHYN_API_HOST}/devices/${deviceId}/sov/${state}`;
        await this.fetchJson(url, { method: 'POST', body: JSON.stringify({}) });
    }
    /**
     * Retrieves short-lived MQTT connection details (WSS endpoints) for the IoT AWS PubSub gateway.
     */
    async getMqttConnectionDetails() {
        await this.ensureAuthenticated();
        const token = this.idToken || this.accessToken;
        if (!token) {
            throw new errors_1.PhynAuthError(en_1.messages.MSG_4);
        }
        const emailEncoded = encodeURIComponent(this.config.email);
        const url = `https://${constants_1.PHYN_API_HOST}/users/${emailEncoded}/iot_policy`;
        if (!this.cachedMqttHeaders || this.cachedMqttHeaders.Authorization !== token) {
            this.cachedMqttHeaders = {
                'Authorization': token,
                'User-Agent': 'phyn/18 CFNetwork/1331.0.7 Darwin/21.4.0',
            };
        }
        const data = await this.fetchJson(url, { method: 'POST', body: JSON.stringify({}), headers: this.cachedMqttHeaders });
        if (!/^wss:\/\/[a-zA-Z0-9-]+\.iot\.[a-zA-Z0-9-]+\.amazonaws\.com\/mqtt(\?.*)?$/.test(data.wss_url)) {
            throw new errors_1.PhynSecurityError(en_1.messages.MSG_5);
        }
        return data;
    }
    /**
     * Ensures the client holds a valid token, exchanging a refresh token if expiration is imminent.
     */
    async ensureAuthenticated() {
        try {
            if (!this.accessToken || (this.tokenExpiry && Date.now() > this.tokenExpiry - 60000)) {
                if (this.refreshToken) {
                    try {
                        this.log.debug(en_1.messages.MSG_6);
                        const cognitoUser = new amazon_cognito_identity_js_1.CognitoUser({
                            Username: this.config.email,
                            Pool: this.userPool,
                        });
                        const token = new amazon_cognito_identity_js_1.CognitoRefreshToken({ RefreshToken: this.refreshToken });
                        await new Promise((resolve, reject) => {
                            cognitoUser.refreshSession(token, (err, result) => {
                                if (err) {
                                    return reject(err);
                                }
                                if (result) {
                                    this.updateCredentials(result);
                                    this.log.debug(en_1.messages.MSG_7);
                                    resolve();
                                }
                                else {
                                    reject(new Error('No session returned from refresh'));
                                }
                            });
                        });
                        return;
                    }
                    catch (error) {
                        const msg = error instanceof Error ? error.name + ': ' + error.message : String(error);
                        this.log.warn(en_1.messages.MSG_8, msg);
                    }
                }
                await this.login();
            }
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            throw new errors_1.PhynAuthError(`Terminal failure during authentication boundary: ${msg}`);
        }
    }
    /**
     * Internal parser to update the local credentials cache from AWS Cognito responses.
     */
    updateCredentials(session) {
        this.accessToken = session.getAccessToken().getJwtToken();
        this.idToken = session.getIdToken().getJwtToken();
        this.refreshToken = session.getRefreshToken().getToken();
        this.tokenExpiry = session.getAccessToken().getExpiration() * 1000;
    }
    /**
     * JSON wrapper for standard API fetch requests with embedded authorization.
     */
    async fetchJson(url, options = {}) {
        const headers = {
            'Authorization': this.accessToken || '',
            'Host': constants_1.PHYN_API_HOST,
            'User-Agent': constants_1.PHYN_USER_AGENT,
            'x-api-key': constants_1.PHYN_API_KEY,
            'Content-Type': 'application/json',
            ...options.headers,
        };
        const finalOptions = {
            signal: AbortSignal.timeout(10000),
            ...options,
            headers,
            keepalive: true,
        };
        const response = await fetch(url, finalOptions);
        if (!response.ok) {
            if (response.status === 403 || response.status === 401) {
                throw new errors_1.PhynAuthError(`API Request Failed: ${response.status} ${response.statusText}`);
            }
            throw new errors_1.PhynNetworkError(`API Request Failed: ${response.status} ${response.statusText}`);
        }
        return response.json();
    }
}
exports.PhynApi = PhynApi;
