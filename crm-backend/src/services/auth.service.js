import bcrypt from 'bcryptjs';
import { findRBACUserByIdentifier, findRBACUserById, findRBACUserByHrmsId, findRBACUserByEmail, findRBACUserByUsername } from '../models/rbac.model.js';
import { findAdmissionsUserByEmail, findAdmissionsUserById, findAdmissionsUserByIdentifier } from '../models/admissions.model.js';
import { findStudentByUsername, findStudentById } from '../models/student.model.js';
import { findAcademicUser, findAcademicUserById } from '../models/academic.model.js';
import { findExaminationUser, findExaminationUserById } from '../models/examination.model.js';
import { validateHRMSCredentials, validateHRMSSuperAdmin, checkIsHRMSSuperAdmin, getHRMSUserById, findHRMSUserByEmail, getEmployeeProfilePhoto } from './hrms.service.js';
import { validateHostelCredentials, getHostelUserById, findHostelUserForVerify } from './hostel.service.js';
import { validateTransportCredentials, getTransportUserById, findTransportUserRole } from './transport.service.js';
import { validateFeeCredentials, getFeeUserById } from './fee.service.js';
import { validateStationaryCredentials, getStationarySubAdminById, findStationarySubAdmin } from './stationary.service.js';
import { validateSRSCredentials, getSRSUserById, findSRSUser } from './srs.service.js';
import { validateSAMSCredentials, getSAMSUserById, findSAMSUser } from './sams.service.js';
import { validateCRTCredentials, getCRTUserById, findCRTUser } from './crt.service.js';
import { validateLibraryCredentials, getLibraryUserById, findLibraryUser } from './library.service.js';
import { validateMaintenanceCredentials, getMaintenanceUserById, findMaintenanceUser } from './maintenance.service.js';
import { getFeeDb, getStationaryDb, getSRSDb, getSAMSDb, getCRTDb, getLibraryDb, getTransportDb, getHRMSDb, getAcademicPool, getStudentPool, getAdmissionsPool } from '../config/database.js';
import { generateSSOToken } from './token.service.js';
import { encryptToken } from './encryption.service.js';
import { ERROR_MESSAGES, PORTAL_IDS } from '../config/constants.js';

/**
 * Authentication Service
 * Handles authentication business logic
 * Supports both student_database and admissions_db
 */

/**
 * Discover user portals across all available database systems in parallel
 * Checks HRMS, Fee, Transport, Hostel, Admissions, and Student portals dynamically.
 * @param {Object} user - Authenticated user details
 * @param {string} databaseSource - Source database where user authenticated
 * @returns {Promise<Array<string>>} List of portal IDs the user is authorized for
 */
