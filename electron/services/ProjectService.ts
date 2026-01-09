/**
 * Project Service
 *
 * 프로젝트 저장/로드/관리
 * - 파일 시스템 기반 프로젝트 저장
 * - 자동 저장 지원
 * - 최근 프로젝트 목록
 */

import { app } from 'electron';
import { join } from 'path';
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  rmSync,
  statSync
} from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { logInfo, logError, logDebug, logWarn } from '../utils/logger';

// ==================== 타입 정의 ====================

export interface Project {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  settings: ProjectSettings;
  scenes: Scene[];
}

export interface ProjectSettings {
  style: string;
  voice: string;
  resolution: { width: number; height: number };
  fps: number;
  subtitlesPerScene: string;
  geminiApiKey?: string;
  elevenLabsApiKey?: string;
}

export interface Scene {
  id: string;
  visualPrompt: string;
  imagePath?: string;
  subtitles: Subtitle[];
  motionType: string;
  transitionType: string;
  totalDuration: number;
  status: string;
  selected: boolean;
}

export interface Subtitle {
  id: string;
  text: string;
  duration: number;
  audioPath?: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  sceneCount: number;
  thumbnailPath?: string;
}

export interface ScriptAnalysisResult {
  timestamp: string;
  input: {
    script: string;
    scriptMode: string;
    targetSceneCount: number;
    targetDuration: number;
    subtitlesPerScene: string;
  };
  output: {
    sceneCount: number;
    totalChars: number;
    globalContext: string;
    mainCharacters: string[];
  };
  scenes: {
    index: number;
    textCount: number;
    totalChars: number;
    avgCharsPerText: number;
    texts: { index: number; chars: number; text: string }[];
    visualPrompt: string;
    motionType: string;
    transitionType: string;
  }[];
  rawResponse?: string;
}

// ==================== Project Service ====================

export class ProjectService {
  private projectsDir: string;
  private tempDir: string;

  constructor() {
    this.projectsDir = join(app.getPath('userData'), 'projects');
    this.tempDir = join(app.getPath('userData'), 'temp');

    // 디렉토리 생성
    if (!existsSync(this.projectsDir)) {
      mkdirSync(this.projectsDir, { recursive: true });
    }
    if (!existsSync(this.tempDir)) {
      mkdirSync(this.tempDir, { recursive: true });
    }
  }

  /**
   * 새 프로젝트 생성
   */
  createProject(name: string): Project {
    const id = uuidv4();
    const now = new Date().toISOString();

    const project: Project = {
      id,
      name,
      createdAt: now,
      updatedAt: now,
      settings: {
        style: 'white-stickman',
        voice: 'Anna Kim',
        resolution: { width: 1280, height: 720 },
        fps: 30,
        subtitlesPerScene: '1-3'
      },
      scenes: []
    };

    // 프로젝트 디렉토리 생성
    const projectDir = join(this.projectsDir, id);
    mkdirSync(projectDir, { recursive: true });
    mkdirSync(join(projectDir, 'images'), { recursive: true });
    mkdirSync(join(projectDir, 'audio'), { recursive: true });
    mkdirSync(join(projectDir, 'output'), { recursive: true });

    // 프로젝트 저장
    this.saveProject(project);

    return project;
  }

  /**
   * 프로젝트 저장
   */
  saveProject(project: Project): boolean {
    try {
      const projectDir = join(this.projectsDir, project.id);

      if (!existsSync(projectDir)) {
        mkdirSync(projectDir, { recursive: true });
      }

      // 메타데이터 업데이트
      project.updatedAt = new Date().toISOString();

      // project.json 저장
      const metaPath = join(projectDir, 'project.json');
      writeFileSync(metaPath, JSON.stringify(project, null, 2), 'utf-8');

      logInfo('ProjectService', 'Project saved', {
        id: project.id,
        name: project.name,
        scenesCount: project.scenes?.length || 0,
        path: metaPath
      });

      return true;
    } catch (error) {
      logError('ProjectService', 'Failed to save project', {
        error: error instanceof Error ? error.message : String(error),
        projectId: project.id
      });
      return false;
    }
  }

