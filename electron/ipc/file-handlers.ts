/**
 * File Handlers
 *
 * 프로젝트 및 파일 시스템 관련 IPC 핸들러
 */

import { IpcMain, app } from 'electron';
import { ProjectService, Project, ProjectSummary, ScriptAnalysisResult } from '../services/ProjectService';
import * as path from 'path';
import * as fs from 'fs';
import { logDebug, logError } from '../utils/logger';

// ==================== File Handlers 등록 ====================

export function registerFileHandlers(ipcMain: IpcMain, projectService: ProjectService): void {

  /**
   * 새 프로젝트 생성
   */
  ipcMain.handle('create-project', async (_, name: string): Promise<Project> => {
    return projectService.createProject(name);
  });

  /**
   * 프로젝트 저장
   */
  ipcMain.handle('save-project', async (_, project: Project): Promise<boolean> => {
    return projectService.saveProject(project);
  });

  /**
   * 프로젝트 로드
   */
  ipcMain.handle('load-project', async (_, projectId: string): Promise<Project | null> => {
    return projectService.loadProject(projectId);
  });

  /**
   * 최근 프로젝트 목록
   */
  ipcMain.handle('get-recent-projects', async (): Promise<ProjectSummary[]> => {
    return projectService.getRecentProjects();
  });

  /**
   * 프로젝트 삭제
   */
  ipcMain.handle('delete-project', async (_, projectId: string): Promise<boolean> => {
    return projectService.deleteProject(projectId);
  });

  /**
   * 프로젝트 경로 조회
   */
  ipcMain.handle('get-project-path', async (_, projectId: string): Promise<string> => {
    return projectService.getProjectPath(projectId);
  });

  /**
   * 이미지 저장
   */
  ipcMain.handle('save-image-to-project', async (_, projectId: string, sceneId: string, imageData: string): Promise<string> => {
    return projectService.saveImage(projectId, sceneId, imageData);
  });

  /**
   * 오디오 저장
   */
  ipcMain.handle('save-audio-to-project', async (_, projectId: string, sceneId: string, subtitleId: string, audioData: ArrayBuffer): Promise<string> => {
    return projectService.saveAudio(projectId, sceneId, subtitleId, audioData);
  });

  // ==================== 스크립트 분석 결과 관리 ====================

  /**
   * 최신 스크립트 분석 결과 로드
   */
  ipcMain.handle('load-latest-script-analysis', async (_, projectId: string): Promise<ScriptAnalysisResult | null> => {
    return projectService.loadLatestScriptAnalysis(projectId);
  });

  /**
   * 스크립트 분석 이력 목록
   */
  ipcMain.handle('get-script-analysis-history', async (_, projectId: string): Promise<{ fileName: string; timestamp: string }[]> => {
    return projectService.getScriptAnalysisHistory(projectId);
  });

  /**
   * 특정 스크립트 분석 결과 로드
   */
  ipcMain.handle('load-script-analysis', async (_, projectId: string, fileName: string): Promise<ScriptAnalysisResult | null> => {
    return projectService.loadScriptAnalysis(projectId, fileName);
  });

  /**
   * 전체 이미지 다운로드 (폴더에 저장)
   * @param images - 이미지 배열 [{data: base64, filename: string}]
   * @param folderPath - 저장할 폴더 경로
   */
  ipcMain.handle('download-all-images', async (_, images: { data: string; filename: string }[], folderPath: string): Promise<{ success: boolean; savedCount: number; error?: string }> => {
    try {
      logDebug('FileHandler', 'Downloading all images', { count: images.length, folderPath });

      // 폴더가 없으면 생성
      if (!fs.existsSync(folderPath)) {
        fs.mkdirSync(folderPath, { recursive: true });
      }

      let savedCount = 0;
      for (const image of images) {
        try {
          // base64 데이터 추출 (data:image/png;base64, 제거)
          const base64Data = image.data.replace(/^data:image\/\w+;base64,/, '');
          const buffer = Buffer.from(base64Data, 'base64');

          const filePath = path.join(folderPath, image.filename);
          fs.writeFileSync(filePath, buffer);
          savedCount++;
        } catch (err) {
          logError('FileHandler', 'Failed to save image', {
            filename: image.filename,
            error: err instanceof Error ? err.message : String(err)
          });
        }
      }

      logDebug('FileHandler', 'Images downloaded', { savedCount, total: images.length });
      return { success: true, savedCount };
    } catch (error) {
      logError('FileHandler', 'Failed to download images', {
        error: error instanceof Error ? error.message : String(error)
      });
      return { success: false, savedCount: 0, error: error instanceof Error ? error.message : String(error) };
    }
  });

  /**
   * 정적 이미지 파일 읽기 (public 폴더 내 파일을 base64로 반환)
   * @param relativePath - public 폴더 기준 상대 경로 (예: "/image/cat-stickman.png")
   * @returns base64 데이터 URL 또는 null
   */
  ipcMain.handle('read-static-image', async (_, relativePath: string): Promise<string | null> => {
    try {
      logDebug('FileHandler', 'Reading static image', { relativePath });

      // 경로 정규화 (앞의 / 제거)
      const normalizedPath = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;

      // 여러 경로 후보 시도
      const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
      const pathCandidates: string[] = [];

      if (isDev) {
        // 개발 모드: public 폴더
        pathCandidates.push(
          path.join(app.getAppPath(), 'public', normalizedPath),
          path.join(process.cwd(), 'public', normalizedPath),
          path.join(__dirname, '../../public', normalizedPath)
        );
      } else {
        // 프로덕션: resources/public 또는 extraResources
        pathCandidates.push(
          path.join(process.resourcesPath, 'public', normalizedPath),
          path.join(app.getAppPath(), 'public', normalizedPath),
          path.join(app.getAppPath(), '..', 'public', normalizedPath)
        );
      }

      logDebug('FileHandler', 'Trying path candidates', { candidates: pathCandidates });

      let imagePath: string | null = null;
      for (const candidate of pathCandidates) {
        if (fs.existsSync(candidate)) {
          imagePath = candidate;
          break;
        }
      }

      if (!imagePath) {
        logError('FileHandler', 'Static image not found', { relativePath, triedPaths: pathCandidates });
        return null;
      }

      // 파일 읽기 및 base64 변환
      const imageBuffer = fs.readFileSync(imagePath);
      const ext = path.extname(relativePath).toLowerCase();
      const mimeType = ext === '.png' ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
        : ext === '.webp' ? 'image/webp'
        : ext === '.gif' ? 'image/gif'
        : 'image/png';

      const base64Data = imageBuffer.toString('base64');
      const dataUrl = `data:${mimeType};base64,${base64Data}`;

      logDebug('FileHandler', 'Static image loaded', {
        path: imagePath,
        mimeType,
        size: base64Data.length
      });

      return dataUrl;
    } catch (error) {
      logError('FileHandler', 'Failed to read static image', {
        relativePath,
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  });
}
