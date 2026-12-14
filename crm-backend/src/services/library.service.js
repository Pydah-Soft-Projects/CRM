import { ObjectId } from 'mongodb';
import bcrypt from 'bcryptjs';
import { getLibraryDb } from '../config/database.js';

/**
 * Library Management Portal Service
 * Handles authentication and user resolution for the Library Portal (library.pydah.edu.in).
 * Sources of truth in Library MongoDB:
 *   1. 'users' collection (local / superadmin / seeded accounts)
 *   2. 'hrmsuserroles' collection (HRMS staff assigned roles in Library)
 */

const normalizeLibraryUser = (user) => ({
  id: user._id.toString(),
  _id: user._id.toString(),
  username: user.username || user.patron_id || user.email,
  email: user.email || null,
  name: user.full_name || user.username,
  full_name: user.full_name || user.username,
  employeeId: user.patron_id || user.username || null,
  emp_no: user.patron_id || user.username || null,
  phone: user.phone || null,
  role: user.role || 'Librarian',
  role_id: user.role_id || null,
  department: user.department || 'General',
  division: user.division || '',
  permissions: Array.isArray(user.permissions) ? user.permissions : [],
  status: user.status || 'Active',
  source: 'users',
  databaseSource: 'library'
});

const normalizeHrmsRoleUser = (assignment) => ({
  id: String(assignment.emp_no || assignment._id),
  _id: assignment._id.toString(),
  hrmsRoleId: assignment._id.toString(),
  username: assignment.emp_no || assignment.email,
  email: assignment.email || null,
  name: assignment.employee_name || assignment.emp_no,
  full_name: assignment.employee_name || assignment.emp_no,
  employeeId: assignment.emp_no || null,
  emp_no: assignment.emp_no || null,
  phone: null,
  role: assignment.role_name || 'Librarian',
  department: assignment.department || 'General',
  division: assignment.division || '',
  permissions: Array.isArray(assignment.page_privileges) ? assignment.page_privileges : [],
  status: 'Active',
  source: 'hrmsuserroles',
  databaseSource: 'library'
});

/**
 * Build MongoDB $or conditions for finding an active user in 'users' collection
 */
export const buildLibraryUserQuery = ({ userId, email, empNo, username, phone } = {}) => {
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
    orConditions.push({ patron_id: cleanEmp });
    orConditions.push({ patron_id: cleanEmp.toUpperCase() });
    orConditions.push({ username: cleanEmp.toLowerCase() });
    orConditions.push({ username: cleanEmp });
  }

  if (username) {
    const cleanUser = String(username).trim();
    orConditions.push({ username: cleanUser.toLowerCase() });
    orConditions.push({ username: cleanUser });
    if (cleanUser.includes('@')) {
      orConditions.push({ email: cleanUser.toLowerCase() });
    } else {
      orConditions.push({ patron_id: cleanUser });
      orConditions.push({ patron_id: cleanUser.toUpperCase() });
    }
  }

  if (phone && /^\d{10}$/.test(String(phone).trim())) {
    orConditions.push({ phone: String(phone).trim() });
  }

  return orConditions;
};

/**
 * Build MongoDB $or conditions for finding an assignment in 'hrmsuserroles' collection
 */
const buildHrmsRoleQuery = ({ userId, email, empNo, username } = {}) => {
  const orConditions = [];

  if (userId) {
    if (/^[0-9a-fA-F]{24}$/.test(String(userId))) {
      try {
        orConditions.push({ _id: new ObjectId(String(userId)) });
      } catch (_) {}
    } else {
      orConditions.push({ emp_no: String(userId).trim() });
    }
  }

  if (email) {
    const cleanEmail = String(email).trim();
    orConditions.push({ email: cleanEmail.toLowerCase() });
    orConditions.push({ email: cleanEmail });
  }

  if (empNo) {
    const cleanEmp = String(empNo).trim();
    orConditions.push({ emp_no: cleanEmp });
    orConditions.push({ emp_no: cleanEmp.toUpperCase() });
    orConditions.push({ emp_no: cleanEmp.toLowerCase() });
  }

  if (username) {
    const cleanUser = String(username).trim();
    if (cleanUser.includes('@')) {
      orConditions.push({ email: cleanUser.toLowerCase() });
      orConditions.push({ email: cleanUser });
    } else {
      orConditions.push({ emp_no: cleanUser });
      orConditions.push({ emp_no: cleanUser.toUpperCase() });
      orConditions.push({ emp_no: cleanUser.toLowerCase() });
    }
  }

  return orConditions;
};

/**
 * Validate Library credentials (for login when portalId is library-management).
 * Checks 'users' collection (local bcrypt password with HRMS fallback) and 'hrmsuserroles' (HRMS auth).
 *
 * @param {string} username - Username / emp_no / patron_id / email / phone
 * @param {string} password - Plain password
 * @returns {Promise<Object|null>} Normalized user or null
 */