  /**
   * 프로젝트 로드
   */
  loadProject(projectId: string): Project | null {
    try {
      const projectDir = join(this.projectsDir, projectId);
      const metaPath = join(projectDir, 'project.json');

      logDebug('ProjectService', 'Loading project', {
        projectId,
        path: metaPath,
        exists: existsSync(metaPath)
      });

      if (!existsSync(metaPath)) {
        logWarn('ProjectService', 'Project file not found', { projectId, path: metaPath });
        return null;
      }

      const data = readFileSync(metaPath, 'utf-8');
      const project = JSON.parse(data) as Project;

      logInfo('ProjectService', 'Project loaded', {
        id: project.id,
        name: project.name,
        scenesCount: project.scenes?.length || 0,
        firstSceneId: project.scenes?.[0]?.id?.substring(0, 8),
        hasFirstSceneImage: !!project.scenes?.[0]?.imagePath
      });

      return project;
    } catch (error) {
      logError('ProjectService', 'Failed to load project', {
        error: error instanceof Error ? error.message : String(error),
        projectId
      });
      return null;
    }
  }

  /**
   * 프로젝트 삭제
   */
  deleteProject(projectId: string): boolean {
    try {
      const projectDir = join(this.projectsDir, projectId);

      if (existsSync(projectDir)) {
        rmSync(projectDir, { recursive: true, force: true });
      }

      return true;
    } catch (error) {
      logError('ProjectService', 'Failed to delete project', { error: String(error) });
      return false;
    }
  }

