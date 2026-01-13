/**
 * PythonService - MoviePy 기반 모션 비디오 생성 서비스
 *
 * FFmpeg zoompan의 정수 픽셀 문제를 해결하기 위해
 * PIL LANCZOS 서브픽셀 보간을 사용하는 Python/MoviePy 활용
 */

import { PythonShell, Options } from 'python-shell';
import * as path from 'path';
import * as fs from 'fs';
import { app } from 'electron';
import { execSync } from 'child_process';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';

export interface SubtitleInput {
  text: string;
  duration: number;
  audioPath?: string;  // 자막별 오디오 파일 경로 (선택)
}

export interface SceneInput {
  imagePath: string;
  duration: number;
  motionType: string;
  motionIntensity?: number;   // 사용자 정의 강도 (0.01 ~ 0.5)
  motionFrequency?: number;   // 사용자 정의 주파수 (0.1 ~ 15)
  subtitles?: SubtitleInput[];  // 자막 데이터 (오디오 경로 포함)
}

export interface MotionVideoOptions {
  width: number;
  height: number;
  fps: number;
  gpuAcceleration?: 'auto' | 'gpu' | 'cpu';  // GPU 가속 옵션
}

export interface ProgressInfo {
  progress: number;
  stage: string;
}

// Python 환경 상태 상세 정보
export interface PythonEnvironmentStatus {
  pythonAvailable: boolean;
  pythonVersion?: string;
  pythonPath?: string;
  usingEmbeddedPython: boolean;  // 번들 Python 사용 여부
  moviepyInstalled: boolean;
  moviepyVersion?: string;
  pillowInstalled: boolean;
  pillowVersion?: string;
  numpyInstalled: boolean;
  numpyVersion?: string;
  ffmpegAvailable: boolean;
  nvencAvailable: boolean;
  allRequirementsMet: boolean;
  missingPackages: string[];
  installCommand?: string;
  scriptPath: string;
}

class PythonService {
  private pythonPath: string | null = null;
  private scriptPath: string;
  private embeddedPythonPath: string | null = null;
  private usingEmbeddedPython: boolean = false;
  private ffmpegPath: string;  // FFmpeg 경로 추가

  constructor() {
    // 스크립트 경로 설정
    if (app.isPackaged) {
      // 빌드된 앱에서는 resources 폴더에서 찾음
      this.scriptPath = path.join(process.resourcesPath, 'python', 'motion_generator.py');
      // 번들된 Python 경로
      this.embeddedPythonPath = path.join(process.resourcesPath, 'python-embedded', 'python.exe');
      // 패키지된 앱의 FFmpeg 경로 (app.asar.unpacked 내부)
      this.ffmpegPath = path.join(
        process.resourcesPath,
        'app.asar.unpacked',
        'node_modules',
        '@ffmpeg-installer',
        'win32-x64',
        'ffmpeg.exe'
      );
    } else {
      // 개발 환경에서는 프로젝트 루트에서 찾음
      // __dirname is dist-electron in dev, so we need to go up to project root
      const projectRoot = path.join(__dirname, '..');
      this.scriptPath = path.join(projectRoot, 'python', 'motion_generator.py');
      // 개발 환경 번들 Python 경로
      this.embeddedPythonPath = path.join(projectRoot, 'python-embedded', 'python.exe');
      // 개발 환경 FFmpeg 경로 (ffmpegInstaller.path 사용)
      this.ffmpegPath = ffmpegInstaller.path;
    }

    console.log(`[PythonService] Script path: ${this.scriptPath}`);
    console.log(`[PythonService] Embedded Python path: ${this.embeddedPythonPath}`);
    console.log(`[PythonService] FFmpeg path: ${this.ffmpegPath}`);

    // 초기화 시 Python 경로 찾기
    this.findPythonPath();
  }