export const discoverUserPortals = async (user, databaseSource = null) => {
  try {
    const rawRole = (user.role || user.role_name || '').toLowerCase().trim();
    const dbSource = databaseSource || user.databaseSource;
    // Strict HRMS Superadmin check: MUST come directly from HRMS as super_admin, OR verified in HRMS MongoDB users collection
    const isDirectHRMSSuper = (dbSource === 'hrms') && (rawRole === 'super_admin' || rawRole === 'superadmin' || user.isSuperAdmin === true);
    const isHRMSSuper = isDirectHRMSSuper ||
      (user.email && await checkIsHRMSSuperAdmin(user.email)) ||
      (user.username && await checkIsHRMSSuperAdmin(user.username)) ||
      (user.id && /^[0-9a-fA-F]{24}$/.test(String(user.id)) && await checkIsHRMSSuperAdmin(String(user.id)));

    if (isHRMSSuper) {
      console.log(`[discoverUserPortals] User ${user.email || user.username || user.id} is HRMS Superadmin -> granting access to ALL portals.`);
      user.role = 'super_admin';
      user.isSuperAdmin = true;
      return Object.values(PORTAL_IDS);
    }

    const portals = new Set();

    // 1. Grant the portal of the primary authentication source
    if (databaseSource === 'hrms') portals.add('hrms');
    if (databaseSource === 'hostel' || databaseSource === 'hostel-automation') portals.add('hostel-automation');
    if (databaseSource === 'transport' || databaseSource === 'transport-management') portals.add('transport-management');
    if (databaseSource === 'fee' || databaseSource === 'fee-management') portals.add('fee-management');
    if (databaseSource === 'stationary' || databaseSource === 'stationary-management') portals.add('stationary-management');
    if (databaseSource === 'admissions_db' || databaseSource === 'admissions-crm') portals.add('admissions-crm');
    if (databaseSource === 'student_credentials' || databaseSource === 'student-portal') portals.add('student-portal');
    // rbac_users table in student_database is strictly for the Student Portal only
    if (databaseSource === 'rbac_users') portals.add('student-portal');
    if (databaseSource === 'academic_portal' || databaseSource === 'academic-portal') portals.add('academic-portal');
    if (databaseSource === 'examination_portal' || databaseSource === 'examination-portal') portals.add('examination-portal');
    if (databaseSource === 'srs' || databaseSource === 'staff-recruitment') portals.add('staff-recruitment');
    if (databaseSource === 'sams' || databaseSource === 'labour-management') portals.add('sams');
    if (databaseSource === 'crt' || databaseSource === 'crt-portal') portals.add('crt-portal');
    if (databaseSource === 'student_credentials' || (databaseSource === 'student-portal' && rawRole === 'student')) portals.add('crt-portal');
    if (databaseSource === 'library' || databaseSource === 'library-management') portals.add('library-management');
    if (databaseSource === 'maintenance' || databaseSource === 'maintenance-portal') portals.add('maintenance-portal');

    const username = (user.username || '').trim();
    let email = (user.email || (username.includes('@') ? username : '')).trim().toLowerCase();
    let rollOrEmp = (user.admission_number || user.employeeId || user.emp_no || user.rollNumber || user.admissionNumber || user.employee_id || '').trim();
    if (!user.hrms_id && user.employeeId && /^[0-9a-fA-F]{24}$/.test(user.employeeId)) {
      user.hrms_id = user.employeeId;
    }
    let phone = user.phone || user.mobile || null;
    if (!phone && /^\d{10}$/.test(username)) {
      phone = username;
    }
    if (/^[0-9a-fA-F]{24}$/.test(rollOrEmp)) {
      rollOrEmp = (/^\d+$/.test(username) && !/^\d{10}$/.test(username)) ? username : '';
    } else if (/^\d{10}$/.test(rollOrEmp)) {
      if (!phone) phone = rollOrEmp;
      rollOrEmp = '';
    } else if (!rollOrEmp && /^\d+$/.test(username) && !/^\d{10}$/.test(username)) {
      rollOrEmp = username;
    }
    const name = (user.name || '').trim();

    // 1.4 If coming from Academic Portal, resolve user from ap_users to extract hrms_employee_id, email, phone
    if (databaseSource === 'academic_portal' || databaseSource === 'academic-portal') {
      try {
        const pool = getAcademicPool();
        if (pool && (user.id || user._id || username || email)) {
          const conds = [];
          const params = [];
          if (user.id || user._id) {
            conds.push('id = ?');
            params.push(user.id || user._id);
          }
          if (username) {
            conds.push('username = ?');
            params.push(username);
          }
          if (email) {
            conds.push('email = ?');
            params.push(email);
          }
          if (conds.length > 0) {
            const [rows] = await pool.query(`SELECT * FROM ap_users WHERE (${conds.join(' OR ')}) AND is_active = 1 LIMIT 1`, params);
            if (rows && rows.length > 0) {
              const ap = rows[0];
              if (ap.hrms_employee_id && !rollOrEmp) rollOrEmp = String(ap.hrms_employee_id).trim();
              if (ap.email && !email) email = ap.email.trim().toLowerCase();
              if (ap.phone && !phone) phone = ap.phone;
            }
          }
        }
      } catch (e) {
        console.error('[discoverUserPortals] ap_users lookup error:', e.message);
      }
    }

    // 1.5 If coming from Student Portal (rbac_users), resolve from rbac_users to extract username/hrms_id, email, phone
    if (databaseSource === 'rbac_users' || databaseSource === 'student-portal') {
      try {
        const pool = getStudentPool();
        if (pool && (user.id || user._id || username || email)) {
          const conds = [];
          const params = [];
          if (user.id || user._id) {
            conds.push('id = ?');
            params.push(user.id || user._id);
          }
          if (username) {
            conds.push('username = ?');
            params.push(username);
          }
          if (email) {
            conds.push('email = ?');
            params.push(email);
          }
          if (conds.length > 0) {
            const [rows] = await pool.query(`SELECT * FROM rbac_users WHERE (${conds.join(' OR ')}) AND is_active = 1 LIMIT 1`, params);
            if (rows && rows.length > 0) {
              const rbac = rows[0];
              if (rbac.hrms_id && !user.hrms_id) user.hrms_id = rbac.hrms_id;
              if (!rollOrEmp) {
                if (rbac.username && /^\d+$/.test(rbac.username)) {
                  rollOrEmp = rbac.username.trim();
                } else if (rbac.email && /^(\d+)@/.test(rbac.email)) {
                  rollOrEmp = rbac.email.match(/^(\d+)@/)[1];
                }
              }
              if (rbac.email && !email) email = rbac.email.trim().toLowerCase();
              if (rbac.phone && !phone) phone = rbac.phone;
              if (rbac.name && !name) user.name = rbac.name;
            }
          }
        }
      } catch (e) {
        console.error('[discoverUserPortals] rbac_users lookup error:', e.message);
      }
    }

    // 1.5.1 If coming from Admissions Portal (admissions_db), resolve from users to extract emp_no, hrms_id, email, phone
    if (databaseSource === 'admissions_db' || databaseSource === 'admissions-crm' || databaseSource === 'admissions') {
      try {
        const adm = await findAdmissionsUserByIdentifier(user.id || user._id || email || username, {
          email,
          phone,
          name
        });
        if (adm) {
          if (adm.emp_no && !rollOrEmp) rollOrEmp = String(adm.emp_no).trim();
          if (adm.hrms_id && !user.hrms_id) user.hrms_id = adm.hrms_id;
          if (adm.email && !email) email = adm.email.trim().toLowerCase();
          if ((adm.mobile_number || adm.mobile || adm.phone) && !phone) {
            phone = adm.mobile_number || adm.mobile || adm.phone;
          }
        }
      } catch (e) {
        console.error('[discoverUserPortals] admissions users lookup error:', e.message);
      }
    }

    // 1.6 Auto-enrich canonical email, emp_no, or phone from HRMS employees or Fee/Hostel/Transport DBs
    if (!rollOrEmp || !user.hrms_id || !email || !phone) {
      try {
        const hrmsDb = await getHRMSDb();
        if (hrmsDb) {
          const empQuery = [];
          if (rollOrEmp && !/^\d{10}$/.test(rollOrEmp)) {
            empQuery.push({ emp_no: rollOrEmp });
            empQuery.push({ emp_no: rollOrEmp.toUpperCase() });
          }
          if (user.hrms_id) {
            try {
              const { ObjectId } = await import('mongodb');
              empQuery.push({ _id: new ObjectId(user.hrms_id) });
            } catch (_) {}
          }
          if (email) empQuery.push({ email: email });
          const targetPhone = phone || (/^\d{10}$/.test(username) ? username : null);
          if (targetPhone) {
            empQuery.push({ phone: targetPhone });
            empQuery.push({ phone_number: targetPhone });
            empQuery.push({ mobile: targetPhone });
          }
          if (name && name.length > 3) empQuery.push({ employee_name: name });
          if (empQuery.length > 0) {
            const emp = await hrmsDb.collection('employees').findOne({
              $or: empQuery,
              $and: [{ $or: [{ is_active: true }, { is_active: { $exists: false } }] }]
            });
            if (emp) {
              if (emp._id && !user.hrms_id) user.hrms_id = emp._id.toString();
              if (emp.email && (!email || email.includes('@pydahsoft.in'))) email = emp.email.trim().toLowerCase();
              if (emp.emp_no) rollOrEmp = String(emp.emp_no).trim();
              if ((emp.phone || emp.phone_number) && (!phone || phone.length !== 10)) phone = emp.phone || emp.phone_number;
              if (emp.employee_name && !user.name) user.name = emp.employee_name;
            }
          }
        }
      } catch (_) {}
    }

    // Fallback check against Transport database if identity came from transport management
    if ((!rollOrEmp || !email) && (databaseSource === 'transport' || databaseSource === 'transport-management')) {
      try {
        const transportDb = await getTransportDb();
        if (transportDb && (username || user.id || user._id || phone || email)) {
          const transportConditions = [];
          if (user.id || user._id) {
            try {
              const { ObjectId } = await import('mongodb');
              transportConditions.push({ _id: new ObjectId(user.id || user._id) });
            } catch (_) {}
          }
          const targetPhone = phone || (/^\d{10}$/.test(username) ? username : null);
          if (targetPhone) {
            transportConditions.push({ phone: targetPhone });
          }
          if (email) {
            transportConditions.push({ email: email.toLowerCase() });
            transportConditions.push({ email: email });
          }
          if (transportConditions.length > 0) {
            const roleDoc = await transportDb.collection('userroles').findOne({ $or: transportConditions });
            if (roleDoc) {
              if (roleDoc.phone && !phone) phone = roleDoc.phone;
              if (roleDoc.email && !email) email = roleDoc.email.trim().toLowerCase();
              if (roleDoc.employeeId) {
                const empIdStr = roleDoc.employeeId.toString();
                if (!user.hrms_id) user.hrms_id = empIdStr;
                try {
                  const hrmsDb = await getHRMSDb();
                  if (hrmsDb) {
                    const { ObjectId } = await import('mongodb');
                    const hrmsEmp = await hrmsDb.collection('employees').findOne({ _id: new ObjectId(empIdStr) });
                    if (hrmsEmp) {
                      if (hrmsEmp.emp_no) rollOrEmp = String(hrmsEmp.emp_no).trim();
                      if (hrmsEmp.email && !email) email = hrmsEmp.email.trim().toLowerCase();
                      if ((hrmsEmp.phone || hrmsEmp.phone_number) && !phone) phone = hrmsEmp.phone || hrmsEmp.phone_number;
                      if (hrmsEmp.employee_name && !user.name) user.name = hrmsEmp.employee_name;
                    }
                  }
                } catch (_) {}
              }
            } else {
              const adminConditions = [];
              if (user.id || user._id) {
                try {
                  const { ObjectId } = await import('mongodb');
                  adminConditions.push({ _id: new ObjectId(user.id || user._id) });
                } catch (_) {}
              }
              if (username) adminConditions.push({ username: username });
              if (email) adminConditions.push({ email: email });
              if (targetPhone) adminConditions.push({ phone: targetPhone });
              if (adminConditions.length > 0) {
                const adminDoc = await transportDb.collection('admins').findOne({ $or: adminConditions });
                if (adminDoc) {
                  if (adminDoc.email && !email) email = adminDoc.email.trim().toLowerCase();
                  if (adminDoc.phone && !phone) phone = adminDoc.phone;
                  if (adminDoc.name && !user.name) user.name = adminDoc.name;
                }
              }
            }
          }
        }
      } catch (_) {}
    }

      // Fallback check against Fee database if identity came from fee management
      if ((!email || !rollOrEmp) && (databaseSource === 'fee' || databaseSource === 'fee-management')) {
        try {
          const feeDb = await getFeeDb();
          if (feeDb && (username || user.id || user._id)) {
            const feeConditions = [];
            if (username) feeConditions.push({ username });
            if (user.id || user._id) {
              try {
                const { ObjectId } = await import('mongodb');
                feeConditions.push({ _id: new ObjectId(user.id || user._id) });
              } catch (_) {}
            }
            if (feeConditions.length > 0) {
              const feeDoc = await feeDb.collection('users').findOne({ $or: feeConditions });
              if (feeDoc) {
                if (feeDoc.email && !email) email = feeDoc.email.trim().toLowerCase();
                if (feeDoc.mobile && !phone) phone = feeDoc.mobile;
                if (feeDoc.username && !rollOrEmp && /^\d+$/.test(feeDoc.username)) rollOrEmp = feeDoc.username;
                if (feeDoc.employeeId) {
                  const empStr = String(feeDoc.employeeId).trim();
                  if (/^\d+$/.test(empStr) && !rollOrEmp) rollOrEmp = empStr;
                  if (!user.employeeId) user.employeeId = empStr;
                  if (/^[0-9a-fA-F]{24}$/.test(empStr)) {
                    if (!user.hrms_id) user.hrms_id = empStr;
                    try {
                      const hrmsDb = await getHRMSDb();
                      if (hrmsDb) {
                        const { ObjectId } = await import('mongodb');
                        const hrmsEmp = await hrmsDb.collection('employees').findOne({ _id: new ObjectId(empStr) });
                        if (hrmsEmp && hrmsEmp.emp_no && !rollOrEmp) {
                          rollOrEmp = String(hrmsEmp.emp_no).trim();
                        }
                      }
                    } catch (_) {}
                  }
                }
              }
            }
          }
        } catch (_) {}
      }

      // If user has email or hrms_id but no employee number, resolve emp_no from HRMS
      if (!rollOrEmp && (email || user.hrms_id)) {
        try {
          const hrmsDb = await getHRMSDb();
          if (hrmsDb) {
            const hrmsConds = [];
            if (email) hrmsConds.push({ email: email });
            if (user.hrms_id) {
              try {
                const { ObjectId } = await import('mongodb');
                hrmsConds.push({ _id: new ObjectId(user.hrms_id) });
              } catch (_) {}
            }
            const hrmsEmp = await hrmsDb.collection('employees').findOne({ $or: hrmsConds });
            if (hrmsEmp && hrmsEmp.emp_no) {
              rollOrEmp = String(hrmsEmp.emp_no).trim();
              if (!user.employeeId) user.employeeId = rollOrEmp;
            }
          }
        } catch (_) {}
      }

      // Fallback check against Stationary database if identity came from stationary management
      if ((!rollOrEmp || !email) && (databaseSource === 'stationary' || databaseSource === 'stationary-management')) {
        try {
          const stationaryDb = await getStationaryDb();
          if (stationaryDb && (username || user.id || user._id)) {
            const statConditions = [];
            if (username) statConditions.push({ name: username });
            if (user.id || user._id) {
              try {
                const { ObjectId } = await import('mongodb');
                statConditions.push({ _id: new ObjectId(user.id || user._id) });
              } catch (_) {}
            }
            if (statConditions.length > 0) {
              const statDoc = await stationaryDb.collection('subadmins').findOne({ $or: statConditions });
              if (statDoc) {
                if (statDoc.empNo && !rollOrEmp) rollOrEmp = statDoc.empNo;
              }
            }
          }
        } catch (_) {}
      }

      // Fallback check against Staff Recruitment System (SRS) database if identity came from SRS
      if ((!rollOrEmp || !email) && (databaseSource === 'srs' || databaseSource === 'staff-recruitment')) {
        try {
          const srsDb = await getSRSDb();
          if (srsDb && (username || user.id || user._id || email || phone)) {
            const srsConditions = [];
            if (user.id || user._id) {
              try {
                const { ObjectId } = await import('mongodb');
                srsConditions.push({ _id: new ObjectId(user.id || user._id) });
              } catch (_) {}
            }
            if (email) srsConditions.push({ email: email });
            if (username) {
              srsConditions.push({ email: username.toLowerCase() });
              srsConditions.push({ name: username });
            }
            if (phone) srsConditions.push({ 'profile.phone': phone });
            if (srsConditions.length > 0) {
              const srsDoc = await srsDb.collection('users').findOne({ $or: srsConditions });
              if (srsDoc) {
                if (srsDoc.employeeId && !rollOrEmp) rollOrEmp = srsDoc.employeeId;
                if (srsDoc.email && !email) email = srsDoc.email.trim().toLowerCase();
                if (srsDoc.name && !user.name) user.name = srsDoc.name;
                if (srsDoc.profile?.phone && !phone) phone = srsDoc.profile.phone;
              }
            }
          }
        } catch (_) {}
      }

      // Fallback check against SAMS (Labour Management) database if identity came from SAMS
      if ((!rollOrEmp || !email) && (databaseSource === 'sams' || databaseSource === 'labour-management')) {
        try {
          const samsDb = await getSAMSDb();
          if (samsDb && (username || user.id || user._id || email || user.employeeId || rollOrEmp)) {
            const samsConditions = [];
            const rawId = String(user.id || user._id || '').trim();
            if (rawId) {
              if (/^[0-9a-fA-F]{24}$/.test(rawId)) {
                try {
                  const { ObjectId } = await import('mongodb');
                  samsConditions.push({ _id: new ObjectId(rawId) });
                } catch (_) {}
              }
              samsConditions.push({ hrmsEmployeeId: rawId });
              samsConditions.push({ username: rawId.toLowerCase() });
            }
            const empVal = rollOrEmp || user.employeeId;
            if (empVal && String(empVal).trim() !== rawId) {
              samsConditions.push({ hrmsEmployeeId: String(empVal).trim() });
            }
            if (email) samsConditions.push({ email: email.toLowerCase() });
            if (username && username !== rawId) {
              samsConditions.push({ username: username.toLowerCase() });
              samsConditions.push({ displayName: username });
            }
            if (samsConditions.length > 0) {
              let samsDoc = null;
              try {
                samsDoc = await samsDb.collection('systemusers').findOne({ $or: samsConditions });
              } catch (_) {}
              if (!samsDoc) {
                try {
                  samsDoc = await samsDb.collection('systemUsers').findOne({ $or: samsConditions });
                } catch (_) {}
              }
              if (samsDoc) {
                if (samsDoc.hrmsEmployeeId && !rollOrEmp) rollOrEmp = String(samsDoc.hrmsEmployeeId).trim();
                if (samsDoc.email && !email) email = samsDoc.email.trim().toLowerCase();
                if (samsDoc.displayName && !user.name) user.name = samsDoc.displayName;
              }
            }
          }
        } catch (_) {}
      }

    const identifier = username || email;

    // Attach enriched fields back to user for downstream consumers
    if (email && !user.email) user.email = email;
    if (rollOrEmp && !user.employeeId) user.employeeId = rollOrEmp;
    if (phone && !user.phone) user.phone = phone;

    // 2. Concurrently check presence in all other portal databases
    const checks = [];

    // Check HRMS (Exclusively against employees collection)
    if (!portals.has('hrms')) {
      checks.push(
        (async () => {
          try {
            if (user.hrms_id) {
              const db = await getHRMSDb();
              if (db) {
                try {
                  const { ObjectId } = await import('mongodb');
                  const doc = await db.collection('employees').findOne({
                    _id: new ObjectId(user.hrms_id),
                    $or: [{ is_active: true }, { is_active: { $exists: false } }]
                  });
                  if (doc) {
                    portals.add('hrms');
                    return;
                  }
                } catch (_) {}
              }
            }

            const hrmsTarget = email || (identifier.includes('@') ? identifier : null);
            if (hrmsTarget || rollOrEmp) {
              const hUser = await findHRMSUserByEmail(hrmsTarget, rollOrEmp);
              if (hUser) portals.add('hrms');
            } else if (identifier) {
              const db = await getHRMSDb();
              if (db) {
                const doc = await db.collection('employees').findOne({
                  $and: [
                    { $or: [{ emp_no: identifier }, { emp_no: identifier.toUpperCase() }, { email: identifier }] },
                    { $or: [{ is_active: true }, { is_active: { $exists: false } }] }
                  ]
                });
                if (doc) portals.add('hrms');
              }
            }
          } catch (e) {
            console.error('[discoverUserPortals] HRMS check error:', e.message);
          }
        })()
      );
    }

    // Check Fee Management
    if (!portals.has('fee-management')) {
      checks.push(
        (async () => {
          try {
            const db = await getFeeDb();
            if (db && (identifier || email || rollOrEmp || user.hrms_id)) {
              const orConditions = [];
              if (identifier) orConditions.push({ username: identifier });
              if (rollOrEmp) {
                orConditions.push({ username: rollOrEmp });
                orConditions.push({ employeeId: rollOrEmp });
              }
              if (user.hrms_id) {
                orConditions.push({ employeeId: user.hrms_id });
                try {
                  const { ObjectId } = await import('mongodb');
                  orConditions.push({ employeeId: new ObjectId(user.hrms_id) });
                } catch (_) {}
              }
              if (email) {
                orConditions.push({ email: email });
                orConditions.push({ username: email });
              }
              const feeUser = await db.collection('users').findOne({ $or: orConditions });
              if (feeUser) portals.add('fee-management');
            }
          } catch (e) {
            console.error('[discoverUserPortals] Fee check error:', e.message);
          }
        })()
      );
    }

    // Check Stationary Management (checks 'subadmins' and 'users' collections by name, empNo, email, or _id)
    if (!portals.has('stationary-management')) {
      checks.push(
        (async () => {
          try {
            const db = await getStationaryDb();
            if (db && (identifier || email || rollOrEmp || user.hrms_id || user.employeeId || user.id || user._id)) {
              const orConditions = [];
              if (identifier) {
                orConditions.push({ name: identifier });
                orConditions.push({ empNo: identifier });
                if (/^\d+$/.test(String(identifier).trim())) {
                  orConditions.push({ empNo: Number(identifier) });
                }
              }
              if (rollOrEmp) {
                const sEmp = String(rollOrEmp).trim();
                orConditions.push({ empNo: sEmp });
                orConditions.push({ name: sEmp });
                if (/^\d+$/.test(sEmp)) {
                  orConditions.push({ empNo: Number(sEmp) });
                }
              }
              if (email) {
                orConditions.push({ email: email.toLowerCase() });
                orConditions.push({ email: email });
              }
              if (user.hrms_id) {
                orConditions.push({ empNo: String(user.hrms_id).trim() });
                if (/^\d+$/.test(String(user.hrms_id).trim())) {
                  orConditions.push({ empNo: Number(user.hrms_id) });
                }
              }
              if (user.employeeId && user.employeeId !== rollOrEmp) {
                const eId = String(user.employeeId).trim();
                orConditions.push({ empNo: eId });
                if (/^\d+$/.test(eId)) {
                  orConditions.push({ empNo: Number(eId) });
                }
              }
              if (user.name) {
                orConditions.push({ name: user.name });
              }
              const rawUid = String(user.id || user._id || '').trim();
              if (rawUid && /^[0-9a-fA-F]{24}$/.test(rawUid)) {
                try {
                  const { ObjectId } = await import('mongodb');
                  orConditions.push({ _id: new ObjectId(rawUid) });
                } catch (_) {}
              }

              let subAdmin = await db.collection('subadmins').findOne({ $or: orConditions });
              if (!subAdmin) {
                try {
                  subAdmin = await db.collection('users').findOne({ $or: orConditions });
                } catch (_) {}
              }
              if (subAdmin) portals.add('stationary-management');
            }
          } catch (e) {
            console.error('[discoverUserPortals] Stationary check error:', e.message);
          }
        })()
      );
    }

    // Check Staff Recruitment System (checks 'users' collection in SRS MongoDB)
    if (!portals.has('staff-recruitment')) {
      checks.push(
        (async () => {
          try {
            const db = await getSRSDb();
            if (db && (identifier || email || rollOrEmp || user.hrms_id || user.employeeId || phone || user.id || user._id)) {
              const orConditions = [];
              if (email) {
                orConditions.push({ email: email.toLowerCase() });
                orConditions.push({ email: email });
              }
              if (identifier && identifier.includes('@')) {
                orConditions.push({ email: identifier.toLowerCase() });
                orConditions.push({ email: identifier });
              }
              if (rollOrEmp) {
                const sEmp = String(rollOrEmp).trim();
                orConditions.push({ employeeId: sEmp });
                if (/^\d+$/.test(sEmp)) {
                  orConditions.push({ employeeId: Number(sEmp) });
                }
              }
              if (user.employeeId && user.employeeId !== rollOrEmp) {
                const sEmp = String(user.employeeId).trim();
                orConditions.push({ employeeId: sEmp });
                if (/^\d+$/.test(sEmp)) {
                  orConditions.push({ employeeId: Number(sEmp) });
                }
              }
              const GENERIC_NAMES = ['admin', 'superadmin', 'super_admin', 'sub_super_admin', 'subadmin', 'user', 'manager', 'counsellor', 'staff', 'faculty', 'editor'];
              if (identifier && !identifier.includes('@') && !GENERIC_NAMES.includes(identifier.toLowerCase()) && !/^[0-9a-f-]{36}$/i.test(identifier)) {
                orConditions.push({ employeeId: identifier });
              }
              if (phone && /^\d{10}$/.test(String(phone).trim())) {
                orConditions.push({ 'profile.phone': String(phone).trim() });
              }
              const rawUid = String(user.id || user._id || '').trim();
              if (rawUid && /^[0-9a-fA-F]{24}$/.test(rawUid)) {
                try {
                  const { ObjectId } = await import('mongodb');
                  orConditions.push({ _id: new ObjectId(rawUid) });
                } catch (_) {}
              }

              if (orConditions.length > 0) {
                const srsUser = await db.collection('users').findOne({
                  $or: orConditions,
                  $and: [{ $or: [{ isActive: true }, { isActive: { $exists: false } }] }]
                });
                if (srsUser) portals.add('staff-recruitment');
              }
            }
          } catch (e) {
            console.error('[discoverUserPortals] SRS check error:', e.message);
          }
        })()
      );
    }

    // Check Transport Management (checks 'userroles' collection by employeeId/phone/email and 'admins' collection)
    if (!portals.has('transport-management')) {
      checks.push(
        (async () => {
          try {
            const transportRole = await findTransportUserRole({
              id: user.id || user._id,
              employeeId: rollOrEmp || user.employeeId || user.emp_no,
              email: email,
              phone: user.phone || user.mobile,
              username: identifier,
              databaseSource: databaseSource
            });
            if (transportRole) {
              portals.add('transport-management');
            }
          } catch (e) {
            console.error('[discoverUserPortals] Transport check error:', e.message);
          }
        })()
      );
    }

    // Check Hostel Automation
    if (!portals.has('hostel-automation')) {
      checks.push(
        (async () => {
          try {
            const hostelUser = await findHostelUserForVerify(email, identifier, rollOrEmp);
            if (hostelUser) portals.add('hostel-automation');
          } catch (e) {
            console.error('[discoverUserPortals] Hostel check error:', e.message);
          }
        })()
      );
    }

    // Check Admissions CRM
    if (!portals.has('admissions-crm')) {
      checks.push(
        (async () => {
          try {
            const targets = [
              email, 
              user.name, 
              username, 
              identifier, 
              rollOrEmp,
              user.phone,
              user.mobile
            ].filter(Boolean);

            for (const t of targets) {
              const admUser = await findAdmissionsUserByIdentifier(t, {
                email,
                name: user.name,
                phone: user.phone || user.mobile
              });
              if (admUser) {
                console.log(`[discoverUserPortals] Admissions match found: userId=${admUser.id}, roleName=${admUser.role_name}`);
                portals.add('admissions-crm');
                break;
              }
            }
          } catch (e) {
            console.error('[discoverUserPortals] Admissions check error:', e.message);
          }
        })()
      );
    }

    // Check Student Portal (checks student_credentials or rbac_users in student_database)
    if (!portals.has('student-portal')) {
      checks.push(
        (async () => {
          try {
            // A. Check student credentials (PIN, roll number, admission number)
            const stuTarget = rollOrEmp || (username && /^\d+$/.test(username) ? username : null);
            if (stuTarget) {
              const stuUser = await findStudentByUsername(stuTarget);
              if (stuUser) {
                portals.add('student-portal');
                return;
              }
            }

            // B. Check RBAC staff/faculty/admin in student_database
            let rbacUser = null;
            // Only check by hrms_id if coming from HRMS DB or explicit hrms_id exists (never raw user.id from other DBs)
            if (user.hrms_id) {
              rbacUser = await findRBACUserByHrmsId(user.hrms_id);
            } else if (databaseSource === 'hrms' && (user.id || user._id)) {
              rbacUser = await findRBACUserByHrmsId(user.id || user._id);
            }

            // Check by verified email
            if (!rbacUser && email && email.includes('@')) {
              rbacUser = await findRBACUserByEmail(email);
            }

            // Check by verified employee number (avoid generic role names like 'admin', 'user', etc.)
            const GENERIC_NAMES = ['admin', 'superadmin', 'super_admin', 'sub_super_admin', 'subadmin', 'user', 'manager', 'counsellor', 'staff'];
            if (!rbacUser && rollOrEmp && !GENERIC_NAMES.includes(rollOrEmp.toLowerCase())) {
              rbacUser = await findRBACUserByIdentifier(rollOrEmp, { email, hrmsId: user.hrms_id });
            }
            if (!rbacUser && username && !GENERIC_NAMES.includes(username.toLowerCase()) && !/^[0-9a-f-]{36}$/i.test(username)) {
              rbacUser = await findRBACUserByIdentifier(username, { email, hrmsId: user.hrms_id });
            }

            if (rbacUser) {
              portals.add('student-portal');
            }
          } catch (e) {
            console.error('[discoverUserPortals] Student portal check error:', e.message);
          }
        })()
      );
    }

    // Check Academic Portal (checks academic_portal database)
    if (!portals.has('academic-portal')) {
      checks.push(
        (async () => {
          try {
            const academicUser = await findAcademicUser({
              email,
              employeeId: rollOrEmp || user.employeeId || user.emp_no,
              username: identifier,
              phone: user.phone || user.mobile
            });
            if (academicUser) {
              portals.add('academic-portal');
            }
          } catch (e) {
            console.warn('[discoverUserPortals] Academic check error:', e.message);
          }
        })()
      );
    }

    // Check Examination Portal (EMS)
    if (!portals.has('examination-portal')) {
      checks.push(
        (async () => {
          try {
            // 1. Students can access EMS portal
            if (databaseSource === 'student_credentials' || user.role === 'student' || user.admission_number || user.rollNumber) {
              portals.add('examination-portal');
              return;
            }

            // 2. Staff & Faculty: Must exist in examination_portal database with an assigned role
            const examUser = await findExaminationUser({
              email,
              employeeId: rollOrEmp || user.employeeId || user.emp_no,
              username: identifier,
              phone: user.phone || user.mobile
            });

            if (examUser && examUser.role && examUser.role !== 'none' && examUser.role !== 'null') {
              portals.add('examination-portal');
              return;
            }
          } catch (e) {
            console.warn('[discoverUserPortals] Examination check error:', e.message);
          }
        })()
      );
    }

    // Check SAMS (Labour Management)
    if (!portals.has('sams')) {
      checks.push(
        (async () => {
          try {
            const orConditions = [];
            if (email) {
              orConditions.push({ email: email.toLowerCase() });
              orConditions.push({ email: email });
            }
            if (rollOrEmp) {
              orConditions.push({ hrmsEmployeeId: String(rollOrEmp).trim() });
              orConditions.push({ username: String(rollOrEmp).trim().toLowerCase() });
            }
            const GENERIC_NAMES = ['admin', 'superadmin', 'super_admin', 'sub_super_admin', 'subadmin', 'user', 'manager', 'counsellor', 'staff', 'faculty', 'editor'];
            if (identifier && !identifier.includes('@') && !GENERIC_NAMES.includes(identifier.toLowerCase()) && !/^[0-9a-f-]{36}$/i.test(identifier)) {
              orConditions.push({ username: identifier.toLowerCase() });
              orConditions.push({ hrmsEmployeeId: identifier });
            }
            const rawUid = String(user.id || user._id || '').trim();
            if (rawUid && /^[0-9a-fA-F]{24}$/.test(rawUid)) {
              try {
                const { ObjectId } = await import('mongodb');
                orConditions.push({ _id: new ObjectId(rawUid) });
              } catch (_) {}
            }
            if (phone && /^\d{10}$/.test(String(phone).trim())) {
              orConditions.push({ phone: String(phone).trim() });
              orConditions.push({ mobile: String(phone).trim() });
            }

            if (orConditions.length > 0) {
              const samsUser = await findSAMSUser({ $or: orConditions });
              if (samsUser) {
                portals.add('sams');
              }
            }
          } catch (e) {
            console.warn('[discoverUserPortals] SAMS check error:', e.message);
          }
        })()
      );
    }

    // Check CRT Portal (checks 'users' collection in CRT MongoDB)
    if (!portals.has('crt-portal')) {
      checks.push(
        (async () => {
          try {
            const crtUser = await findCRTUser({
              userId: user.id || user._id,
              email: email || (identifier && identifier.includes('@') ? identifier : null),
              empNo: rollOrEmp || user.employeeId,
              username: identifier || username,
              phone
            });
            if (crtUser) portals.add('crt-portal');
          } catch (e) {
            console.warn('[discoverUserPortals] CRT check error:', e.message);
          }
        })()
      );
    }

    // Check Library Management (checks 'users' and 'hrmsuserroles' collections in Library MongoDB)
    if (!portals.has('library-management')) {
      checks.push(
        (async () => {
          try {
            const libraryUser = await findLibraryUser({
              userId: user.id || user._id,
              email: email || (identifier && identifier.includes('@') ? identifier : null),
              empNo: rollOrEmp || user.employeeId,
              username: identifier || username,
              phone
            });
            if (libraryUser) portals.add('library-management');
          } catch (e) {
            console.warn('[discoverUserPortals] Library check error:', e.message);
          }
        })()
      );
    }

    // Check Maintenance & Support Portal (checks maintenance_db.users)
    if (!portals.has('maintenance-portal')) {
      checks.push(
        (async () => {
          try {
            const maintenanceUser = await findMaintenanceUser({
              userId: user.id || user._id,
              hrmsId: user.hrms_id,
              email: email || (identifier && identifier.includes('@') ? identifier : null),
              empNo: rollOrEmp || user.employeeId,
              username: identifier || username,
              phone
            });
            if (maintenanceUser) portals.add('maintenance-portal');
          } catch (e) {
            console.warn('[discoverUserPortals] Maintenance check error:', e.message);
          }
        })()
      );
    }

    await Promise.allSettled(checks);

    return Array.from(portals);
  } catch (error) {
    console.error('[discoverUserPortals] General error:', error);
    if (databaseSource === 'hrms') return ['hrms'];
    if (databaseSource === 'hostel') return ['hostel-automation'];
    if (databaseSource === 'transport') return ['transport-management'];
    if (databaseSource === 'fee') return ['fee-management'];
    if (databaseSource === 'stationary') return ['stationary-management'];
    if (databaseSource === 'srs' || databaseSource === 'staff-recruitment') return ['staff-recruitment'];
    if (databaseSource === 'sams' || databaseSource === 'labour-management') return ['sams'];
    if (databaseSource === 'crt' || databaseSource === 'crt-portal') return ['crt-portal'];
    if (databaseSource === 'library' || databaseSource === 'library-management') return ['library-management'];
    if (databaseSource === 'maintenance' || databaseSource === 'maintenance-portal') return ['maintenance-portal'];
    if (databaseSource === 'admissions_db') return ['admissions-crm'];
    if (databaseSource === 'student_credentials') return ['student-portal'];
    return ['admissions-crm'];
  }
};

