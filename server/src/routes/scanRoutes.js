const express = require('express');
const { body, param, query } = require('express-validator');
const {
  runComparisonScan,
  listScans,
  getScan,
  deleteScan,
} = require('../controllers/scanController');
const { requireAuth } = require('../middleware/authMiddleware');
const { handleValidationErrors } = require('../middleware/validateMiddleware');

const router = express.Router();

router.use(requireAuth);

router.post(
  '/compare',
  [
    body('sourceEnvironmentId')
      .isMongoId()
      .withMessage('Valid sourceEnvironmentId is required.'),
    body('targetEnvironmentId')
      .isMongoId()
      .withMessage('Valid targetEnvironmentId is required.'),
    handleValidationErrors,
  ],
  runComparisonScan
);

router.get(
  '/',
  [
    query('riskLevel')
      .optional()
      .isIn(['Low', 'Moderate', 'High', 'Critical'])
      .withMessage('Invalid riskLevel filter.'),
    handleValidationErrors,
  ],
  listScans
);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid scan ID.'), handleValidationErrors],
  getScan
);

router.delete(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid scan ID.'), handleValidationErrors],
  deleteScan
);

module.exports = router;