export const validateLibraryCredentials = async (username, password) => {
  if (!username || !password) return null;

  const db = await getLibraryDb();
  if (!db) {
    console.log('[Auth-Library] Library login requested but LIBRARY_MONGO_URI not configured');
    return null;
  }

  const identifier = username.trim();
  const userConds = buildLibraryUserQuery({
    username: identifier,
    email: identifier.includes('@') ? identifier : null,
    empNo: !identifier.includes('@') ? identifier : null,
    phone: /^\d{10}$/.test(identifier) ? identifier : null
  });

  const roleConds = buildHrmsRoleQuery({
    username: identifier,
    email: identifier.includes('@') ? identifier : null,
    empNo: !identifier.includes('@') ? identifier : null
  });

  try {
    const dbUser = userConds.length > 0
      ? await db.collection('users').findOne({
          $or: userConds,
          status: { $nin: ['Inactive', 'Frozen', 'inactive'] }
        })
      : null;

    const hrmsAssignment = roleConds.length > 0
      ? await db.collection('hrmsuserroles').findOne({ $or: roleConds })
      : null;

    if (!dbUser && !hrmsAssignment) {
      console.log(`[Auth-Library] No active Library user found with identifier: ${identifier}`);
      return null;
    }

    if (dbUser && dbUser.password) {
      const isMatch = await bcrypt.compare(password, dbUser.password);
      if (isMatch) {
        console.log(`[Auth-Library] Library user validated via local password: ${dbUser._id}`);
        return normalizeLibraryUser(dbUser);
      }
    }

    // HRMS fallback for assigned HRMS users or HRMS-backed accounts
    const empNoToCheck = hrmsAssignment?.emp_no || dbUser?.patron_id || dbUser?.username || identifier;
    try {
      const { validateCredentialsForHRMS } = await import('./auth.service.js');
      const hrmsUser = await validateCredentialsForHRMS(empNoToCheck, password);
      if (hrmsUser) {
        console.log(`[Auth-Library] HRMS authentication succeeded for Library user: ${empNoToCheck}`);
        if (hrmsAssignment) {
          return normalizeHrmsRoleUser(hrmsAssignment);
        }
        return normalizeLibraryUser(dbUser);
      }
    } catch (hrmsErr) {
      console.warn('[Auth-Library] HRMS check error:', hrmsErr.message);
    }

    return null;
  } catch (error) {
    console.error('[Library] validateLibraryCredentials error:', error.message);
    return null;
  }
};

/**
 * Find Library User by _id or emp_no (for verify-token lookup).
 * @param {string} userId - User _id or emp_no as string
 * @returns {Promise<Object|null>} Normalized Library user or null
 */
export const getLibraryUserById = async (userId) => {
  if (!userId) return null;
  const db = await getLibraryDb();
  if (!db) return null;

  try {
    if (/^[0-9a-fA-F]{24}$/.test(String(userId))) {
      const user = await db.collection('users').findOne({
        _id: new ObjectId(String(userId)),
        status: { $nin: ['Inactive', 'Frozen', 'inactive'] }
      });
      if (user) return normalizeLibraryUser(user);

      const roleById = await db.collection('hrmsuserroles').findOne({
        _id: new ObjectId(String(userId))
      });
      if (roleById) return normalizeHrmsRoleUser(roleById);
    }

    const roleByEmp = await db.collection('hrmsuserroles').findOne({
      emp_no: String(userId).trim()
    });
    return roleByEmp ? normalizeHrmsRoleUser(roleByEmp) : null;
  } catch (error) {
    console.error('[Library] getLibraryUserById error:', error.message);
    return null;
  }
};

/**
 * Find Library User by identity fields across 'users' and 'hrmsuserroles'.
 * @param {Object} identity - { userId, email, empNo, username, phone }
 * @returns {Promise<Object|null>} Normalized Library user or null
 */
export const findLibraryUser = async (identity) => {
  const db = await getLibraryDb();
  if (!db) return null;

  try {
    const userConds = buildLibraryUserQuery(identity);
    if (userConds.length > 0) {
      const user = await db.collection('users').findOne({
        $or: userConds,
        status: { $nin: ['Inactive', 'Frozen', 'inactive'] }
      });
      if (user) return normalizeLibraryUser(user);
    }

    const roleConds = buildHrmsRoleQuery(identity);
    if (roleConds.length > 0) {
      const assignment = await db.collection('hrmsuserroles').findOne({ $or: roleConds });
      if (assignment) return normalizeHrmsRoleUser(assignment);
    }

    return null;
  } catch (error) {
    console.error('[Library] findLibraryUser error:', error.message);
    return null;
  }
};

export default {
  validateLibraryCredentials,
  getLibraryUserById,
  findLibraryUser,
  buildLibraryUserQuery
};