  /**
   * Windows에서 Python 경로 찾기
   * 우선순위: 1) 번들 Python, 2) 시스템 Python
   */
  private findPythonPath(): void {
    // 이미 찾은 경우 스킵
    if (this.pythonPath) return;

    const isWindows = process.platform === 'win32';

    // 1. 번들된 Python 확인 (최우선)
    if (this.embeddedPythonPath && fs.existsSync(this.embeddedPythonPath)) {
      try {
        const versionCheck = execSync(`"${this.embeddedPythonPath}" --version`, {
          encoding: 'utf8',
          timeout: 5000
        });
        this.pythonPath = this.embeddedPythonPath;
        this.usingEmbeddedPython = true;
        console.log(`[PythonService] Using embedded Python: ${this.embeddedPythonPath}`);
        console.log(`[PythonService] Version: ${versionCheck.trim()}`);
        return;
      } catch (err) {
        console.warn(`[PythonService] Embedded Python exists but failed to execute:`, err);
      }
    }

    if (isWindows) {
      // 2. Windows: 일반적인 Python 설치 경로들
      const possiblePaths = [
        // Python Launcher
        'py',
        // AppData Local (사용자 설치)
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python313', 'python.exe'),
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python312', 'python.exe'),
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python311', 'python.exe'),
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python310', 'python.exe'),
        path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python39', 'python.exe'),
        // Program Files (시스템 설치)
        'C:\\Python313\\python.exe',
        'C:\\Python312\\python.exe',
        'C:\\Python311\\python.exe',
        'C:\\Python310\\python.exe',
        'C:\\Python39\\python.exe',
        'C:\\Program Files\\Python313\\python.exe',
        'C:\\Program Files\\Python312\\python.exe',
        'C:\\Program Files\\Python311\\python.exe',
        'C:\\Program Files\\Python310\\python.exe',
        // Microsoft Store Python
        path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'python.exe'),
      ];

      // where python 명령으로 찾기 시도
      try {
        const wherePython = execSync('where python', { encoding: 'utf8', timeout: 5000 });
        const paths = wherePython.trim().split('\n').map(p => p.trim()).filter(p => p);
        if (paths.length > 0) {
          possiblePaths.unshift(paths[0]);
        }
      } catch {
        // where 명령 실패 무시
      }

      // 경로 확인
      for (const pythonPath of possiblePaths) {
        if (pythonPath === 'py') {
          // py launcher는 존재 여부만 확인
          try {
            execSync('py --version', { encoding: 'utf8', timeout: 5000 });
            this.pythonPath = 'py';
            this.usingEmbeddedPython = false;
            console.log(`[PythonService] Found Python: py (launcher)`);
            return;
          } catch {
            continue;
          }
        }

        if (fs.existsSync(pythonPath)) {
          this.pythonPath = pythonPath;
          this.usingEmbeddedPython = false;
          console.log(`[PythonService] Found Python: ${pythonPath}`);
          return;
        }
      }
    }

