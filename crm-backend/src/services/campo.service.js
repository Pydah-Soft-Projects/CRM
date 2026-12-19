import { getCampoDb } from '../config/database.js';
import { PORTAL_IDS, PORTAL_METADATA } from '../config/constants.js';

const CACHE_TTL_MS = 60 * 1000;

let cachedOrgCode = null;
let cachedOrgConfig = null;
let cacheTimestamp = 0;

/**
 * Maps Campo application IDs / shortCodes to CRM PORTAL_IDS
 */
export const CAMPO_APP_TO_PORTAL_ID = {
  admissions: PORTAL_IDS.ADMISSIONS_CRM,
  sdms: PORTAL_IDS.STUDENT_PORTAL,
  fees: PORTAL_IDS.FEE_MANAGEMENT,
  transport: PORTAL_IDS.TRANSPORT_MANAGEMENT,
  hostel: PORTAL_IDS.HOSTEL_AUTOMATION,
  hrms: PORTAL_IDS.HRMS,
  ems: PORTAL_IDS.EXAMINATION_PORTAL,
  stationery: PORTAL_IDS.STATIONARY_MANAGEMENT,
  stationary: PORTAL_IDS.STATIONARY_MANAGEMENT,
  academics: PORTAL_IDS.ACADEMIC_PORTAL,
  academic: PORTAL_IDS.ACADEMIC_PORTAL,
  library: PORTAL_IDS.LIBRARY_MANAGEMENT,
  maintenance: PORTAL_IDS.MAINTENANCE_PORTAL,
  recruitment: PORTAL_IDS.STAFF_RECRUITMENT,
  srs: PORTAL_IDS.STAFF_RECRUITMENT,
  placement: PORTAL_IDS.CRT_PORTAL,
  crt: PORTAL_IDS.CRT_PORTAL,
  sams: PORTAL_IDS.SAMS
};

/**
 * Normalize a domain or URL string into a clean origin URL (with protocol, no trailing slash)
 */
export const normalizeOriginUrl = (rawUrl = '') => {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(trimmed)
      ? `http://${trimmed}`
      : `https://${trimmed}`;

  try {
    return new URL(withProtocol).origin;
  } catch {
    return withProtocol.replace(/\/+$/, '');
  }
};

/**
 * Extract clean subpath (e.g. "/library") from a Campo accessUrl if present
 */
export const extractAccessPath = (rawUrl = '') => {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) {
    return trimmed.replace(/\/+$/, '');
  }
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(trimmed)
      ? `http://${trimmed}`
      : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return pathname && pathname !== '/' ? pathname : '';
  } catch {
    return '';
  }
};

/**
 * Build full portal login URL from Campo accessUrl and portal metadata
 */
export const buildPortalLoginUrl = (rawUrl, portalId) => {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(trimmed)
      ? `http://${trimmed}`
      : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (!parsed.pathname || parsed.pathname === '/') {
      const loginPath = PORTAL_METADATA[portalId]?.loginPath || '/login';
      return `${parsed.origin}${loginPath}`;
    }
    return parsed.toString();
  } catch {
    return withProtocol;
  }
};

/**
 * Resolve whether a portal should use the unified CRM domain subpath (e.g. /library/login)
 * Controlled by UNIFIED_PATH_PORTALS env var (comma-separated portalIds/shortCodes, or "all"/"*")
 */
export const isUnifiedPathPortal = (portalId, appKey = '', shortCode = '') => {
  const raw = (process.env.UNIFIED_PATH_PORTALS || '').trim().toLowerCase();
  if (!raw) return false;
  if (raw === '*' || raw === 'all') return true;
  const set = new Set(raw.split(',').map((s) => s.trim()).filter(Boolean));
  return (
    set.has(String(portalId || '').toLowerCase()) ||
    set.has(String(appKey || '').toLowerCase()) ||
    set.has(String(shortCode || '').toLowerCase())
  );
};

/**
 * Fetch and cache the organization configuration from Campo MongoDB using ORGANIZATION_CODE
 */
