/**
 * Application Constants
 */

export const TOKEN_TYPES = {
  ACCESS: 'access',
  REFRESH: 'refresh',
  SSO: 'sso'
};

export const PORTAL_IDS = {
  ADMISSIONS_CRM: 'admissions-crm',
  STUDENT_PORTAL: 'student-portal',
  HOSTEL_AUTOMATION: 'hostel-automation',
  HRMS: 'hrms',
  TRANSPORT_MANAGEMENT: 'transport-management',
  FEE_MANAGEMENT: 'fee-management',
  ACADEMIC_PORTAL: 'academic-portal',
  EXAMINATION_PORTAL: 'examination-portal',
  STATIONARY_MANAGEMENT: 'stationary-management',
  STAFF_RECRUITMENT: 'staff-recruitment',
  SAMS: 'sams',
  LABOUR_MANAGEMENT: 'sams',
  CRT_PORTAL: 'crt-portal',
  LIBRARY_MANAGEMENT: 'library-management',
  MAINTENANCE_PORTAL: 'maintenance-portal'
};

export const PORTAL_METADATA = {
  [PORTAL_IDS.ACADEMIC_PORTAL]: {
    id: PORTAL_IDS.ACADEMIC_PORTAL,
    title: 'Academic Portal',
    category: 'Academics & Faculty',
    description: 'Course curriculum delivery, syllabus schedules, faculty workloads, and timetable.',
    color: '#0d9488',
    basePath: '/academic',
    loginPath: '/login',
    url: process.env.ACADEMIC_PORTAL_URL || '/academic/login'
  },
  [PORTAL_IDS.ADMISSIONS_CRM]: {
    id: PORTAL_IDS.ADMISSIONS_CRM,
    title: 'Admission Portal',
    category: 'Enrollment Management',
    description: 'Student inquiry pipeline, counselor workflows, and institutional admissions.',
    color: '#0284c7',
    basePath: '/admissions',
    loginPath: '/auth/login',
    url: process.env.ADMISSIONS_PORTAL_URL || '/admissions/auth/login'
  },
  [PORTAL_IDS.EXAMINATION_PORTAL]: {
    id: PORTAL_IDS.EXAMINATION_PORTAL,
    title: 'Examination Management System',
    category: 'Exams & Assessment',
    description: 'Examination scheduling, hall tickets, marks evaluation, and result processing.',
    color: '#ea580c',
    basePath: '/ems',
    loginPath: '/login',
    url: process.env.EXAMINATION_PORTAL_URL || '/ems/login'
  },
  [PORTAL_IDS.FEE_MANAGEMENT]: {
    id: PORTAL_IDS.FEE_MANAGEMENT,
    title: 'Fee Management',
    category: 'Financial Operations',
    description: 'Tuition collection, pending balances, invoice records, and reconciliation.',
    color: '#059669',
    basePath: '/fees',
    loginPath: '/login',
    url: process.env.FEE_PORTAL_URL || '/fees/login'
  },
  [PORTAL_IDS.HOSTEL_AUTOMATION]: {
    id: PORTAL_IDS.HOSTEL_AUTOMATION,
    title: 'Hostel Management',
    category: 'Facility Management',
    description: 'Campus room allotments, warden logs, hostel passes, and mess management.',
    color: '#db2777',
    basePath: '/hostel',
    loginPath: '/login',
    url: process.env.HOSTEL_PORTAL_URL || '/hostel/login'
  },
  [PORTAL_IDS.HRMS]: {
    id: PORTAL_IDS.HRMS,
    title: 'HRMS & Payroll',
    category: 'Staff Operations',
    description: 'Staff directory, biometric attendance, salary payroll, and leave management.',
    color: '#7c3aed',
    basePath: '/hrms',
    loginPath: '/login',
    url: process.env.HRMS_PORTAL_URL || '/hrms/login'
  },
  [PORTAL_IDS.STATIONARY_MANAGEMENT]: {
    id: PORTAL_IDS.STATIONARY_MANAGEMENT,
    title: 'Stationary Management',
    category: 'Inventory & Operations',
    description: 'Stationary stock distribution, inventory logs, sub-admin privileges, and campus allocations.',
    color: '#4f46e5',
    basePath: '/stationary',
    loginPath: '/login',
    url: process.env.STATIONARY_PORTAL_URL || '/stationary/login'
  },
  [PORTAL_IDS.STUDENT_PORTAL]: {
    id: PORTAL_IDS.STUDENT_PORTAL,
    title: 'Student Portal',
    category: 'Learning & Academics',
    description: 'Central student profile, academic records, digital schedules, and updates.',
    color: '#2563eb',
    basePath: '/sdms',
    loginPath: '/student/login',
    url: process.env.STUDENT_PORTAL_URL || '/sdms/student/login'
  },
  [PORTAL_IDS.TRANSPORT_MANAGEMENT]: {
    id: PORTAL_IDS.TRANSPORT_MANAGEMENT,
    title: 'Transport Management',
    category: 'Logistics Hub',
    description: 'Fleet vehicle tracking, bus transit routes, stops, and driver schedules.',
    color: '#d97706',
    basePath: '/transport',
    loginPath: '/login',
    url: process.env.TRANSPORT_PORTAL_URL || '/transport/login'
  },
  [PORTAL_IDS.STAFF_RECRUITMENT]: {
    id: PORTAL_IDS.STAFF_RECRUITMENT,
    title: 'Staff Recruitment System',
    category: 'Hiring & Talent Acquisition',
    description: 'Faculty and staff recruitment pipeline, panel interviews, candidate screening, and hiring approvals.',
    color: '#0891b2',
    basePath: '/srs',
    loginPath: '/login',
    url: process.env.SRS_PORTAL_URL || '/srs/login'
  },
  [PORTAL_IDS.SAMS]: {
    id: PORTAL_IDS.SAMS,
    title: 'Labour Management (SAMS)',
    category: 'Workforce & Operations',
    description: 'Labour attendance tracking, gate access control, shift scanning, and workforce management.',
    color: '#0f766e',
    basePath: '/sams',
    loginPath: '/login',
    url: process.env.SAMS_PORTAL_URL || '/sams/login'
  },
  [PORTAL_IDS.CRT_PORTAL]: {
    id: PORTAL_IDS.CRT_PORTAL,
    title: 'CRT Portal',
    category: 'Training & Placements',
    description: 'Campus recruitment training, online assessments, practice modules, and student progress tracking.',
    color: '#4f46e5',
    basePath: '/crt',
    loginPath: '/login',
    url: process.env.CRT_PORTAL_URL || '/crt/login'
  },
  [PORTAL_IDS.LIBRARY_MANAGEMENT]: {
    id: PORTAL_IDS.LIBRARY_MANAGEMENT,
    title: 'Library Management',
    category: 'Academic Resources',
    description: 'Central academic library catalog, book circulation desk, 30-day loans, and fine management.',
    color: '#b45309',
    basePath: '/library',
    loginPath: '/login',
    url: process.env.LIBRARY_PORTAL_URL || '/library/login'
  },
  [PORTAL_IDS.MAINTENANCE_PORTAL]: {
    id: PORTAL_IDS.MAINTENANCE_PORTAL,
    title: 'Maintenance & Support',
    category: 'Campus Operations',
    description: 'Campus maintenance requests, ticket tracking, task assignments, and facility support.',
    color: '#0ea5e9',
    basePath: '/maintenance',
    loginPath: '/login',
    url: process.env.MAINTENANCE_PORTAL_URL || '/maintenance/login'
  }
};

export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INTERNAL_SERVER_ERROR: 500
};

export const ERROR_MESSAGES = {
  INVALID_CREDENTIALS: 'Invalid username or password',
  MISSING_CREDENTIALS: 'Username and password are required',
  TOKEN_GENERATION_FAILED: 'Failed to generate authentication token',
  TOKEN_ENCRYPTION_FAILED: 'Failed to encrypt token',
  INVALID_TOKEN: 'Invalid or expired token',
  MISSING_TOKEN: 'Authentication token is required',
  UNAUTHORIZED_ACCESS: 'Unauthorized access',
  INTERNAL_ERROR: 'Internal server error'
};

export const SUCCESS_MESSAGES = {
  LOGIN_SUCCESS: 'Login successful',
  TOKEN_GENERATED: 'Token generated successfully',
  CREDENTIALS_VALID: 'Credentials are valid'
};
