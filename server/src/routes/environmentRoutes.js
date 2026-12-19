const express = require('express');
const { body, param, query } = require('express-validator');
const {
  listEnvironments,
  getEnvironment,
  createEnvironment,
  updateEnvironment,
  uploadEnvironmentConfig,
  deleteEnvironment,
} = require('../controllers/environmentController');
const { requireAuth } = require('../middleware/authMiddleware');
const { handleConfigUpload } = require('../middleware/uploadMiddleware');
const { handleValidationErrors } = require('../middleware/validateMiddleware');

const ENV_TYPES = ['Development', 'Testing', 'Staging', 'Production'];

const router = express.Router();

router.use(requireAuth);

router.get(
  '/',
  [
    query('type').optional().isIn(ENV_TYPES).withMessage('Invalid environment type filter.'),
    handleValidationErrors,
  ],
  listEnvironments
);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid environment ID.'), handleValidationErrors],
  getEnvironment
);

router.post(
  '/',
  handleConfigUpload('configFile'),
  [
    body('name')
      .trim()
      .isLength({ min: 2, max: 80 })
      .withMessage('Environment name must be between 2 and 80 characters.'),
    body('type')
      .isIn(ENV_TYPES)
      .withMessage('Environment type must be Development, Testing, Staging, or Production.'),
    body('description')
      .optional()
      .isString()
      .isLength({ max: 500 })
      .withMessage('Description cannot exceed 500 characters.'),
    handleValidationErrors,
  ],
  createEnvironment
);

router.put(
  '/:id',
  [
    param('id').isMongoId().withMessage('Invalid environment ID.'),
    body('name')
      .optional()
      .trim()
      .isLength({ min: 2, max: 80 })
      .withMessage('Environment name must be between 2 and 80 characters.'),
    body('type')
      .optional()
      .isIn(ENV_TYPES)
      .withMessage('Environment type must be Development, Testing, Staging, or Production.'),
    body('description')
      .optional()
      .isString()
      .isLength({ max: 500 })
      .withMessage('Description cannot exceed 500 characters.'),
    handleValidationErrors,
  ],
  updateEnvironment
);

router.post(
  '/:id/config',
  [param('id').isMongoId().withMessage('Invalid environment ID.'), handleValidationErrors],
  handleConfigUpload('configFile'),
  uploadEnvironmentConfig
);

router.delete(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid environment ID.'), handleValidationErrors],
  deleteEnvironment
);

module.exports = router;
