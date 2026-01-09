/**
 * API Flow Test Runner
 *
 * Node.js에서 직접 실행하여 서비스 레이어 테스트
 * Usage: node scripts/run-api-tests.mjs
 */

import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'fs';
import { execSync, spawn } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');

// Test results
const results = [];

function log(message, type = 'info') {
  const icons = { info: '💡', pass: '✅', fail: '❌', skip: '⏭️', test: '🧪' };
  console.log(`${icons[type] || '📌'} ${message}`);
}

function addResult(test, status, message, duration = null) {
  results.push({ test, status, message, duration });
  log(`${test}: ${message}${duration ? ` (${duration}ms)` : ''}`, status);
}

// ==================== Test: File System ====================

function testFileSystem() {
  log('Testing File System operations...', 'test');
  const start = Date.now();

  const testDir = join(projectRoot, 'test-temp');
  const testFile = join(testDir, 'test.json');

  try {
    // Create directory
    if (!existsSync(testDir)) {
      mkdirSync(testDir, { recursive: true });
    }

    // Write file
    const testData = { test: true, timestamp: Date.now() };
    writeFileSync(testFile, JSON.stringify(testData, null, 2));

    // Read file
    const readData = JSON.parse(readFileSync(testFile, 'utf-8'));

    if (readData.test === true) {
      addResult('File System', 'pass', 'Read/Write works', Date.now() - start);
    } else {
      addResult('File System', 'fail', 'Data mismatch');
    }

    // Cleanup
    rmSync(testDir, { recursive: true, force: true });
  } catch (error) {
    addResult('File System', 'fail', `Error: ${error.message}`);
  }
}

// ==================== Test: FFmpeg ====================

async function testFFmpeg() {
  log('Testing FFmpeg availability...', 'test');
  const start = Date.now();

  try {
    // Check using @ffmpeg-installer
    const ffmpegPath = join(projectRoot, 'node_modules', '@ffmpeg-installer', 'ffmpeg');

    if (existsSync(ffmpegPath)) {
      // Try to import ffmpeg-installer
      try {
        const ffmpegInstaller = await import('@ffmpeg-installer/ffmpeg');
        const ffmpegBinary = ffmpegInstaller.default?.path || ffmpegInstaller.path;

        if (existsSync(ffmpegBinary)) {
          addResult('FFmpeg', 'pass', `Binary found at: ${ffmpegBinary.slice(-50)}`, Date.now() - start);
        } else {
          addResult('FFmpeg', 'fail', 'Binary path not found');
        }
      } catch (e) {
        addResult('FFmpeg', 'fail', `Import error: ${e.message}`);
      }
    } else {
      addResult('FFmpeg', 'fail', 'FFmpeg installer not found');
    }
  } catch (error) {
    addResult('FFmpeg', 'fail', `Error: ${error.message}`);
  }
}

// ==================== Test: Build Output ====================

function testBuildOutput() {
  log('Testing Build Output...', 'test');
  const start = Date.now();

  const distElectron = join(projectRoot, 'dist-electron');
  const mainJs = join(distElectron, 'main.js');
  const preloadJs = join(distElectron, 'preload.js');

  const mainExists = existsSync(mainJs);
  const preloadExists = existsSync(preloadJs);

  if (mainExists && preloadExists) {
    addResult('Build Output', 'pass', 'main.js & preload.js exist', Date.now() - start);
  } else {
    addResult('Build Output', 'fail', `main.js: ${mainExists}, preload.js: ${preloadExists}`);
  }
}

// ==================== Test: Dependencies ====================

function testDependencies() {
  log('Testing Critical Dependencies...', 'test');
  const start = Date.now();

  const criticalDeps = [
    '@google/genai',
    'electron-store',
    'fluent-ffmpeg',
    '@ffmpeg-installer/ffmpeg'
  ];

  const missing = [];

  for (const dep of criticalDeps) {
    const depPath = join(projectRoot, 'node_modules', dep);
    if (!existsSync(depPath)) {
      missing.push(dep);
    }
  }

  if (missing.length === 0) {
    addResult('Dependencies', 'pass', `All ${criticalDeps.length} critical deps installed`, Date.now() - start);
  } else {
    addResult('Dependencies', 'fail', `Missing: ${missing.join(', ')}`);
  }
}

// ==================== Test: TypeScript Compilation ====================

function testTypeScript() {
  log('Testing TypeScript compilation...', 'test');
  const start = Date.now();

  try {
    execSync('npx tsc --noEmit', {
      cwd: projectRoot,
      encoding: 'utf-8',
      timeout: 60000
    });

    addResult('TypeScript', 'pass', 'No type errors', Date.now() - start);
  } catch (error) {
    // Parse error output
    const errorCount = (error.stdout || '').split('error TS').length - 1;
    addResult('TypeScript', 'fail', `${errorCount} type errors found`);
  }
}

