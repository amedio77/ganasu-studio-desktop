/**
 * Python Embeddable 설정 스크립트
 *
 * Windows용 Python Embeddable 패키지를 다운로드하고
 * 필요한 패키지를 설치합니다.
 *
 * 사용법: node scripts/setup-python-embedded.js
 */

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const AdmZip = require('adm-zip');

// 설정
const PYTHON_VERSION = '3.11.9';
const PYTHON_EMBED_URL = `https://www.python.org/ftp/python/${PYTHON_VERSION}/python-${PYTHON_VERSION}-embed-amd64.zip`;
const GET_PIP_URL = 'https://bootstrap.pypa.io/get-pip.py';

const EMBED_DIR = path.join(__dirname, '..', 'python-embedded');
const DOWNLOAD_DIR = path.join(__dirname, '..', 'temp-download');

// 유틸리티 함수
function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    console.log(`Downloading: ${url}`);
    const file = fs.createWriteStream(dest);
    const protocol = url.startsWith('https') ? https : http;

    protocol.get(url, (response) => {
      // Handle redirects
      if (response.statusCode === 301 || response.statusCode === 302) {
        file.close();
        fs.unlinkSync(dest);
        return downloadFile(response.headers.location, dest).then(resolve).catch(reject);
      }

      if (response.statusCode !== 200) {
        reject(new Error(`Failed to download: ${response.statusCode}`));
        return;
      }

      const totalSize = parseInt(response.headers['content-length'], 10);
      let downloadedSize = 0;

      response.on('data', (chunk) => {
        downloadedSize += chunk.length;
        if (totalSize) {
          const percent = Math.round((downloadedSize / totalSize) * 100);
          process.stdout.write(`\rProgress: ${percent}% (${(downloadedSize / 1024 / 1024).toFixed(1)}MB)`);
        }
      });

      response.pipe(file);

      file.on('finish', () => {
        file.close();
        console.log('\nDownload complete!');
        resolve();
      });
    }).on('error', (err) => {
      fs.unlink(dest, () => {});
      reject(err);
    });
  });
}

async function main() {
  console.log('===========================================');
  console.log('  Python Embeddable Setup for Ganasu Studio');
  console.log('===========================================\n');

  // 1. 디렉토리 준비
  console.log('[1/6] Preparing directories...');
  ensureDir(DOWNLOAD_DIR);

  // 기존 설치 제거
  if (fs.existsSync(EMBED_DIR)) {
    console.log('Removing existing python-embedded directory...');
    fs.rmSync(EMBED_DIR, { recursive: true, force: true });
  }
  ensureDir(EMBED_DIR);

  // 2. Python Embeddable 다운로드
  console.log('\n[2/6] Downloading Python Embeddable...');
  const pythonZipPath = path.join(DOWNLOAD_DIR, 'python-embed.zip');

  if (!fs.existsSync(pythonZipPath)) {
    await downloadFile(PYTHON_EMBED_URL, pythonZipPath);
  } else {
    console.log('Using cached Python zip file');
  }

  // 3. 압축 해제
  console.log('\n[3/6] Extracting Python...');
  const zip = new AdmZip(pythonZipPath);
  zip.extractAllTo(EMBED_DIR, true);
  console.log('Extraction complete!');

  // 4. python311._pth 수정 (import site 활성화)
  console.log('\n[4/6] Configuring Python paths...');
  const pthFile = path.join(EMBED_DIR, `python311._pth`);
  if (fs.existsSync(pthFile)) {
    let pthContent = fs.readFileSync(pthFile, 'utf8');
    // 'import site' 주석 해제
    pthContent = pthContent.replace('#import site', 'import site');
    // Lib\site-packages 추가
    if (!pthContent.includes('Lib\\site-packages')) {
      pthContent += '\nLib\\site-packages\n';
    }
    fs.writeFileSync(pthFile, pthContent);
    console.log('Updated python311._pth');
  }

  // 5. get-pip.py 다운로드 및 실행
  console.log('\n[5/6] Installing pip...');
  const getPipPath = path.join(DOWNLOAD_DIR, 'get-pip.py');

  if (!fs.existsSync(getPipPath)) {
    await downloadFile(GET_PIP_URL, getPipPath);
  }

  const pythonExe = path.join(EMBED_DIR, 'python.exe');

  try {
    console.log('Running get-pip.py...');
    execSync(`"${pythonExe}" "${getPipPath}"`, {
      cwd: EMBED_DIR,
      stdio: 'inherit'
    });
    console.log('pip installed successfully!');
  } catch (error) {
    console.error('Failed to install pip:', error.message);
    process.exit(1);
  }

  // 6. 필요한 패키지 설치
  console.log('\n[6/6] Installing required packages...');
  const pipExe = path.join(EMBED_DIR, 'Scripts', 'pip.exe');

  const packages = ['moviepy', 'Pillow', 'numpy'];

  for (const pkg of packages) {
    console.log(`\nInstalling ${pkg}...`);
    try {
      execSync(`"${pipExe}" install ${pkg} --no-warn-script-location`, {
        cwd: EMBED_DIR,
        stdio: 'inherit'
      });
    } catch (error) {
      console.error(`Failed to install ${pkg}:`, error.message);
      process.exit(1);
    }
  }

  // 완료
  console.log('\n===========================================');
  console.log('  Setup Complete!');
  console.log('===========================================');
  console.log(`\nPython embedded directory: ${EMBED_DIR}`);

  // 크기 계산
  const getDirSize = (dir) => {
    let size = 0;
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const file of files) {
      const filePath = path.join(dir, file.name);
      if (file.isDirectory()) {
        size += getDirSize(filePath);
      } else {
        size += fs.statSync(filePath).size;
      }
    }
    return size;
  };

  const totalSize = getDirSize(EMBED_DIR);
  console.log(`Total size: ${(totalSize / 1024 / 1024).toFixed(1)} MB`);

  // 정리
  console.log('\nCleaning up temporary files...');
  // fs.rmSync(DOWNLOAD_DIR, { recursive: true, force: true });
  console.log('Done! (temp files kept for caching)');
}

main().catch((error) => {
  console.error('Setup failed:', error);
  process.exit(1);
});
