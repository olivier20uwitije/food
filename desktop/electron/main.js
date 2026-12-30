const { app, BrowserWindow, Menu, dialog, shell, session, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const net = require('net');
const http = require('http');
const { spawn } = require('child_process');

const IS_SMOKE = process.argv.includes('--smoke-test');
const PREFERRED_PORT = 43117;
const MIN_SPLASH_MS = 1200;
const APP_NAME = 'UniMeal';
const APP_ID = 'rw.ac.university.unimeal';

app.setName(APP_NAME);
app.setAppUserModelId(APP_ID);
app.setPath('userData', path.join(app.getPath('appData'), APP_NAME));

const desktopDir = path.resolve(__dirname, '..');
const engineDir = app.isPackaged ? path.join(process.resourcesPath, 'engine') : path.join(desktopDir, 'engine');
const preloadPath = path.join(__dirname, 'preload.js');

let mainWindow = null;
let splashWindow = null;
let errorWindow = null;
let backendProcess = null;
let backendLogs = [];
let appPort = null;
let config = null;
let lastErrorPayload = null;
let quitting = false;
let booting = false;
let bootStartedAt = Date.now();
let healthTimer = null;
let healthFailures = 0;
let logFile = null;

function initLogs() {
  const dir = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(dir, { recursive: true });
  logFile = path.join(dir, 'unimeal.log');
  try {
    if (fs.statSync(logFile).size > 2 * 1024 * 1024) fs.rmSync(logFile, { force: true });
  } catch {
    // The log file does not exist yet.
  }
}

function log(...parts) {
  const line = `[${new Date().toISOString()}] ${parts.join(' ')}`;
  console.log(line);
  if (!logFile) return;
  try {
    fs.appendFileSync(logFile, `${line}\n`);
  } catch {
    // Logging must never prevent the app from starting.
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readEnvFile(file) {
  const values = {};
  if (!fs.existsSync(file)) return values;
  const text = fs.readFileSync(file, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator < 0) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function detectXampp(customDir) {
  const candidates = [
    customDir,
    process.env.XAMPP_DIR,
    'C:\\xampp',
    'C:\\Program Files\\xampp',
    'C:\\Program Files (x86)\\xampp',
    'D:\\xampp',
    'E:\\xampp',
  ].filter(Boolean);

  for (const dir of candidates) {
    const mysqld = path.join(dir, 'mysql', 'bin', 'mysqld.exe');
    if (fs.existsSync(mysqld)) {
      return {
        dir,
        mysqld,
        myIni: path.join(dir, 'mysql', 'bin', 'my.ini'),
        httpd: path.join(dir, 'apache', 'bin', 'httpd.exe'),
      };
    }
  }
  return null;
}

function loadConfig() {
  const engineEnv = readEnvFile(path.join(engineDir, '.env'));
  const userEnv = readEnvFile(path.join(app.getPath('userData'), '.env'));
  const env = { ...engineEnv, ...userEnv };
  const db = {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || '',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'unimeal',
  };
  const cloudAppUrl = String(env.CLOUD_APP_URL || '').trim();
  return { env, db, xampp: detectXampp(env.XAMPP_DIR), engineDir, cloudAppUrl };
}

function isLocalHost(host) {
  return ['127.0.0.1', 'localhost', '::1'].includes(String(host).toLowerCase());
}

function canConnect(host, port, timeout = 900) {
  return new Promise((resolve) => {
    let settled = false;
    const socket = net.connect({ host, port });
    const finish = (result) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeout);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

async function waitForPort(host, port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await canConnect(host, port, 700)) return true;
    await delay(500);
  }
  return canConnect(host, port, 700);
}

function isProcessRunning(imageName) {
  return new Promise((resolve) => {
    const child = spawn('tasklist.exe', ['/FI', `IMAGENAME eq ${imageName}`, '/NH'], {
      windowsHide: true,
    });
    let output = '';
    child.stdout.on('data', (data) => {
      output += data.toString();
    });
    child.on('error', () => resolve(false));
    child.on('close', () => resolve(output.toLowerCase().includes(imageName.toLowerCase())));
  });
}

async function getServiceStatus(currentConfig) {
  const mysqlPortOpen = await canConnect(currentConfig.db.host, currentConfig.db.port, 900);
  const mysqlProcess =
    (await isProcessRunning('mysqld.exe')) || (await isProcessRunning('mariadbd.exe'));
  const apacheRunning =
    (await canConnect('127.0.0.1', 80, 400)) ||
    (await canConnect('127.0.0.1', 443, 400)) ||
    (await isProcessRunning('httpd.exe'));
  return {
    mysql: mysqlPortOpen || mysqlProcess,
    mysqlPortOpen,
    apache: apacheRunning,
    host: currentConfig.db.host,
    port: currentConfig.db.port,
  };
}

function httpGetJson(url, timeout = 3000) {
  return new Promise((resolve, reject) => {
    const request = http.get(url, { timeout }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        body += chunk;
      });
      response.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(error);
        }
      });
    });
    request.on('timeout', () => request.destroy(new Error('Request timed out')));
    request.on('error', reject);
  });
}

