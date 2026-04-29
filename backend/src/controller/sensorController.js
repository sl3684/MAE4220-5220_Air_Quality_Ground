const { validationResult } = require('express-validator');
const sensorModel = require('../models/sensorModel');
const { attachReadingsStream, broadcastReadingCreated } = require('../events/readingsStream');
const { geocodeWithOsm } = require('../services/geocodingService');

exports.insertReading = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      message: 'Validation failed',
      errors: errors.array(),
    });
  }

  try {
    const result = await sensorModel.insertReading(req.body);
    broadcastReadingCreated(result);

    res.status(201).json({
      message: 'Data inserted successfully',
      data: result,
    });
  } catch (error) {
    console.error('Insert error:', error);
    res.status(500).json({
      message: 'Failed to insert data',
      error: error.message,
    });
  }
};

exports.getReadings = async (req, res) => {
  try {
    console.log('Query params:', req.query);

    const { id, hours, device_id } = req.query;

    let result;
    if (id || hours || device_id) {
      result = await sensorModel.getFilteredReadings({ id, hours, device_id });
    } else {
      result = await sensorModel.getReadings();
    }

    res.json({
      message: 'Readings fetched successfully',
      data: result,
    });
  } catch (error) {
    console.error('Fetch error:', error);
    res.status(500).json({
      message: 'Fetch failed',
      error: error.message,
    });
  }
};

exports.streamReadings = (req, res) => {
  attachReadingsStream(req, res);
};

exports.getDeviceProfile = async (req, res) => {
  try {
    const { device_id } = req.params;
    const profile = await sensorModel.getDeviceProfile(device_id);
    const latestReading = await sensorModel.getLatestReadingByDeviceId(device_id);
    res.json({
      message: 'Device profile fetched successfully',
      data: {
        device_id,
        display_name: profile.display_name,
        install_address: profile.install_address,
        profile_lat: profile.profile_lat,
        profile_lng: profile.profile_lng,
        profile_updated_at: profile.updated_at,
        latest_reading: latestReading,
      },
    });
  } catch (error) {
    console.error('Get device profile error:', error);
    res.status(500).json({
      message: 'Failed to fetch device profile',
      error: error.message,
    });
  }
};

exports.upsertDeviceProfile = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      message: 'Validation failed',
      errors: errors.array(),
    });
  }

  try {
    const { device_id } = req.params;
    const display_name = typeof req.body.display_name === 'string' ? req.body.display_name : '';
    const install_address = typeof req.body.install_address === 'string' ? req.body.install_address : '';
    const geocoded = await geocodeWithOsm(install_address);
    const result = await sensorModel.upsertDeviceProfile({
      device_id,
      display_name,
      install_address,
      profile_lat: geocoded ? geocoded.lat : null,
      profile_lng: geocoded ? geocoded.lng : null,
    });
    res.json({
      message: 'Device profile saved successfully',
      data: result,
    });
  } catch (error) {
    console.error('Save device profile error:', error);
    res.status(500).json({
      message: 'Failed to save device profile',
      error: error.message,
    });
  }
};