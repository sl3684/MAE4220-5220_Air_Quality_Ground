const { validationResult } = require('express-validator');
const sensorModel = require('../models/sensorModel');
const { attachReadingsStream, broadcastReadingCreated } = require('../events/readingsStream');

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