/**
 * Safely compare plain password against hash, handling Buffer, null, objects, and plain-text fallback
 */
const safeBcryptCompare = async (plainPassword, hash) => {
  if (!plainPassword || hash === null || hash === undefined) return false;
  try {
    const cleanPlain = String(plainPassword);
    const cleanHash = Buffer.isBuffer(hash)
      ? hash.toString('utf8').trim()
      : (typeof hash === 'string' ? hash.trim() : String(hash).trim());
    if (!cleanHash) return false;

    // Check plain text equality fallback
    if (cleanPlain === cleanHash) return true;

    // Bcrypt comparison
    return await bcrypt.compare(cleanPlain, cleanHash);
  } catch (err) {
    console.error('[Auth] safeBcryptCompare error:', err.message);
    return false;
  }
};

/**
 * Validate user credentials
 * Checks student_credentials, rbac_users, and admissions_db
 * @param {string} username - Username, admission number, or email
 * @param {string} password - Plain text password
 * @param {string} role - Optional role hint ('student', 'staff', etc.)
 * @returns {Object} User object if valid, null otherwise
 */
export const validateCredentials = async (username, password, role = null) => {
  try {
    let user = null;
    let databaseSource = null;

    // 0. Primary check: HRMS Superadmin credentials (Sole Authority for Superadmin Access)
    console.log(`[Auth] Checking HRMS MongoDB for Superadmin credentials: ${username}`);
    const hrmsSuperAdmin = await validateHRMSSuperAdmin(username, password);
    if (hrmsSuperAdmin) {
      console.log(`[Auth] Authenticated as HRMS Superadmin: ${hrmsSuperAdmin.email || hrmsSuperAdmin.id}`);
      hrmsSuperAdmin.portals = Object.values(PORTAL_IDS);
      return hrmsSuperAdmin;
    }

    // Unified login: Check in order across all databases without early-aborting on password mismatch
    // 1. rbac_users table (for staff/admin/RBAC in student_database)
    console.log(`[Auth] Checking rbac_users table for: ${username}`);
    const rbacCandidate = await findRBACUserByIdentifier(username);
    if (rbacCandidate) {
      const isValid = await safeBcryptCompare(password, rbacCandidate.password);
      if (isValid) {
        user = rbacCandidate;
        databaseSource = 'rbac_users';
        console.log(`[Auth] Authenticated via rbac_users: ${user.id}, role: ${user.role}`);
      } else {
        console.log(`[Auth] Password mismatch in rbac_users for: ${username}, checking other databases...`);
      }
    }

    // 2. admissions_db users table (for Admissions CRM counsellors, managers, super admins)
    if (!user) {
      console.log(`[Auth] Checking admissions_db for: ${username}`);
      const admCandidate = await findAdmissionsUserByIdentifier(username);
      if (admCandidate) {
        const isValid = await safeBcryptCompare(password, admCandidate.password);
        if (isValid) {
          user = admCandidate;
          databaseSource = 'admissions_db';
          console.log(`[Auth] Authenticated via admissions_db: ${user.id}, role: ${user.role_name}`);
        } else {
          console.log(`[Auth] Password mismatch in admissions_db for: ${username}, checking other databases...`);
        }
      }
    }

    // 3. student_credentials table (for students)
    if (!user) {
      console.log(`[Auth] Checking student_credentials table for: ${username}`);
      const studentCandidate = await findStudentByUsername(username);
      if (studentCandidate) {
        const isValid = await safeBcryptCompare(password, studentCandidate.password);
        if (isValid) {
          user = studentCandidate;
          databaseSource = 'student_credentials';
          console.log(`[Auth] Authenticated via student_credentials: ${user.id}`);
        } else {
          console.log(`[Auth] Password mismatch in student_credentials for: ${username}`);
        }
      }
    }

    // If user matched and authenticated in MySQL
    if (user) {
      console.log(`[Auth] User authenticated in MySQL: ${user.username || user.email || user.name || user.admission_number}, database: ${databaseSource}, role: ${user.role_name || user.role}`);

      const { password: _, ...userWithoutPassword } = user;
      const empId = user.employee_id || user.employeeId || user.emp_no || user.emp_id || user.empid || (databaseSource === 'admissions_db' && /^\d+$/.test(username) ? username : null);
      const normalizedUser = {
        ...userWithoutPassword,
        role: user.role_name || user.role || 'user',
        username: user.username || user.email || user.name || user.admission_number || username,
        employeeId: empId,
        emp_no: empId,
        databaseSource: databaseSource
      };

      if (!normalizedUser.profilePhoto) {
        try {
          const photo = await getEmployeeProfilePhoto({
            email: normalizedUser.email,
            employeeId: normalizedUser.employeeId || normalizedUser.emp_no || normalizedUser.admission_number,
            username: normalizedUser.username,
            phone: normalizedUser.phone || normalizedUser.mobile
          });
          if (photo) normalizedUser.profilePhoto = photo;
        } catch (e) {
          // ignore error
        }
      }

      normalizedUser.portals = await discoverUserPortals(normalizedUser, databaseSource);
      return normalizedUser;
    }

    // User not found in MySQL - check MongoDB databases (HRMS, Hostel, Transport, Fee)
    console.log(`[Auth] Checking HRMS MongoDB for: ${username}`);
    const hrmsUser = await validateHRMSCredentials(username, password);
    if (hrmsUser) {
      console.log(`[Auth] User authenticated via HRMS MongoDB: ${hrmsUser.id}`);
      const normalizedUser = {
        ...hrmsUser,
        username: hrmsUser.email || hrmsUser.name,
        databaseSource: 'hrms'
      };
      normalizedUser.portals = await discoverUserPortals(normalizedUser, 'hrms');
      return normalizedUser;
    }

    console.log(`[Auth] Checking Hostel MongoDB for: ${username}`);
    const hostelUser = await validateHostelCredentials(username, password);
    if (hostelUser) {
      console.log(`[Auth] User authenticated via Hostel MongoDB: ${hostelUser.id}`);
      const normalizedUser = {
        ...hostelUser,
        databaseSource: 'hostel'
      };
      if (!normalizedUser.profilePhoto) {
        try {
          const photo = await getEmployeeProfilePhoto({
            email: normalizedUser.email,
            employeeId: normalizedUser.employeeId || normalizedUser.emp_no || normalizedUser.rollNumber,
            username: normalizedUser.username,
            phone: normalizedUser.phone
          });
          if (photo) normalizedUser.profilePhoto = photo;
        } catch (e) {}
      }
      normalizedUser.portals = await discoverUserPortals(normalizedUser, 'hostel');
      return normalizedUser;
    }

    console.log(`[Auth] Checking Transport MongoDB for: ${username}`);
    const transportUser = await validateTransportCredentials(username, password);
    if (transportUser) {
      console.log(`[Auth] User authenticated via Transport MongoDB: ${transportUser.id}`);
      const normalizedUser = {
        ...transportUser,
        databaseSource: transportUser.databaseSource || 'transport'
      };
      if (!normalizedUser.profilePhoto) {
        try {
          const photo = await getEmployeeProfilePhoto({
            email: normalizedUser.email,
            employeeId: normalizedUser.employeeId || normalizedUser.emp_no,
            username: normalizedUser.username,
            phone: normalizedUser.phone
          });
          if (photo) normalizedUser.profilePhoto = photo;
        } catch (e) {}
      }
      normalizedUser.portals = await discoverUserPortals(normalizedUser, 'transport');
      return normalizedUser;
    }

    console.log(`[Auth] Checking Fee MongoDB for: ${username}`);
    const feeUser = await validateFeeCredentials(username, password);
    if (feeUser) {
      console.log(`[Auth] User authenticated via Fee MongoDB: ${feeUser.id}`);
      const normalizedUser = {
        ...feeUser,
        databaseSource: feeUser.databaseSource || 'fee'
      };
      if (!normalizedUser.profilePhoto) {
        try {
          const photo = await getEmployeeProfilePhoto({
            email: normalizedUser.email,
            employeeId: normalizedUser.employeeId || normalizedUser.emp_no,
            username: normalizedUser.username,
            phone: normalizedUser.phone
          });
          if (photo) normalizedUser.profilePhoto = photo;
        } catch (e) {}
      }
      normalizedUser.portals = await discoverUserPortals(normalizedUser, 'fee');
      return normalizedUser;
    }

    console.log(`[Auth] Checking Stationary MongoDB for: ${username}`);
    const stationaryUser = await validateStationaryCredentials(username, password);
    if (stationaryUser) {
      console.log(`[Auth] User authenticated via Stationary MongoDB: ${stationaryUser.id}`);
      const normalizedUser = {
        ...stationaryUser,
        databaseSource: stationaryUser.databaseSource || 'stationary'
      };
      if (!normalizedUser.profilePhoto) {
        try {
          const photo = await getEmployeeProfilePhoto({
            email: normalizedUser.email,
            employeeId: normalizedUser.employeeId || normalizedUser.empNo,
            username: normalizedUser.username,
            phone: normalizedUser.phone
          });
          if (photo) normalizedUser.profilePhoto = photo;
        } catch (e) {}
      }
      normalizedUser.portals = await discoverUserPortals(normalizedUser, 'stationary');
      return normalizedUser;
    }

    console.log(`[Auth] Checking Staff Recruitment System (SRS) MongoDB for: ${username}`);
    const srsUser = await validateSRSCredentials(username, password);
    if (srsUser) {
      console.log(`[Auth] User authenticated via SRS MongoDB: ${srsUser.id}`);
      const normalizedUser = {
        ...srsUser,
        databaseSource: srsUser.databaseSource || 'srs'
      };
      if (!normalizedUser.profilePhoto) {
        try {
          const photo = await getEmployeeProfilePhoto({
            email: normalizedUser.email,
            employeeId: normalizedUser.employeeId || normalizedUser.empNo,
            username: normalizedUser.username,
            phone: normalizedUser.phone
          });
          if (photo) normalizedUser.profilePhoto = photo;
        } catch (e) {}
      }
      normalizedUser.portals = await discoverUserPortals(normalizedUser, 'srs');
      return normalizedUser;
    }

    console.log(`[Auth] Checking SAMS (Labour Management) MongoDB for: ${username}`);
    const samsUser = await validateSAMSCredentials(username, password);
    if (samsUser) {
      console.log(`[Auth] User authenticated via SAMS MongoDB: ${samsUser.id}`);
      const normalizedUser = {
        ...samsUser,
        databaseSource: samsUser.databaseSource || 'sams'
      };
      if (!normalizedUser.profilePhoto) {
        try {
          const photo = await getEmployeeProfilePhoto({
            email: normalizedUser.email,
            employeeId: normalizedUser.employeeId || normalizedUser.empNo || normalizedUser.hrmsEmployeeId,
            username: normalizedUser.username,
            phone: normalizedUser.phone
          });
          if (photo) normalizedUser.profilePhoto = photo;
        } catch (e) {}
      }
      normalizedUser.portals = await discoverUserPortals(normalizedUser, 'sams');
      return normalizedUser;
    }

    console.log(`[Auth] Checking CRT Portal MongoDB for: ${username}`);
    const crtUser = await validateCRTCredentials(username, password);
    if (crtUser) {
      console.log(`[Auth] User authenticated via CRT MongoDB: ${crtUser.id}`);
      const normalizedUser = {
        ...crtUser,
        databaseSource: crtUser.databaseSource || 'crt'
      };
      if (!normalizedUser.profilePhoto) {
        try {
          const photo = await getEmployeeProfilePhoto({
            email: normalizedUser.email,
            employeeId: normalizedUser.employeeId || normalizedUser.emp_no,
            username: normalizedUser.username,
            phone: normalizedUser.phone
          });
          if (photo) normalizedUser.profilePhoto = photo;
        } catch (e) {}
      }
      normalizedUser.portals = await discoverUserPortals(normalizedUser, 'crt');
      return normalizedUser;
    }

    console.log(`[Auth] Checking Library Management MongoDB for: ${username}`);
    const libraryUser = await validateLibraryCredentials(username, password);
    if (libraryUser) {
      console.log(`[Auth] User authenticated via Library MongoDB: ${libraryUser.id}`);
      const normalizedUser = {
        ...libraryUser,
        databaseSource: libraryUser.databaseSource || 'library'
      };
      if (!normalizedUser.profilePhoto) {
        try {
          const photo = await getEmployeeProfilePhoto({
            email: normalizedUser.email,
            employeeId: normalizedUser.employeeId || normalizedUser.emp_no,
            username: normalizedUser.username,
            phone: normalizedUser.phone
          });
          if (photo) normalizedUser.profilePhoto = photo;
        } catch (e) {}
      }
      normalizedUser.portals = await discoverUserPortals(normalizedUser, 'library');
      return normalizedUser;
    }

    console.log(`[Auth] Checking Maintenance Portal MySQL for: ${username}`);
    const maintenanceUser = await validateMaintenanceCredentials(username, password);
    if (maintenanceUser) {
      console.log(`[Auth] User authenticated via Maintenance MySQL: ${maintenanceUser.id}`);
      const normalizedUser = {
        ...maintenanceUser,
        databaseSource: maintenanceUser.databaseSource || 'maintenance'
      };
      if (!normalizedUser.profilePhoto) {
        try {
          const photo = await getEmployeeProfilePhoto({
            email: normalizedUser.email,
            employeeId: normalizedUser.employeeId || normalizedUser.hrms_id,
            username: normalizedUser.username,
            phone: normalizedUser.phone
          });
          if (photo) normalizedUser.profilePhoto = photo;
        } catch (e) {}
      }
      normalizedUser.portals = await discoverUserPortals(normalizedUser, 'maintenance');
      return normalizedUser;
    }

    console.log(`[Auth] User not found or invalid credentials across all databases for username: ${username}`);
    return null;
  } catch (error) {
    console.error('Credential validation error:', error);
    throw new Error(ERROR_MESSAGES.INTERNAL_ERROR);
  }
};

