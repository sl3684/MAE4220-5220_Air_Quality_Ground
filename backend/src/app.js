const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const pool = require('./config/db');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.json({ message: 'Backend is running' });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/db-test', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({
      message: 'Database connected successfully',
      time: result.rows[0],
    });
  } catch (error) {
    console.error('Database connection error:', error);
    res.status(500).json({
      message: 'Database connection failed',
      error: error.message,
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});

app.get('/init-db', async (req, res) => {
    try {
      const query = `
        CREATE TABLE IF NOT EXISTS sensor_readings (
          id SERIAL PRIMARY KEY,
          device_id TEXT NOT NULL,
          methane REAL,
          temperature REAL,
          humidity REAL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
      `;
  
      await pool.query(query);
  
      res.json({ message: 'sensor_readings table created successfully' });
    } catch (error) {
      console.error('Init DB error:', error);
      res.status(500).json({
        message: 'Failed to initialize database',
        error: error.message,
      });
    }
  });

const sensorRoutes = require('./routes/sensorRoutes');

app.use('/api', sensorRoutes);