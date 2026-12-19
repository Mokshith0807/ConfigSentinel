const Environment = require('../models/Environment');
const Scan = require('../models/Scan');
const { compareEnvironments } = require('../services/comparisonEngine');
const { evaluateRules } = require('../services/ruleEngine');
const { analyzeDeploymentRisk } = require('../services/riskAnalyzer');

function serializeScanSummary(scan) {
  return {
    id: scan._id.toString(),
    sourceEnvironmentId: scan.sourceEnvironmentId?.toString(),
    targetEnvironmentId: scan.targetEnvironmentId?.toString(),
    sourceSnapshot: scan.sourceSnapshot,
    targetSnapshot: scan.targetSnapshot,
    summary: scan.summary,
    riskScore: scan.riskScore,
    riskLevel: scan.riskLevel,
    deploymentVerdict: scan.deploymentVerdict,
    rulesTriggeredCount: scan.rulesTriggered?.length || 0,
    createdAt: scan.createdAt,
  };
}

async function runComparisonScan(req, res, next) {
  try {
    const { sourceEnvironmentId, targetEnvironmentId } = req.body;

    if (sourceEnvironmentId === targetEnvironmentId) {
      return res.status(400).json({
        error: 'Source and target environments must be different.',
      });
    }

    const [sourceEnv, targetEnv] = await Promise.all([
      Environment.findOne({ _id: sourceEnvironmentId, userId: req.user._id }),
      Environment.findOne({ _id: targetEnvironmentId, userId: req.user._id }),
    ]);

    if (!sourceEnv || !targetEnv) {
      return res.status(404).json({
        error: 'One or both selected environments were not found.',
      });
    }

    if (!sourceEnv.configEntries?.length || !targetEnv.configEntries?.length) {
      return res.status(400).json({
        error:
          'Both environments must have an uploaded configuration file before running a drift comparison.',
      });
    }

    const comparisonResult = compareEnvironments(sourceEnv, targetEnv);
    const rulesTriggered = evaluateRules(sourceEnv, targetEnv, comparisonResult);
    const riskAnalysis = analyzeDeploymentRisk(
      sourceEnv,
      targetEnv,
      comparisonResult,
      rulesTriggered
    );

    const criticalIssuesCount = rulesTriggered.filter((r) => r.severity === 'critical').length;
    const highRiskIssuesCount = rulesTriggered.filter((r) => r.severity === 'high').length;

    const scan = await Scan.create({
      userId: req.user._id,
      sourceEnvironmentId: sourceEnv._id,
      targetEnvironmentId: targetEnv._id,
      sourceSnapshot: {
        name: sourceEnv.name,
        type: sourceEnv.type,
        fileName: sourceEnv.configMeta?.fileName,
        format: sourceEnv.configMeta?.format,
        keyCount: sourceEnv.configMeta?.keyCount || 0,
      },
      targetSnapshot: {
        name: targetEnv.name,
        type: targetEnv.type,
        fileName: targetEnv.configMeta?.fileName,
        format: targetEnv.configMeta?.format,
        keyCount: targetEnv.configMeta?.keyCount || 0,
      },
      summary: {
        ...comparisonResult.metrics,
        criticalIssuesCount,
        highRiskIssuesCount,
      },
      diffs: comparisonResult.diffs,
      rulesTriggered,
      riskScore: riskAnalysis.riskScore,
      riskLevel: riskAnalysis.riskLevel,
      deploymentVerdict: riskAnalysis.deploymentVerdict,
      riskBreakdown: riskAnalysis.riskBreakdown,
      recommendations: riskAnalysis.recommendations,
    });

    targetEnv.latestScanStatus = {
      scanId: scan._id,
      riskScore: scan.riskScore,
      riskLevel: scan.riskLevel,
      deploymentVerdict: scan.deploymentVerdict,
      comparedWith: sourceEnv.name,
      scannedAt: scan.createdAt,
    };
    await targetEnv.save();

    return res.status(201).json({
      message: 'Drift and deployment risk analysis completed.',
      scan: {
        id: scan._id.toString(),
        ...scan.toObject(),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function listScans(req, res, next) {
  try {
    const filter = { userId: req.user._id };
    if (req.query.riskLevel) {
      filter.riskLevel = req.query.riskLevel;
    }

    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const scans = await Scan.find(filter)
      .select('-diffs -recommendations')
      .sort({ createdAt: -1 })
      .limit(limit);

    return res.json({
      scans: scans.map(serializeScanSummary),
    });
  } catch (err) {
    return next(err);
  }
}

async function getScan(req, res, next) {
  try {
    const scan = await Scan.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!scan) {
      return res.status(404).json({ error: 'Scan report not found.' });
    }

    return res.json({
      scan: {
        id: scan._id.toString(),
        ...scan.toObject(),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteScan(req, res, next) {
  try {
    const scan = await Scan.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!scan) {
      return res.status(404).json({ error: 'Scan report not found.' });
    }

    return res.json({ message: 'Scan report deleted.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  runComparisonScan,
  listScans,
  getScan,
  deleteScan,
};
