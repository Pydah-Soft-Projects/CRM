import { ObjectId } from 'mongodb';
import bcrypt from 'bcryptjs';
import { getCRTDb } from '../config/database.js';

/**
 * CRT Portal Service
 * Handles authentication and user resolution for the CRT Portal (crt.pydah.edu.in).
 * Primary source of truth: 'users' collection in CRT MongoDB.
 */

const normalizeCRTUser = (user) => ({
  id: user._id.toString(),
  _id: user._id.toString(),
  username: user.username || user.email || user.emp_no,
  email: user.email || null,
  name: user.name || user.username,
  employeeId: user.emp_no || null,
  emp_no: user.emp_no || null,
  phone: user.phone_number || null,
  role: user.role || 'staff',
  role_id: user.role_id ? String(user.role_id) : null,
  permissions: user.permissions || {},
  auth_source: user.auth_source || 'local',
  status: user.status || 'active',
  databaseSource: 'crt'
});

/**
 * Build MongoDB $or conditions for finding an active CRT user
 */
export const buildCRTUserQuery = ({ userId, email, empNo, username, phone } = {}) => {
  const orConditions = [];

  if (userId && /^[0-9a-fA-F]{24}$/.test(String(userId))) {
    try {
      orConditions.push({ _id: new ObjectId(String(userId)) });
    } catch (_) {}
  }

  if (email) {
    const cleanEmail = String(email).trim();
    orConditions.push({ email: cleanEmail.toLowerCase() });
    orConditions.push({ email: cleanEmail });
  }

  if (empNo) {
    const cleanEmp = String(empNo).trim();
    orConditions.push({ emp_no: cleanEmp });
    if (/^\d+$/.test(cleanEmp)) {
      orConditions.push({ emp_no: Number(cleanEmp) });
    }
    orConditions.push({ username: cleanEmp });
  }

  if (username) {
    const cleanUser = String(username).trim();
    orConditions.push({ username: cleanUser });
    if (cleanUser.includes('@')) {
      orConditions.push({ email: cleanUser.toLowerCase() });
    } else {
      orConditions.push({ emp_no: cleanUser });
    }
  }

  if (phone && /^\d{10}$/.test(String(phone).trim())) {
    orConditions.push({ phone_number: String(phone).trim() });
  }

  return orConditions;
};

/**
 * Validate CRT credentials (for login when portalId is crt-portal).
 * Checks 'users' collection for username / emp_no / email / phone_number.
 * If auth_source is 'hrms' or emp_no is set, verifies via HRMS first with local password fallback.
 *
 * @param {string} username - Username / emp_no / email / phone
 * @param {string} password - Plain password
 * @returns {Promise<Object|null>} Normalized user or null
 */
export const validateCRTCredentials = async (username, password) => {
  if (!username || !password) return null;

  const db = await getCRTDb();
  if (!db) {
    console.log('[Auth-CRT] CRT login requested but CRT_MONGO_URI not configured');
    return null;
  }

  const usersCol = db.collection('users');
  const identifier = username.trim();
  const orConds = buildCRTUserQuery({
    username: identifier,
    email: identifier.includes('@') ? identifier : null,
    empNo: !identifier.includes('@') ? identifier : null,
    phone: /^\d{10}$/.test(identifier) ? identifier : null
  });

  if (orConds.length === 0) return null;

  try {
    const user = await usersCol.findOne({
      $or: orConds,
      status: { $ne: 'inactive' }
    });

    if (!user) {
      console.log(`[Auth-CRT] No active CRT user found with identifier: ${identifier}`);
      return null;
    }

    if (user.auth_source === 'hrms' || user.emp_no) {
      try {
        const { validateCredentialsForHRMS } = await import('./auth.service.js');
        const hrmsUser = await validateCredentialsForHRMS(user.emp_no || user.username || user.email, password);
        if (hrmsUser) {
          console.log(`[Auth-CRT] HRMS authentication succeeded for CRT user: ${user._id}`);
          return normalizeCRTUser(user);
        }
      } catch (hrmsErr) {
        console.warn('[Auth-CRT] HRMS check error:', hrmsErr.message);
      }
    }

    if (user.password) {
      const isMatch = await bcrypt.compare(password, user.password);
      if (isMatch) {
        console.log(`[Auth-CRT] CRT user validated via local password: ${user._id}`);
        return normalizeCRTUser(user);
      }
    }

    return null;
  } catch (error) {
    console.error('[CRT] validateCRTCredentials error:', error.message);
    return null;
  }
};

/**
 * Find CRT User by _id (for verify-token lookup).
 * @param {string} userId - User _id as string
 * @returns {Promise<Object|null>} Normalized CRT user or null
 */
export const getCRTUserById = async (userId) => {
  if (!userId || !/^[0-9a-fA-F]{24}$/.test(String(userId))) return null;
  const db = await getCRTDb();
  if (!db) return null;

  try {
    const user = await db.collection('users').findOne({
      _id: new ObjectId(String(userId)),
      status: { $ne: 'inactive' }
    });
    return user ? normalizeCRTUser(user) : null;
  } catch (error) {
    console.error('[CRT] getCRTUserById error:', error.message);
    return null;
  }
};

/**
 * Find CRT User by identity fields.
 * @param {Object} identity - { userId, email, empNo, username, phone }
 * @returns {Promise<Object|null>} Normalized CRT user or null
 */
export const findCRTUser = async (identity) => {
  const db = await getCRTDb();
  if (!db) return null;

  const orConditions = buildCRTUserQuery(identity);
  if (orConditions.length === 0) return null;

  try {
    const user = await db.collection('users').findOne({
      $or: orConditions,
      status: { $ne: 'inactive' }
    });
    return user ? normalizeCRTUser(user) : null;
  } catch (error) {
    console.error('[CRT] findCRTUser error:', error.message);
    return null;
  }
};

export default {
  validateCRTCredentials,
  getCRTUserById,
  findCRTUser,
  buildCRTUserQuery
};
