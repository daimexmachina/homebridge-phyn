"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PhynValidationError = exports.PhynSecurityError = exports.PhynNetworkError = exports.PhynAuthError = exports.PhynError = void 0;
class PhynError extends Error {
    constructor(message) {
        super(message);
        this.name = 'PhynError';
    }
}
exports.PhynError = PhynError;
class PhynAuthError extends PhynError {
    constructor(message) {
        super(message);
        this.name = 'PhynAuthError';
    }
}
exports.PhynAuthError = PhynAuthError;
class PhynNetworkError extends PhynError {
    statusCode;
    constructor(message, statusCode) {
        super(message);
        this.statusCode = statusCode;
        this.name = 'PhynNetworkError';
    }
}
exports.PhynNetworkError = PhynNetworkError;
class PhynSecurityError extends PhynError {
    constructor(message) {
        super(message);
        this.name = 'PhynSecurityError';
    }
}
exports.PhynSecurityError = PhynSecurityError;
class PhynValidationError extends PhynError {
    constructor(message) {
        super(message);
        this.name = 'PhynValidationError';
    }
}
exports.PhynValidationError = PhynValidationError;
