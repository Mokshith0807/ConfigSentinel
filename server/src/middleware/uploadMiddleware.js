const path = require('path');
const multer = require('multer');
const { ConfigParseError } = require('../services/configParser');

const ALLOWED_EXTENSIONS = new Set(['.json', '.yaml', '.yml', '.env']);
const maxBytes = Number(process.env.MAX_UPLOAD_BYTES) || 1048576; // 1 MB

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: maxBytes,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    const base = path.basename(file.originalname || '');
    const ext = path.extname(base).toLowerCase();
    const effectiveExt = !ext && base.toLowerCase().startsWith('.env') ? '.env' : ext;

    if (!ALLOWED_EXTENSIONS.has(effectiveExt)) {
      return cb(
        new ConfigParseError(
          `Rejected file "${base}": only .json, .yaml, .yml, and .env files are permitted.`,
          'UNSUPPORTED_FILE_TYPE',
          400
        )
      );
    }
    return cb(null, true);
  },
});

function handleConfigUpload(fieldName = 'configFile') {
  const singleUpload = upload.single(fieldName);
  return (req, res, next) => {
    singleUpload(req, res, (err) => {
      if (!err) return next();

      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({
            error: `File exceeds the maximum allowed size of ${Math.round(maxBytes / 1024)} KB.`,
            code: 'FILE_TOO_LARGE',
          });
        }
        return res.status(400).json({
          error: `Upload failed: ${err.message}`,
          code: err.code,
        });
      }

      if (err instanceof ConfigParseError) {
        return res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
        });
      }

      return next(err);
    });
  };
}

module.exports = {
  handleConfigUpload,
  maxBytes,
};