    console.log('[PythonService] Python not found in common locations');
  }

  /**
   * 번들 Python 사용 여부 확인
   */
  isUsingEmbeddedPython(): boolean {
    return this.usingEmbeddedPython;
  }

  /**
   * Python 실행 환경 확인
   */
  async checkPythonEnvironment(): Promise<{ available: boolean; version?: string; error?: string }> {
    // Python 경로 다시 찾기 시도
    if (!this.pythonPath) {
      this.findPythonPath();
    }

    return new Promise((resolve) => {
      console.log(`[PythonService] Checking Python: ${this.pythonPath || 'python'}`);

      // Python 버전 확인을 위한 인라인 스크립트 실행
      const options: Options = {
        mode: 'text' as const,
        pythonPath: this.pythonPath || undefined,
      };

      // -c 옵션으로 인라인 코드 실행
      PythonShell.runString('import sys; print(f"Python {sys.version}")', options).then((results) => {
        console.log(`[PythonService] Python found: ${results?.join('')}`);
        resolve({ available: true, version: results?.join('') || 'unknown' });
      }).catch((err) => {
        console.log(`[PythonService] Python check failed: ${err.message}`);
        // python3로 재시도
        PythonShell.runString('import sys; print(f"Python {sys.version}")', { ...options, pythonPath: 'python3' }).then((results) => {
          this.pythonPath = 'python3';
          resolve({ available: true, version: results?.join('') || 'unknown' });
        }).catch(() => {
          resolve({ available: false, error: `Python을 찾을 수 없습니다. Python 3.x를 설치하고 PATH에 추가해주세요.` });
        });
      });
    });
  }

  /**
   * MoviePy 설치 확인 및 버전 반환
   */
  async checkMoviePyInstalled(): Promise<{ installed: boolean; version?: string }> {
    return new Promise((resolve) => {
      const options: Options = {
        mode: 'text' as const,
        pythonPath: this.pythonPath || undefined,
      };

      PythonShell.runString(
        'import moviepy; print(moviepy.__version__)',
        options
      ).then((results) => {
        const version = results?.[0]?.trim();
        console.log(`[PythonService] MoviePy version: ${version}`);
        resolve({ installed: true, version });
      }).catch((err) => {
        console.log(`[PythonService] MoviePy check failed: ${err.message}`);
        resolve({ installed: false });
      });
    });
  }

  /**
   * Pillow (PIL) 설치 확인 및 버전 반환
   */
  async checkPillowInstalled(): Promise<{ installed: boolean; version?: string }> {
    return new Promise((resolve) => {
      const options: Options = {
        mode: 'text' as const,
        pythonPath: this.pythonPath || undefined,
      };

      PythonShell.runString(
        'import PIL; print(PIL.__version__)',
        options
      ).then((results) => {
        const version = results?.[0]?.trim();
        console.log(`[PythonService] Pillow version: ${version}`);
        resolve({ installed: true, version });
      }).catch((err) => {
        console.log(`[PythonService] Pillow check failed: ${err.message}`);
        resolve({ installed: false });
      });
    });
  }

  /**
   * NumPy 설치 확인 및 버전 반환
   */
  async checkNumpyInstalled(): Promise<{ installed: boolean; version?: string }> {
    return new Promise((resolve) => {
      const options: Options = {
        mode: 'text' as const,
        pythonPath: this.pythonPath || undefined,
      };

      PythonShell.runString(
        'import numpy; print(numpy.__version__)',
        options
      ).then((results) => {
        const version = results?.[0]?.trim();
        console.log(`[PythonService] NumPy version: ${version}`);
        resolve({ installed: true, version });
      }).catch((err) => {
        console.log(`[PythonService] NumPy check failed: ${err.message}`);
        resolve({ installed: false });
      });
    });
  }

  /**
   * FFmpeg 사용 가능 여부 확인
   */
  async checkFFmpegAvailable(): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        execSync('ffmpeg -version', { encoding: 'utf8', timeout: 5000, stdio: 'pipe' });
        console.log('[PythonService] FFmpeg is available');
        resolve(true);
      } catch {
        console.log('[PythonService] FFmpeg not found in PATH');
        resolve(false);
      }
    });
  }

  /**
   * NVIDIA NVENC 지원 여부 확인
   */
  async checkNvencAvailable(): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        const result = execSync('ffmpeg -hide_banner -encoders', { encoding: 'utf8', timeout: 5000, stdio: 'pipe' });
        const available = result.includes('h264_nvenc');
        console.log(`[PythonService] NVENC available: ${available}`);
        resolve(available);
      } catch {
        resolve(false);
      }
    });
  }

  /**
   * 단일 이미지로 모션 비디오 생성
   */
  async createMotionClip(
    imagePath: string,
    outputPath: string,
    duration: number,
    motionType: string,
    options: MotionVideoOptions = { width: 1920, height: 1080, fps: 30 }
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      // 스크립트 파일 존재 확인
      if (!fs.existsSync(this.scriptPath)) {
        reject(new Error(`Python script not found: ${this.scriptPath}`));
        return;
      }

      // FFmpeg 경로를 환경변수로 전달 (MoviePy/imageio용)
      console.log(`[PythonService] Using FFmpeg path: ${this.ffmpegPath}`);

      const pythonOptions: Options = {
        mode: 'text' as const,
        pythonPath: this.pythonPath || undefined,
        scriptPath: path.dirname(this.scriptPath),
        args: [
          'single',
          imagePath,
          outputPath,
          duration.toString(),
          options.fps.toString(),
          options.width.toString(),
          options.height.toString(),
          motionType,
        ],
        env: {
          ...process.env,
          IMAGEIO_FFMPEG_EXE: this.ffmpegPath,  // 인스턴스 FFmpeg 경로 사용
        },
      };

      console.log(`[PythonService] Creating motion clip: ${motionType}`);
      console.log(`[PythonService] Image: ${imagePath}`);
      console.log(`[PythonService] Output: ${outputPath}`);

      PythonShell.run(path.basename(this.scriptPath), pythonOptions).then((results) => {
        const lastLine = results?.[results.length - 1];
        if (lastLine) {
          try {
            const result = JSON.parse(lastLine);
            if (result.success) {
              console.log(`[PythonService] Motion clip created: ${result.output}`);
              resolve(result.output);
            } else {
              reject(new Error(result.error || 'Unknown error'));
            }
          } catch {
            // JSON 파싱 실패시 출력 경로 반환
            resolve(outputPath);
          }
        } else {
          resolve(outputPath);
        }
      }).catch((err) => {
        console.error('[PythonService] Error:', err);
        reject(err);
      });
    });
  }

  /**
   * 여러 씬을 연결하여 최종 비디오 생성
   * @param onProgress 진행률 콜백 (JSON 형식: { progress: number, stage: string })
   */
  async createBatchMotionVideo(
    scenes: SceneInput[],
    outputPath: string,
    options: MotionVideoOptions = { width: 1920, height: 1080, fps: 30, gpuAcceleration: 'auto' },
    onProgress?: (info: ProgressInfo) => void
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!fs.existsSync(this.scriptPath)) {
        reject(new Error(`Python script not found: ${this.scriptPath}`));
        return;
      }

      // 출력 디렉토리 확인 및 생성
      const outputDir = path.dirname(outputPath);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
        console.log(`[PythonService] Created output directory: ${outputDir}`);
      }

      // 씬 데이터를 임시 파일로 저장 (Windows 명령줄 길이 제한 회피)
      const tempDir = path.dirname(outputPath);
      const scenesFilePath = path.join(tempDir, `scenes_${Date.now()}.json`);
      fs.writeFileSync(scenesFilePath, JSON.stringify(scenes), 'utf-8');
      console.log(`[PythonService] Scenes data saved to: ${scenesFilePath}`);

      const gpuMode = options.gpuAcceleration || 'auto';

      // FFmpeg 경로를 환경변수로 전달 (MoviePy/imageio용)
      console.log(`[PythonService] Using FFmpeg path: ${this.ffmpegPath}`);

      const pythonOptions: Options = {
        mode: 'text' as const,
        pythonPath: this.pythonPath || undefined,
        scriptPath: path.dirname(this.scriptPath),
        args: [
          'batch-file',  // 파일에서 읽는 모드
          scenesFilePath,  // JSON 파일 경로
          outputPath,
          options.fps.toString(),
          options.width.toString(),
          options.height.toString(),
          gpuMode,  // GPU 가속 옵션 전달
        ],
        env: {
          ...process.env,
          IMAGEIO_FFMPEG_EXE: this.ffmpegPath,  // 인스턴스 FFmpeg 경로 사용
        },
      };

      console.log(`[PythonService] Creating batch motion video with ${scenes.length} scenes (GPU: ${gpuMode})`);
      console.log(`[PythonService] Python path: ${this.pythonPath}`);
      console.log(`[PythonService] Script path: ${this.scriptPath}`);
      console.log(`[PythonService] Script dir: ${path.dirname(this.scriptPath)}`);
      console.log(`[PythonService] Output path: ${outputPath}`);
      console.log(`[PythonService] Scenes file: ${scenesFilePath}`);

      // 스트리밍 모드로 PythonShell 실행하여 진행률 캡처
      const pyshell = new PythonShell(path.basename(this.scriptPath), pythonOptions);

      // stdout 메시지 처리 (진행률 JSON)
      pyshell.on('message', (message: string) => {
        console.log(`[PythonService] Python message: ${message}`);
        try {
          const data = JSON.parse(message);

          // 진행률 메시지
          if (typeof data.progress === 'number' && data.stage) {
            if (onProgress) {
              onProgress({ progress: data.progress, stage: data.stage });
            }
          }

          // 완료 메시지
          if (data.success !== undefined) {
            if (data.success) {
              console.log(`[PythonService] Batch video created: ${data.output}`);
            }
          }
        } catch {
          // JSON이 아닌 일반 로그 무시
        }
      });

      // stderr 로그 수집
      const stderrLogs: string[] = [];
      pyshell.on('stderr', (stderr: string) => {
        console.log(`[PythonService] Python stderr: ${stderr}`);
        stderrLogs.push(stderr);
      });

      // 에러 처리
      pyshell.on('error', (err: Error) => {
        console.error('[PythonService] Python error:', err);
        console.error('[PythonService] stderr logs:', stderrLogs.join('\n'));
        reject(new Error(`Python error: ${err.message}\nStderr: ${stderrLogs.slice(-10).join('\n')}`));
      });

      // 종료 처리
      pyshell.on('close', () => {
        console.log('[PythonService] Python process closed');
        console.log('[PythonService] Final stderr:', stderrLogs.join('\n'));
        // 출력 파일 존재 확인
        if (fs.existsSync(outputPath)) {
          resolve(outputPath);
        } else {
          const errorDetail = stderrLogs.length > 0
            ? `\nPython output:\n${stderrLogs.slice(-15).join('\n')}`
            : '\nNo Python output captured';
          reject(new Error(`Output file not created${errorDetail}`));
        }
      });
    });
  }

  /**
   * Python 환경 상태 체크 (UI용) - 기존 호환성 유지
   */
  async getStatus(): Promise<{
    pythonAvailable: boolean;
    moviepyInstalled: boolean;
    pythonVersion?: string;
    scriptPath: string;
  }> {
    const pythonCheck = await this.checkPythonEnvironment();
    const moviepyCheck = pythonCheck.available ? await this.checkMoviePyInstalled() : { installed: false };

    return {
      pythonAvailable: pythonCheck.available,
      moviepyInstalled: moviepyCheck.installed,
      pythonVersion: pythonCheck.version,
      scriptPath: this.scriptPath,
    };
  }

  /**
   * Python 환경 상세 상태 체크 (설정 위저드용)
   */
  async getDetailedStatus(): Promise<PythonEnvironmentStatus> {
    const pythonCheck = await this.checkPythonEnvironment();

    // Python이 없으면 나머지 체크 스킵
    if (!pythonCheck.available) {
      return {
        pythonAvailable: false,
        pythonPath: undefined,
        usingEmbeddedPython: false,
        moviepyInstalled: false,
        pillowInstalled: false,
        numpyInstalled: false,
        ffmpegAvailable: false,
        nvencAvailable: false,
        allRequirementsMet: false,
        missingPackages: ['Python 3.x'],
        installCommand: this.getInstallInstructions(['python']),
        scriptPath: this.scriptPath,
      };
    }

    // 병렬로 모든 패키지 체크
    const [moviepyCheck, pillowCheck, numpyCheck, ffmpegCheck, nvencCheck] = await Promise.all([
      this.checkMoviePyInstalled(),
      this.checkPillowInstalled(),
      this.checkNumpyInstalled(),
      this.checkFFmpegAvailable(),
      this.checkNvencAvailable(),
    ]);

    // 누락된 패키지 목록 생성
    const missingPackages: string[] = [];
    if (!moviepyCheck.installed) missingPackages.push('moviepy');
    if (!pillowCheck.installed) missingPackages.push('Pillow');
    if (!numpyCheck.installed) missingPackages.push('numpy');

    const allRequirementsMet = missingPackages.length === 0;

    return {
      pythonAvailable: true,
      pythonVersion: pythonCheck.version,
      pythonPath: this.pythonPath || undefined,
      usingEmbeddedPython: this.usingEmbeddedPython,
      moviepyInstalled: moviepyCheck.installed,
      moviepyVersion: moviepyCheck.version,
      pillowInstalled: pillowCheck.installed,
      pillowVersion: pillowCheck.version,
      numpyInstalled: numpyCheck.installed,
      numpyVersion: numpyCheck.version,
      ffmpegAvailable: ffmpegCheck,
      nvencAvailable: nvencCheck,
      allRequirementsMet,
      missingPackages,
      installCommand: missingPackages.length > 0
        ? this.getInstallInstructions(missingPackages)
        : undefined,
      scriptPath: this.scriptPath,
    };
  }

  /**
   * 패키지 설치 명령어 생성
   */
  private getInstallInstructions(missingPackages: string[]): string {
    if (missingPackages.includes('python') || missingPackages.includes('Python 3.x')) {
      return 'Python 3.x를 https://www.python.org/downloads/ 에서 다운로드하세요.\n설치 시 "Add Python to PATH" 옵션을 체크하세요.';
    }

    const pipPackages = missingPackages.join(' ');
    return `pip install ${pipPackages}`;
  }

  /**
   * requirements.txt 경로 반환
   */
  getRequirementsPath(): string {
    if (app.isPackaged) {
      return path.join(process.resourcesPath, 'python', 'requirements.txt');
    } else {
      const projectRoot = path.join(__dirname, '..');
      return path.join(projectRoot, 'python', 'requirements.txt');
    }
  }

  /**
   * pip install -r requirements.txt 실행
   */
  async installRequirements(): Promise<{ success: boolean; output: string; error?: string }> {
    return new Promise((resolve) => {
      const requirementsPath = this.getRequirementsPath();

      if (!fs.existsSync(requirementsPath)) {
        resolve({
          success: false,
          output: '',
          error: `requirements.txt를 찾을 수 없습니다: ${requirementsPath}`
        });
        return;
      }

      const pythonCmd = this.pythonPath || 'python';
      const command = `"${pythonCmd}" -m pip install -r "${requirementsPath}"`;

      console.log(`[PythonService] Installing requirements: ${command}`);

      try {
        const output = execSync(command, { encoding: 'utf8', timeout: 300000 }); // 5분 타임아웃
        console.log(`[PythonService] Requirements installed successfully`);
        resolve({ success: true, output });
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        console.error(`[PythonService] Failed to install requirements: ${error}`);
        resolve({ success: false, output: '', error });
      }
    });
  }
}

export const pythonService = new PythonService();
