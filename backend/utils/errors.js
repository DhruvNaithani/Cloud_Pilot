export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export function mapRpcErrorToStatus(code) {
  switch (code) {
    case 'INVALID_INPUT':
    case 'EXCEEDS_MAX_HOST_CAPACITY':
      return 400;
    case 'NOT_FOUND':
      return 404;
    case 'INVALID_TRANSITION':
    case 'INSUFFICIENT_CAPACITY':
    case 'HOST_POWERED_OFF':
      return 409;
    case 'FORBIDDEN':
      return 403;
    case 'UNAUTHORIZED':
      return 401;
    default:
      return 400;
  }
}