/**
 * Validate credentials against HRMS MongoDB only (when logging in via HRMS portal).
 * @param {string} username - Email or username
 * @param {string} password - Plain password
 * @returns {Object|null} User object with dynamically discovered portals
 */
export const validateCredentialsForHRMS = async (username, password) => {
  const user = await validateHRMSCredentials(username, password);
  if (!user) return null;
  const normalizedUser = {
    ...user,
    username: user.email || user.name,
    databaseSource: 'hrms'
  };
  if (!normalizedUser.profilePhoto) {
    try {
      const photo = await getEmployeeProfilePhoto({
        email: normalizedUser.email,
        employeeId: normalizedUser.employeeId || normalizedUser.emp_no,
        username: normalizedUser.username,
        phone: normalizedUser.phone
      });
      if (photo) normalizedUser.profilePhoto = photo;
    } catch (e) {}
  }
  normalizedUser.portals = await discoverUserPortals(normalizedUser, 'hrms');
  return normalizedUser;
};

/**
 * Validate credentials against Hostel MongoDB only (when logging in via Hostel portal).
 * Uses collections: admins (username + password), users (rollNumber/admissionNumber + password).
 * @param {string} username - Admin username or student rollNumber/admissionNumber
 * @param {string} password - Plain password
 * @returns {Object|null} User object with dynamically discovered portals
 */
