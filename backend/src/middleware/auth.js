const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { pool } = require('../config/db');
const HttpError = require('../utils/httpError');

function serializeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    phone: row.phone,
    profilePicture: row.profile_picture || null,
    status: row.status,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    studentNumber: row.student_number || null,
    program: row.program || null,
    department: row.department || null,
    yearOfStudy: row.year_of_study || null,
    staffNumber: row.staff_number || null,
    restaurantName: row.restaurant_name || null,
    position: row.position || null,
  };
}

const USER_QUERY = `
  SELECT u.id, u.full_name, u.email, u.role, u.phone, u.profile_picture, u.status, u.last_login_at, u.created_at,
         sp.student_number, sp.program, sp.department, sp.year_of_study,
         stp.staff_number, stp.restaurant_name, stp.position
  FROM users u
  LEFT JOIN student_profiles sp ON sp.user_id = u.id
  LEFT JOIN staff_profiles stp ON stp.user_id = u.id
`;

async function getUserById(id) {
  const [[row]] = await pool.query(`${USER_QUERY} WHERE u.id = ? LIMIT 1`, [id]);
  return serializeUser(row);
}

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      throw new HttpError(401, 'Authentication required. Please sign in.');
    }
    const token = header.slice(7).trim();
    let payload;
    try {
      payload = jwt.verify(token, config.jwt.secret);
    } catch (error) {
      throw new HttpError(401, 'Your session is invalid or has expired. Please sign in again.');
    }

    const [[row]] = await pool.query(`${USER_QUERY} WHERE u.id = ? LIMIT 1`, [payload.sub]);
    if (!row) throw new HttpError(401, 'Account not found.');
    if (row.status !== 'active') {
      throw new HttpError(403, 'This account has been deactivated. Contact the administrator.');
    }

    req.user = serializeUser(row);
    next();
  } catch (error) {
    next(error);
  }
}

function authorize(...roles) {
  return function roleGuard(req, res, next) {
    if (!req.user) return next(new HttpError(401, 'Authentication required.'));
    if (!roles.includes(req.user.role)) {
      return next(new HttpError(403, 'You do not have permission to access this resource.'));
    }
    return next();
  };
}

function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email, name: user.fullName },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

module.exports = { authenticate, authorize, signToken, serializeUser, getUserById, USER_QUERY };