// ==================== Test: Environment Variables ====================

function testEnvConfig() {
  log('Testing Environment Configuration...', 'test');
  const start = Date.now();

  const envLocal = join(projectRoot, '.env.local');

  if (existsSync(envLocal)) {
    const content = readFileSync(envLocal, 'utf-8');
    const hasGemini = content.includes('GEMINI_API_KEY') || content.includes('VITE_GEMINI');
    const hasElevenLabs = content.includes('ELEVENLABS') || content.includes('ELEVEN_LABS');

    if (hasGemini || hasElevenLabs) {
      addResult('Environment', 'pass',
        `API keys configured (Gemini: ${hasGemini}, ElevenLabs: ${hasElevenLabs})`,
        Date.now() - start);
    } else {
      addResult('Environment', 'skip', 'No API keys in .env.local');
    }
  } else {
    addResult('Environment', 'skip', '.env.local not found');
  }
}

// ==================== Test: Project Structure ====================

function testProjectStructure() {
  log('Testing Project Structure...', 'test');
  const start = Date.now();

  const requiredFiles = [
    'package.json',
    'tsconfig.json',
    'vite.config.ts',
    'electron/main.ts',
    'electron/preload.ts',
    'electron/services/FFmpegService.ts',
    'electron/services/ProjectService.ts',
    'electron/ipc/api-handlers.ts',
    'electron/ipc/file-handlers.ts',
    'electron/ipc/ffmpeg-handlers.ts',
    'src/App.tsx',
    'src/components/GuideModal.tsx',
    'src/components/SceneEditor.tsx',
    'src/components/ProjectManager.tsx'
  ];

  const missing = [];

  for (const file of requiredFiles) {
    const filePath = join(projectRoot, file);
    if (!existsSync(filePath)) {
      missing.push(file);
    }
  }

  if (missing.length === 0) {
    addResult('Project Structure', 'pass', `All ${requiredFiles.length} required files exist`, Date.now() - start);
  } else {
    addResult('Project Structure', 'fail', `Missing: ${missing.join(', ')}`);
  }
}

// ==================== Test: Component Imports ====================

async function testComponentImports() {
  log('Testing Component Imports in App.tsx...', 'test');
  const start = Date.now();

  const appTsx = join(projectRoot, 'src', 'App.tsx');
  const content = readFileSync(appTsx, 'utf-8');

  const expectedImports = [
    "import { GuideModal } from './components/GuideModal'",
    "import { SceneEditor } from './components/SceneEditor'",
    "import { ProjectManager, ProjectSummary } from './components/ProjectManager'"
  ];

  const missing = expectedImports.filter(imp => !content.includes(imp));

  if (missing.length === 0) {
    addResult('Component Imports', 'pass', 'All extracted components imported correctly', Date.now() - start);
  } else {
    addResult('Component Imports', 'fail', `Missing imports: ${missing.length}`);
  }
}

// ==================== Test: IPC Handler Registration ====================

function testIPCHandlers() {
  log('Testing IPC Handler Registration...', 'test');
  const start = Date.now();

  const mainTs = join(projectRoot, 'electron', 'main.ts');
  const content = readFileSync(mainTs, 'utf-8');

  const expectedHandlers = [
    'registerApiHandlers',
    'registerFileHandlers',
    'registerFFmpegHandlers',
    'setupQueueServiceEvents'
  ];

  const missing = expectedHandlers.filter(h => !content.includes(h));

  if (missing.length === 0) {
    addResult('IPC Handlers', 'pass', 'All handler registrations present', Date.now() - start);
  } else {
    addResult('IPC Handlers', 'fail', `Missing: ${missing.join(', ')}`);
  }
}

// ==================== Main ====================

async function runTests() {
  console.log('');
  console.log('========================================');
  console.log('🧪 Ganasu Studio API Flow Tests');
  console.log('========================================');
  console.log('');

  // Run all tests
  testFileSystem();
  testProjectStructure();
  testComponentImports();
  testIPCHandlers();
  testDependencies();
  testBuildOutput();
  testEnvConfig();
  await testFFmpeg();
  testTypeScript();

  // Summary
  console.log('');
  console.log('========================================');
  console.log('📊 Test Summary');
  console.log('========================================');

  const passed = results.filter(r => r.status === 'pass').length;
  const failed = results.filter(r => r.status === 'fail').length;
  const skipped = results.filter(r => r.status === 'skip').length;

  console.log(`✅ Passed:  ${passed}`);
  console.log(`❌ Failed:  ${failed}`);
  console.log(`⏭️ Skipped: ${skipped}`);
  console.log(`📌 Total:   ${results.length}`);
  console.log('');

  // Exit code
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(console.error);
