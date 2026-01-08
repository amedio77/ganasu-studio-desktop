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

      return true;
    } catch (error) {
      console.error('Failed to save project:', error);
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

      if (!existsSync(metaPath)) {
        return null;
      }

      const data = readFileSync(metaPath, 'utf-8');
      return JSON.parse(data) as Project;
    } catch (error) {
      console.error('Failed to load project:', error);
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
      console.error('Failed to delete project:', error);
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
      console.error('Failed to get recent projects:', error);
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
      console.error('Failed to cleanup temp:', error);
    }
  }
}