async function findFreePort(start) {
  for (let port = start; port < start + 40; port += 1) {
    if (!(await canConnect('127.0.0.1', port, 250))) return port;
  }
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function runPowerShell(scriptPath, args, timeoutMs = 90000) {
  return new Promise((resolve) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, ...args],
      { windowsHide: true, cwd: engineDir }
    );
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Ignore.
      }
    }, timeoutMs);
    child.stdout.on('data', (data) => {
      stdout += data.toString();
    });
    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: error.message });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

async function startMySQL(currentConfig, { allowElevation = true } = {}) {
  if (!currentConfig.xampp) {
    throw new Error(
      'XAMPP was not found. Set XAMPP_DIR in your UniMeal settings or start MySQL/MariaDB manually.'
    );
  }

  const startScript = path.join(__dirname, 'start-mysql.ps1');
  const baseArgs = [
    '-XamppDir',
    currentConfig.xampp.dir,
    '-MysqlPort',
    String(currentConfig.db.port),
  ];

  log('[xampp] Requesting MySQL start (standard permissions).');
  let result = await runPowerShell(startScript, baseArgs);
  if (result.code === 0 && (await waitForPort(currentConfig.db.host, currentConfig.db.port, 8000))) {
    log('[xampp] MySQL is running.');
    return true;
  }

  log(`[xampp] Standard start did not complete. code=${result.code} ${result.stderr.trim()}`);

  if (!allowElevation) {
    throw new Error('MySQL could not be started. Open XAMPP Control Panel and start MySQL manually.');
  }

  const confirmation = await dialog.showMessageBox(splashWindow || mainWindow || undefined, {
    type: 'warning',
    title: 'Administrator permission required',
    message: 'Windows needs your permission to start the MySQL/MariaDB service.',
    detail:
      'UniMeal will request elevation only to start the existing XAMPP MySQL service. It will not stop, delete, or recreate your database.',
    buttons: ['Continue', 'Cancel'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  });

  if (confirmation.response !== 0) {
    throw new Error('MySQL is not running. Startup was cancelled.');
  }

  const elevateScript = path.join(__dirname, 'elevate-start-mysql.ps1');
  log('[xampp] Requesting MySQL start with administrator permission.');
  result = await runPowerShell(
    elevateScript,
    ['-StartScript', startScript, ...baseArgs],
    150000
  );

  if (result.code === 0 && (await waitForPort(currentConfig.db.host, currentConfig.db.port, 15000))) {
    log('[xampp] MySQL is running.');
    return true;
  }

  throw new Error(
    result.stderr.trim() ||
      'MySQL could not be started. Open XAMPP Control Panel, start MySQL, then retry.'
  );
}

async function ensureDatabase(currentConfig, { interactive = true } = {}) {
  const status = await getServiceStatus(currentConfig);
  log(
    `[services] MySQL: ${status.mysql ? 'running' : 'stopped'} ` +
      `(port ${status.mysqlPortOpen ? 'open' : 'closed'}), Apache: ${status.apache ? 'running' : 'stopped'}`
  );

  if (status.mysqlPortOpen) return true;

  if (status.mysql) {
    throw new Error(
      `MySQL/MariaDB is running but is not accepting connections on ${currentConfig.db.host}:${currentConfig.db.port}. Check DB_PORT and DB_HOST in your UniMeal settings.`
    );
  }

  if (!isLocalHost(currentConfig.db.host)) {
    throw new Error(
      `The database server at ${currentConfig.db.host}:${currentConfig.db.port} is not reachable. Start that server, then retry.`
    );
  }

  if (IS_SMOKE || !interactive) {
    throw new Error('MySQL/MariaDB is not running.');
  }

  const answer = await dialog.showMessageBox(splashWindow || mainWindow || undefined, {
    type: 'warning',
    title: 'MySQL/MariaDB is not running',
    message: 'UniMeal needs your existing XAMPP MySQL/MariaDB database.',
    detail:
      'Start MySQL now? UniMeal only starts the service. Your existing database, tables, and data will not be changed. Apache is not required because this project uses a Node.js backend.',
    buttons: ['Start MySQL', 'Quit'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  });

  if (answer.response !== 0) {
    throw new Error('MySQL/MariaDB is not running. Startup was cancelled.');
  }

  await startMySQL(currentConfig);
  return true;
}

function backendErrorText() {
  return backendLogs.slice(-25).join('\n').trim();
}

async function startBackend(currentConfig, port) {
  if (backendProcess) {
    log('[api] Stopping previous API process.');
    stopBackend();
    await delay(500);
  }

  const serverEntry = path.join(engineDir, 'src', 'server.js');
  const frontendDir = path.join(engineDir, 'public');
  if (!fs.existsSync(serverEntry)) {
    throw new Error(`The bundled API is missing (${serverEntry}). Run "npm run prepare-engine".`);
  }
  if (!fs.existsSync(path.join(frontendDir, 'index.html'))) {
    throw new Error('The bundled frontend is missing. Run "npm run build:frontend".');
  }

  backendLogs = [];
  const childEnv = {
    ...process.env,
    ...currentConfig.env,
    ELECTRON_RUN_AS_NODE: '1',
    NODE_ENV: 'production',
    PORT: String(port),
    CLIENT_URL: `http://localhost:${port},http://127.0.0.1:${port}`,
    SERVE_FRONTEND_DIR: frontendDir,
    DESKTOP_APP: '1',
  };

  log(`[api] Starting backend on port ${port}.`);
  const child = spawn(process.execPath, [serverEntry], {
    cwd: engineDir,
    env: childEnv,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  backendProcess = child;

  child.stdout.on('data', (data) => {
    for (const line of data.toString().split(/\r?\n/)) {
      if (!line.trim()) continue;
      backendLogs.push(line);
      if (backendLogs.length > 200) backendLogs.shift();
      log('[api]', line);
    }
  });

  child.stderr.on('data', (data) => {
    for (const line of data.toString().split(/\r?\n/)) {
      if (!line.trim()) continue;
      backendLogs.push(line);
      if (backendLogs.length > 200) backendLogs.shift();
      log('[api:error]', line);
    }
  });

  child.on('exit', (code, signal) => {
    log(`[api] Backend exited (code=${code}, signal=${signal || 'none'}).`);
    if (backendProcess === child) backendProcess = null;
    if (!quitting && !IS_SMOKE && mainWindow && !errorWindow) {
      showErrorWindow(new Error(`The UniMeal service stopped unexpectedly (code ${code}).`));
    }
  });

  const deadline = Date.now() + 40000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(backendErrorText() || `The API exited during startup (code ${child.exitCode}).`);
    }
    try {
      const health = await httpGetJson(`http://localhost:${port}/api/health`, 1500);
      if (health?.success) {
        log('[api] Health check passed.');
        return;
      }
    } catch {
      // Keep waiting until the deadline.
    }
    await delay(500);
  }

  throw new Error(backendErrorText() || 'The API did not become ready in time.');
}

function stopBackend() {
  if (!backendProcess) return;
  const child = backendProcess;
  backendProcess = null;
  try {
    child.kill();
  } catch {
    // Ignore.
  }
  setTimeout(() => {
    try {
      child.kill('SIGKILL');
    } catch {
      // Already stopped.
    }
  }, 4000).unref();
}

function setSplashStatus(text) {
  if (!splashWindow || splashWindow.isDestroyed()) return;
  splashWindow.webContents
    .executeJavaScript(
      `(() => { const el = document.getElementById('status'); if (el) el.textContent = ${JSON.stringify(text)}; })();`
    )
    .catch(() => {});
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 480,
    height: 330,
    frame: false,
    resizable: false,
    movable: true,
    show: true,
    center: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#0b2545',
    icon: path.join(desktopDir, 'assets', 'icon-256.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  splashWindow.loadFile(path.join(__dirname, 'splash.html'));
  splashWindow.on('closed', () => {
    splashWindow = null;
  });
}

function resolveAppUrl(port) {
  if (config?.cloudAppUrl) return config.cloudAppUrl;
  return `http://localhost:${port}/`;
}

function isAppOrigin(url) {
  try {
    if (config?.cloudAppUrl) {
      return new URL(url).origin === new URL(config.cloudAppUrl).origin;
    }
    if (!appPort) return false;
    const parsed = new URL(url);
    return (
      parsed.port === String(appPort) &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

function configurePermissions() {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const allowed = permission === 'media' && isAppOrigin(webContents.getURL());
    if (!allowed) log(`[security] Denied permission "${permission}".`);
    callback(allowed);
  });

  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    return permission === 'media' && isAppOrigin(requestingOrigin);
  });
}

function attachWindowSecurity(window) {
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    if (!isAppOrigin(url)) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });
}

