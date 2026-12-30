const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const config = require('./config/env');
const { pool } = require('./config/db');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
const isDesktop = process.env.DESKTOP_APP === '1';

const helmetOptions = {
  crossOriginResourcePolicy: { policy: 'cross-origin' },
};

if (isDesktop) {
  // The desktop shell serves the app over a local HTTP origin, not HTTPS.
  helmetOptions.contentSecurityPolicy = {
    directives: { 'upgrade-insecure-requests': null },
  };
}

const allowedOrigins = config.clientUrl
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Supports exact origins and entries containing "*" (for example
// "https://*.unimeal.pages.dev"). Prefer explicit origins in production.
function isAllowedOrigin(origin) {
  return allowedOrigins.some((pattern) => {
    if (!pattern.includes('*')) return pattern === origin;
    const regex = new RegExp(`^${pattern.split('*').map(escapeRegex).join('.*')}$`);
    return regex.test(origin);
  });
}

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet(helmetOptions));

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (isAllowedOrigin(origin)) return callback(null, true);
      if (config.nodeEnv !== 'production' && /^http:\/\/localhost:\d+$/.test(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

if (config.nodeEnv !== 'test') {
  app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));
}

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      service: 'UniMeal API',
      time: new Date().toISOString(),
      environment: config.nodeEnv,
    },
  });
});

app.get('/api/health/db', async (req, res) => {
  const started = Date.now();
  try {
    const connection = await pool.getConnection();
    try {
      await connection.ping();
    } finally {
      connection.release();
    }
    res.json({
      success: true,
      data: {
        status: 'ok',
        database: config.db.database,
        latencyMs: Date.now() - started,
        time: new Date().toISOString(),
      },
    });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('[health] Database check failed:', error.message);
    res.status(503).json({ success: false, message: 'Database is unavailable.' });
  }
});

app.use('/api', routes);

const frontendDir = process.env.SERVE_FRONTEND_DIR;
if (frontendDir) {
  const frontendRoot = path.resolve(frontendDir);
  app.use(express.static(frontendRoot, { index: 'index.html' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(frontendRoot, 'index.html'));
  });
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
