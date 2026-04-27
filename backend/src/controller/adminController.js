const crypto = require('crypto');
const adminModel = require('../models/adminModel');

const TOKEN_SECRET = process.env.ADMIN_TOKEN_SECRET || 'dev-admin-secret-change-me';

const hashPassword = (password, salt = crypto.randomBytes(16).toString('hex')) => {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
};

const verifyPassword = (password, stored) => {
  const [salt, originalHash] = String(stored).split(':');
  if (!salt || !originalHash) return false;
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(originalHash, 'hex'));
};

const signToken = ({ id, username }) => {
  const payload = Buffer.from(
    JSON.stringify({
      id,
      username,
      iat: Date.now(),
    }),
  ).toString('base64url');
  const signature = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
};

exports.register = async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ message: 'username and password are required' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ message: 'password must be at least 6 characters' });
  }

  try {
    const existing = await adminModel.getAdminByUsername(username);
    if (existing) {
      return res.status(409).json({ message: 'username already exists' });
    }

    const created = await adminModel.createAdmin({
      username,
      passwordHash: hashPassword(password),
    });

    return res.status(201).json({
      message: 'admin registered successfully',
      data: created,
    });
  } catch (error) {
    return res.status(500).json({ message: 'failed to register admin', error: error.message });
  }
};

exports.login = async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ message: 'username and password are required' });
  }

  try {
    const admin = await adminModel.getAdminByUsername(username);
    if (!admin || !verifyPassword(password, admin.password_hash)) {
      return res.status(401).json({ message: 'invalid username or password' });
    }

    const token = signToken({ id: admin.id, username: admin.username });
    return res.json({
      message: 'login successful',
      data: {
        token,
        user: { id: admin.id, username: admin.username, created_at: admin.created_at },
      },
    });
  } catch (error) {
    return res.status(500).json({ message: 'failed to login', error: error.message });
  }
};
