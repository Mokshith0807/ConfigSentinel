const { ConfigParseError } = require('../services/configParser');

function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route ${req.method} ${req.originalUrl} not found.`,
  });
}

function errorHandler(err, req, res, _next) {
  if (err instanceof ConfigParseError) {
    return res.status(err.statusCode || 400).json({
      error: err.message,
      code: err.code,
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid resource identifier format.' });
  }

  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'resource';
    return res.status(409).json({
      error: `A record with this ${field} already exists.`,
    });
  }

  // Log only safe metadata — never log request bodies or secret payloads.
  if (process.env.NODE_ENV !== 'test') {
    console.error(`[ConfigSentinel Error] ${req.method} ${req.originalUrl}: ${err.message}`);
  }

  const status = err.statusCode || err.status || 500;
  return res.status(status).json({
    error: status >= 500 ? 'An internal server error occurred.' : err.message,
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
