const pool = require('../config/db');

const ensureSensorReadingsSchema = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sensor_readings (
      id SERIAL PRIMARY KEY,
      device_id TEXT NOT NULL,
      name TEXT,
      status TEXT,
      methane REAL,
      h2s REAL,
      voc REAL,
      nox REAL,
      temperature REAL,
      humidity REAL,
      lat DOUBLE PRECISION,
      lng DOUBLE PRECISION,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    ALTER TABLE sensor_readings
    ADD COLUMN IF NOT EXISTS name TEXT,
    ADD COLUMN IF NOT EXISTS status TEXT,
    ADD COLUMN IF NOT EXISTS h2s REAL,
    ADD COLUMN IF NOT EXISTS voc REAL,
    ADD COLUMN IF NOT EXISTS nox REAL,
    ADD COLUMN IF NOT EXISTS temperature REAL,
    ADD COLUMN IF NOT EXISTS humidity REAL,
    ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;
  `);
};

exports.insertReading = async ({
  device_id,
  name,
  status,
  lastUpdated,
  methane,
  h2s,
  voc,
  nox,
  temperature,
  humidity,
  lat,
  lng,
}) => {
  await ensureSensorReadingsSchema();

  const parsedLastUpdated = lastUpdated ? new Date(lastUpdated) : null;
  const createdAt =
    parsedLastUpdated && !Number.isNaN(parsedLastUpdated.getTime())
      ? parsedLastUpdated.toISOString()
      : null;

  const query = `
    INSERT INTO sensor_readings
      (device_id, name, status, methane, h2s, voc, nox, temperature, humidity, lat, lng, created_at)
    VALUES
      ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, COALESCE($12::timestamp, CURRENT_TIMESTAMP))
    RETURNING *;
  `;

  const values = [
    device_id,
    name,
    status,
    methane,
    h2s,
    voc,
    nox,
    temperature,
    humidity,
    lat,
    lng,
    createdAt,
  ];
  const result = await pool.query(query, values);

  return result.rows[0];
};

exports.getReadings = async () => {
  await ensureSensorReadingsSchema();
  const result = await pool.query(`
    SELECT id, device_id, name, status, methane, h2s, voc, nox, temperature, humidity, lat, lng, created_at
    FROM sensor_readings
    ORDER BY created_at DESC
    LIMIT 20;
  `);

  return result.rows;
};

exports.getFilteredReadings = async ({ id, hours, device_id }) => {
  await ensureSensorReadingsSchema();

  let query = `
    SELECT id, device_id, name, status, methane, h2s, voc, nox, temperature, humidity, lat, lng, created_at
    FROM sensor_readings
    WHERE 1=1
  `;
  const values = [];
  let paramIndex = 1;

  if (id) {
    query += ` AND id = $${paramIndex}`;
    values.push(Number(id));
    paramIndex++;
  }

  if (device_id) {
    query += ` AND device_id = $${paramIndex}`;
    values.push(device_id);
    paramIndex++;
  }

  if (hours) {
    query += ` AND created_at >= NOW() - ($${paramIndex} * INTERVAL '1 hour')`;
    values.push(Number(hours));
    paramIndex++;
  }

  query += ' ORDER BY created_at DESC';

  const result = await pool.query(query, values);
  return result.rows;
};