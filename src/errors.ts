/** Base error thrown by the Faraz SMS client. */
export class FarazSmsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FarazSmsError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Thrown when the module is configured incorrectly or a call has invalid input. */
export class FarazSmsConfigurationError extends FarazSmsError {
  constructor(message: string) {
    super(message);
    this.name = 'FarazSmsConfigurationError';
  }
}

/** Thrown when the API responds with an HTTP error or `status: "error"`. */
export class FarazSmsApiError extends FarazSmsError {
  /** HTTP status code. */
  readonly statusCode: number;
  /** Parsed response body, when available. */
  readonly response: unknown;

  constructor(message: string, statusCode: number, response: unknown) {
    super(message);
    this.name = 'FarazSmsApiError';
    this.statusCode = statusCode;
    this.response = response;
  }
}

/** Thrown when the request fails at the network level or times out. */
export class FarazSmsNetworkError extends FarazSmsError {
  readonly cause?: unknown;

  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = 'FarazSmsNetworkError';
    this.cause = cause;
  }
}
