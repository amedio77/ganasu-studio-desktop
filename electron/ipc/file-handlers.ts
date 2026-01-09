/**
 * File Handlers
 *
 * 프로젝트 및 파일 시스템 관련 IPC 핸들러
 */

import { IpcMain } from 'electron';
import { ProjectService, Project, ProjectSummary, ScriptAnalysisResult } from '../services/ProjectService';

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
}