function createMainWindow(port, { show = true } = {}) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    backgroundColor: '#0b2545',
    title: 'UniMeal',
    icon: path.join(desktopDir, 'assets', 'icon-256.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  attachWindowSecurity(mainWindow);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(resolveAppUrl(port));
  return mainWindow;
}

async function openMainWindow(port) {
  const targetUrl = resolveAppUrl(port);
  const window = mainWindow || createMainWindow(port);
  if (window.webContents.getURL() !== targetUrl) {
    window.loadURL(targetUrl);
  }

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The UniMeal window did not load in time.')), 45000);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    if (window.webContents.isLoading()) {
      window.webContents.once('did-finish-load', done);
      window.webContents.once('did-fail-load', (event, code, description) => {
        clearTimeout(timer);
        reject(new Error(`The UniMeal window failed to load (${code} ${description}).`));
      });
    } else {
      done();
    }
  });

  if (IS_SMOKE) return window;

  const remainingSplash = MIN_SPLASH_MS - (Date.now() - bootStartedAt);
  if (remainingSplash > 0) await delay(remainingSplash);

  if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
  window.show();
  window.focus();
  startHealthMonitor();
  return window;
}

function friendlyMessage(error) {
  const message = String(error?.message || error || '');
  if (/Access denied/i.test(message)) {
    return 'The database rejected the login. Check DB_USER and DB_PASSWORD in your UniMeal settings.';
  }
  if (/Unknown database/i.test(message)) {
    return 'The configured database was not found. UniMeal does not create or overwrite databases automatically.';
  }
  if (/not running|could not connect|not reachable|ECONNREFUSED/i.test(message)) {
    return 'UniMeal could not connect to your XAMPP MySQL/MariaDB database.';
  }
  if (/window did not load|failed to load/i.test(message)) {
    return 'UniMeal started but the interface could not be loaded.';
  }
  if (/API exited|API did not|service stopped|missing/i.test(message)) {
    return 'The UniMeal background service could not start.';
  }
  return 'UniMeal could not start.';
}

