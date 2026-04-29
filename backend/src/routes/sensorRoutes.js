const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const sensorController = require('../controller/sensorController');

router.post(
  '/readings',
  [
    body('device_id').notEmpty().withMessage('device_id is required'),
    body('name').notEmpty().withMessage('name is required'),
    body('status')
      .isIn(['normal', 'warning', 'alert', 'offline'])
      .withMessage('status must be one of normal/warning/alert/offline'),
    body('lastUpdated').optional().isString().withMessage('lastUpdated must be a string'),
    body('methane').isFloat().withMessage('methane must be a number'),
    body('h2s').isFloat().withMessage('h2s must be a number'),
    body('voc').isFloat().withMessage('voc must be a number'),
    body('nox').isFloat().withMessage('nox must be a number'),
    body('temperature').optional().isFloat().withMessage('temperature must be a number'),
    body('humidity').optional().isFloat().withMessage('humidity must be a number'),
    body('lat').isFloat().withMessage('lat must be a number'),
    body('lng').isFloat().withMessage('lng must be a number'),
  ],
  sensorController.insertReading
);

router.get('/readings', sensorController.getReadings);
router.get('/readings/stream', sensorController.streamReadings);
router.get('/devices/:device_id/profile', sensorController.getDeviceProfile);
router.put(
  '/devices/:device_id/profile',
  [
    body('display_name').optional().isString().withMessage('display_name must be a string'),
    body('install_address').optional().isString().withMessage('install_address must be a string'),
  ],
  sensorController.upsertDeviceProfile
);

module.exports = router;