/**
 * Ganasu Studio Desktop - Main App
 *
 * 원본 yt-studio-lite 워크플로우 기반
 * - 프로젝트 저장/불러오기 지원
 * - localStorage 대신 electron-store 사용
 */

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Film, Loader2, Sparkles, Volume2, MessageSquare,
  Cpu, Headphones, Zap, ImageIcon, Settings, Plus, X,
  CheckCircle2, AlertCircle, Play, Square, Layers, Download,
  HelpCircle, BookOpen, ExternalLink, ChevronRight, Lightbulb, Wand2, Activity,
  Edit3, RefreshCw, Trash2, ChevronDown, ChevronUp, Move,
  FolderOpen, Save, Clock, FileVideo
} from 'lucide-react';
import {
  Scene, Subtitle, MotionType, TransitionType, ScriptMode,
  ImageConstraints, StyleConfig, CustomStyle,
  DEFAULT_CONSTRAINTS,
  STYLE_PRESETS, MOTION_OPTIONS, TRANSITION_OPTIONS, TTS_VOICES,
  DEFAULT_STYLE, buildImagePrompt,
  ScriptAnalysisResult
} from './types';
import { SettingsPanel } from './components/settings';
import { useImageGenerationSettings } from './contexts/SettingsContext';
import { buildImagePromptWithSettings, buildImagePromptLegacy } from './utils/promptBuilder';
import {
  debugImageGenerationState,
  debugBuildPromptResult,
  debugGenerateImageCall,
  debugGenerateImageResponse
} from './utils/debugReferenceImages';
import { logger, logInfo, logError, logWarn, logDebug } from './utils/logger';
// New Layout Components
import {
  NavigationRail, PanelType, WorkflowBar, WorkflowStep, ActionBar,
  ScriptPanel, StylePanel, ReferencesPanel, SettingsPanel2
} from './components/layout';

// 스크립트 분석 결과 씬 타입
type AnalysisScene = NonNullable<ScriptAnalysisResult['scenes']>[number];

// 프로젝트 타입
interface Project {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  settings: {
    style: string;
    voice: string;
    resolution: { width: number; height: number };
    fps: number;
    subtitlesPerScene: string;
  };
  scenes: Scene[];
}

interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  sceneCount: number;
  thumbnailPath?: string;
}