export const validateCredentialsForHostel = async (username, password) => {
  const user = await validateHostelCredentials(username, password);
  if (!user) return null;
  const normalizedUser = {
    ...user,
    databaseSource: 'hostel'
  };
  if (!normalizedUser.profilePhoto) {
    try {
      const photo = await getEmployeeProfilePhoto({
        email: normalizedUser.email,
        employeeId: normalizedUser.employeeId || normalizedUser.emp_no || normalizedUser.rollNumber,
        username: normalizedUser.username,
        phone: normalizedUser.phone
      });
      if (photo) normalizedUser.profilePhoto = photo;
    } catch (e) {}
  }
  normalizedUser.portals = await discoverUserPortals(normalizedUser, 'hostel');
  return normalizedUser;
};

/**
 * Validate credentials against Transport MongoDB, fallout to HRMS MongoDB if not found.
 * @param {string} username - Username
 * @param {string} password - Plain password
 * @returns {Promise<Object|null>} User object with dynamically discovered portals
 */
export const validateCredentialsForTransport = async (username, password) => {
  // 1. Try Transport database first (Admin collection)
  console.log(`[Auth-Transport] Attempting login via Transport database for: ${username}`);
  let user = await validateTransportCredentials(username, password);
  let dbSource = 'transport';
  
  if (!user) {
    // 2. Fallback to HRMS database if not found in Transport
    console.log(`[Auth-Transport] User not found in Transport, falling back to HRMS database for: ${username}`);
    user = await validateHRMSCredentials(username, password);
    dbSource = 'hrms';
  }

  if (user) {
    const normalizedUser = {
      ...user,
      databaseSource: dbSource
    };
    if (!normalizedUser.profilePhoto) {
      try {
        const photo = await getEmployeeProfilePhoto({
          email: normalizedUser.email,
          employeeId: normalizedUser.employeeId || normalizedUser.emp_no,
          username: normalizedUser.username,
          phone: normalizedUser.phone
        });
        if (photo) normalizedUser.profilePhoto = photo;
      } catch (e) {}
    }
    normalizedUser.portals = await discoverUserPortals(normalizedUser, dbSource);
    return normalizedUser;
  }

  console.log(`[Auth-Transport] User not found in either Transport or HRMS for: ${username}`);
  return null;
};

