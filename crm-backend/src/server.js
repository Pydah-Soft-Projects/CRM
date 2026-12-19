import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { errorHandler } from './middleware/error.middleware.js';
import { connectDatabase } from './config/database.js';
import { PORTAL_IDS } from './config/constants.js';
import { getOrganizationConfig, getOrganizationPortalById, getCachedOrganizationOrigins } from './services/campo.service.js';
import authRoutes from './routes/auth.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet());

// CORS configuration
// Parse CORS_ORIGIN from env (comma-separated) and combine with localhost dev origins + Campo organization origins
const corsOrigins = [];
if (process.env.CORS_ORIGIN) {
  corsOrigins.push(...process.env.CORS_ORIGIN.split(',').map(origin => origin.trim()).filter(Boolean));
} else {
  corsOrigins.push('http://localhost:5173');
}

if (process.env.FRONTEND_URL) {
  corsOrigins.push(process.env.FRONTEND_URL.trim());
}

const localDevOrigins = [
  'http://localhost:3000',
  'http://localhost:5000',
  'http://localhost:5001',
  'http://localhost:5002',
  'http://localhost:5003',
  'http://localhost:5005',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://localhost:5176',
  'http://localhost:5177',
  'http://localhost:5178',
  'http://localhost:5179',
  'http://localhost:5180'
];

const staticAllowedOrigins = new Set([...corsOrigins, ...localDevOrigins]);

console.log(`[CORS] Static allowed origins:`, Array.from(staticAllowedOrigins));

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const dynamicOrigins = getCachedOrganizationOrigins();
    if (staticAllowedOrigins.has(origin) || dynamicOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Custom request logging middleware
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.originalUrl || req.url}`);
  next();
});

// Logging middleware (morgan for additional details)
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
} else {
  // In production, use combined format for more details
  app.use(morgan('combined'));
}

// Body parsing middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Handle OPTIONS requests for CORS preflight
app.options('*', (req, res) => {
  res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Allow-Credentials', 'true');
  res.sendStatus(200);
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    message: 'CRM Authentication Gateway is running',
    timestamp: new Date().toISOString()
  });
});

// Redirect old Transport QR scans using unified subpath or Campo transport portal URL
app.get('/verify-transport/:id', async (req, res) => {
  const transportPortal = await getOrganizationPortalById(PORTAL_IDS.TRANSPORT_MANAGEMENT);
  const rawBase = transportPortal?.baseUrl || transportPortal?.basePath || transportPortal?.url || '/transport';
  let transportFrontendUrl = '';
  if (rawBase.startsWith('/')) {
    transportFrontendUrl = rawBase.replace(/\/+$/, '');
  } else {
    try {
      transportFrontendUrl = new URL(rawBase).origin;
    } catch {
      transportFrontendUrl = '';
    }
  }
  if (!transportFrontendUrl) {
    return res.status(404).json({ success: false, message: 'Transport portal is not configured for this organization' });
  }
  const redirectUrl = `${transportFrontendUrl}/verify-transport/${encodeURIComponent(req.params.id)}`;
  return res.redirect(301, redirectUrl);
});


// Test endpoint for verify-token route
app.get('/auth/verify-token/test', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Verify-token endpoint is accessible',
    endpoint: 'POST /auth/verify-token',
    timestamp: new Date().toISOString()
  });
});

// Static CDN assets for cross-portal floating switcher widget
app.use(express.static(path.join(__dirname, '../public')));
app.use('/cdn', express.static(path.join(__dirname, '../public')));
app.use('/.well-known', express.static(path.join(__dirname, '../public/.well-known')));
app.get('/portal-switcher.js', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/portal-switcher.js'));
});
app.get('/CRM-APP-logo.webp', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/CRM-APP-logo.webp'));
});
app.get('/CRM-APP-logo.png', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/CRM-APP-logo.png'));
});

// API Routes (supports both /auth and /api/auth)
app.use('/auth', authRoutes);
app.use('/api/auth', authRoutes);

// 404 handler
app.use((req, res) => {
  console.log(`[404] Route not found: ${req.method} ${req.originalUrl || req.url}`);
  console.log(`[404] Headers:`, {
    origin: req.headers.origin,
    'content-type': req.headers['content-type'],
    'user-agent': req.headers['user-agent']
  });
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.originalUrl || req.url,
    method: req.method
  });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Start server
app.listen(PORT, async () => {
  console.log(`🚀 CRM Authentication Gateway running on port ${PORT}`);
  console.log(`📝 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔗 Health check: http://localhost:${PORT}/health`);
  
  // Connect to database
  try {
    await connectDatabase();
    const orgConfig = await getOrganizationConfig();
    if (orgConfig) {
      console.log(`✅ Campo organization loaded: ${orgConfig.organizationName} (${orgConfig.organizationCode}) with ${orgConfig.portals.length} applications`);
    }
  } catch (error) {
    console.error('⚠️  Database connection failed. Some features may not work.');
    console.error('   Make sure MySQL is running and database credentials are correct.');
  }
});

export default app;
