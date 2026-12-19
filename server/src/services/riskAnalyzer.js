function analyzeDeploymentRisk(sourceEnv, targetEnv, comparisonResult, rulesTriggered) {
  const { metrics } = comparisonResult;
  const targetIsProd = targetEnv.type === 'Production';

  // 1. Rule impact score (capped at 70)
  const rawRuleScore = rulesTriggered.reduce((sum, rule) => sum + (rule.scoreImpact || 0), 0);
  const ruleScore = Math.min(70, rawRuleScore);

  // 2. Structural & value drift score (0..20)
  const driftScore = Math.min(20, Math.round(metrics.driftPercentage * 0.2));

  // 3. Missing/sensitive exposure score (0..10)
  const sensitiveScore = Math.min(
    10,
    metrics.missingInTargetCount * 2 + metrics.typeMismatchCount * 2
  );

  let totalScore = ruleScore + driftScore + sensitiveScore;
  const productionMultiplierApplied = targetIsProd && totalScore > 0;
  if (productionMultiplierApplied) {
    totalScore = Math.round(totalScore * 1.12);
  }

  const riskScore = Math.max(0, Math.min(100, totalScore));

  let riskLevel = 'Low';
  let deploymentVerdict = 'Safe to Deploy';

  const hasCriticalRule = rulesTriggered.some((r) => r.severity === 'critical');

  if (riskScore >= 75 || (targetIsProd && hasCriticalRule && riskScore >= 55)) {
    riskLevel = 'Critical';
    deploymentVerdict = 'Blocked — Critical Drift & Security Risk';
  } else if (riskScore >= 50 || hasCriticalRule) {
    riskLevel = 'High';
    deploymentVerdict = 'High Risk — Remediation Required';
  } else if (riskScore >= 25) {
    riskLevel = 'Moderate';
    deploymentVerdict = 'Deploy with Caution';
  }

  const recommendations = buildRecommendations(rulesTriggered, comparisonResult);

  return {
    riskScore,
    riskLevel,
    deploymentVerdict,
    riskBreakdown: {
      ruleScore,
      driftScore,
      sensitiveScore,
      productionMultiplierApplied,
    },
    recommendations,
  };
}

function buildRecommendations(rulesTriggered, comparisonResult) {
  const recs = [];
  const severityToPriority = {
    critical: 'P0',
    high: 'P1',
    medium: 'P2',
    low: 'P3',
  };

  for (const rule of rulesTriggered) {
    recs.push({
      priority: severityToPriority[rule.severity] || 'P2',
      title: rule.title,
      action: rule.remediation,
      affectedKeys: rule.affectedKeys.slice(0, 10),
      relatedRules: [rule.ruleId],
    });
  }

  if (
    comparisonResult.diffs.additionalInTarget.length > 0 &&
    !recs.some((r) => r.relatedRules.includes('CS-DRF-004'))
  ) {
    recs.push({
      priority: 'P3',
      title: 'Audit Unmatched Target Configuration Keys',
      action: `Verify whether the ${comparisonResult.diffs.additionalInTarget.length} additional key(s) in the target environment are deprecated leftovers or should be documented in lower environments.`,
      affectedKeys: comparisonResult.diffs.additionalInTarget.slice(0, 8).map((d) => d.key),
      relatedRules: ['DRIFT-AUDIT'],
    });
  }

  if (recs.length === 0) {
    recs.push({
      priority: 'P3',
      title: 'Configuration Baseline Healthy',
      action:
        'No dangerous settings or critical configuration drift detected. Continue periodic drift scans prior to each release.',
      affectedKeys: [],
      relatedRules: [],
    });
  }

  return recs;
}

module.exports = {
  analyzeDeploymentRisk,
};