/**
 * Validate credentials against Fee MongoDB, fallout to HRMS MongoDB if not found.
 * @param {string} username - Username
 * @param {string} password - Plain password
 * @returns {Promise<Object|null>} User object with dynamically discovered portals
 */
export const validateCredentialsForFee = async (username, password) => {
  // 1. Try Fee database first (User collection)
  console.log(`[Auth-Fee] Attempting login via Fee database for: ${username}`);
  let user = await validateFeeCredentials(username, password);
  let dbSource = 'fee';
  
  if (!user) {
    // 2. Fallback to HRMS database if not found in Fee
    console.log(`[Auth-Fee] User not found in Fee, falling back to HRMS database for: ${username}`);
    user = await validateHRMSCredentials(username, password);
    dbSource = 'hrms';
  }

  if (user) {
    const normalizedUser = {
      ...user,
      databaseSource: dbSource
    };
    if (!normalizedUser.profilePhoto) {
      try {
        const photo = await getEmployeeProfilePhoto({
          email: normalizedUser.email,
          employeeId: normalizedUser.employeeId || normalizedUser.emp_no,
          username: normalizedUser.username,
          phone: normalizedUser.phone
        });
        if (photo) normalizedUser.profilePhoto = photo;
      } catch (e) {}
    }
    normalizedUser.portals = await discoverUserPortals(normalizedUser, dbSource);
    return normalizedUser;
  }

  console.log(`[Auth-Fee] User not found in either Fee or HRMS for: ${username}`);
  return null;
};

/**
 * Validate credentials against Stationary MongoDB, fallout to HRMS MongoDB if not found.
 * @param {string} username - Username / Name / empNo
 * @param {string} password - Plain password
 * @returns {Promise<Object|null>} User object with dynamically discovered portals
 */
export const validateCredentialsForStationary = async (username, password) => {
  // 1. Try Stationary database first (subadmins collection)
  console.log(`[Auth-Stationary] Attempting login via Stationary database for: ${username}`);
  let user = await validateStationaryCredentials(username, password);
  let dbSource = 'stationary';

  if (!user) {
    // 2. Fallback to HRMS database if not found in Stationary
    console.log(`[Auth-Stationary] User not found in Stationary, falling back to HRMS database for: ${username}`);
    user = await validateHRMSCredentials(username, password);
    dbSource = 'hrms';

    if (user) {
      // Check if user has SubAdmin profile in Stationary DB by matching empNo
      try {
        const db = await getStationaryDb();
        if (db) {
          const empIdentifier = user.emp_no || user.employeeId || username;
          const subAdmin = await db.collection('subadmins').findOne({
            $or: [
              { empNo: empIdentifier },
              { name: username },
              { name: user.name }
            ]
          });
          if (subAdmin) {
            user.role = subAdmin.role || user.role;
            user.permissions = subAdmin.permissions || [];
            user.assignedCollege = subAdmin.assignedCollege ? subAdmin.assignedCollege.toString() : null;
            user.assignedBranch = subAdmin.assignedBranch ? subAdmin.assignedBranch.toString() : null;
            user.subAdminId = subAdmin._id.toString();
          }
        }
      } catch (e) {
        console.error('[Auth-Stationary] HRMS subadmin lookup error:', e.message);
      }
    }
  }

  if (user) {
    const normalizedUser = {
      ...user,
      databaseSource: dbSource
    };
    if (!normalizedUser.profilePhoto) {
      try {
        const photo = await getEmployeeProfilePhoto({
          email: normalizedUser.email,
          employeeId: normalizedUser.employeeId || normalizedUser.emp_no || normalizedUser.empNo,
          username: normalizedUser.username,
          phone: normalizedUser.phone
        });
        if (photo) normalizedUser.profilePhoto = photo;
      } catch (e) {}
    }
    normalizedUser.portals = await discoverUserPortals(normalizedUser, dbSource);
    return normalizedUser;
  }

  console.log(`[Auth-Stationary] User not found in either Stationary or HRMS for: ${username}`);
  return null;
};

/**
 * Validate credentials against SRS MongoDB, fallback to HRMS MongoDB if not found or if HRMS employee.
 * @param {string} username - Email / employeeId / name / phone
 * @param {string} password - Plain password
 * @returns {Promise<Object|null>} User object with dynamically discovered portals
 */
export const validateCredentialsForSRS = async (username, password) => {
  // 1. Try SRS database first (users collection)
  console.log(`[Auth-SRS] Attempting login via SRS database for: ${username}`);
  let user = await validateSRSCredentials(username, password);
  let dbSource = 'srs';

  if (!user) {
    // 2. Fallback to HRMS database if not found in SRS
    console.log(`[Auth-SRS] User not found in SRS, falling back to HRMS database for: ${username}`);
    user = await validateHRMSCredentials(username, password);
    dbSource = 'hrms';

    if (user) {
      // Check if user has profile in SRS DB by matching employeeId or email
      try {
        const db = await getSRSDb();
        if (db) {
          const empIdentifier = user.emp_no || user.employeeId || username;
          const srsUser = await db.collection('users').findOne({
            $or: [
              { employeeId: empIdentifier },
              ...(user.email ? [{ email: user.email.toLowerCase() }] : []),
              { name: username },
              { name: user.name }
            ],
            $and: [{ $or: [{ isActive: true }, { isActive: { $exists: false } }] }]
          });
          if (srsUser) {
            user.role = srsUser.role || user.role;
            user.campus = srsUser.campus || null;
            user.permissions = srsUser.permissions || {};
            user.hasPanelMemberAccess = Boolean(srsUser.hasPanelMemberAccess);
            user.profile = srsUser.profile || {};
            user.srsUserId = srsUser._id.toString();
          }
        }
      } catch (e) {
        console.error('[Auth-SRS] HRMS SRS user lookup error:', e.message);
      }
    }
  }

  if (user) {
    const normalizedUser = {
      ...user,
      databaseSource: dbSource
    };
    if (!normalizedUser.profilePhoto) {
      try {
        const photo = await getEmployeeProfilePhoto({
          email: normalizedUser.email,
          employeeId: normalizedUser.employeeId || normalizedUser.emp_no || normalizedUser.empNo,
          username: normalizedUser.username,
          phone: normalizedUser.phone
        });
        if (photo) normalizedUser.profilePhoto = photo;
      } catch (e) {}
    }
    normalizedUser.portals = await discoverUserPortals(normalizedUser, dbSource);
    return normalizedUser;
  }

  console.log(`[Auth-SRS] User not found in either SRS or HRMS for: ${username}`);
  return null;
};

/**
 * Validate credentials against SAMS MongoDB, fallback to HRMS MongoDB if not found or if HRMS employee.
 * @param {string} username - Username / email / hrmsEmployeeId / displayName
 * @param {string} password - Plain password
 * @returns {Promise<Object|null>} User object with dynamically discovered portals
 */
