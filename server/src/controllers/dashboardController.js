const Environment = require('../models/Environment');
const Scan = require('../models/Scan');

const ENV_TYPES = ['Development', 'Testing', 'Staging', 'Production'];
const RISK_LEVELS = ['Low', 'Moderate', 'High', 'Critical'];

async function getDashboardStats(req, res, next) {
  try {
    const userId = req.user._id;

    const [environments, scans] = await Promise.all([
      Environment.find({ userId }).select('-configEntries -maskedConfig').sort({ updatedAt: -1 }),
      Scan.find({ userId }).select('-diffs -recommendations').sort({ createdAt: -1 }),
    ]);

    const totalEnvironments = environments.length;
    const configuredEnvironments = environments.filter(
      (e) => Boolean(e.configMeta?.fileName)
    ).length;
    const totalScans = scans.length;

    const criticalDriftIssues = scans.reduce(
      (acc, scan) => acc + (scan.summary?.criticalIssuesCount || 0),
      0
    );

    const highRiskConfigurations = environments.filter((e) =>
      ['High', 'Critical'].includes(e.latestScanStatus?.riskLevel)
    ).length;

    const riskCounts = { Low: 0, Moderate: 0, High: 0, Critical: 0 };
    for (const scan of scans) {
      if (riskCounts[scan.riskLevel] !== undefined) {
        riskCounts[scan.riskLevel] += 1;
      }
    }

    const riskDistribution = RISK_LEVELS.map((level) => ({
      name: level,
      count: riskCounts[level],
    }));

    const environmentOverview = ENV_TYPES.map((type) => {
      const matching = environments.filter((e) => e.type === type);
      const configured = matching.filter((e) => Boolean(e.configMeta?.fileName)).length;
      const scanned = matching.filter((e) => e.latestScanStatus?.riskScore !== null && e.latestScanStatus?.riskScore !== undefined);
      const avgRiskScore =
        scanned.length > 0
          ? Math.round(
              scanned.reduce((sum, e) => sum + (e.latestScanStatus?.riskScore || 0), 0) /
                scanned.length
            )
          : 0;
      return {
        type,
        total: matching.length,
        configured,
        avgRiskScore,
      };
    });

    const recentScans = scans.slice(0, 8).map((scan) => ({
      id: scan._id.toString(),
      sourceName: scan.sourceSnapshot?.name || 'Unknown',
      sourceType: scan.sourceSnapshot?.type || '',
      targetName: scan.targetSnapshot?.name || 'Unknown',
      targetType: scan.targetSnapshot?.type || '',
      riskScore: scan.riskScore,
      riskLevel: scan.riskLevel,
      deploymentVerdict: scan.deploymentVerdict,
      driftPercentage: scan.summary?.driftPercentage || 0,
      criticalIssuesCount: scan.summary?.criticalIssuesCount || 0,
      highRiskIssuesCount: scan.summary?.highRiskIssuesCount || 0,
      rulesTriggeredCount: scan.rulesTriggered?.length || 0,
      createdAt: scan.createdAt,
    }));

    const latestScan = recentScans[0] || null;

    return res.json({
      stats: {
        totalEnvironments,
        configuredEnvironments,
        totalScans,
        criticalDriftIssues,
        highRiskConfigurations,
      },
      latestScan,
      riskDistribution,
      environmentOverview,
      recentScans,
      environments: environments.map((e) => ({
        id: e._id.toString(),
        name: e.name,
        type: e.type,
        fileName: e.configMeta?.fileName || null,
        keyCount: e.configMeta?.keyCount || 0,
        latestScanStatus: e.latestScanStatus,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboardStats,
};
