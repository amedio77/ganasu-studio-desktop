/**
 * ProjectManager - 프로젝트 매니저
 *
 * 프로젝트 생성, 로드, 삭제 관리 화면
 */

import { useState } from 'react';
import { Plus, Clock, FileVideo, Trash2, Layers, Loader2 } from 'lucide-react';

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  sceneCount: number;
  thumbnailPath?: string;
}

export interface ProjectManagerProps {
  recentProjects: ProjectSummary[];
  onCreateProject: (name: string) => void;
  onLoadProject: (projectId: string) => Promise<void>;
  onDeleteProject: (projectId: string) => void;
}

export const ProjectManager: React.FC<ProjectManagerProps> = ({
  recentProjects,
  onCreateProject,
  onLoadProject,
  onDeleteProject
}) => {
  const [newProjectName, setNewProjectName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [loadingProjectId, setLoadingProjectId] = useState<string | null>(null);

  const handleCreate = () => {
    const name = newProjectName.trim() || `프로젝트 ${new Date().toLocaleDateString('ko-KR')}`;
    onCreateProject(name);
    setNewProjectName('');
    setIsCreating(false);
  };

  const handleLoadProject = async (projectId: string) => {
    if (loadingProjectId) return; // 이미 로딩 중이면 무시
    setLoadingProjectId(projectId);
    try {
      await onLoadProject(projectId);
    } finally {
      setLoadingProjectId(null);
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="project-manager">
      <div className="project-manager-header">
        <div className="pm-logo">
          <Layers size={28} />
        </div>
        <h1>Ganasu Studio</h1>
        <p>AI 영상 제작 도구</p>
      </div>

      <div className="project-manager-content">
        {/* 새 프로젝트 */}
        <div className="pm-section">
          <h2><Plus size={14} /> 새 프로젝트</h2>
          {isCreating ? (
            <div className="pm-create-form">
              <input
                type="text"
                placeholder="프로젝트 이름"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                autoFocus
              />
              <div className="pm-create-actions">
                <button className="btn btn-ghost" onClick={() => setIsCreating(false)}>
                  취소
                </button>
                <button className="btn btn-primary" onClick={handleCreate}>
                  생성
                </button>
              </div>
            </div>
          ) : (
            <button className="pm-new-project-btn" onClick={() => setIsCreating(true)}>
              <Plus size={18} />
              <span>새 프로젝트 만들기</span>
            </button>
          )}
        </div>

        {/* 최근 프로젝트 */}
        <div className="pm-section">
          <h2><Clock size={14} /> 최근 프로젝트</h2>
          {recentProjects.length === 0 ? (
            <div className="pm-empty">
              <FileVideo size={24} />
              <p>최근 프로젝트가 없습니다</p>
            </div>
          ) : (
            <div className="pm-project-list">
              {recentProjects.map((project, index) => {
                const isLoading = loadingProjectId === project.id;
                return (
                  <div
                    key={project.id}
                    className={`pm-project-card animate-fadeInUp stagger-${Math.min(index + 1, 6)} ${isLoading ? 'loading' : ''}`}
                    onClick={() => handleLoadProject(project.id)}
                  >
                    {/* 로딩 오버레이 */}
                    {isLoading && (
                      <div className="pm-loading-overlay">
                        <div className="pm-loading-bar"></div>
                        <div className="pm-loading-content">
                          <Loader2 size={20} className="spin" />
                          <span>프로젝트 불러오는 중...</span>
                        </div>
                      </div>
                    )}
                    <div className="pm-project-thumbnail">
                      {project.thumbnailPath ? (
                        <img src={project.thumbnailPath} alt={project.name} />
                      ) : (
                        <FileVideo size={16} />
                      )}
                    </div>
                    <div className="pm-project-info">
                      <h3>{project.name}</h3>
                      <p>
                        <span>{project.sceneCount}개 씬</span>
                        <span className="dot">•</span>
                        <span>{formatDate(project.updatedAt)}</span>
                      </p>
                    </div>
                    <button
                      className="pm-project-delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isLoading) onDeleteProject(project.id);
                      }}
                      disabled={isLoading}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProjectManager;
