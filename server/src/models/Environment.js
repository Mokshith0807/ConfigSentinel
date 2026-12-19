const mongoose = require('mongoose');

const configEntrySchema = new mongoose.Schema(
  {
    path: { type: String, required: true },
    normalizedKey: { type: String, required: true },
    valueType: {
      type: String,
      enum: ['string', 'number', 'boolean', 'null', 'array', 'object'],
      required: true,
    },
    isSensitive: { type: Boolean, default: false },
    maskedValue: { type: mongoose.Schema.Types.Mixed, default: null },
    // Non-sensitive values only; always null for sensitive keys.
    value: { type: mongoose.Schema.Types.Mixed, default: null },
    // SHA-256 fingerprint for accurate drift checks without storing raw secrets.
    fingerprint: { type: String, required: true },
    isEmpty: { type: Boolean, default: false },
    isWeakSecret: { type: Boolean, default: false },
    secretLength: { type: Number, default: 0 },
  },
  { _id: false }
);

const environmentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    type: {
      type: String,
      enum: ['Development', 'Testing', 'Staging', 'Production'],
      required: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    labels: {
      type: [String],
      default: [],
    },
    configMeta: {
      fileName: { type: String, default: null },
      format: { type: String, enum: ['json', 'yaml', 'yml', 'env', null], default: null },
      fileSizeBytes: { type: Number, default: 0 },
      keyCount: { type: Number, default: 0 },
      sensitiveKeyCount: { type: Number, default: 0 },
      checksum: { type: String, default: null },
      uploadedAt: { type: Date, default: null },
    },
    // Masked hierarchical snapshot safe for display.
    maskedConfig: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    // Normalized leaf entries used by the comparison & rule engines.
    configEntries: {
      type: [configEntrySchema],
      default: [],
    },
    latestScanStatus: {
      scanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Scan', default: null },
      riskScore: { type: Number, default: null },
      riskLevel: {
        type: String,
        enum: ['Low', 'Moderate', 'High', 'Critical', null],
        default: null,
      },
      deploymentVerdict: { type: String, default: null },
      comparedWith: { type: String, default: null },
      scannedAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
  }
);

environmentSchema.index({ userId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Environment', environmentSchema);
