const pool = require('../config/db');

const statusWithStalenessSql = `
  CASE
    WHEN created_at <= (NOW() AT TIME ZONE 'UTC') - INTERVAL '3 hours' THEN 'offline'
    WHEN created_at <= (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 hour' THEN 'warning'
    ELSE COALESCE(status, 'normal')
  END
`;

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

const ensureDeviceProfilesSchema = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS device_profiles (
      device_id TEXT PRIMARY KEY,
      display_name TEXT DEFAULT '',
      install_address TEXT DEFAULT '',
      profile_lat DOUBLE PRECISION,
      profile_lng DOUBLE PRECISION,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await pool.query(`
    ALTER TABLE device_profiles
    ADD COLUMN IF NOT EXISTS display_name TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS install_address TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS profile_lat DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS profile_lng DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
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
    SELECT id, device_id, name, ${statusWithStalenessSql} AS status, methane, h2s, voc, nox, temperature, humidity, lat, lng, created_at
    FROM sensor_readings
    ORDER BY created_at DESC
    LIMIT 20;
  `);

  return result.rows;
};

exports.getFilteredReadings = async ({ id, hours, device_id }) => {
  await ensureSensorReadingsSchema();

  let query = `
    SELECT id, device_id, name, ${statusWithStalenessSql} AS status, methane, h2s, voc, nox, temperature, humidity, lat, lng, created_at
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

exports.getLatestReadingByDeviceId = async (device_id) => {
  await ensureSensorReadingsSchema();
  const result = await pool.query(
    `
      SELECT id, device_id, name, ${statusWithStalenessSql} AS status, methane, h2s, voc, nox, temperature, humidity, lat, lng, created_at
      FROM sensor_readings
      WHERE device_id = $1
      ORDER BY created_at DESC
      LIMIT 1;
    `,
    [device_id],
  );
  return result.rows[0] || null;
};

exports.getDeviceProfile = async (device_id) => {
  await ensureDeviceProfilesSchema();
  const result = await pool.query(
    `
      SELECT device_id, display_name, install_address, profile_lat, profile_lng, updated_at
      FROM device_profiles
      WHERE device_id = $1
      LIMIT 1;
    `,
    [device_id],
  );

  if (result.rows[0]) {
    return result.rows[0];
  }

  return {
    device_id,
    display_name: '',
    install_address: '',
    profile_lat: null,
    profile_lng: null,
    updated_at: null,
  };
};

exports.upsertDeviceProfile = async ({
  device_id,
  display_name,
  install_address,
  profile_lat,
  profile_lng,
}) => {
  await ensureDeviceProfilesSchema();
  const result = await pool.query(
    `
      INSERT INTO device_profiles (device_id, display_name, install_address, profile_lat, profile_lng, updated_at)
      VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
      ON CONFLICT (device_id)
      DO UPDATE SET
        display_name = EXCLUDED.display_name,
        install_address = EXCLUDED.install_address,
        profile_lat = EXCLUDED.profile_lat,
        profile_lng = EXCLUDED.profile_lng,
        updated_at = CURRENT_TIMESTAMP
      RETURNING device_id, display_name, install_address, profile_lat, profile_lng, updated_at;
    `,
    [device_id, display_name, install_address, profile_lat, profile_lng],
  );

  return result.rows[0];
};