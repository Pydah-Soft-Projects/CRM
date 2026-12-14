import bcrypt from 'bcryptjs';
import { getMaintenancePool } from '../config/database.js';

/**
 * Maintenance Portal Service
 * Handles authentication and user resolution for the Maintenance & Support Portal
 * (maintenance_db.users MySQL table + HRMS fallback).
 */

const BASE_SELECT = `
  SELECT u.id, u.user_type, u.name, u.username, u.email, u.phone, u.password_hash,
         u.role, u.role_id, u.hrms_id, u.is_ticket_employee, u.is_active,
         r.role_name AS custom_role_name
  FROM users u
  LEFT JOIN roles r ON r.id = u.role_id AND r.is_active = 1
`;

const normalizeMaintenanceUser = (u) => ({
  id: String(u.id),
  username: u.username || u.email || null,
  email: u.email || null,
  name: u.name || u.username || null,
  phone: u.phone || null,
  role: u.custom_role_name || u.role || 'worker',
  role_name: u.custom_role_name || u.role || 'worker',
  role_id: u.role_id || null,
  hrms_id: u.hrms_id || null,
  employeeId: u.hrms_id || u.username || null,
  is_ticket_employee: Boolean(u.is_ticket_employee),
  isActive: Boolean(u.is_active),
  databaseSource: 'maintenance'
});

/**
 * Find active user in maintenance_db.users by id, hrmsId, email, empNo, username, or phone.
 * @param {Object} identity - { userId, hrmsId, email, empNo, username, phone }
 * @returns {Promise<Object|null>} Normalized Maintenance user or null
 */
export const findMaintenanceUser = async ({ userId, hrmsId, email, empNo, username, phone } = {}) => {
  try {
    const pool = getMaintenancePool();
    if (!pool) return null;

    const conditions = [];
    const params = [];

    if (userId !== undefined && userId !== null && String(userId).trim()) {
      const cleanId = String(userId).trim();
      if (/^\d+$/.test(cleanId)) {
        conditions.push('u.id = ?');
        params.push(Number(cleanId));
      } else if (/^[0-9a-fA-F]{24}$/.test(cleanId)) {
        conditions.push('u.hrms_id = ?');
        params.push(cleanId);
      }
    }

    if (hrmsId && /^[0-9a-fA-F]{24}$/.test(String(hrmsId).trim())) {
      conditions.push('u.hrms_id = ?');
      params.push(String(hrmsId).trim());
    }

    if (email && typeof email === 'string' && email.trim()) {
      conditions.push('LOWER(u.email) = ?');
      params.push(email.trim().toLowerCase());
    }

    if (empNo && typeof empNo === 'string' && empNo.trim()) {
      conditions.push('LOWER(u.username) = ?');
      params.push(empNo.trim().toLowerCase());
    }

    if (username && typeof username === 'string' && username.trim()) {
      const cleanUser = username.trim().toLowerCase();
      conditions.push('LOWER(u.username) = ?');
      params.push(cleanUser);
      if (cleanUser.includes('@')) {
        conditions.push('LOWER(u.email) = ?');
        params.push(cleanUser);
      }
    }

    if (phone && /^\d{10}$/.test(String(phone).trim())) {
      conditions.push('u.phone = ?');
      params.push(String(phone).trim());
    }

    if (conditions.length === 0) return null;

    const [rows] = await pool.query(
      `${BASE_SELECT} WHERE (${conditions.join(' OR ')}) AND u.is_active = 1 LIMIT 1`,
      params
    );

    if (rows && rows.length > 0) {
      return normalizeMaintenanceUser(rows[0]);
    }
    return null;
  } catch (error) {
    console.error('[Maintenance] findMaintenanceUser error:', error.message);
    return null;
  }
};

/**
 * Find active user in maintenance_db.users by numeric user ID (for verify-token lookup).
 * @param {number|string} userId - User ID in maintenance_db.users
 * @returns {Promise<Object|null>} Normalized Maintenance user or null
 */
export const getMaintenanceUserById = async (userId) => {
  try {
    const pool = getMaintenancePool();
    if (!pool || !userId) return null;

    const cleanId = String(userId).trim();
    if (/^\d+$/.test(cleanId)) {
      const [rows] = await pool.query(
        `${BASE_SELECT} WHERE u.id = ? AND u.is_active = 1 LIMIT 1`,
        [Number(cleanId)]
      );
      if (rows && rows.length > 0) {
        return normalizeMaintenanceUser(rows[0]);
      }
    }

    if (/^[0-9a-fA-F]{24}$/.test(cleanId)) {
      const [rows] = await pool.query(
        `${BASE_SELECT} WHERE u.hrms_id = ? AND u.is_active = 1 LIMIT 1`,
        [cleanId]
      );
      if (rows && rows.length > 0) {
        return normalizeMaintenanceUser(rows[0]);
      }
    }

    return null;
  } catch (error) {
    console.error('[Maintenance] getMaintenanceUserById error:', error.message);
    return null;
  }
};

/**
 * Validate Maintenance credentials (local password_hash with HRMS fallback).
 * @param {string} username - Username, email, employee ID, or phone
 * @param {string} password - Plain password
 * @returns {Promise<Object|null>} Normalized Maintenance user or null
 */
export const validateMaintenanceCredentials = async (username, password) => {
  if (!username || !password) return null;

  try {
    const pool = getMaintenancePool();
    if (!pool) return null;

    const identifier = String(username).trim();
    const lowerId = identifier.toLowerCase();

    const [rows] = await pool.query(
      `${BASE_SELECT}
       WHERE (LOWER(u.username) = ? OR LOWER(u.email) = ? OR u.phone = ?)
         AND u.is_active = 1
       LIMIT 1`,
      [lowerId, lowerId, identifier]
    );

    const dbUser = rows && rows.length > 0 ? rows[0] : null;
    if (!dbUser) {
      return null;
    }

    if (!dbUser.hrms_id && dbUser.password_hash) {
      const isMatch = await bcrypt.compare(password, dbUser.password_hash);
      if (isMatch) {
        console.log(`[Auth-Maintenance] User validated via local password: ${dbUser.id}`);
        return normalizeMaintenanceUser(dbUser);
      }
    }

    // HRMS fallback for HRMS-linked users
    try {
      const { validateCredentialsForHRMS } = await import('./auth.service.js');
      const hrmsUser = await validateCredentialsForHRMS(identifier, password);
      if (hrmsUser) {
        console.log(`[Auth-Maintenance] HRMS authentication succeeded for Maintenance user: ${dbUser.id}`);
        return normalizeMaintenanceUser(dbUser);
      }
    } catch (hrmsErr) {
      console.warn('[Auth-Maintenance] HRMS check error:', hrmsErr.message);
    }

    return null;
  } catch (error) {
    console.error('[Maintenance] validateMaintenanceCredentials error:', error.message);
    return null;
  }
};

export default {
  findMaintenanceUser,
  getMaintenanceUserById,
  validateMaintenanceCredentials
};