function sanitizeDetail(text) {
  if (!text) return '';
  let safe = String(text);
  if (config?.db?.password) {
    safe = safe.split(config.db.password).join('********');
  }
  return safe.slice(-5000);
}

async function showErrorWindow(error) {
  if (IS_SMOKE) {
    log('[startup] Error:', error?.stack || error?.message || String(error));
    console.error('SMOKE_ERROR', error?.message || String(error));
    return;
  }

  if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();

  const status = config ? await getServiceStatus(config).catch(() => null) : null;
  lastErrorPayload = {
    message: friendlyMessage(error),
    detail: sanitizeDetail(error?.message || String(error)),
    backendLog: sanitizeDetail(backendErrorText()),
    logPath: logFile,
    services: status
      ? {
          mysql: Boolean(status.mysql),
          apache: Boolean(status.apache),
          host: status.host,
          port: status.port,
        }
      : null,
    xamppFound: Boolean(config?.xampp),
  };

  if (errorWindow && !errorWindow.isDestroyed()) {
    errorWindow.webContents.send('app:error', lastErrorPayload);
    errorWindow.show();
    errorWindow.focus();
    return;
  }

  errorWindow = new BrowserWindow({
    width: 720,
    height: 600,
    minWidth: 620,
    minHeight: 520,
    show: false,
    title: 'UniMeal - Startup problem',
    backgroundColor: '#0b2545',
    icon: path.join(desktopDir, 'assets', 'icon-256.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  attachWindowSecurity(errorWindow);
  errorWindow.on('closed', () => {
    errorWindow = null;
  });
  errorWindow.once('ready-to-show', () => {
    errorWindow.show();
    errorWindow.focus();
  });
  await errorWindow.loadFile(path.join(__dirname, 'error.html'));
  errorWindow.webContents.send('app:error', lastErrorPayload);
}

function startHealthMonitor() {
  if (IS_SMOKE || config?.cloudAppUrl) return;
  if (healthTimer) clearInterval(healthTimer);
  healthFailures = 0;
  healthTimer = setInterval(async () => {
    if (quitting || !config || !backendProcess) return;
    const reachable = await canConnect(config.db.host, config.db.port, 1200);
    if (reachable) {
      healthFailures = 0;
      return;
    }
    healthFailures += 1;
    log(`[health] MySQL connectivity check failed (${healthFailures}/3).`);
    if (healthFailures >= 3) {
      clearInterval(healthTimer);
      healthTimer = null;
      await showErrorWindow(
        new Error('Lost connection to MySQL/MariaDB. Start the database service, then retry.')
      );
    }
  }, 15000);
}

async function bootstrap({ interactive = true } = {}) {
  if (booting) return;
  booting = true;
  bootStartedAt = Date.now();

  try {
    if (healthTimer) {
      clearInterval(healthTimer);
      healthTimer = null;
    }

    config = loadConfig();
    log(
      `[startup] Packaged=${app.isPackaged} engine=${engineDir} db=${config.db.host}:${config.db.port}/${config.db.database} xampp=${config.xampp ? config.xampp.dir : 'not found'}`
    );

    if (config.cloudAppUrl) {
      setSplashStatus('Connecting to the UniMeal cloud service...');
      appPort = null;
      log(`[startup] Cloud mode: ${config.cloudAppUrl}`);
    } else {
      setSplashStatus('Checking the XAMPP database service...');
      await ensureDatabase(config, { interactive });

      setSplashStatus('Starting the UniMeal service...');
      appPort = await findFreePort(PREFERRED_PORT);
      log(`[startup] Selected application port ${appPort}.`);
      await startBackend(config, appPort);
    }

    setSplashStatus('Loading your workspace...');
    await openMainWindow(appPort);

    if (errorWindow && !errorWindow.isDestroyed()) errorWindow.close();
    lastErrorPayload = null;
  } catch (error) {
    log('[startup] Failed:', error?.stack || error?.message || String(error));
    await showErrorWindow(error);
  } finally {
    booting = false;
  }
}

async function runSmokeTest() {
  bootStartedAt = Date.now();
  try {
    config = loadConfig();
    let health = { success: true, data: { status: 'cloud' } };
    if (config.cloudAppUrl) {
      log(`[smoke] Cloud mode ${config.cloudAppUrl}`);
      appPort = null;
    } else {
      log(`[smoke] DB ${config.db.host}:${config.db.port}/${config.db.database}`);
      await ensureDatabase(config, { interactive: false });
      appPort = await findFreePort(PREFERRED_PORT);
      await startBackend(config, appPort);

      health = await httpGetJson(`http://localhost:${appPort}/api/health`, 5000);
      if (!health?.success) throw new Error('Health endpoint returned an invalid response.');
    }

    const window = createMainWindow(appPort, { show: false });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Smoke window load timed out.')), 30000);
      window.webContents.once('did-finish-load', () => {
        clearTimeout(timer);
        resolve();
      });
      window.webContents.once('did-fail-load', (event, code, description) => {
        clearTimeout(timer);
        reject(new Error(`Smoke window failed to load (${code} ${description}).`));
      });
    });

    await delay(2000);
    const title = await window.webContents.executeJavaScript('document.title');
    const rendered = await window.webContents.executeJavaScript(
      "Boolean(document.querySelector('#root') && document.querySelector('#root').children.length)"
    );
    const marker = JSON.stringify({ title, rendered, port: appPort, health: health.data?.status });
    log(`[smoke] OK ${marker}`);
    console.log(`SMOKE_OK ${marker}`);

    quitting = true;
    stopBackend();
    await delay(300);
    app.exit(0);
  } catch (error) {
    log('[smoke] Failed:', error?.stack || error?.message || String(error));
    console.error(`SMOKE_ERROR ${error?.message || String(error)}`);
    quitting = true;
    stopBackend();
    await delay(300);
    app.exit(1);
  }
}

function registerIpc() {
  ipcMain.handle('app:get-error', () => lastErrorPayload);
  ipcMain.handle('app:retry', async () => {
    if (errorWindow && !errorWindow.isDestroyed()) {
      errorWindow.close();
      errorWindow = null;
    }
    await bootstrap({ interactive: true });
    return true;
  });
  ipcMain.handle('app:start-mysql', async () => {
    try {
      const currentConfig = config || loadConfig();
      config = currentConfig;
      if (currentConfig.cloudAppUrl) return { ok: true, cloud: true };
      await startMySQL(currentConfig);
      if (errorWindow && !errorWindow.isDestroyed()) {
        errorWindow.close();
        errorWindow = null;
      }
      await bootstrap({ interactive: false });
      return { ok: true };
    } catch (error) {
      log('[xampp] Start MySQL failed:', error?.message || String(error));
      await showErrorWindow(error);
      return { ok: false, message: friendlyMessage(error) };
    }
  });
  ipcMain.handle('app:open-logs', async () => {
    if (logFile) await shell.openPath(path.dirname(logFile));
  });
  ipcMain.handle('app:quit', () => {
    quitting = true;
    app.quit();
  });
  ipcMain.handle('app:status', async () => (config ? getServiceStatus(config) : null));
}

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const window = mainWindow || errorWindow;
    if (window) {
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
    }
  });

  app.whenReady().then(async () => {
    initLogs();
    Menu.setApplicationMenu(null);
    configurePermissions();
    registerIpc();

    if (IS_SMOKE) {
      await runSmokeTest();
      return;
    }

    createSplashWindow();
    await delay(250);
    await bootstrap({ interactive: true });
  });

  app.on('window-all-closed', () => {
    if (!IS_SMOKE) app.quit();
  });

  app.on('before-quit', () => {
    quitting = true;
    if (healthTimer) clearInterval(healthTimer);
    stopBackend();
  });

  app.on('web-contents-created', (event, contents) => {
    contents.on('will-attach-webview', (attachEvent) => attachEvent.preventDefault());
  });

  process.on('uncaughtException', (error) => {
    log('[fatal] Uncaught exception:', error?.stack || String(error));
  });
  process.on('unhandledRejection', (error) => {
    log('[fatal] Unhandled rejection:', error?.stack || String(error));
  });
}