  /**
   * 최근 프로젝트 목록
   */
  getRecentProjects(): ProjectSummary[] {
    try {
      const dirs = readdirSync(this.projectsDir);

      const projects: ProjectSummary[] = [];

      for (const dir of dirs) {
        const metaPath = join(this.projectsDir, dir, 'project.json');

        if (existsSync(metaPath)) {
          try {
            const data = readFileSync(metaPath, 'utf-8');
            const project = JSON.parse(data) as Project;

            // 썸네일 경로 확인
            let thumbnailPath: string | undefined;
            if (project.scenes.length > 0 && project.scenes[0].imagePath) {
              const thumbPath = join(this.projectsDir, dir, project.scenes[0].imagePath);
              if (existsSync(thumbPath)) {
                thumbnailPath = thumbPath;
              }
            }

            projects.push({
              id: project.id,
              name: project.name,
              updatedAt: project.updatedAt,
              sceneCount: project.scenes.length,
              thumbnailPath
            });
          } catch (e) {
            // 손상된 프로젝트 무시
          }
        }
      }

      // 최근 수정일 순 정렬
      return projects.sort((a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    } catch (error) {
      logError('ProjectService', 'Failed to get recent projects', { error: String(error) });
      return [];
    }
  }

  /**
   * 프로젝트 경로 반환
   */
  getProjectPath(projectId: string): string {
    return join(this.projectsDir, projectId);
  }

  /**
   * 이미지 저장
   */
  saveImage(projectId: string, sceneId: string, imageData: string): string {
    const projectDir = join(this.projectsDir, projectId);
    const imagesDir = join(projectDir, 'images');

    if (!existsSync(imagesDir)) {
      mkdirSync(imagesDir, { recursive: true });
    }

    const fileName = `${sceneId}.png`;
    const filePath = join(imagesDir, fileName);

    // base64 데이터 처리
    const base64Data = imageData.replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');

    writeFileSync(filePath, buffer);

    return `images/${fileName}`;
  }

  /**
   * 오디오 저장
   */
  saveAudio(projectId: string, sceneId: string, subtitleId: string, audioData: ArrayBuffer): string {
    const projectDir = join(this.projectsDir, projectId);
    const audioDir = join(projectDir, 'audio');

    if (!existsSync(audioDir)) {
      mkdirSync(audioDir, { recursive: true });
    }

    const fileName = `${sceneId}_${subtitleId}.mp3`;
    const filePath = join(audioDir, fileName);

    const buffer = Buffer.from(audioData);
    writeFileSync(filePath, buffer);

    return `audio/${fileName}`;
  }

  /**
   * 임시 디렉토리 정리
   */
  async cleanupTemp(): Promise<void> {
    try {
      if (existsSync(this.tempDir)) {
        const files = readdirSync(this.tempDir);
        for (const file of files) {
          const filePath = join(this.tempDir, file);
          const stat = statSync(filePath);

          // 24시간 이상 된 파일만 삭제
          const age = Date.now() - stat.mtimeMs;
          if (age > 24 * 60 * 60 * 1000) {
            try {
              if (stat.isDirectory()) {
                rmSync(filePath, { recursive: true, force: true });
              } else {
                unlinkSync(filePath);
              }
            } catch (e) {
              // 삭제 실패 무시
            }
          }
        }
      }
    } catch (error) {
      logError('ProjectService', 'Failed to cleanup temp', { error: String(error) });
    }
  }

  /**
   * 스크립트 분석 결과 저장
   */
  saveScriptAnalysis(projectId: string, result: ScriptAnalysisResult): string {
    const projectDir = join(this.projectsDir, projectId);
    const scriptsDir = join(projectDir, 'scripts');

    if (!existsSync(scriptsDir)) {
      mkdirSync(scriptsDir, { recursive: true });
    }

    // 타임스탬프 기반 파일명
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `script-${timestamp}.json`;
    const filePath = join(scriptsDir, fileName);

    writeFileSync(filePath, JSON.stringify(result, null, 2), 'utf-8');

    // 최신 분석 결과도 별도 저장 (빠른 접근용)
    const latestPath = join(scriptsDir, 'script-latest.json');
    writeFileSync(latestPath, JSON.stringify(result, null, 2), 'utf-8');

    logInfo('ProjectService', 'Script analysis saved', { filePath });
    return `scripts/${fileName}`;
  }

  /**
   * 최신 스크립트 분석 결과 로드
   */
  loadLatestScriptAnalysis(projectId: string): ScriptAnalysisResult | null {
    try {
      const latestPath = join(this.projectsDir, projectId, 'scripts', 'script-latest.json');

      if (!existsSync(latestPath)) {
        return null;
      }

      const data = readFileSync(latestPath, 'utf-8');
      return JSON.parse(data) as ScriptAnalysisResult;
    } catch (error) {
      logError('ProjectService', 'Failed to load script analysis', { error: String(error) });
      return null;
    }
  }

  /**
   * 모든 스크립트 분석 이력 목록
   */
  getScriptAnalysisHistory(projectId: string): { fileName: string; timestamp: string }[] {
    try {
      const scriptsDir = join(this.projectsDir, projectId, 'scripts');

      if (!existsSync(scriptsDir)) {
        return [];
      }

      const files = readdirSync(scriptsDir)
        .filter(f => f.startsWith('script-') && f !== 'script-latest.json')
        .map(fileName => {
          const filePath = join(scriptsDir, fileName);
          const stat = statSync(filePath);
          return {
            fileName,
            timestamp: stat.mtime.toISOString()
          };
        })
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      return files;
    } catch (error) {
      logError('ProjectService', 'Failed to get script history', { error: String(error) });
      return [];
    }
  }

  /**
   * 특정 스크립트 분석 결과 로드
   */
  loadScriptAnalysis(projectId: string, fileName: string): ScriptAnalysisResult | null {
    try {
      const filePath = join(this.projectsDir, projectId, 'scripts', fileName);

      if (!existsSync(filePath)) {
        return null;
      }

      const data = readFileSync(filePath, 'utf-8');
      return JSON.parse(data) as ScriptAnalysisResult;
    } catch (error) {
      logError('ProjectService', 'Failed to load script analysis', { error: String(error) });
      return null;
    }
  }
}