export const getOrganizationConfig = async ({ forceRefresh = false } = {}) => {
  const orgCode = (process.env.ORGANIZATION_CODE || '').trim().toLowerCase();
  if (!orgCode) {
    return null;
  }

  const now = Date.now();
  if (
    !forceRefresh &&
    cachedOrgConfig &&
    cachedOrgCode === orgCode &&
    now - cacheTimestamp < CACHE_TTL_MS
  ) {
    return cachedOrgConfig;
  }

  const campoDb = await getCampoDb();
  if (!campoDb) {
    return cachedOrgConfig;
  }

  try {
    const doc = await campoDb
      .collection('clientonboardings')
      .findOne({ organizationCode: orgCode });

    if (!doc) {
      console.warn(`[Campo] No organization found for ORGANIZATION_CODE="${orgCode}"`);
      cachedOrgCode = orgCode;
      cachedOrgConfig = null;
      cacheTimestamp = now;
      return null;
    }

    const crmApp = (doc.selectedApplications || []).find(
      (app) => app.appId === 'crm' || app.shortCode === 'crm'
    );
    const mainPortalUrl = normalizeOriginUrl(
      crmApp?.accessUrl ||
      doc.domainPreference?.mainPortalUrl ||
      doc.portalUrls?.main ||
      process.env.FRONTEND_URL ||
      ''
    );

    const portals = [];
    const allowedOriginsSet = new Set();
    if (mainPortalUrl) allowedOriginsSet.add(mainPortalUrl);

    for (const app of doc.selectedApplications || []) {
      const appKey = String(app.appId || app.shortCode || '').trim().toLowerCase();
      if (!appKey || appKey === 'crm') continue;

      const portalId = CAMPO_APP_TO_PORTAL_ID[appKey] || appKey;
      const meta = PORTAL_METADATA[portalId] || {};
      const appOrigin = normalizeOriginUrl(app.accessUrl);
      const accessPath = extractAccessPath(app.accessUrl);
      const sameOriginAsCrm = Boolean(
        String(app.accessUrl || '').trim().startsWith('/') ||
        (appOrigin && mainPortalUrl && appOrigin === mainPortalUrl && accessPath)
      );
      const useUnifiedPath = sameOriginAsCrm || isUnifiedPathPortal(portalId, appKey, app.shortCode);
      const resolvedBasePath = accessPath || meta.basePath || `/${app.shortCode || appKey}`;
      const loginPath = meta.loginPath || '/login';
      const baseUrl = useUnifiedPath ? resolvedBasePath : appOrigin;
      const url = useUnifiedPath
        ? `${resolvedBasePath.replace(/\/+$/, '')}${loginPath}`
        : buildPortalLoginUrl(app.accessUrl, portalId);

      if (!useUnifiedPath && baseUrl) allowedOriginsSet.add(baseUrl);

      portals.push({
        id: portalId,
        portalId,
        appId: app.appId || appKey,
        shortCode: app.shortCode || appKey,
        title: meta.title || app.appName || appKey,
        category: meta.category || app.category || 'Campus Portal',
        description: meta.description || `${app.appName || appKey} portal`,
        color: meta.color || '#2563eb',
        basePath: resolvedBasePath,
        loginPath,
        useUnifiedPath,
        baseUrl,
        url
      });
    }

    // Include any extra URLs stored in applicationAccessUrls
    for (const accessUrl of doc.applicationAccessUrls || []) {
      const origin = normalizeOriginUrl(accessUrl);
      if (origin) allowedOriginsSet.add(origin);
    }

    cachedOrgCode = orgCode;
    cachedOrgConfig = {
      organizationCode: doc.organizationCode,
      organizationName: doc.organizationName,
      status: doc.status,
      mainPortalUrl,
      portals,
      allowedOrigins: Array.from(allowedOriginsSet)
    };
    cacheTimestamp = now;

    return cachedOrgConfig;
  } catch (error) {
    console.error('[Campo] Error loading organization config:', error.message);
    return cachedOrgConfig;
  }
};

/**
 * Get the list of portals configured for the current organization
 */
export const getOrganizationPortals = async () => {
  const orgConfig = await getOrganizationConfig();
  if (orgConfig) {
    return orgConfig.portals;
  }
  return Object.values(PORTAL_METADATA).filter((p) => Boolean(p.url));
};

/**
 * Get a single portal definition for the current organization by portalId
 */
export const getOrganizationPortalById = async (portalId) => {
  const normalizedId = portalId === 'stationary' ? PORTAL_IDS.STATIONARY_MANAGEMENT : portalId;
  const portals = await getOrganizationPortals();
  return (
    portals.find((p) => p.id === normalizedId || p.shortCode === portalId || p.appId === portalId) ||
    PORTAL_METADATA[normalizedId] ||
    null
  );
};

/**
 * Synchronously return cached allowed origins for CORS checks
 */
export const getCachedOrganizationOrigins = () => {
  return cachedOrgConfig?.allowedOrigins || [];
};

export default {
  CAMPO_APP_TO_PORTAL_ID,
  normalizeOriginUrl,
  buildPortalLoginUrl,
  getOrganizationConfig,
  getOrganizationPortals,
  getOrganizationPortalById,
  getCachedOrganizationOrigins
};
