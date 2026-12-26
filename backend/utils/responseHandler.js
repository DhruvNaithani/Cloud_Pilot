export function sendSuccess(res, data, message = 'OK', statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

export function sendError(res, error, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
  const payload = {
    success: false,
    error: typeof error === 'string' ? error : error?.message || 'Internal Server Error',
    code,
  };
  if (details !== null && details !== undefined) {
    payload.details = details;
  }
  return res.status(statusCode).json(payload);
}