export const validateCredentialsForSAMS = async (username, password) => {
  // 1. Try SAMS database first (systemusers collection)
  console.log(`[Auth-SAMS] Attempting login via SAMS database for: ${username}`);
  let user = await validateSAMSCredentials(username, password);
  let dbSource = 'sams';

  if (!user) {
    // 2. Fallback to HRMS database if not found in SAMS
    console.log(`[Auth-SAMS] User not found in SAMS, falling back to HRMS database for: ${username}`);
    user = await validateHRMSCredentials(username, password);
    dbSource = 'hrms';

    if (user) {
      // Check if user has SystemUser profile in SAMS DB by matching hrmsEmployeeId or email or username
      try {
        const db = await getSAMSDb();
        if (db) {
          const empIdentifier = user.emp_no || user.employeeId || username;
          const samsCol = db.collection('systemusers');
          const samsUser = await samsCol.findOne({
            $or: [
              { hrmsEmployeeId: empIdentifier },
              ...(user.email ? [{ email: user.email.toLowerCase() }] : []),
              { username: username.toLowerCase() }
            ],
            $and: [{ $or: [{ isActive: true }, { isActive: { $exists: false } }] }]
          });
          if (samsUser) {
            user.isSuperAdmin = Boolean(samsUser.isSuperAdmin);
            user.systemRoleId = samsUser.systemRoleId ? samsUser.systemRoleId.toString() : null;
            user.divisionIds = (samsUser.divisionIds || []).map(id => id.toString());
            user.gateIds = (samsUser.gateIds || []).map(id => id.toString());
            user.departmentIds = (samsUser.departmentIds || []).map(id => id.toString());
            user.samsUserId = samsUser._id.toString();
          }
        }
      } catch (e) {
        console.error('[Auth-SAMS] HRMS SAMS user lookup error:', e.message);
      }
    }
  }

  if (user) {
    const normalizedUser = {
      ...user,
      databaseSource: dbSource
    };
    if (!normalizedUser.profilePhoto) {
      try {
        const photo = await getEmployeeProfilePhoto({
          email: normalizedUser.email,
          employeeId: normalizedUser.employeeId || normalizedUser.emp_no || normalizedUser.empNo,
          username: normalizedUser.username,
          phone: normalizedUser.phone
        });
        if (photo) normalizedUser.profilePhoto = photo;
      } catch (e) {}
    }
    normalizedUser.portals = await discoverUserPortals(normalizedUser, dbSource);
    return normalizedUser;
  }

  console.log(`[Auth-SAMS] User not found in either SAMS or HRMS for: ${username}`);
  return null;
};

/**
 * Validate credentials against CRT MongoDB, fallback to HRMS MongoDB or SDMS student_credentials.
 * @param {string} username - Username / emp_no / email / phone / student admission_number
 * @param {string} password - Plain password
 * @returns {Promise<Object|null>} User object with dynamically discovered portals
 */
export const validateCredentialsForCRT = async (username, password) => {
  console.log(`[Auth-CRT] Attempting login via CRT database for: ${username}`);
  let user = await validateCRTCredentials(username, password);
  let dbSource = 'crt';

  if (!user) {
    console.log(`[Auth-CRT] User not found in CRT, checking HRMS database for: ${username}`);
    const hrmsUser = await validateHRMSCredentials(username, password);
    if (hrmsUser) {
      user = hrmsUser;
      dbSource = 'hrms';
      const crtDoc = await findCRTUser({
        email: hrmsUser.email,
        empNo: hrmsUser.emp_no || hrmsUser.employeeId,
        username
      });
      if (crtDoc) {
        user.role = crtDoc.role || user.role;
        user.permissions = crtDoc.permissions || {};
        user.crtUserId = crtDoc.id;
      }
    }
  }

  if (!user) {
    const studentCandidate = await findStudentByUsername(username);
    if (studentCandidate) {
      const isValid = await safeBcryptCompare(password, studentCandidate.password);
      if (isValid) {
        const { password: _, ...studentWithoutPassword } = studentCandidate;
        user = {
          ...studentWithoutPassword,
          role: 'student',
          username: studentCandidate.username || studentCandidate.admission_number || username
        };
        dbSource = 'student_credentials';
      }
    }
  }

  if (user) {
    const normalizedUser = {
      ...user,
      databaseSource: dbSource
    };
    if (!normalizedUser.profilePhoto && dbSource !== 'student_credentials') {
      try {
        const photo = await getEmployeeProfilePhoto({
          email: normalizedUser.email,
          employeeId: normalizedUser.employeeId || normalizedUser.emp_no || normalizedUser.empNo,
          username: normalizedUser.username,
          phone: normalizedUser.phone
        });
        if (photo) normalizedUser.profilePhoto = photo;
      } catch (e) {}
    }
    normalizedUser.portals = await discoverUserPortals(normalizedUser, dbSource);
    return normalizedUser;
  }

  console.log(`[Auth-CRT] User not found in CRT, HRMS, or SDMS for: ${username}`);
  return null;
};

/**
 * Validate credentials against Library MongoDB ('users' and 'hrmsuserroles'), with HRMS Superadmin fallback.
 * @param {string} username - Username / emp_no / patron_id / email / phone
 * @param {string} password - Plain password
 * @returns {Promise<Object|null>} User object with dynamically discovered portals
 */
export const validateCredentialsForLibrary = async (username, password) => {
  console.log(`[Auth-Library] Attempting login via Library database for: ${username}`);
  let user = await validateLibraryCredentials(username, password);
  let dbSource = 'library';

  if (!user) {
    console.log(`[Auth-Library] User not found in Library, checking HRMS database for: ${username}`);
    const hrmsUser = await validateHRMSCredentials(username, password);
    if (hrmsUser) {
      const libraryDoc = await findLibraryUser({
        email: hrmsUser.email,
        empNo: hrmsUser.emp_no || hrmsUser.employeeId,
        username
      });
      const isSuper = (hrmsUser.role || '').toLowerCase() === 'super_admin' ||
        (hrmsUser.role || '').toLowerCase() === 'superadmin' ||
        hrmsUser.isSuperAdmin === true;

      if (libraryDoc || isSuper) {
        user = hrmsUser;
        dbSource = 'hrms';
        if (libraryDoc) {
          user.role = libraryDoc.role || user.role;
          user.permissions = libraryDoc.permissions || [];
          user.libraryUserId = libraryDoc.id;
        }
      }
    }
  }

  if (user) {
    const normalizedUser = {
      ...user,
      databaseSource: dbSource
    };
    if (!normalizedUser.profilePhoto) {
      try {
        const photo = await getEmployeeProfilePhoto({
          email: normalizedUser.email,
          employeeId: normalizedUser.employeeId || normalizedUser.emp_no || normalizedUser.empNo,
          username: normalizedUser.username,
          phone: normalizedUser.phone
        });
        if (photo) normalizedUser.profilePhoto = photo;
      } catch (e) {}
    }
    normalizedUser.portals = await discoverUserPortals(normalizedUser, dbSource);
    return normalizedUser;
  }

  console.log(`[Auth-Library] User not found in Library or HRMS for: ${username}`);
  return null;
};

/**
 * Validate credentials against Maintenance MySQL ('users'), with HRMS Superadmin fallback.
 * @param {string} username - Username / email / emp_no / phone
 * @param {string} password - Plain password
 * @returns {Promise<Object|null>} User object with dynamically discovered portals
 */
export const validateCredentialsForMaintenance = async (username, password) => {
  console.log(`[Auth-Maintenance] Attempting login via Maintenance database for: ${username}`);
  let user = await validateMaintenanceCredentials(username, password);
  let dbSource = 'maintenance';

  if (!user) {
    console.log(`[Auth-Maintenance] User not found in Maintenance, checking HRMS database for: ${username}`);
    const hrmsUser = await validateHRMSCredentials(username, password);
    if (hrmsUser) {
      const maintDoc = await findMaintenanceUser({
        hrmsId: hrmsUser.hrms_id || hrmsUser.id,
        email: hrmsUser.email,
        empNo: hrmsUser.emp_no || hrmsUser.employeeId,
        username
      });
      const isSuper = (hrmsUser.role || '').toLowerCase() === 'super_admin' ||
        (hrmsUser.role || '').toLowerCase() === 'superadmin' ||
        hrmsUser.isSuperAdmin === true;

      if (maintDoc || isSuper) {
        user = hrmsUser;
        dbSource = 'hrms';
        if (maintDoc) {
          user.role = maintDoc.role || user.role;
          user.maintenanceUserId = maintDoc.id;
        }
      }
    }
  }

  if (user) {
    const normalizedUser = {
      ...user,
      databaseSource: dbSource
    };
    if (!normalizedUser.profilePhoto) {
      try {
        const photo = await getEmployeeProfilePhoto({
          email: normalizedUser.email,
          employeeId: normalizedUser.employeeId || normalizedUser.emp_no || normalizedUser.empNo,
          username: normalizedUser.username,
          phone: normalizedUser.phone
        });
        if (photo) normalizedUser.profilePhoto = photo;
      } catch (e) {}
    }
    normalizedUser.portals = await discoverUserPortals(normalizedUser, dbSource);
    return normalizedUser;
  }

  console.log(`[Auth-Maintenance] User not found in Maintenance or HRMS for: ${username}`);
  return null;
};

/**
 * Generate encrypted SSO token for portal access
 * @param {string} userId - User ID
 * @param {string} portalId - Target portal identifier
 * @param {string} role - User role
 * @param {string} databaseSource - Which database the user came from ('rbac_users', 'student_credentials', 'admissions_db', 'hrms', etc.)
 * @param {string} [username] - User username/identifier
 * @param {Object} [options] - Optional session context { portals, email, phone, employeeId }
 * @returns {string} Encrypted SSO token
 */