// ===== 사용 가이드 모달 =====
const GuideModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [activeTab, setActiveTab] = useState<'usage' | 'gemini' | 'elevenlabs'>('usage');

  return (
    <div className="modal-overlay guide-modal-overlay" onClick={onClose}>
      <div className="modal guide-modal" onClick={e => e.stopPropagation()}>
        {/* 헤더 */}
        <div className="modal-header guide-header">
          <div className="guide-title">
            <div className="guide-icon">
              <BookOpen size={24} />
            </div>
            <div>
              <h2>사용 가이드</h2>
              <p>Ganasu Studio 완벽 가이드</p>
            </div>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* 탭 네비게이션 */}
        <div className="guide-tabs">
          <button
            className={`guide-tab ${activeTab === 'usage' ? 'active blue' : ''}`}
            onClick={() => setActiveTab('usage')}
          >
            <Wand2 size={16} /> 프로그램 사용법
          </button>
          <button
            className={`guide-tab ${activeTab === 'gemini' ? 'active green' : ''}`}
            onClick={() => setActiveTab('gemini')}
          >
            <Cpu size={16} /> Gemini API 키 발급
          </button>
          <button
            className={`guide-tab ${activeTab === 'elevenlabs' ? 'active purple' : ''}`}
            onClick={() => setActiveTab('elevenlabs')}
          >
            <Headphones size={16} /> ElevenLabs 키 발급
          </button>
        </div>

        {/* 콘텐츠 */}
        <div className="guide-content">
          {activeTab === 'usage' && (
            <div className="guide-section">
              {/* 소개 */}
              <div className="guide-intro blue">
                <Lightbulb size={20} />
                <div>
                  <h3>Ganasu Studio란?</h3>
                  <p>AI 기반 영상 제작 도구입니다. 대본만 입력하면 <span className="highlight-blue">Gemini AI</span>가 장면을 분석하고, 이미지를 생성합니다. <span className="highlight-purple">ElevenLabs</span>로 자연스러운 음성을 합성하여 완성된 영상을 만들어 드립니다.</p>
                </div>
              </div>

              {/* Steps */}
              <div className="guide-step">
                <div className="step-number red">1</div>
                <div className="step-content">
                  <h4>API 키 설정하기</h4>
                  <div className="step-cards">
                    <div className="step-card">
                      <div className="step-card-header">
                        <Cpu size={14} className="green" /> Gemini API Key
                      </div>
                      <p>상단 헤더의 첫 번째 입력창에 Gemini API 키를 입력합니다.</p>
                    </div>
                    <div className="step-card">
                      <div className="step-card-header">
                        <Headphones size={14} className="purple" /> ElevenLabs API Key
                      </div>
                      <p>두 번째 입력창에 ElevenLabs 키를 입력하고 ⚡ 버튼으로 연동 확인합니다.</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number orange">2</div>
                <div className="step-content">
                  <h4>대본 입력하기</h4>
                  <div className="step-card">
                    <p>좌측 사이드바의 대본 입력창에 영상으로 만들 내용을 입력합니다.</p>
                    <div className="code-example">"오늘은 인공지능의 역사에 대해 알아보겠습니다..."</div>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number yellow">3</div>
                <div className="step-content">
                  <h4>스타일 선택하기</h4>
                  <div className="step-card">
                    <p>11개의 기본 프리셋 중 원하는 스타일을 선택하세요.</p>
                    <div className="style-examples">
                      <span>🎨 화이트 스틱맨</span>
                      <span>🌸 지브리 애니메이션</span>
                      <span>🎬 픽사 3D</span>
                      <span>📱 웹툰 스타일</span>
                    </div>
                    <p className="tip">💡 커스텀 스타일도 추가할 수 있습니다!</p>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number blue">4</div>
                <div className="step-content">
                  <h4>AI 제작 시작</h4>
                  <div className="step-card">
                    <p><span className="badge red"><Activity size={12} /> AI 제작</span> 버튼을 클릭하면:</p>
                    <ol className="step-list">
                      <li><ChevronRight size={14} className="blue" /> 대본을 분석하여 씬별로 분할합니다</li>
                      <li><ChevronRight size={14} className="green" /> 각 씬의 이미지를 생성합니다</li>
                      <li><ChevronRight size={14} className="purple" /> 자막별 음성(TTS)을 합성합니다</li>
                    </ol>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number green">5</div>
                <div className="step-content">
                  <h4>영상 내보내기</h4>
                  <div className="step-card">
                    <p>모든 씬이 완료되면 <span className="badge green"><Download size={12} /> 영상 내보내기</span> 버튼으로 MP4 파일을 저장합니다.</p>
                  </div>
                </div>
              </div>

              {/* Tips */}
              <div className="guide-intro yellow">
                <Sparkles size={20} />
                <div>
                  <h3>💡 Pro Tips</h3>
                  <ul className="tip-list">
                    <li>원하지 않는 씬은 체크박스를 해제하면 제외됩니다</li>
                    <li>스타일 프롬프트는 영어로 작성하면 더 좋은 결과가 나옵니다</li>
                    <li>API 키는 자동 저장되어 다음에도 유지됩니다</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'gemini' && (
            <div className="guide-section">
              <div className="guide-intro green">
                <Cpu size={20} />
                <div>
                  <h3>Google Gemini API란?</h3>
                  <p>Google의 최신 AI 모델입니다. <span className="highlight-green">대본 분석</span>, <span className="highlight-blue">이미지 생성</span>에 사용됩니다.</p>
                </div>
              </div>

              <a href="https://www.notion.so/AI-API-2d763122518481ba9670ed3178bb1655" target="_blank" rel="noopener noreferrer" className="guide-link-card">
                <div className="link-icon">📘</div>
                <div>
                  <h4>Gemini API 키 발급 상세 가이드</h4>
                  <p>Notion에서 스크린샷과 함께 자세한 설명 보기 →</p>
                </div>
                <ExternalLink size={16} />
              </a>

              <div className="guide-step">
                <div className="step-number green">1</div>
                <div className="step-content">
                  <h4>Google AI Studio 접속</h4>
                  <div className="step-card">
                    <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="btn btn-success">
                      <ExternalLink size={14} /> Google AI Studio 열기
                    </a>
                    <p className="note">* Google 계정으로 로그인이 필요합니다</p>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number green">2</div>
                <div className="step-content">
                  <h4>API 키 생성하기</h4>
                  <div className="step-card">
                    <ol className="step-list">
                      <li>"Create API key" 버튼을 클릭합니다</li>
                      <li>새 프로젝트를 만들거나 기존 프로젝트를 선택합니다</li>
                      <li>생성된 API 키를 복사합니다 (AIza...로 시작)</li>
                    </ol>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number green">3</div>
                <div className="step-content">
                  <h4>프로그램에 입력하기</h4>
                  <div className="step-card">
                    <p>복사한 API 키를 프로그램 상단의 <span className="highlight-green">Gemini API Key</span> 입력창에 붙여넣습니다.</p>
                    <p className="tip">✅ 입력하면 자동으로 저장됩니다!</p>
                  </div>
                </div>
              </div>

              <div className="guide-intro red">
                <AlertCircle size={20} />
                <div>
                  <h3>⚠️ 주의사항</h3>
                  <ul className="tip-list">
                    <li>API 키는 <strong>절대 타인과 공유하지 마세요</strong></li>
                    <li>결제 활성화 후 모든 요청이 과금됩니다</li>
                    <li>Cloud Console에서 예산 알림 설정 권장</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'elevenlabs' && (
            <div className="guide-section">
              <div className="guide-intro purple">
                <Headphones size={20} />
                <div>
                  <h3>ElevenLabs란?</h3>
                  <p>세계 최고 수준의 <span className="highlight-purple">AI 음성 합성(TTS)</span> 서비스입니다. 자연스러운 한국어 음성으로 자막을 읽어줍니다. 무료 플랜으로 매월 10,000자까지 사용 가능!</p>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number purple">1</div>
                <div className="step-content">
                  <h4>ElevenLabs 가입하기</h4>
                  <div className="step-card">
                    <a href="https://elevenlabs.io/sign-up" target="_blank" rel="noopener noreferrer" className="btn btn-purple">
                      <ExternalLink size={14} /> ElevenLabs 가입하기
                    </a>
                    <p className="note">* Google 계정으로 간편 가입 가능</p>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number purple">2</div>
                <div className="step-content">
                  <h4>API 키 발급받기</h4>
                  <div className="step-card">
                    <ol className="step-list">
                      <li>로그인 후 우측 상단 프로필 → "Profile + API key"</li>
                      <li>"xi-api-key"를 복사합니다</li>
                    </ol>
                    <a href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                      <ExternalLink size={14} /> API 키 페이지 바로가기
                    </a>
                  </div>
                </div>
              </div>

              <div className="guide-step">
                <div className="step-number purple">3</div>
                <div className="step-content">
                  <h4>연동 테스트하기</h4>
                  <div className="step-card">
                    <p>복사한 키를 입력 후 <span className="badge purple"><Zap size={12} /></span> 버튼을 클릭하여 연동을 확인합니다.</p>
                    <p className="tip">✅ 초록색 아이콘이 되면 성공!</p>
                  </div>
                </div>
              </div>

              <div className="guide-intro blue">
                <Sparkles size={20} />
                <div>
                  <h3>💡 무료 플랜 정보</h3>
                  <ul className="tip-list">
                    <li>매월 <strong>10,000자</strong> 무료 제공</li>
                    <li>약 10~15분 분량의 영상 제작 가능</li>
                    <li>다음 달에 자동 리셋됩니다</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ===== 씬 편집 패널 =====
interface SceneEditorProps {
  scene: Scene;
  sceneIndex: number;
  onClose: () => void;
  onUpdateScene: (sceneId: string, updates: Partial<Scene>) => void;
  onUpdateSubtitle: (sceneId: string, subtitleIndex: number, updates: Partial<Subtitle>) => void;
  onRegenerateImage: (sceneId: string) => void;
  onRegenerateTTS: (sceneId: string, subtitleIndex: number) => void;
  onDeleteScene: (sceneId: string) => void;
  onPlayAudio: (audioUrl: string) => void;
  isProcessing: boolean;
}

const SceneEditor: React.FC<SceneEditorProps> = ({
  scene,
  sceneIndex,
  onClose,
  onUpdateScene,
  onUpdateSubtitle,
  onRegenerateImage,
  onRegenerateTTS,
  onDeleteScene,
  onPlayAudio,
  isProcessing
}) => {
  const [isEditingPrompt, setIsEditingPrompt] = useState(false);
  const [editedPrompt, setEditedPrompt] = useState(scene.visualPrompt);
  const [expandedSubtitles, setExpandedSubtitles] = useState<Set<number>>(new Set([0]));

  // 프롬프트 변경 시 동기화
  useEffect(() => {
    setEditedPrompt(scene.visualPrompt);
  }, [scene.visualPrompt]);

  const toggleSubtitle = (index: number) => {
    setExpandedSubtitles(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const handleSavePrompt = () => {
    onUpdateScene(scene.id, { visualPrompt: editedPrompt });
    setIsEditingPrompt(false);
  };

  const handleSubtitleTextChange = (index: number, text: string) => {
    onUpdateSubtitle(scene.id, index, { text });
  };

  return (
    <div className="scene-editor-panel">
      {/* 헤더 */}
      <div className="editor-header">
        <div className="editor-title">
          <span className="editor-scene-number">씬 {sceneIndex + 1}</span>
          <span className={`editor-status ${scene.status}`}>
            {scene.status === 'completed' ? '완료' :
             scene.status === 'generating' ? '생성 중' :
             scene.status === 'error' ? '오류' : '대기'}
          </span>
        </div>
        <button className="btn-icon" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      {/* 콘텐츠 */}
      <div className="editor-content">
        {/* 이미지 프리뷰 */}
        <div className="editor-section">
          <div className="editor-section-header">
            <h3><ImageIcon size={14} /> 이미지</h3>
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => onRegenerateImage(scene.id)}
              disabled={isProcessing || scene.status === 'generating'}
            >
              <RefreshCw size={12} /> 재생성
            </button>
          </div>
          <div className="editor-image-preview">
            {scene.imageUrl ? (
              <img src={scene.imageUrl} alt={`Scene ${sceneIndex + 1}`} />
            ) : scene.status === 'generating' ? (
              <div className="editor-image-placeholder generating">
                <Loader2 className="spin" size={32} />
                <span>생성 중...</span>
              </div>
            ) : (
              <div className="editor-image-placeholder">
                <ImageIcon size={32} />
                <span>이미지 없음</span>
              </div>
            )}
          </div>
        </div>

        {/* 비주얼 프롬프트 */}
        <div className="editor-section">
          <div className="editor-section-header">
            <h3><Edit3 size={14} /> 비주얼 프롬프트</h3>
            {!isEditingPrompt && (
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => setIsEditingPrompt(true)}
              >
                <Edit3 size={12} /> 수정
              </button>
            )}
          </div>
          {isEditingPrompt ? (
            <div className="editor-prompt-edit">
              <textarea
                value={editedPrompt}
                onChange={(e) => setEditedPrompt(e.target.value)}
                placeholder="이미지 생성에 사용될 프롬프트..."
              />
              <div className="editor-prompt-actions">
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    setEditedPrompt(scene.visualPrompt);
                    setIsEditingPrompt(false);
                  }}
                >
                  취소
                </button>
                <button
                  className="btn btn-sm btn-primary"
                  onClick={handleSavePrompt}
                >
                  저장
                </button>
              </div>
            </div>
          ) : (
            <p className="editor-prompt-text">{scene.visualPrompt}</p>
          )}
        </div>

        {/* 자막 목록 */}
        <div className="editor-section">
          <div className="editor-section-header">
            <h3><MessageSquare size={14} /> 자막 ({scene.subtitles.length})</h3>
          </div>
          <div className="editor-subtitles">
            {scene.subtitles.map((subtitle, idx) => (
              <div
                key={idx}
                className={`editor-subtitle-item ${expandedSubtitles.has(idx) ? 'expanded' : ''}`}
              >
                <div
                  className="subtitle-header"
                  onClick={() => toggleSubtitle(idx)}
                >
                  <div className="subtitle-index">{idx + 1}</div>
                  <div className="subtitle-preview">
                    {subtitle.text.substring(0, 40)}
                    {subtitle.text.length > 40 ? '...' : ''}
                  </div>
                  <div className="subtitle-meta">
                    {subtitle.audioUrl && (
                      <span className="subtitle-audio-badge">
                        <Volume2 size={10} />
                      </span>
                    )}
                    {subtitle.duration && (
                      <span className="subtitle-duration">{subtitle.duration.toFixed(1)}s</span>
                    )}
                    {expandedSubtitles.has(idx) ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </div>
                </div>

                {expandedSubtitles.has(idx) && (
                  <div className="subtitle-content">
                    <textarea
                      value={subtitle.text}
                      onChange={(e) => handleSubtitleTextChange(idx, e.target.value)}
                      placeholder="자막 텍스트..."
                    />
                    <div className="subtitle-actions">
                      {subtitle.audioUrl && (
                        <button
                          className="btn btn-sm btn-ghost"
                          onClick={() => onPlayAudio(subtitle.audioUrl!)}
                        >
                          <Play size={12} /> 재생
                        </button>
                      )}
                      <button
                        className="btn btn-sm btn-ghost"
                        onClick={() => onRegenerateTTS(scene.id, idx)}
                        disabled={isProcessing}
                      >
                        <RefreshCw size={12} /> TTS {subtitle.audioUrl ? '재생성' : '생성'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 효과 설정 */}
        <div className="editor-section">
          <div className="editor-section-header">
            <h3><Move size={14} /> 효과</h3>
          </div>
          <div className="editor-effects">
            <div className="effect-group">
              <label>모션</label>
              <select
                value={scene.motionType}
                onChange={(e) => onUpdateScene(scene.id, { motionType: e.target.value as MotionType })}
              >
                {MOTION_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div className="effect-group">
              <label>전환</label>
              <select
                value={scene.transitionType || 'cut'}
                onChange={(e) => onUpdateScene(scene.id, { transitionType: e.target.value as TransitionType })}
              >
                {TRANSITION_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* 씬 삭제 */}
        <div className="editor-section editor-danger-zone">
          <button
            className="btn btn-danger full-width"
            onClick={() => {
              if (confirm('이 씬을 삭제하시겠습니까?')) {
                onDeleteScene(scene.id);
                onClose();
              }
            }}
          >
            <Trash2 size={14} /> 씬 삭제
          </button>
        </div>
      </div>
    </div>
  );
};

// ===== 프로젝트 매니저 =====
interface ProjectManagerProps {
  recentProjects: ProjectSummary[];
  onCreateProject: (name: string) => void;
  onLoadProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
}

const ProjectManager: React.FC<ProjectManagerProps> = ({
  recentProjects,
  onCreateProject,
  onLoadProject,
  onDeleteProject
}) => {
  const [newProjectName, setNewProjectName] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const handleCreate = () => {
    const name = newProjectName.trim() || `프로젝트 ${new Date().toLocaleDateString('ko-KR')}`;
    onCreateProject(name);
    setNewProjectName('');
    setIsCreating(false);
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
              {recentProjects.map((project, index) => (
                <div
                  key={project.id}
                  className={`pm-project-card animate-fadeInUp stagger-${Math.min(index + 1, 6)}`}
                  onClick={() => onLoadProject(project.id)}
                >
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
                      onDeleteProject(project.id);
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ===== 메인 앱 컴포넌트 =====

export default function App() {
  // === 초기화 상태 ===
  const [isLoading, setIsLoading] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);

  // === 프로젝트 관리 ===
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState<string>('');
  const [recentProjects, setRecentProjects] = useState<ProjectSummary[]>([]);
  const [showProjectManager, setShowProjectManager] = useState(true); // 처음엔 프로젝트 매니저 표시
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // === API 키 ===
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [elApiKey, setElApiKey] = useState('');
  const [voiceId, setVoiceId] = useState('uyVNoMrnUku1dZyVEXwD');
  const [elStatus, setElStatus] = useState<'idle' | 'loading' | 'ok' | 'fail'>('idle');

  // === 대본 & 씬 ===
  const [script, setScript] = useState('');
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);

  // === 스타일 설정 ===
  const [stylePrompt, setStylePrompt] = useState(DEFAULT_STYLE);
  const [customStyles, setCustomStyles] = useState<CustomStyle[]>([]);
  const [isAddingStyle, setIsAddingStyle] = useState(false);
  const [newStyleName, setNewStyleName] = useState('');
  const [newStylePrompt, setNewStylePrompt] = useState('');
  const [additionalPrompt, setAdditionalPrompt] = useState('');
  const [imageConstraints, setImageConstraints] = useState<ImageConstraints>(DEFAULT_CONSTRAINTS);

  // === 새로운 이미지 생성 설정 (SettingsContext) ===
  const { imageGeneration } = useImageGenerationSettings();

  // === 제작 설정 ===
  const [targetSceneCount, setTargetSceneCount] = useState(0);
  const [targetDuration, setTargetDuration] = useState(0);
  const [subtitlesPerScene, setSubtitlesPerScene] = useState('3-8');
  const [scriptMode, setScriptMode] = useState<ScriptMode>('preserve');
  const [enableAudio, setEnableAudio] = useState(true);
  const [enableSubtitle, setEnableSubtitle] = useState(true);

  // === 처리 상태 ===
  const [isProcessing, setIsProcessing] = useState(false);
  const cancelRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [productionProgress, setProductionProgress] = useState<{
    current: number;
    total: number;
    stage: string;
  } | null>(null);

  // === 설정/가이드 모달 ===
  const [showSettings, setShowSettings] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  // === 새 레이아웃 상태 ===
  const [activePanel, setActivePanel] = useState<PanelType>('script');

  // === 초기화 ===
  useEffect(() => {
    const init = async () => {
      try {
        if (!window.electronAPI) {
          setInitError('Electron API not available');
          setIsLoading(false);
          return;
        }

        // electron-store에서 설정 로드
        const [savedGemini, savedElKey, savedVoice, savedStyle, savedCustomStyles,
               savedConstraints, savedAdditional, savedSceneCount, savedDuration,
               savedSubtitles, savedScriptMode, savedAudio, savedSubtitle] = await Promise.all([
          window.electronAPI.storeGet<string>('geminiApiKey', ''),
          window.electronAPI.storeGet<string>('elevenLabsApiKey', ''),
          window.electronAPI.storeGet<string>('elevenLabsVoiceId', 'uyVNoMrnUku1dZyVEXwD'),
          window.electronAPI.storeGet<string>('style_prompt', DEFAULT_STYLE),
          window.electronAPI.storeGet<CustomStyle[]>('custom_styles', []),
          window.electronAPI.storeGet<ImageConstraints>('image_constraints', DEFAULT_CONSTRAINTS),
          window.electronAPI.storeGet<string>('additional_prompt', ''),
          window.electronAPI.storeGet<number>('target_scenes', 0),
          window.electronAPI.storeGet<number>('target_duration', 0),
          window.electronAPI.storeGet<string>('subtitles_per_scene', '3-8'),
          window.electronAPI.storeGet<ScriptMode>('script_mode', 'preserve'),
          window.electronAPI.storeGet<boolean>('enable_audio', true),
          window.electronAPI.storeGet<boolean>('enable_subtitle', true),
        ]);

        setGeminiApiKey(savedGemini);
        setElApiKey(savedElKey);
        setVoiceId(savedVoice);
        setStylePrompt(savedStyle);
        setCustomStyles(savedCustomStyles);
        setImageConstraints(savedConstraints);
        setAdditionalPrompt(savedAdditional);
        setTargetSceneCount(savedSceneCount);
        setTargetDuration(savedDuration);
        setSubtitlesPerScene(savedSubtitles);
        setScriptMode(savedScriptMode);
        setEnableAudio(savedAudio);
        setEnableSubtitle(savedSubtitle);

        if (savedGemini && savedElKey) {
          setElStatus('ok');
        }

        // 최근 프로젝트 목록 로드
        try {
          const projects = await window.electronAPI.getRecentProjects() as ProjectSummary[];
          setRecentProjects(projects);
        } catch (e) {
          logWarn('App', 'Failed to load recent projects', { error: e instanceof Error ? e.message : String(e) });
        }
      } catch (error) {
        logError('App', 'Init error', { error: error instanceof Error ? error.message : String(error) });
        setInitError(error instanceof Error ? error.message : String(error));
      } finally {
        setIsLoading(false);
      }
    };

    init();
  }, []);

  // === 설정 자동 저장 ===
  useEffect(() => {
    if (isLoading || !window.electronAPI) return;

    const save = async () => {
      await Promise.all([
        window.electronAPI.storeSet('geminiApiKey', geminiApiKey),
        window.electronAPI.storeSet('elevenLabsApiKey', elApiKey),
        window.electronAPI.storeSet('elevenLabsVoiceId', voiceId),
        window.electronAPI.storeSet('style_prompt', stylePrompt),
        window.electronAPI.storeSet('custom_styles', customStyles),
        window.electronAPI.storeSet('image_constraints', imageConstraints),
        window.electronAPI.storeSet('additional_prompt', additionalPrompt),
        window.electronAPI.storeSet('target_scenes', targetSceneCount),
        window.electronAPI.storeSet('target_duration', targetDuration),
        window.electronAPI.storeSet('subtitles_per_scene', subtitlesPerScene),
        window.electronAPI.storeSet('script_mode', scriptMode),
        window.electronAPI.storeSet('enable_audio', enableAudio),
        window.electronAPI.storeSet('enable_subtitle', enableSubtitle),
      ]);
    };

    save();
  }, [isLoading, geminiApiKey, elApiKey, voiceId, stylePrompt, customStyles,
      imageConstraints, additionalPrompt, targetSceneCount, targetDuration,
      subtitlesPerScene, scriptMode, enableAudio, enableSubtitle]);

  // === 인코딩 진행률 리스너 ===
  useEffect(() => {
    if (!window.electronAPI) return;

    const unsubscribe = window.electronAPI.onProgress((progress) => {
      if (progress.type === 'encode') {
        setProductionProgress({
          current: progress.percent || 0,
          total: 100,
          stage: progress.stage || '인코딩 중...'
        });
      }
    });

    return unsubscribe;
  }, []);

  // === StyleConfig 생성 ===
  const styleConfig: StyleConfig = useMemo(() => ({
    baseStyle: stylePrompt,
    additionalPrompt,
    constraints: imageConstraints,
    globalStyleFromFile: '',
  }), [stylePrompt, additionalPrompt, imageConstraints]);

  // === 통합 프롬프트 빌더 (새로운 설정 시스템 + 레거시 호환) ===
  const buildPromptForScene = useCallback((visualPrompt: string, context?: {
    storyContext?: string;
    mainCharacters?: string[];
  }) => {
    // 🔍 디버그: imageGeneration 상태 출력
    console.group('🔍 buildPromptForScene 호출');
    debugImageGenerationState(imageGeneration);

    // 새로운 설정이 활성화된 경우 (프롬프트 모듈이 있거나 활성화된 참조 이미지가 있는 경우)
    // 참조 이미지는 enabled !== false인 것만 체크 (샘플 이미지는 기본 비활성화)
    const hasNewSettings = imageGeneration.promptModules.some(m => m.enabled) ||
      imageGeneration.referenceImages.characters.some(c => c.enabled !== false) ||
      imageGeneration.referenceImages.backgrounds.some(b => b.enabled !== false) ||
      imageGeneration.referenceImages.styles.some(s => s.enabled !== false) ||
      imageGeneration.referenceImages.objects.some(o => o.enabled !== false);

    logDebug('App', 'Image generation settings check', { hasNewSettings });

    let result;
    if (hasNewSettings) {
      // 새로운 설정 시스템 사용 (레거시 styleConfig를 새 설정에 머지)
      const mergedSettings = {
        ...imageGeneration,
        style: {
          ...imageGeneration.style,
          // 레거시 스타일이 있고 새 스타일이 없는 경우 레거시 사용
          baseStyle: imageGeneration.style.baseStyle || stylePrompt,
        },
        // 레거시 추가 프롬프트 머지
        additionalPrompt: imageGeneration.additionalPrompt || additionalPrompt,
        // 레거시 제약조건 머지
        constraints: {
          ...imageGeneration.constraints,
          singleCut: imageGeneration.constraints.singleCut || imageConstraints.singleCut,
          noText: imageGeneration.constraints.noText || imageConstraints.noText,
          cinematicBg: imageGeneration.constraints.cinematicBg || imageConstraints.cinematicBg,
          koreanCharacters: imageGeneration.constraints.koreanCharacters || imageConstraints.koreanCharacters,
          nightMood: imageGeneration.constraints.nightMood || imageConstraints.nightMood,
          vibrantColors: imageGeneration.constraints.vibrantColors || imageConstraints.vibrantColors,
        }
      };
      result = buildImagePromptWithSettings(visualPrompt, mergedSettings, context);
    } else {
      // 레거시 모드: 기존 buildImagePrompt 사용
      result = {
        prompt: buildImagePrompt(visualPrompt, styleConfig),
        images: [] as string[]
      };
    }

    // 🔍 디버그: 결과 출력
    debugBuildPromptResult(result);
    console.groupEnd();

    return result;
  }, [imageGeneration, stylePrompt, additionalPrompt, imageConstraints, styleConfig]);

  // === 커스텀 스타일 추가 ===
  const addCustomStyle = () => {
    if (!newStyleName.trim() || !newStylePrompt.trim()) return;

    const newStyle: CustomStyle = {
      name: `✨ ${newStyleName.trim()}`,
      prompt: newStylePrompt.trim()
    };

    setCustomStyles(prev => [...prev, newStyle]);
    setStylePrompt(newStyle.prompt);
    setNewStyleName('');
    setNewStylePrompt('');
    setIsAddingStyle(false);
  };

  // === 커스텀 스타일 삭제 ===
  const deleteCustomStyle = (index: number) => {
    const styleToDelete = customStyles[index];
    if (stylePrompt === styleToDelete.prompt) {
      setStylePrompt(DEFAULT_STYLE);
    }
    setCustomStyles(prev => prev.filter((_, i) => i !== index));
  };

  // === 제약조건 토글 ===
  const toggleConstraint = (key: keyof ImageConstraints) => {
    setImageConstraints(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // === ElevenLabs 연결 테스트 ===
  const handleCheckConnection = async () => {
    if (!elApiKey) {
      setElStatus('fail');
      return;
    }
    setElStatus('loading');
    try {
      const result = await window.electronAPI.testElevenLabs(voiceId);
      setElStatus(result.success ? 'ok' : 'fail');
    } catch (error) {
      logError('App', 'ElevenLabs connection test failed', { error: error instanceof Error ? error.message : String(error) });
      setElStatus('fail');
    }
  };

  // === AI 제작 시작 ===
  const startProduction = async () => {
    if (!script.trim() || !geminiApiKey) return;

    setIsProcessing(true);
    setScenes([]);
    setProductionProgress({ current: 0, total: 0, stage: '대본 분석 중...' });

    try {
      // 1. 대본 분석 (Gemini API)
      const analysisResult = await window.electronAPI.analyzeScript(script, {
        projectId: currentProjectId || undefined,  // 프로젝트에 결과 저장
        targetSceneCount,
        targetDuration,
        subtitlesPerScene,
        scriptMode,
        stylePrompt,
      });

      if (!analysisResult.success || !analysisResult.scenes) {
        throw new Error(analysisResult.error || '대본 분석 실패');
      }

      // 분석 결과를 Scene 형식으로 변환
      const newScenes: Scene[] = analysisResult.scenes.map((scene: AnalysisScene, idx: number) => ({
        id: `scene-${idx + 1}`,
        subtitles: scene.texts.map((text: string) => ({ text })),
        visualPrompt: scene.visualPrompt,
        motionType: scene.motionType as MotionType,
        transitionType: scene.transitionType as TransitionType | undefined,
        status: 'pending' as const,
        selected: true,
      }));

      setScenes(newScenes);
      setProductionProgress({ current: 1, total: 1, stage: `분석 완료 (${newScenes.length}개 씬)` });

      logInfo('App', 'Script analysis result', {
        sceneCount: newScenes.length,
        globalContext: analysisResult.globalContext,
        mainCharacters: analysisResult.mainCharacters,
        totalTextLength: analysisResult.totalTextLength,
      });
    } catch (error) {
      logError('App', 'Production error', { error: error instanceof Error ? error.message : String(error) });
      setProductionProgress({ current: 0, total: 0, stage: `오류: ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      setIsProcessing(false);
    }
  };

  // === 씬 이미지 생성 ===
  const generateSceneImage = async (sceneId: string) => {
    const scene = scenes.find(s => s.id === sceneId);
    if (!scene) return;

    logInfo('Scene', 'Starting image generation', { sceneId });

    setScenes(prev => prev.map(s =>
      s.id === sceneId ? { ...s, status: 'generating' } : s
    ));

    try {
      // 새로운 통합 프롬프트 빌더 사용
      const { prompt: fullPrompt, images: referenceImages } = buildPromptForScene(scene.visualPrompt);

      // 🔍 디버그: API 호출 파라미터
      const apiOptions = {
        style: stylePrompt,
        referenceImages: referenceImages.length > 0 ? referenceImages : undefined
      };
      debugGenerateImageCall(fullPrompt, apiOptions);

      const result = await window.electronAPI.generateImage(fullPrompt, apiOptions);

      // 🔍 디버그: API 응답
      debugGenerateImageResponse(result);

      if (result.success && result.imageData) {
        setScenes(prev => prev.map(s =>
          s.id === sceneId ? {
            ...s,
            status: 'completed',
            imageUrl: result.imageData  // 이미 data:image/...;base64,... 형식
          } : s
        ));
      } else {
        logError('Scene', 'Image generation failed', { error: result.error });
        setScenes(prev => prev.map(s =>
          s.id === sceneId ? { ...s, status: 'error' } : s
        ));
      }
    } catch (error) {
      logError('Scene', 'Image generation error', { error: error instanceof Error ? error.message : String(error) });
      setScenes(prev => prev.map(s =>
        s.id === sceneId ? { ...s, status: 'error' } : s
      ));
    }
  };

  // === 전체 이미지 생성 (일괄 처리) ===
  const generateAllImages = async () => {
    // 선택된 씬 중 이미지가 없는 것들
    const pendingScenes = scenes.filter(s =>
      s.selected && (s.status === 'pending' || s.status === 'error')
    );

    if (pendingScenes.length === 0) return;

    setIsProcessing(true);
    cancelRef.current = false;
    setProductionProgress({
      current: 0,
      total: pendingScenes.length,
      stage: '이미지 생성 중...'
    });

    let completed = 0;
    let failed = 0;

    for (const scene of pendingScenes) {
      // 취소 체크
      if (cancelRef.current) break;

      // 상태 업데이트: generating
      setScenes(prev => prev.map(s =>
        s.id === scene.id ? { ...s, status: 'generating' } : s
      ));

      try {
        // 새로운 통합 프롬프트 빌더 사용
        const { prompt: fullPrompt, images: referenceImages } = buildPromptForScene(scene.visualPrompt);
        const result = await window.electronAPI.generateImage(fullPrompt, {
          style: stylePrompt,
          referenceImages: referenceImages.length > 0 ? referenceImages : undefined
        });

        // 취소 체크 (API 호출 후)
        if (cancelRef.current) {
          // 현재 생성 중인 씬 상태를 pending으로 롤백
          setScenes(prev => prev.map(s =>
            s.id === scene.id && s.status === 'generating' ? { ...s, status: 'pending' } : s
          ));
          break;
        }

        if (result.success && result.imageData) {
          setScenes(prev => prev.map(s =>
            s.id === scene.id ? {
              ...s,
              status: 'completed',
              imageUrl: result.imageData
            } : s
          ));
          completed++;
        } else {
          logError('App', 'Image generation failed', { sceneId: scene.id, error: result.error });
          setScenes(prev => prev.map(s =>
            s.id === scene.id ? { ...s, status: 'error' } : s
          ));
          failed++;
        }
      } catch (error) {
        logError('App', 'Image generation error', { sceneId: scene.id, error: error instanceof Error ? error.message : String(error) });
        setScenes(prev => prev.map(s =>
          s.id === scene.id ? { ...s, status: 'error' } : s
        ));
        failed++;
      }

      // 진행률 업데이트
      if (!cancelRef.current) {
        setProductionProgress({
          current: completed + failed,
          total: pendingScenes.length,
          stage: `이미지 생성 중... (${completed + failed}/${pendingScenes.length})`
        });
      }
    }

    // 완료
    setIsProcessing(false);
    const wasCancelled = cancelRef.current;
    cancelRef.current = false;

    if (wasCancelled) {
      setProductionProgress({
        current: completed + failed,
        total: pendingScenes.length,
        stage: `취소됨 (완료: ${completed}, 남은 작업: ${pendingScenes.length - completed - failed})`
      });
    } else {
      setProductionProgress({
        current: pendingScenes.length,
        total: pendingScenes.length,
        stage: failed > 0
          ? `완료 (성공: ${completed}, 실패: ${failed})`
          : `이미지 생성 완료 (${completed}개)`
      });
    }
  };

  // === 작업 취소 ===
  const cancelProcessing = useCallback(() => {
    cancelRef.current = true;
    setProductionProgress(prev => prev ? {
      ...prev,
      stage: '취소 중...'
    } : null);
  }, []);

  // === 생성 가능한 씬 수 계산 ===
  const pendingImageCount = useMemo(() => {
    return scenes.filter(s => s.selected && (s.status === 'pending' || s.status === 'error')).length;
  }, [scenes]);

  // === TTS 생성이 필요한 자막 수 계산 ===
  const pendingTTSCount = useMemo(() => {
    return scenes
      .filter(s => s.selected && s.imageUrl)  // 이미지가 있는 선택된 씬만
      .reduce((count, scene) => {
        return count + scene.subtitles.filter(sub => !sub.audioUrl).length;
      }, 0);
  }, [scenes]);

  // === ArrayBuffer를 Base64 Data URL로 변환 ===
  const arrayBufferToDataUrl = (buffer: ArrayBuffer, mimeType: string = 'audio/mpeg'): string => {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return `data:${mimeType};base64,${btoa(binary)}`;
  };

  // === 전체 TTS 생성 (일괄 처리) ===
  const generateAllTTS = async () => {
    if (!elApiKey || !voiceId) return;

    // 선택된 씬 중 이미지가 있는 것들의 TTS가 없는 자막들 수집
    const subtitlesToProcess: { sceneId: string; subtitleIndex: number; text: string }[] = [];

    scenes.forEach(scene => {
      if (scene.selected && scene.imageUrl) {
        scene.subtitles.forEach((sub, idx) => {
          if (!sub.audioUrl && sub.text.trim()) {
            subtitlesToProcess.push({
              sceneId: scene.id,
              subtitleIndex: idx,
              text: sub.text
            });
          }
        });
      }
    });

    if (subtitlesToProcess.length === 0) return;

    setIsProcessing(true);
    cancelRef.current = false;
    setProductionProgress({
      current: 0,
      total: subtitlesToProcess.length,
      stage: 'TTS 생성 중...'
    });

    let completed = 0;
    let failed = 0;

    for (const item of subtitlesToProcess) {
      // 취소 체크
      if (cancelRef.current) break;

      try {
        const result = await window.electronAPI.generateTTS(item.text, voiceId);

        // 취소 체크 (API 호출 후)
        if (cancelRef.current) break;

        if (result.success && result.audioData) {
          const audioUrl = arrayBufferToDataUrl(result.audioData);
          const duration = result.duration || 0;

          // 해당 자막 업데이트
          setScenes(prev => prev.map(scene => {
            if (scene.id === item.sceneId) {
              const newSubtitles = [...scene.subtitles];
              newSubtitles[item.subtitleIndex] = {
                ...newSubtitles[item.subtitleIndex],
                audioUrl,
                duration
              };
              return { ...scene, subtitles: newSubtitles };
            }
            return scene;
          }));
          completed++;
        } else {
          logError('App', 'TTS generation failed', { text: item.text.substring(0, 30), error: result.error });
          failed++;
        }
      } catch (error) {
        logError('App', 'TTS generation error', { text: item.text.substring(0, 30), error: error instanceof Error ? error.message : String(error) });
        failed++;
      }

      // 진행률 업데이트
      if (!cancelRef.current) {
        setProductionProgress({
          current: completed + failed,
          total: subtitlesToProcess.length,
          stage: `TTS 생성 중... (${completed + failed}/${subtitlesToProcess.length})`
        });
      }
    }

    // 완료
    setIsProcessing(false);
    const wasCancelled = cancelRef.current;
    cancelRef.current = false;

    if (wasCancelled) {
      setProductionProgress({
        current: completed + failed,
        total: subtitlesToProcess.length,
        stage: `취소됨 (완료: ${completed}, 남은 작업: ${subtitlesToProcess.length - completed - failed})`
      });
    } else {
      setProductionProgress({
        current: subtitlesToProcess.length,
        total: subtitlesToProcess.length,
        stage: failed > 0
          ? `TTS 완료 (성공: ${completed}, 실패: ${failed})`
          : `TTS 생성 완료 (${completed}개)`
      });
    }
  };

  // === 워크플로우 스텝 ===
  const workflowSteps: WorkflowStep[] = useMemo(() => {
    const hasScript = script.trim().length > 0;
    const hasScenes = scenes.length > 0;
    const allImagesReady = hasScenes && scenes.filter(s => s.selected).every(s => s.imageUrl);
    const allTTSReady = !enableAudio || (hasScenes && scenes.filter(s => s.selected && s.imageUrl).every(s =>
      s.subtitles.every(sub => sub.audioUrl)
    ));

    return [
      {
        id: 'script',
        label: '대본',
        panel: 'script' as PanelType,
        status: hasScript ? 'completed' : (activePanel === 'script' ? 'active' : 'pending')
      },
      {
        id: 'style',
        label: '스타일',
        panel: 'style' as PanelType,
        status: hasScript ? (activePanel === 'style' ? 'active' : 'completed') : 'pending'
      },
      {
        id: 'generate',
        label: '생성',
        status: allImagesReady ? 'completed' : (hasScenes ? 'active' : 'pending')
      },
      {
        id: 'tts',
        label: 'TTS',
        status: allTTSReady && allImagesReady ? 'completed' : (allImagesReady ? 'active' : 'pending')
      },
      {
        id: 'export',
        label: '내보내기',
        status: allTTSReady && allImagesReady ? 'active' : 'pending'
      }
    ];
  }, [script, scenes, enableAudio, activePanel]);

  // === 영상 내보내기 가능 여부 ===
  const canExportVideo = useMemo(() => {
    // 선택된 씬 중 이미지가 있고, 음성이 ON이면 모든 자막에 TTS가 있어야 함
    const selectedWithImages = scenes.filter(s => s.selected && s.imageUrl);
    if (selectedWithImages.length === 0) return false;

    if (enableAudio) {
      // 모든 자막에 오디오가 있어야 함
      return selectedWithImages.every(scene =>
        scene.subtitles.every(sub => sub.audioUrl)
      );
    }

    return true;
  }, [scenes, enableAudio]);

  // === 영상 내보내기 ===
  const exportVideo = async () => {
    // 저장 위치 선택
    const result = await window.electronAPI.showSaveDialog({
      title: '영상 저장',
      defaultPath: `ganasu_video_${Date.now()}.mp4`,
      filters: [
        { name: 'MP4 Video', extensions: ['mp4'] }
      ]
    });

    if (result.canceled || !result.filePath) return;

    setIsProcessing(true);
    cancelRef.current = false;
    setProductionProgress({
      current: 0,
      total: 100,
      stage: '영상 인코딩 준비 중...'
    });

    try {
      // 선택된 씬 중 이미지가 있는 것만 필터링
      const selectedScenes = scenes.filter(s => s.selected && s.imageUrl);

      // 씬 데이터 준비
      const sceneData = selectedScenes.map(scene => ({
        id: scene.id,
        imageData: scene.imageUrl!,
        subtitles: scene.subtitles.map(sub => ({
          text: sub.text,
          audioData: sub.audioUrl,
          duration: sub.duration || 3
        }))
      }));

      // 인코딩 요청
      const encodeResult = await window.electronAPI.encodeVideoDirect({
        scenes: sceneData,
        outputPath: result.filePath,
        enableSubtitle,
        resolution: { width: 1920, height: 1080 },
        fps: 30,
        bitrate: '8000k',
        codec: 'h264'
      });

      if (encodeResult.success) {
        setProductionProgress({
          current: 100,
          total: 100,
          stage: '영상 내보내기 완료!'
        });

        // 완료 알림
        logInfo('App', 'Video exported', { path: encodeResult.outputPath });
      } else {
        throw new Error(encodeResult.error || '인코딩 실패');
      }

    } catch (error) {
      logError('App', 'Video export error', { error: error instanceof Error ? error.message : String(error) });
      setProductionProgress({
        current: 0,
        total: 100,
        stage: `오류: ${error instanceof Error ? error.message : String(error)}`
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // === 씬 선택 토글 ===
  const toggleSceneSelection = (sceneId: string) => {
    setScenes(prev => prev.map(s =>
      s.id === sceneId ? { ...s, selected: !s.selected } : s
    ));
  };

  // === 씬 업데이트 ===
  const updateScene = (sceneId: string, updates: Partial<Scene>) => {
    setScenes(prev => prev.map(s =>
      s.id === sceneId ? { ...s, ...updates } : s
    ));
  };

  // === 자막 업데이트 ===
  const updateSubtitle = (sceneId: string, subtitleIndex: number, updates: Partial<Subtitle>) => {
    setScenes(prev => prev.map(scene => {
      if (scene.id === sceneId) {
        const newSubtitles = [...scene.subtitles];
        newSubtitles[subtitleIndex] = { ...newSubtitles[subtitleIndex], ...updates };
        return { ...scene, subtitles: newSubtitles };
      }
      return scene;
    }));
  };

  // === 단일 TTS 생성/재생성 ===
  const regenerateSingleTTS = async (sceneId: string, subtitleIndex: number) => {
    if (!elApiKey || !voiceId) return;

    const scene = scenes.find(s => s.id === sceneId);
    if (!scene) return;

    const subtitle = scene.subtitles[subtitleIndex];
    if (!subtitle || !subtitle.text.trim()) return;

    try {
      const result = await window.electronAPI.generateTTS(subtitle.text, voiceId);

      if (result.success && result.audioData) {
        const audioUrl = arrayBufferToDataUrl(result.audioData);
        const duration = result.duration || 0;

        setScenes(prev => prev.map(s => {
          if (s.id === sceneId) {
            const newSubtitles = [...s.subtitles];
            newSubtitles[subtitleIndex] = {
              ...newSubtitles[subtitleIndex],
              audioUrl,
              duration
            };
            return { ...s, subtitles: newSubtitles };
          }
          return s;
        }));
      } else {
        logError('App', 'Single TTS generation failed', { error: result.error });
      }
    } catch (error) {
      logError('App', 'Single TTS generation error', { error: error instanceof Error ? error.message : String(error) });
    }
  };

  // === 씬 삭제 ===
  const deleteScene = (sceneId: string) => {
    setScenes(prev => prev.filter(s => s.id !== sceneId));
    if (selectedSceneId === sceneId) {
      setSelectedSceneId(null);
    }
  };

  // === 오디오 재생 ===
  const playAudio = (audioUrl: string) => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    audioRef.current = new Audio(audioUrl);
    audioRef.current.play().catch(err => {
      logError('App', 'Audio playback error', { error: err instanceof Error ? err.message : String(err), audioUrl });
    });
  };

  // === 새 프로젝트 생성 ===
  const createNewProject = async (name: string) => {
    try {
      const project = await window.electronAPI.createProject(name) as Project;
      setCurrentProjectId(project.id);
      setProjectName(project.name);
      setScenes([]);
      setScript('');
      setShowProjectManager(false);
      setHasUnsavedChanges(false);

      // 최근 프로젝트 목록 갱신
      const projects = await window.electronAPI.getRecentProjects() as ProjectSummary[];
      setRecentProjects(projects);
    } catch (error) {
      logError('App', 'Failed to create project', { error: error instanceof Error ? error.message : String(error) });
    }
  };

  // === 프로젝트 저장 ===
  const saveCurrentProject = async () => {
    if (!currentProjectId) return;

    setIsSaving(true);
    try {
      const project: Project = {
        id: currentProjectId,
        name: projectName,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        settings: {
          style: stylePrompt,
          voice: voiceId,
          resolution: { width: 1920, height: 1080 },
          fps: 30,
          subtitlesPerScene
        },
        scenes
      };

      await window.electronAPI.saveProject(project);
      setHasUnsavedChanges(false);

      // 최근 프로젝트 목록 갱신
      const projects = await window.electronAPI.getRecentProjects() as ProjectSummary[];
      setRecentProjects(projects);
    } catch (error) {
      logError('App', 'Failed to save project', { error: error instanceof Error ? error.message : String(error) });
    } finally {
      setIsSaving(false);
    }
  };

  // === 프로젝트 불러오기 ===
  const loadProject = async (projectId: string) => {
    try {
      logInfo('App', 'Loading project', { projectId });
      const project = await window.electronAPI.loadProject(projectId) as Project;

      logInfo('App', 'Project loaded', {
        id: project.id,
        name: project.name,
        scenesCount: project.scenes?.length || 0,
        scenes: project.scenes?.map((s, i) => ({
          index: i,
          id: s.id?.substring(0, 8),
          subtitlesCount: s.subtitles?.length || 0,
          hasImage: !!s.imageUrl
        }))
      });

      setCurrentProjectId(project.id);
      setProjectName(project.name);
      setScenes(project.scenes || []);
      setStylePrompt(project.settings.style);
      setVoiceId(project.settings.voice);
      setSubtitlesPerScene(project.settings.subtitlesPerScene);
      setShowProjectManager(false);
      setHasUnsavedChanges(false);
      setSelectedSceneId(null);
    } catch (error) {
      logError('App', 'Failed to load project', { error: error instanceof Error ? error.message : String(error) });
    }
  };

  // === 프로젝트 닫기 ===
  const closeProject = () => {
    if (hasUnsavedChanges) {
      if (!confirm('저장하지 않은 변경사항이 있습니다. 닫으시겠습니까?')) {
        return;
      }
    }

    setCurrentProjectId(null);
    setProjectName('');
    setScenes([]);
    setScript('');
    setSelectedSceneId(null);
    setShowProjectManager(true);
    setHasUnsavedChanges(false);
  };

  // === 프로젝트 삭제 ===
  const deleteProject = async (projectId: string) => {
    if (!confirm('이 프로젝트를 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.')) {
      return;
    }

    try {
      await window.electronAPI.deleteProject(projectId);

      // 현재 열린 프로젝트면 닫기
      if (currentProjectId === projectId) {
        setCurrentProjectId(null);
        setProjectName('');
        setScenes([]);
        setSelectedSceneId(null);
      }

      // 목록 갱신
      const projects = await window.electronAPI.getRecentProjects() as ProjectSummary[];
      setRecentProjects(projects);
    } catch (error) {
      logError('App', 'Failed to delete project', { error: error instanceof Error ? error.message : String(error) });
    }
  };

  // === 씬 변경 감지 및 자동 저장 ===
  useEffect(() => {
    if (currentProjectId && scenes.length > 0) {
      setHasUnsavedChanges(true);

      // 디바운스된 자동 저장 (2초 후)
      const autoSaveTimer = setTimeout(async () => {
        try {
          const project: Project = {
            id: currentProjectId,
            name: projectName,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            settings: {
              style: stylePrompt,
              voice: voiceId,
              resolution: { width: 1920, height: 1080 },
              fps: 30,
              subtitlesPerScene
            },
            scenes
          };

          logInfo('App', 'Auto-saving project', {
            projectId: currentProjectId,
            scenesCount: scenes.length,
            firstSceneSubtitles: scenes[0]?.subtitles?.length || 0
          });

          await window.electronAPI.saveProject(project);
          setHasUnsavedChanges(false);
          logInfo('App', 'Auto-save completed');
        } catch (error) {
          logError('App', 'Auto-save failed', { error: error instanceof Error ? error.message : String(error) });
        }
      }, 2000);

      return () => clearTimeout(autoSaveTimer);
    }
  }, [scenes, currentProjectId, projectName, stylePrompt, voiceId, subtitlesPerScene]);

  // === 선택된 씬 가져오기 ===
  const selectedScene = scenes.find(s => s.id === selectedSceneId);
  const selectedSceneIndex = scenes.findIndex(s => s.id === selectedSceneId);

  // === 로딩 화면 ===
  if (isLoading) {
    return (
      <div className="loading-container">
        <div className="spinner" />
        <p>로딩 중...</p>
      </div>
    );
  }

  // === 에러 화면 ===
  if (initError) {
    return (
      <div className="loading-container">
        <p style={{ color: 'red' }}>초기화 오류: {initError}</p>
        <p>Electron 환경에서 실행해주세요.</p>
      </div>
    );
  }

  // === 프로젝트 매니저 화면 ===
  if (showProjectManager) {
    return (
      <ProjectManager
        recentProjects={recentProjects}
        onCreateProject={createNewProject}
        onLoadProject={loadProject}
        onDeleteProject={deleteProject}
      />
    );
  }

  // === 메인 레이아웃 ===
  return (
    <div className="app-v2">
      {/* === 헤더 === */}
      <header className="header-v2">
        <div className="header-left-v2">
          <button className="btn-icon" onClick={closeProject} title="프로젝트 닫기">
            <FolderOpen size={18} />
          </button>
          <div className="project-name-v2">
            <input
              type="text"
              value={projectName}
              onChange={(e) => {
                setProjectName(e.target.value);
                setHasUnsavedChanges(true);
              }}
              placeholder="프로젝트 이름"
            />
            {hasUnsavedChanges && <span className="unsaved-indicator" title="저장되지 않은 변경사항" />}
          </div>
          <button
            className={`btn btn-sm ${isSaving ? 'btn-ghost' : 'btn-primary'}`}
            onClick={saveCurrentProject}
            disabled={isSaving || !currentProjectId}
            title="프로젝트 저장"
          >
            {isSaving ? <Loader2 className="spin" size={14} /> : <Save size={14} />}
            저장
          </button>
        </div>

        <div className="header-right-v2">
          <button className="btn-icon" onClick={() => setShowGuide(true)} title="사용 가이드">
            <HelpCircle size={18} />
          </button>
          <button className="btn-icon" onClick={() => setShowSettings(true)} title="고급 설정">
            <Settings size={18} />
          </button>
        </div>
      </header>

      {/* === 메인 컨텐츠 === */}
      <main className="app-body-v2">
        {/* === Navigation Rail === */}
        <NavigationRail
          activePanel={activePanel}
          onPanelChange={setActivePanel}
          apiStatus={{
            gemini: !!geminiApiKey,
            elevenlabs: elStatus === 'ok'
          }}
        />

        {/* === 확장 패널 === */}
        {activePanel === 'script' && (
          <ScriptPanel
            script={script}
            onScriptChange={setScript}
            scriptMode={scriptMode}
            onScriptModeChange={setScriptMode}
            enableAudio={enableAudio}
            onEnableAudioChange={setEnableAudio}
            enableSubtitle={enableSubtitle}
            onEnableSubtitleChange={setEnableSubtitle}
            onClose={() => setActivePanel(null)}
          />
        )}

        {activePanel === 'style' && (
          <StylePanel
            stylePrompt={stylePrompt}
            onStyleChange={setStylePrompt}
            customStyles={customStyles}
            onAddCustomStyle={(style) => setCustomStyles(prev => [...prev, style])}
            onDeleteCustomStyle={deleteCustomStyle}
            imageConstraints={imageConstraints}
            onConstraintToggle={toggleConstraint}
            onClose={() => setActivePanel(null)}
          />
        )}

        {activePanel === 'references' && (
          <ReferencesPanel
            onClose={() => setActivePanel(null)}
          />
        )}

        {activePanel === 'settings' && (
          <SettingsPanel2
            targetSceneCount={targetSceneCount}
            onTargetSceneCountChange={setTargetSceneCount}
            targetDuration={targetDuration}
            onTargetDurationChange={setTargetDuration}
            subtitlesPerScene={subtitlesPerScene}
            onSubtitlesPerSceneChange={setSubtitlesPerScene}
            geminiApiKey={geminiApiKey}
            onGeminiApiKeyChange={setGeminiApiKey}
            elApiKey={elApiKey}
            onElApiKeyChange={setElApiKey}
            voiceId={voiceId}
            onVoiceIdChange={setVoiceId}
            elStatus={elStatus}
            onCheckConnection={handleCheckConnection}
            onClose={() => setActivePanel(null)}
          />
        )}

        {/* === 메인 패널 (Workflow + Content + Action) === */}
        <div className={`main-panel-v2 ${selectedScene ? 'with-editor' : ''}`}>
          {/* Workflow Bar */}
          <WorkflowBar
            steps={workflowSteps}
            onStepClick={(step) => {
              if (step.panel) {
                setActivePanel(step.panel);
              }
            }}
          />

          {/* Content Area */}
          <div className="content-area-v2">
          {/* 씬이 없을 때 */}
          {scenes.length === 0 ? (
            <div className="empty-state">
              <Film size={48} />
              <h2>대본을 입력하고 AI 제작을 시작하세요</h2>
              <p>대본을 분석하여 자동으로 씬을 생성합니다</p>
            </div>
          ) : (
            <>
              {/* 씬 카드 그리드 */}
              <div className="scene-grid">
                {scenes.map((scene, index) => (
                  <div
                    key={scene.id}
                    className={`scene-card ${selectedSceneId === scene.id ? 'selected' : ''} ${scene.selected ? 'checked' : ''} animate-fadeInUp stagger-${Math.min(index + 1, 6)}`}
                    onClick={() => setSelectedSceneId(scene.id === selectedSceneId ? null : scene.id)}
                  >
                    {/* 체크박스 */}
                    <button
                      className="scene-checkbox"
                      onClick={(e) => { e.stopPropagation(); toggleSceneSelection(scene.id); }}
                    >
                      {scene.selected ? <CheckCircle2 size={16} /> : <div className="checkbox-empty" />}
                    </button>

                    {/* 씬 번호 */}
                    <div className="scene-number">{index + 1}</div>

                    {/* 이미지 영역 */}
                    <div className="scene-image">
                      {scene.imageUrl ? (
                        <img src={scene.imageUrl} alt={`Scene ${index + 1}`} />
                      ) : scene.status === 'generating' ? (
                        <div className="generating">
                          <Loader2 className="spin" size={24} />
                        </div>
                      ) : scene.status === 'error' ? (
                        <div className="error">
                          <AlertCircle size={24} />
                        </div>
                      ) : (
                        <button
                          className="generate-btn"
                          onClick={(e) => { e.stopPropagation(); generateSceneImage(scene.id); }}
                        >
                          <ImageIcon size={20} />
                          <span>이미지 생성</span>
                        </button>
                      )}
                    </div>

                    {/* 자막 미리보기 + TTS 상태 */}
                    <div className="scene-subtitle">
                      <span className="subtitle-text">
                        {scene.subtitles[0]?.text.substring(0, 50)}
                        {(scene.subtitles[0]?.text.length || 0) > 50 ? '...' : ''}
                      </span>
                      {enableAudio && scene.imageUrl && (
                        <span className={`tts-status ${
                          scene.subtitles.every(s => s.audioUrl) ? 'complete' :
                          scene.subtitles.some(s => s.audioUrl) ? 'partial' : 'pending'
                        }`}>
                          <Volume2 size={12} />
                          {scene.subtitles.filter(s => s.audioUrl).length}/{scene.subtitles.length}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
          </div>

          {/* Action Bar */}
          <ActionBar
            progress={productionProgress}
            isProcessing={isProcessing}
            canStartProduction={!isProcessing && !!script.trim() && !!geminiApiKey}
            canExportVideo={canExportVideo && !isProcessing}
            pendingImageCount={pendingImageCount}
            pendingTTSCount={pendingTTSCount}
            onStartProduction={startProduction}
            onGenerateImages={generateAllImages}
            onGenerateTTS={generateAllTTS}
            onExportVideo={exportVideo}
            onCancel={cancelProcessing}
            enableAudio={enableAudio}
            hasScenes={scenes.length > 0}
          />
        </div>

        {/* === 씬 편집 패널 === */}
        {selectedScene && (
          <SceneEditor
            scene={selectedScene}
            sceneIndex={selectedSceneIndex}
            onClose={() => setSelectedSceneId(null)}
            onUpdateScene={updateScene}
            onUpdateSubtitle={updateSubtitle}
            onRegenerateImage={generateSceneImage}
            onRegenerateTTS={regenerateSingleTTS}
            onDeleteScene={deleteScene}
            onPlayAudio={playAudio}
            isProcessing={isProcessing}
          />
        )}
      </main>

      {/* === 설정 패널 (고급) === */}
      <SettingsPanel
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
      />

      {/* === 가이드 모달 === */}
      {showGuide && <GuideModal onClose={() => setShowGuide(false)} />}
    </div>
  );
}
