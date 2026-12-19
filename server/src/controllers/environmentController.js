const Environment = require('../models/Environment');
const Scan = require('../models/Scan');
const { parseConfigurationBuffer } = require('../services/configParser');
const { maxBytes } = require('../middleware/uploadMiddleware');

function parseLabelsInput(rawLabels) {
  if (!rawLabels) return [];
  if (Array.isArray(rawLabels)) {
    return [...new Set(rawLabels.map((l) => String(l).trim()).filter(Boolean))].slice(0, 15);
  }
  if (typeof rawLabels === 'string') {
    const trimmed = rawLabels.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parseLabelsInput(parsed);
      } catch {
        // Fallback to comma-separated parsing
      }
    }
    return [...new Set(trimmed.split(',').map((l) => l.trim()).filter(Boolean))].slice(0, 15);
  }
  return [];
}

function serializeEnvironmentSummary(env) {
  return {
    id: env._id.toString(),
    name: env.name,
    type: env.type,
    description: env.description,
    labels: env.labels || [],
    configMeta: env.configMeta,
    latestScanStatus: env.latestScanStatus,
    createdAt: env.createdAt,
    updatedAt: env.updatedAt,
  };
}

function serializeEnvironmentDetail(env) {
  return {
    ...serializeEnvironmentSummary(env),
    maskedConfig: env.maskedConfig,
    configEntries: (env.configEntries || []).map((entry) => ({
      path: entry.path,
      valueType: entry.valueType,
      isSensitive: entry.isSensitive,
      maskedValue: entry.maskedValue,
      isEmpty: entry.isEmpty,
      isWeakSecret: entry.isWeakSecret,
    })),
  };
}

async function listEnvironments(req, res, next) {
  try {
    const filter = { userId: req.user._id };
    if (req.query.type) {
      filter.type = req.query.type;
    }

    const environments = await Environment.find(filter)
      .select('-configEntries -maskedConfig')
      .sort({ updatedAt: -1 });

    return res.json({
      environments: environments.map(serializeEnvironmentSummary),
    });
  } catch (err) {
    return next(err);
  }
}

async function getEnvironment(req, res, next) {
  try {
    const env = await Environment.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!env) {
      return res.status(404).json({ error: 'Environment not found.' });
    }

    return res.json({
      environment: serializeEnvironmentDetail(env),
    });
  } catch (err) {
    return next(err);
  }
}

async function createEnvironment(req, res, next) {
  try {
    const { name, type, description, labels } = req.body;

    const payload = {
      userId: req.user._id,
      name: String(name).trim(),
      type,
      description: description ? String(description).trim() : '',
      labels: parseLabelsInput(labels),
    };

    if (req.file) {
      const parsed = parseConfigurationBuffer(req.file.buffer, req.file.originalname, maxBytes);
      payload.configMeta = {
        fileName: parsed.fileName,
        format: parsed.format,
        fileSizeBytes: parsed.fileSizeBytes,
        keyCount: parsed.keyCount,
        sensitiveKeyCount: parsed.sensitiveKeyCount,
        checksum: parsed.checksum,
        uploadedAt: new Date(),
      };
      payload.maskedConfig = parsed.maskedConfig;
      payload.configEntries = parsed.configEntries;
    }

    const created = await Environment.create(payload);
    return res.status(201).json({
      message: 'Environment created successfully.',
      environment: serializeEnvironmentDetail(created),
    });
  } catch (err) {
    return next(err);
  }
}

async function updateEnvironment(req, res, next) {
  try {
    const env = await Environment.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!env) {
      return res.status(404).json({ error: 'Environment not found.' });
    }

    if (req.body.name !== undefined) env.name = String(req.body.name).trim();
    if (req.body.type !== undefined) env.type = req.body.type;
    if (req.body.description !== undefined) env.description = String(req.body.description).trim();
    if (req.body.labels !== undefined) env.labels = parseLabelsInput(req.body.labels);

    await env.save();
    return res.json({
      message: 'Environment updated successfully.',
      environment: serializeEnvironmentDetail(env),
    });
  } catch (err) {
    return next(err);
  }
}

async function uploadEnvironmentConfig(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No configuration file provided. Please attach a .json, .yaml, .yml, or .env file.',
        code: 'NO_FILE_PROVIDED',
      });
    }

    const env = await Environment.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!env) {
      return res.status(404).json({ error: 'Environment not found.' });
    }

    const parsed = parseConfigurationBuffer(req.file.buffer, req.file.originalname, maxBytes);

    env.configMeta = {
      fileName: parsed.fileName,
      format: parsed.format,
      fileSizeBytes: parsed.fileSizeBytes,
      keyCount: parsed.keyCount,
      sensitiveKeyCount: parsed.sensitiveKeyCount,
      checksum: parsed.checksum,
      uploadedAt: new Date(),
    };
    env.maskedConfig = parsed.maskedConfig;
    env.configEntries = parsed.configEntries;

    await env.save();
    return res.json({
      message: `Configuration "${parsed.fileName}" parsed and stored safely (${parsed.sensitiveKeyCount} sensitive key(s) masked).`,
      environment: serializeEnvironmentDetail(env),
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteEnvironment(req, res, next) {
  try {
    const env = await Environment.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!env) {
      return res.status(404).json({ error: 'Environment not found.' });
    }

    await Scan.deleteMany({
      userId: req.user._id,
      $or: [{ sourceEnvironmentId: env._id }, { targetEnvironmentId: env._id }],
    });

    return res.json({
      message: 'Environment and associated scan history deleted.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listEnvironments,
  getEnvironment,
  createEnvironment,
  updateEnvironment,
  uploadEnvironmentConfig,
  deleteEnvironment,
};
