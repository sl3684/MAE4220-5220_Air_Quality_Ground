const pool = require('../config/db');

const ensureAdminsSchema = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
};

exports.createAdmin = async ({ username, passwordHash }) => {
  await ensureAdminsSchema();
  const result = await pool.query(
    `
      INSERT INTO admin_users (username, password_hash)
      VALUES ($1, $2)
      RETURNING id, username, created_at;
    `,
    [username, passwordHash],
  );
  return result.rows[0];
};

exports.getAdminByUsername = async (username) => {
  await ensureAdminsSchema();
  const result = await pool.query(
    `
      SELECT id, username, password_hash, created_at
      FROM admin_users
      WHERE username = $1
      LIMIT 1;
    `,
    [username],
  );
  return result.rows[0] || null;
};
