const mongoose = require('mongoose');

const diffItemSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    normalizedKey: { type: String, required: true },
    category: {
      type: String,
      enum: [
        'missing_in_target',
        'additional_in_target',
        'value_mismatch',
        'type_mismatch',
        'version_mismatch',
        'sensitive_diff',
        'dangerous_setting',
        'matching',
      ],
      required: true,
    },
    severity: {
      type: String,
      enum: ['critical', 'high', 'medium', 'low', 'info'],
      default: 'info',
    },
    sourceValue: { type: mongoose.Schema.Types.Mixed, default: null },
    targetValue: { type: mongoose.Schema.Types.Mixed, default: null },
    sourceType: { type: String, default: null },
    targetType: { type: String, default: null },
    isSensitive: { type: Boolean, default: false },
    explanation: { type: String, required: true },
  },
  { _id: false }
);

const ruleFindingSchema = new mongoose.Schema(
  {
    ruleId: { type: String, required: true },
    title: { type: String, required: true },
    category: { type: String, required: true },
    severity: {
      type: String,
      enum: ['critical', 'high', 'medium', 'low'],
      required: true,
    },
    environmentScope: { type: String, required: true },
    affectedKeys: { type: [String], default: [] },
    explanation: { type: String, required: true },
    remediation: { type: String, required: true },
    scoreImpact: { type: Number, required: true },
  },
  { _id: false }
);

const recommendationSchema = new mongoose.Schema(
  {
    priority: {
      type: String,
      enum: ['P0', 'P1', 'P2', 'P3'],
      required: true,
    },
    title: { type: String, required: true },
    action: { type: String, required: true },
    affectedKeys: { type: [String], default: [] },
    relatedRules: { type: [String], default: [] },
  },
  { _id: false }
);

const scanSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    sourceEnvironmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Environment',
      required: true,
    },
    targetEnvironmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Environment',
      required: true,
    },
    sourceSnapshot: {
      name: { type: String },
      type: { type: String },
      fileName: { type: String },
      format: { type: String },
      keyCount: { type: Number },
    },
    targetSnapshot: {
      name: { type: String },
      type: { type: String },
      fileName: { type: String },
      format: { type: String },
      keyCount: { type: Number },
    },
    summary: {
      totalKeysCompared: { type: Number, default: 0 },
      matchingCount: { type: Number, default: 0 },
      missingInTargetCount: { type: Number, default: 0 },
      additionalInTargetCount: { type: Number, default: 0 },
      valueMismatchCount: { type: Number, default: 0 },
      typeMismatchCount: { type: Number, default: 0 },
      versionMismatchCount: { type: Number, default: 0 },
      sensitiveDiffCount: { type: Number, default: 0 },
      dangerousSettingCount: { type: Number, default: 0 },
      criticalIssuesCount: { type: Number, default: 0 },
      highRiskIssuesCount: { type: Number, default: 0 },
      driftPercentage: { type: Number, default: 0 },
    },
    diffs: {
      missingInTarget: { type: [diffItemSchema], default: [] },
      additionalInTarget: { type: [diffItemSchema], default: [] },
      valueMismatches: { type: [diffItemSchema], default: [] },
      typeMismatches: { type: [diffItemSchema], default: [] },
      versionMismatches: { type: [diffItemSchema], default: [] },
      sensitiveDifferences: { type: [diffItemSchema], default: [] },
      dangerousSettings: { type: [diffItemSchema], default: [] },
      matchingKeys: { type: [diffItemSchema], default: [] },
    },
    rulesTriggered: {
      type: [ruleFindingSchema],
      default: [],
    },
    riskScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    riskLevel: {
      type: String,
      enum: ['Low', 'Moderate', 'High', 'Critical'],
      required: true,
    },
    deploymentVerdict: {
      type: String,
      required: true,
    },
    riskBreakdown: {
      ruleScore: { type: Number, default: 0 },
      driftScore: { type: Number, default: 0 },
      sensitiveScore: { type: Number, default: 0 },
      productionMultiplierApplied: { type: Boolean, default: false },
    },
    recommendations: {
      type: [recommendationSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

scanSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Scan', scanSchema);