export const generatePortalToken = async (userId, portalId, role, databaseSource = 'rbac_users', username = null, options = {}) => {
  try {
    let userPortals = [];
    const normalizedRole = (role || '').toLowerCase();
    // Strict HRMS Superadmin check: MUST come directly from HRMS as super_admin, OR verified in HRMS MongoDB users collection
    const isDirectHRMSSuper = (databaseSource === 'hrms') && (normalizedRole === 'super_admin' || normalizedRole === 'superadmin' || Boolean(options.isSuperAdmin));
    const isSuperAdmin = isDirectHRMSSuper ||
      (options.email && await checkIsHRMSSuperAdmin(options.email)) ||
      (username && await checkIsHRMSSuperAdmin(username));
    
    if (isSuperAdmin) {
      userPortals = Object.values(PORTAL_IDS);
    } else if (Array.isArray(options.portals) && options.portals.length > 0) {
      // 1. Use portals verified and authorized during login session
      userPortals = options.portals;
    } else {
      // 2. Discover portals dynamically with full identity
      const email = options.email || (username && username.includes('@') ? username : null);
      userPortals = await discoverUserPortals({
        id: userId,
        username,
        email,
        phone: options.phone,
        employeeId: options.employeeId,
        role
      }, databaseSource);
    }
    
    if (!isSuperAdmin && !userPortals.includes(portalId)) {
      throw new Error('User does not have access to this portal');
    }

    // Generate SSO JWT token (include databaseSource, username, email, employeeId, phone, and portals for target portals)
    const ssoToken = generateSSOToken(userId, portalId, isSuperAdmin ? 'super_admin' : role, databaseSource, username, {
      ...(options.email && { email: options.email }),
      ...(options.employeeId && { employeeId: options.employeeId }),
      ...(options.phone && { phone: options.phone }),
      portals: isSuperAdmin ? Object.values(PORTAL_IDS) : userPortals,
      ...(isSuperAdmin && { isSuperAdmin: true })
    });
    
    // Encrypt the token
    const encryptedToken = encryptToken(ssoToken);
    
    return encryptedToken;
  } catch (error) {
    console.error('Portal token generation error:', error);
    throw new Error(error.message || ERROR_MESSAGES.TOKEN_GENERATION_FAILED);
  }
};

/**
 * Get CRM user identity by id for verify-token (e.g. to resolve email for HRMS).
 * Tries databaseSource first if provided, then rbac → admissions → student.
 * @param {string|number} userId - CRM user id
 * @param {string} [databaseSource] - Optional: 'rbac_users', 'admissions_db', 'student_credentials'
 * @returns {Promise<{ email?: string, name?: string, employeeId?: string }|null>}
 */
export const getCRMUserForVerify = async (userId, databaseSource = null) => {
  try {
    if (databaseSource === 'hrms') {
      const hrmsUser = await getHRMSUserById(userId);
      if (hrmsUser) {
        return {
          email: hrmsUser.email || null,
          name: hrmsUser.name || null,
          employeeId: hrmsUser.employeeId || null,
          phone: hrmsUser.phone || null,
          profilePhoto: hrmsUser.profilePhoto || null
        };
      }
      return null;
    }
    if (databaseSource === 'hostel') {
      const hostelUser = await getHostelUserById(userId);
      if (hostelUser) {
        return {
          email: hostelUser.email || null,
          name: hostelUser.name || null,
          username: hostelUser.username || null
        };
      }
      return null;
    }
    if (databaseSource === 'transport') {
      const transportUser = await getTransportUserById(userId);
      if (transportUser) {
        return {
          email: transportUser.email || null,
          name: transportUser.name || null,
          username: transportUser.username || null,
          phone: transportUser.phone || null,
          employeeId: transportUser.employeeId || null,
          hrms_id: transportUser.hrms_id || null
        };
      }
      return null;
    }
    if (databaseSource === 'fee') {
      const feeUser = await getFeeUserById(userId);
      if (feeUser) {
        return {
          email: feeUser.email || null,
          name: feeUser.name || null,
          username: feeUser.username || null,
          role: feeUser.role || null,
          employeeId: feeUser.employeeId || null,
          hrms_id: feeUser.hrms_id || null,
          phone: feeUser.phone || feeUser.mobile || null
        };
      }
      return null;
    }
    if (databaseSource === 'stationary') {
      const stationaryUser = await getStationarySubAdminById(userId);
      if (stationaryUser) {
        return {
          name: stationaryUser.name || null,
          username: stationaryUser.username || null,
          role: stationaryUser.role || null,
          empNo: stationaryUser.empNo || null,
          employeeId: stationaryUser.empNo || null,
          hrms_id: stationaryUser.empNo || null,
          permissions: stationaryUser.permissions || [],
          assignedCollege: stationaryUser.assignedCollege || null,
          assignedBranch: stationaryUser.assignedBranch || null
        };
      }
      return null;
    }
    if (databaseSource === 'srs' || databaseSource === 'staff-recruitment') {
      const srsUser = await getSRSUserById(userId);
      if (srsUser) {
        return {
          email: srsUser.email || null,
          name: srsUser.name || null,
          username: srsUser.username || null,
          role: srsUser.role || null,
          employeeId: srsUser.employeeId || null,
          empNo: srsUser.employeeId || null,
          campus: srsUser.campus || null,
          permissions: srsUser.permissions || {},
          hasPanelMemberAccess: Boolean(srsUser.hasPanelMemberAccess),
          phone: srsUser.phone || null
        };
      }
      return null;
    }
    if (databaseSource === 'crt' || databaseSource === 'crt-portal') {
      const crtUser = await getCRTUserById(userId);
      if (crtUser) {
        return {
          email: crtUser.email || null,
          name: crtUser.name || null,
          username: crtUser.username || null,
          role: crtUser.role || null,
          employeeId: crtUser.emp_no || null,
          emp_no: crtUser.emp_no || null,
          permissions: crtUser.permissions || {},
          phone: crtUser.phone || null
        };
      }
      return null;
    }
    if (databaseSource === 'library' || databaseSource === 'library-management') {
      const libraryUser = await getLibraryUserById(userId);
      if (libraryUser) {
        return {
          email: libraryUser.email || null,
          name: libraryUser.name || null,
          full_name: libraryUser.full_name || libraryUser.name || null,
          username: libraryUser.username || null,
          role: libraryUser.role || null,
          employeeId: libraryUser.emp_no || null,
          emp_no: libraryUser.emp_no || null,
          department: libraryUser.department || 'General',
          division: libraryUser.division || '',
          permissions: libraryUser.permissions || [],
          phone: libraryUser.phone || null
        };
      }
      return null;
    }
    if (databaseSource === 'maintenance' || databaseSource === 'maintenance-portal') {
      const maintenanceUser = await getMaintenanceUserById(userId);
      if (maintenanceUser) {
        return {
          email: maintenanceUser.email || null,
          name: maintenanceUser.name || null,
          username: maintenanceUser.username || null,
          role: maintenanceUser.role || null,
          employeeId: maintenanceUser.employeeId || maintenanceUser.hrms_id || null,
          hrms_id: maintenanceUser.hrms_id || null,
          phone: maintenanceUser.phone || null
        };
      }
      return null;
    }
    if (databaseSource === 'sams' || databaseSource === 'labour-management') {
      const samsUser = await getSAMSUserById(userId);
      if (samsUser) {
        return {
          email: samsUser.email || null,
          name: samsUser.displayName || samsUser.name || null,
          displayName: samsUser.displayName || null,
          username: samsUser.username || null,
          role: samsUser.role || null,
          isSuperAdmin: samsUser.isSuperAdmin,
          hrmsEmployeeId: samsUser.hrmsEmployeeId || null,
          employeeId: samsUser.hrmsEmployeeId || null,
          systemRoleId: samsUser.systemRoleId || null,
          divisionIds: samsUser.divisionIds || [],
          gateIds: samsUser.gateIds || [],
          departmentIds: samsUser.departmentIds || []
        };
      }
      return null;
    }
    if (databaseSource === 'academic_portal' || databaseSource === 'academic-portal') {
      const academicUser = await findAcademicUserById(userId);
      if (academicUser) {
        return {
          email: academicUser.email || null,
          name: academicUser.name || null,
          employeeId: academicUser.employee_id || null,
          username: academicUser.username || null,
          phone: academicUser.phone || null,
          role: academicUser.role || null
        };
      }
      return null;
    }
    if (databaseSource === 'rbac_users' || databaseSource === 'student-portal') {
      const user = await findRBACUserById(userId);
      if (user) {
        return {
          email: user.email || null,
          name: user.name || user.username || null,
          employeeId: user.username && /^\d+$/.test(user.username) ? user.username : (user.employeeId || user.employee_id || null),
          username: user.username || null,
          phone: user.phone || null,
          role: user.role || null
        };
      }
    }
    if (databaseSource === 'admissions_db') {
      const user = await findAdmissionsUserById(userId);
      if (user) {
        return {
          email: user.email || null,
          name: user.name || null,
          employeeId: user.employeeId || user.employee_id || null
        };
      }
    }
    if (databaseSource === 'student_credentials') {
      const user = await findStudentById(userId);
      if (user) {
        return {
          email: user.email || null,
          name: user.name || user.username || null,
          employeeId: user.employeeId || user.employee_id || null
        };
      }
    }
    if (databaseSource === 'examination_portal') {
      const examUser = await findExaminationUserById(userId);
      if (examUser) {
        return {
          email: examUser.email || null,
          name: examUser.name || examUser.username || null,
          employeeId: examUser.employee_id || null,
          username: examUser.username || null,
          role: examUser.role || null
        };
      }
    }
    // Fallback: try all sources (for tokens issued before databaseSource was added)
    const acadUser = await findAcademicUserById(userId);
    if (acadUser) {
      return {
        email: acadUser.email || null,
        name: acadUser.name || null,
        employeeId: acadUser.employee_id || null,
        username: acadUser.username || null,
        role: acadUser.role || null
      };
    }
    let user = await findRBACUserById(userId);
    if (user) {
      return {
        email: user.email || null,
        name: user.name || user.username || null,
        employeeId: user.employeeId || user.employee_id || null
      };
    }
    user = await findAdmissionsUserById(userId);
    if (user) {
      return {
        email: user.email || null,
        name: user.name || null,
        employeeId: user.employeeId || user.employee_id || null
      };
    }
    user = await findStudentById(userId);
    if (user) {
      return {
        email: user.email || null,
        name: user.name || user.username || null,
        employeeId: user.employeeId || user.employee_id || null
      };
    }
    return null;
  } catch (error) {
    console.error('[Auth] getCRMUserForVerify error:', error);
    return null;
  }
};

/**
 * Hash password using bcrypt
 * @param {string} password - Plain text password
 * @returns {string} Hashed password
 */
export const hashPassword = async (password) => {
  const saltRounds = 10;
  return await bcrypt.hash(password, saltRounds);
};

/**
 * Compare password with hash
 * @param {string} password - Plain text password
 * @param {string} hash - Hashed password
 * @returns {boolean} True if password matches
 */
export const comparePassword = async (password, hash) => {
  return await bcrypt.compare(password, hash);
};

export default {
  validateCredentials,
  discoverUserPortals,
  validateCredentialsForHRMS,
  validateCredentialsForHostel,
  validateCredentialsForTransport,
  validateCredentialsForFee,
  validateCredentialsForStationary,
  validateCredentialsForSRS,
  validateCredentialsForSAMS,
  validateCredentialsForCRT,
  validateCredentialsForLibrary,
  validateCredentialsForMaintenance,
  generatePortalToken,
  getCRMUserForVerify,
  hashPassword,
  comparePassword
};
