const fs = require('fs');
const path = require('path');

const desktopDir = path.resolve(__dirname, '..');
const projectRoot = path.resolve(desktopDir, '..');
const backendDir = path.join(projectRoot, 'backend');
const frontendDist = path.join(projectRoot, 'frontend', 'dist');
const engineDir = path.join(desktopDir, 'engine');

function fail(message) {
  console.error(`[prepare-engine] ${message}`);
  process.exit(1);
}

function copy(source, destination) {
  if (!fs.existsSync(source)) fail(`Missing required path: ${source}`);
  fs.cpSync(source, destination, { recursive: true, force: true });
}

if (!fs.existsSync(path.join(frontendDist, 'index.html'))) {
  fail('frontend/dist is missing. Run "npm run build:frontend" first.');
}

if (!fs.existsSync(path.join(backendDir, '.env'))) {
  fail('backend/.env is missing. Create it from backend/.env.example before building.');
}

const envContents = fs.readFileSync(path.join(backendDir, '.env'), 'utf8');
for (const key of ['DB_HOST', 'DB_USER', 'DB_NAME', 'JWT_SECRET', 'QR_SECRET']) {
  const match = envContents.match(new RegExp(`^${key}=(.*)$`, 'm'));
  if (!match || !match[1].trim()) {
    fail(`backend/.env is missing a value for ${key}.`);
  }
}

fs.rmSync(engineDir, { recursive: true, force: true });
fs.mkdirSync(engineDir, { recursive: true });

copy(path.join(backendDir, 'src'), path.join(engineDir, 'src'));
copy(path.join(backendDir, 'package.json'), path.join(engineDir, 'package.json'));
if (fs.existsSync(path.join(backendDir, 'package-lock.json'))) {
  copy(path.join(backendDir, 'package-lock.json'), path.join(engineDir, 'package-lock.json'));
}
copy(path.join(backendDir, '.env'), path.join(engineDir, '.env'));

if (fs.existsSync(path.join(backendDir, '.env.example'))) {
  copy(path.join(backendDir, '.env.example'), path.join(engineDir, '.env.example'));
}

if (!fs.existsSync(path.join(backendDir, 'node_modules', 'express'))) {
  fail('backend/node_modules is missing. Run "npm install" inside backend first.');
}
copy(path.join(backendDir, 'node_modules'), path.join(engineDir, 'node_modules'));

copy(frontendDist, path.join(engineDir, 'public'));

console.log('[prepare-engine] Production engine prepared:');
console.log(`  backend:  ${path.join(engineDir, 'src')}`);
console.log(`  frontend: ${path.join(engineDir, 'public')}`);
console.log(`  env:      ${path.join(engineDir, '.env')}`);
