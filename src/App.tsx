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
  ImageConstraints, ScriptAnalysisResult,
  EffectPreset, DEFAULT_EFFECT_PRESETS, MOTION_OPTIONS, TRANSITION_OPTIONS
} from './types';
import { buildStylePrompt } from './types/settings';
import { SettingsPanel } from './components/settings';
import {
  useImageGenerationSettings,
  useContentTypeSettings,
  useVideoOutputSettings,
  useProductionSettings,
  useApiSettings,
  useStyleSettings,
  useAudioSettings
} from './contexts/SettingsContext';
import { buildImagePromptWithSettings } from './utils/promptBuilder';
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
  ScriptPanel, StylePanel, ReferencesPanel
} from './components/layout';
// Extracted Components
import { GuideModal } from './components/GuideModal';
import { SceneEditor } from './components/SceneEditor';
import { ProjectManager, ProjectSummary } from './components/ProjectManager';
import StepRegeneration from './components/StepRegeneration';
import { StyleImportModal } from './components/StyleImportModal';
import { BatchEffectsPanel } from './components/BatchEffectsPanel';
import { ImageLightbox } from './components/ImageLightbox';
import { PasswordModal } from './components/PasswordModal';

// 스크립트 분석 결과 씬 타입
type AnalysisScene = NonNullable<ScriptAnalysisResult['scenes']>[number];

// 프로젝트 타입
interface Project {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  script?: string; // 원본 대본
  settings: {
    style: string;
    voice: string;
    resolution: { width: number; height: number };
    fps: number;
    subtitlesPerScene: string;
  };
  scenes: Scene[];
}

// ===== 병렬 처리 상수 (속도 최적화) =====
const CONCURRENT_IMAGES = 4;  // Gemini Pro: 4개 동시 (RPM 한도 기준)
const CONCURRENT_TTS = 5;     // ElevenLabs Starter+: 5개 동시
const TTS_DELAY_MS = 200;     // 최소화된 간격 (Rate Limit 보호)

// ===== 유틸리티 함수 =====
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// ===== 메인 앱 컴포넌트 =====

export default function App() {
  // === 인증 상태 ===
  const [isAuthenticated, setIsAuthenticated] = useState(false);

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

  // === API 키 (Context에서 관리) ===
  const { api, setGeminiApiKey, setElevenLabsApiKey } = useApiSettings();
  const geminiApiKey = api.geminiApiKey || '';
  const elApiKey = api.elevenLabsApiKey || '';
  const [elStatus, setElStatus] = useState<'idle' | 'loading' | 'ok' | 'fail'>('idle');

  // === 오디오 설정 (Context에서 관리) ===
  const { audio, updateAudio } = useAudioSettings();
  const voiceId = audio.tts.voiceId;
  const setVoiceId = useCallback((id: string) => {
    updateAudio({ tts: { ...audio.tts, voiceId: id } });
  }, [audio.tts, updateAudio]);

  // === 대본 & 씬 ===
  const [script, setScript] = useState('');
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);

  // === 스타일 설정 (Context + 레거시 호환) ===
  const {
    styleSettings,
    globalStyleId,
    characterStyleId,
    customGlobalStyles,
    customCharacters,
    constraints: styleConstraints,
    additionalPrompt: styleAdditionalPrompt,
    setGlobalStyle,
    setCharacterStyle,
    addCustomGlobalStyle,
    removeCustomGlobalStyle,
    addCustomCharacter,
    removeCustomCharacter,
    updateConstraints,
    setAdditionalPrompt: setStyleAdditionalPrompt
  } = useStyleSettings();

  // 스타일 프롬프트 (2-레벨 스타일 시스템에서 빌드)
  const stylePrompt = useMemo(() => {
    console.log('[App] Building stylePrompt, characterStyleId:', styleSettings.characterStyleId);
    const result = buildStylePrompt(styleSettings) || '';
    console.log('[App] stylePrompt result:', result.substring(0, 200) + (result.length > 200 ? '...' : ''));
    return result;
  }, [styleSettings]);

  // 레거시 additionalPrompt (새 시스템으로 연결)
  const additionalPrompt = styleAdditionalPrompt;
  const setAdditionalPrompt = setStyleAdditionalPrompt;

  // 레거시 imageConstraints (새 시스템으로 연결)
  const imageConstraints: ImageConstraints = useMemo(() => ({
    singleCut: styleConstraints.singleCut,
    noText: styleConstraints.noText,
    cinematicBg: true,
    koreanCharacters: false,
    nightMood: false,
    vibrantColors: true
  }), [styleConstraints]);

  const setImageConstraints = useCallback((value: ImageConstraints | ((prev: ImageConstraints) => ImageConstraints)) => {
    const newConstraints = typeof value === 'function' ? value(imageConstraints) : value;
    updateConstraints({
      singleCut: newConstraints.singleCut,
      noText: newConstraints.noText,
      fullFrame: styleConstraints.fullFrame
    });
  }, [imageConstraints, styleConstraints.fullFrame, updateConstraints]);

  // === 새로운 이미지 생성 설정 (SettingsContext) ===
  const { imageGeneration } = useImageGenerationSettings();
  const { contentType } = useContentTypeSettings();
  const { videoOutput } = useVideoOutputSettings();

  // === 제작 설정 (Context에서 관리) ===
  const {
    production,
    setTargetSceneCount,
    setTargetDuration,
    setSubtitlesPerScene,
    setScriptMode,
    setEnableAudio,
    setEnableSubtitle
  } = useProductionSettings();
  const targetSceneCount = production.targetSceneCount;
  const targetDuration = production.targetDuration;
  const subtitlesPerScene = production.subtitlesPerScene;
  const scriptMode = production.scriptMode;
  const enableAudio = production.enableAudio;
  const enableSubtitle = production.enableSubtitle;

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
  const [settingsInitialTab, setSettingsInitialTab] = useState<'content' | 'style' | 'image' | 'audio' | 'video' | 'production' | 'api'>('content');
  const [showGuide, setShowGuide] = useState(false);
  const [showStyleImportModal, setShowStyleImportModal] = useState(false);

  // === 새 레이아웃 상태 ===
  const [activePanel, setActivePanel] = useState<PanelType>('script');
  const [showBatchEffectsPanel, setShowBatchEffectsPanel] = useState(true);  // Phase 8: 일괄 효과 패널 토글

  // === 이미지 라이트박스 상태 ===
  const [lightboxSceneIndex, setLightboxSceneIndex] = useState<number | null>(null);

  // === 초기화 (Context가 설정 로드를 처리함) ===
  useEffect(() => {
    const init = async () => {
      try {
        if (!window.electronAPI) {
          setInitError('Electron API not available');
          setIsLoading(false);
          return;
        }

        // API 키 상태 확인 (Context에서 이미 로드됨)
        if (geminiApiKey && elApiKey) {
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
  }, [geminiApiKey, elApiKey]);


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

  // === 캐릭터 스타일 'none'일 때 visualPrompt에서 스틱맨 표현 직접 제거 ===
  useEffect(() => {
    if (styleSettings.characterStyleId !== 'none') return;
    if (scenes.length === 0) return;

    // 스틱맨 표현이 있는 씬이 있는지 먼저 확인 (무한루프 방지)
    const hasStickmanContent = scenes.some(scene => {
      const lower = scene.visualPrompt.toLowerCase();
      return lower.includes('stickman') || lower.includes('stick figure') || lower.includes('stick man');
    });

    if (!hasStickmanContent) return;

    // 스틱맨 관련 표현 패턴
    const stickmanPatterns = [
      /\bstick\s*(?:man|men|figure|figures?|person|people|character|characters?)\b/gi,
      /\bstickman\b/gi,
      /\bstickmen\b/gi,
      /\bsimple\s+line\s+(?:art\s+)?(?:character|figure|person)\b/gi,
      /\bminimalist\s+line\s+(?:character|figure)\b/gi,
      /\bline\s+drawing\s+(?:character|figure|person)\b/gi,
      /\bsimplistic\s+(?:character|figure)\b/gi,
      /,?\s*(?:in\s+)?stickman\s+style/gi,
      /,?\s*stick\s+figure\s+style/gi,
      /,?\s*(?:as\s+)?(?:a\s+)?stickman/gi,
    ];

    const cleanPrompt = (prompt: string): string => {
      let cleaned = prompt;
      for (const pattern of stickmanPatterns) {
        cleaned = cleaned.replace(pattern, '');
      }
      cleaned = cleaned.replace(/\s{2,}/g, ' ').trim();
      cleaned = cleaned.replace(/,\s*,/g, ',').replace(/,\s*$/g, '').replace(/^\s*,/g, '');
      return cleaned;
    };

    // 씬 데이터 직접 수정
    console.log('[App] Cleaning stickman references from visualPrompts...');
    setScenes(prev => prev.map(scene => {
      const original = scene.visualPrompt;
      const cleaned = cleanPrompt(original);
      if (original !== cleaned) {
        console.log(`[App] Scene ${scene.id}: Removed stickman content`, {
          before: original.substring(0, 100),
          after: cleaned.substring(0, 100)
        });
        return { ...scene, visualPrompt: cleaned };
      }
      return scene;
    }));
  }, [styleSettings.characterStyleId, scenes]);

  // === 통합 프롬프트 빌더 (2-레벨 스타일 시스템) ===
  const buildPromptForScene = useCallback((visualPrompt: string, context?: {
    storyContext?: string;
    mainCharacters?: string[];
  }) => {
    // 🔍 디버그: imageGeneration 상태 출력
    console.group('🔍 buildPromptForScene 호출');
    debugImageGenerationState(imageGeneration);

    // 새로운 설정 시스템 사용 (2-레벨 스타일 + 참조 이미지)
    const mergedSettings = {
      ...imageGeneration,
      style: {
        ...imageGeneration.style,
        // 2-레벨 스타일에서 빌드된 stylePrompt 사용
        baseStyle: imageGeneration.style.baseStyle || stylePrompt,
      },
      // 추가 프롬프트 머지
      additionalPrompt: imageGeneration.additionalPrompt || additionalPrompt,
      // 제약조건 머지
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
    const result = buildImagePromptWithSettings(visualPrompt, mergedSettings, context);

    // 🔍 디버그: 결과 출력
    debugBuildPromptResult(result);
    console.groupEnd();

    return result;
  }, [imageGeneration, stylePrompt, additionalPrompt, imageConstraints]);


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
      // 통합 프롬프트 빌더 사용
      const { prompt: fullPrompt, images: referenceImages } = buildPromptForScene(scene.visualPrompt);

      // 🔍 디버그: 스타일 프롬프트에 stickman이 포함되어 있는지 확인
      console.log('[generateSceneImage] stylePrompt check:', {
        characterStyleId: styleSettings.characterStyleId,
        containsStickman: stylePrompt.toLowerCase().includes('stickman'),
        stylePromptPreview: stylePrompt.substring(0, 300)
      });

      // 🔍 디버그: 최종 프롬프트에 stickman이 있는지 확인
      console.log('[generateSceneImage] fullPrompt check:', {
        containsStickman: fullPrompt.toLowerCase().includes('stickman'),
        fullPromptPreview: fullPrompt.substring(0, 500)
      });

      // 🔍 디버그: API 호출 파라미터
      const apiOptions = {
        style: stylePrompt,
        referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
        aspectRatio: contentType.aspectRatio !== 'custom' ? contentType.aspectRatio : '16:9'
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

  // === 전체 이미지 생성 (병렬 처리) ===
  const generateAllImages = async () => {
    // 선택된 씬 중 이미지가 없는 것들
    const pendingScenes = scenes.filter(s =>
      s.selected && (s.status === 'pending' || s.status === 'error')
    );

    if (pendingScenes.length === 0) return;

    setIsProcessing(true);
    cancelRef.current = false;

    const totalBatches = Math.ceil(pendingScenes.length / CONCURRENT_IMAGES);
    let completed = 0;
    let failed = 0;

    setProductionProgress({
      current: 0,
      total: pendingScenes.length,
      stage: `이미지 생성 중... (배치 1/${totalBatches}, ${CONCURRENT_IMAGES}개 동시)`
    });

    // Chunk 단위 병렬 처리
    for (let i = 0; i < pendingScenes.length; i += CONCURRENT_IMAGES) {
      // 취소 체크
      if (cancelRef.current) break;

      const chunk = pendingScenes.slice(i, i + CONCURRENT_IMAGES);
      const batchNum = Math.floor(i / CONCURRENT_IMAGES) + 1;

      // 진행률 업데이트 (배치 시작)
      setProductionProgress({
        current: completed + failed,
        total: pendingScenes.length,
        stage: `이미지 생성 중... (배치 ${batchNum}/${totalBatches}, ${chunk.length}개 동시)`
      });

      // 청크 내 모든 씬 상태를 generating으로 변경
      setScenes(prev => prev.map(s =>
        chunk.find(c => c.id === s.id) ? { ...s, status: 'generating' } : s
      ));

      // 청크 내 병렬 처리 (Promise.allSettled 사용)
      const results = await Promise.allSettled(
        chunk.map(async (scene) => {
          const { prompt: fullPrompt, images: referenceImages } = buildPromptForScene(scene.visualPrompt);
          const result = await window.electronAPI.generateImage(fullPrompt, {
            style: stylePrompt,
            referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
            aspectRatio: contentType.aspectRatio !== 'custom' ? contentType.aspectRatio : '16:9'
          });
          return { sceneId: scene.id, result };
        })
      );

      // 취소 체크 (배치 완료 후)
      if (cancelRef.current) {
        // 현재 배치 씬들 상태를 pending으로 롤백
        setScenes(prev => prev.map(s =>
          chunk.find(c => c.id === s.id) && s.status === 'generating'
            ? { ...s, status: 'pending' } : s
        ));
        break;
      }

      // 결과 처리 (개별 실패해도 계속 진행)
      results.forEach((settledResult, idx) => {
        const sceneId = chunk[idx].id;

        if (settledResult.status === 'fulfilled') {
          const { result } = settledResult.value;
          if (result.success && result.imageData) {
            setScenes(prev => prev.map(s =>
              s.id === sceneId ? { ...s, status: 'completed', imageUrl: result.imageData } : s
            ));
            completed++;
          } else {
            logError('App', 'Image generation failed', { sceneId, error: result.error });
            setScenes(prev => prev.map(s =>
              s.id === sceneId ? { ...s, status: 'error' } : s
            ));
            failed++;
          }
        } else {
          logError('App', 'Image generation error', {
            sceneId,
            error: settledResult.reason instanceof Error ? settledResult.reason.message : String(settledResult.reason)
          });
          setScenes(prev => prev.map(s =>
            s.id === sceneId ? { ...s, status: 'error' } : s
          ));
          failed++;
        }
      });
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

  // === 전체 이미지 재생성 (기존 이미지도 모두 다시 생성) ===
  const regenerateAllImages = async () => {
    // 선택된 모든 씬 (이미지 유무와 관계없이)
    const targetScenes = scenes.filter(s => s.selected);

    if (targetScenes.length === 0) return;

    // 확인 다이얼로그
    const hasExistingImages = targetScenes.some(s => s.imageUrl);
    if (hasExistingImages) {
      const confirm = window.confirm(
        `선택된 ${targetScenes.length}개 씬의 이미지를 모두 재생성합니다.\n` +
        `기존 이미지는 덮어씌워집니다.\n\n계속하시겠습니까?`
      );
      if (!confirm) return;
    }

    setIsProcessing(true);
    cancelRef.current = false;

    const totalBatches = Math.ceil(targetScenes.length / CONCURRENT_IMAGES);
    let completed = 0;
    let failed = 0;

    setProductionProgress({
      current: 0,
      total: targetScenes.length,
      stage: `이미지 재생성 중... (배치 1/${totalBatches}, ${CONCURRENT_IMAGES}개 동시)`
    });

    // Chunk 단위 병렬 처리
    for (let i = 0; i < targetScenes.length; i += CONCURRENT_IMAGES) {
      if (cancelRef.current) break;

      const chunk = targetScenes.slice(i, i + CONCURRENT_IMAGES);
      const batchNum = Math.floor(i / CONCURRENT_IMAGES) + 1;

      setProductionProgress({
        current: completed + failed,
        total: targetScenes.length,
        stage: `이미지 재생성 중... (배치 ${batchNum}/${totalBatches}, ${chunk.length}개 동시)`
      });

      // 청크 내 모든 씬 상태를 generating으로 변경
      setScenes(prev => prev.map(s =>
        chunk.find(c => c.id === s.id) ? { ...s, status: 'generating' } : s
      ));

      // 청크 내 병렬 처리
      const results = await Promise.allSettled(
        chunk.map(async (scene) => {
          const { prompt: fullPrompt, images: referenceImages } = buildPromptForScene(scene.visualPrompt);
          const result = await window.electronAPI.generateImage(fullPrompt, {
            style: stylePrompt,
            referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
            aspectRatio: contentType.aspectRatio !== 'custom' ? contentType.aspectRatio : '16:9'
          });
          return { sceneId: scene.id, result };
        })
      );

      if (cancelRef.current) {
        setScenes(prev => prev.map(s =>
          chunk.find(c => c.id === s.id) && s.status === 'generating'
            ? { ...s, status: s.imageUrl ? 'completed' : 'pending' } : s
        ));
        break;
      }

      // 결과 처리
      results.forEach((settledResult, idx) => {
        const sceneId = chunk[idx].id;
        const originalScene = chunk[idx];

        if (settledResult.status === 'fulfilled') {
          const { result } = settledResult.value;
          if (result.success && result.imageData) {
            setScenes(prev => prev.map(s =>
              s.id === sceneId ? { ...s, status: 'completed', imageUrl: result.imageData } : s
            ));
            completed++;
          } else {
            logError('App', 'Image regeneration failed', { sceneId, error: result.error });
            setScenes(prev => prev.map(s =>
              s.id === sceneId ? { ...s, status: originalScene.imageUrl ? 'completed' : 'error' } : s
            ));
            failed++;
          }
        } else {
          logError('App', 'Image regeneration error', {
            sceneId,
            error: settledResult.reason instanceof Error ? settledResult.reason.message : String(settledResult.reason)
          });
          setScenes(prev => prev.map(s =>
            s.id === sceneId ? { ...s, status: originalScene.imageUrl ? 'completed' : 'error' } : s
          ));
          failed++;
        }
      });
    }

    setIsProcessing(false);
    const wasCancelled = cancelRef.current;
    cancelRef.current = false;

    if (wasCancelled) {
      setProductionProgress({
        current: completed + failed,
        total: targetScenes.length,
        stage: `취소됨 (완료: ${completed}, 남은 작업: ${targetScenes.length - completed - failed})`
      });
    } else {
      setProductionProgress({
        current: targetScenes.length,
        total: targetScenes.length,
        stage: failed > 0
          ? `재생성 완료 (성공: ${completed}, 실패: ${failed})`
          : `이미지 재생성 완료 (${completed}개)`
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

  // === 이미 TTS가 생성된 자막 수 계산 (재생성 버튼 표시용) ===
  const existingTTSCount = useMemo(() => {
    return scenes
      .filter(s => s.selected && s.imageUrl)
      .reduce((count, scene) => {
        return count + scene.subtitles.filter(sub => !!sub.audioUrl).length;
      }, 0);
  }, [scenes]);

  // === 이미 이미지가 생성된 씬 수 계산 (재생성 버튼 표시용) ===
  const existingImageCount = useMemo(() => {
    return scenes.filter(s => s.selected && s.imageUrl).length;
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

  // === 전체 TTS 생성 (병렬 처리) ===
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

    const totalBatches = Math.ceil(subtitlesToProcess.length / CONCURRENT_TTS);
    let completed = 0;
    let failed = 0;

    setProductionProgress({
      current: 0,
      total: subtitlesToProcess.length,
      stage: `TTS 생성 중... (배치 1/${totalBatches}, ${CONCURRENT_TTS}개 동시)`
    });

    // Chunk 단위 병렬 처리 (간격 적용)
    for (let i = 0; i < subtitlesToProcess.length; i += CONCURRENT_TTS) {
      // 취소 체크
      if (cancelRef.current) break;

      const chunk = subtitlesToProcess.slice(i, i + CONCURRENT_TTS);
      const batchNum = Math.floor(i / CONCURRENT_TTS) + 1;

      // 진행률 업데이트 (배치 시작)
      setProductionProgress({
        current: completed + failed,
        total: subtitlesToProcess.length,
        stage: `TTS 생성 중... (배치 ${batchNum}/${totalBatches}, ${chunk.length}개 동시)`
      });

      // 청크 내 병렬 처리 (간격 적용으로 Rate Limit 보호)
      const results = await Promise.allSettled(
        chunk.map((item, idx) =>
          delay(idx * TTS_DELAY_MS).then(async () => {
            const result = await window.electronAPI.generateTTS(item.text, voiceId);
            return { item, result };
          })
        )
      );

      // 취소 체크 (배치 완료 후)
      if (cancelRef.current) break;

      // 결과 처리 (개별 실패해도 계속 진행)
      results.forEach((settledResult) => {
        if (settledResult.status === 'fulfilled') {
          const { item, result } = settledResult.value;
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
        } else {
          logError('App', 'TTS generation error', {
            error: settledResult.reason instanceof Error ? settledResult.reason.message : String(settledResult.reason)
          });
          failed++;
        }
      });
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

  // === 전체 TTS 재생성 (기존 TTS 삭제 후 재생성) ===
  const regenerateAllTTS = async () => {
    if (!elApiKey || !voiceId) return;

    // 1. 선택된 씬들의 모든 TTS audioUrl 초기화
    setScenes(prev => prev.map(scene => {
      if (scene.selected && scene.imageUrl) {
        return {
          ...scene,
          subtitles: scene.subtitles.map(sub => ({
            ...sub,
            audioUrl: undefined,
            duration: sub.duration || 3  // 기본 duration 유지
          }))
        };
      }
      return scene;
    }));

    // 2. 약간의 딜레이 후 generateAllTTS 호출 (상태 업데이트 반영 대기)
    await new Promise(resolve => setTimeout(resolve, 100));

    // 3. 새로 TTS 생성
    await generateAllTTS();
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

      // 씬 데이터 준비 (motionType, transitionType, 강도/주파수 포함)
      const sceneData = selectedScenes.map(scene => ({
        id: scene.id,
        imageData: scene.imageUrl!,
        motionType: scene.motionType || 'zoomIn',
        transitionType: scene.transitionType || 'fade',
        motionIntensity: scene.motionIntensity,  // 사용자 정의 강도
        motionFrequency: scene.motionFrequency,  // 사용자 정의 주파수
        subtitles: scene.subtitles.map(sub => ({
          text: sub.text,
          audioData: sub.audioUrl,
          duration: sub.duration || 3
        }))
      }));

      // Python/MoviePy 환경 확인 (필수)
      const pythonStatus = await window.electronAPI.checkPython();

      if (!pythonStatus.pythonAvailable) {
        throw new Error('Python이 설치되어 있지 않습니다. Python 3.x를 설치해주세요.');
      }
      if (!pythonStatus.moviepyInstalled) {
        throw new Error('MoviePy가 설치되어 있지 않습니다. "pip install moviepy" 명령으로 설치해주세요.');
      }

      logInfo('App', 'MoviePy encoding started', {
        pythonVersion: pythonStatus.pythonVersion
      });

      setProductionProgress({
        current: 0,
        total: 100,
        stage: 'MoviePy 인코딩 중...'
      });

      // MoviePy용 데이터 변환 (각 자막에 오디오 포함, 강도/주파수 전달)
      const moviePyScenes = sceneData.map(scene => {
        // 빈 자막 필터링 먼저 수행
        const validSubtitles = scene.subtitles
          .filter(sub => sub.text?.trim())
          .map(sub => ({
            text: sub.text,
            duration: sub.duration || 3,
            audioData: sub.audioData
          }));

        return {
          id: scene.id,
          imageData: scene.imageData,
          motionType: scene.motionType,
          motionIntensity: scene.motionIntensity,  // 사용자 정의 강도
          motionFrequency: scene.motionFrequency,  // 사용자 정의 주파수
          // 필터링된 자막으로 duration 계산 (빈 자막 제외)
          duration: validSubtitles.reduce((sum, sub) => sum + sub.duration, 0) || 5,
          subtitles: validSubtitles
        };
      });

      const encodeResult = await window.electronAPI.encodeVideoMoviePy({
        scenes: moviePyScenes,
        outputPath: result.filePath,
        resolution: {
          width: videoOutput.resolution.width,
          height: videoOutput.resolution.height
        },
        fps: videoOutput.encoding.fps,
        gpuAcceleration: videoOutput.encoding.gpuAcceleration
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

  // === 전체 씬 선택 ===
  const selectAllScenes = () => {
    setScenes(prev => prev.map(scene => ({ ...scene, selected: true })));
  };

  // === 전체 선택 해제 ===
  const deselectAllScenes = () => {
    setScenes(prev => prev.map(scene => ({ ...scene, selected: false })));
  };

  // === 선택된 씬 개수 ===
  const selectedSceneCount = useMemo(() =>
    scenes.filter(s => s.selected).length,
    [scenes]
  );

  // === 선택된 씬에 모션 적용 (속도/강도 포함) ===
  const applyMotionToSelectedScenes = (
    motionType: MotionType,
    applyTo: 'selected' | 'all' = 'selected',
    intensity?: number,
    frequency?: number
  ) => {
    setScenes(prev => prev.map(scene => {
      const shouldApply = applyTo === 'all' || scene.selected;
      if (!shouldApply) return scene;
      return {
        ...scene,
        motionType,
        ...(intensity !== undefined && { motionIntensity: intensity }),
        ...(frequency !== undefined && { motionFrequency: frequency })
      };
    }));
  };

  // === 선택된 씬에 전환 적용 ===
  const applyTransitionToSelectedScenes = (transitionType: TransitionType, applyTo: 'selected' | 'all' = 'selected') => {
    setScenes(prev => prev.map(scene => {
      const shouldApply = applyTo === 'all' || scene.selected;
      return shouldApply ? { ...scene, transitionType } : scene;
    }));
  };

  // === 효과 프리셋 적용 (속도/강도 포함) ===
  const applyEffectPreset = (preset: EffectPreset, applyTo: 'selected' | 'all') => {
    setScenes(prev => prev.map(scene => {
      const shouldApply = applyTo === 'all' || scene.selected;
      if (!shouldApply) return scene;
      return {
        ...scene,
        motionType: preset.motionType,
        transitionType: preset.transitionType,
        ...(preset.motionIntensity !== undefined && { motionIntensity: preset.motionIntensity }),
        ...(preset.motionFrequency !== undefined && { motionFrequency: preset.motionFrequency })
      };
    }));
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

  // 씬 카드에서 자막 텍스트 변경 핸들러
  const handleSubtitleChange = (sceneId: string, subtitleIndex: number, text: string) => {
    updateSubtitle(sceneId, subtitleIndex, { text });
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

  // === 실패한 이미지 재시도 ===
  const retryFailedImages = async () => {
    const failedScenes = scenes.filter(s => s.selected && s.status === 'error');
    if (failedScenes.length === 0) return;

    setIsProcessing(true);
    cancelRef.current = false;

    for (const scene of failedScenes) {
      if (cancelRef.current) break;
      await generateSceneImage(scene.id);
    }

    setIsProcessing(false);
  };

  // === 실패한 TTS 재시도 ===
  const retryFailedTTS = async () => {
    if (!elApiKey || !voiceId) return;

    const subtitlesToRetry: { sceneId: string; subtitleIndex: number; text: string }[] = [];

    scenes.forEach(scene => {
      if (!scene.selected || !scene.imageUrl) return;
      scene.subtitles.forEach((sub, idx) => {
        if (!sub.audioUrl && sub.text.trim()) {
          subtitlesToRetry.push({
            sceneId: scene.id,
            subtitleIndex: idx,
            text: sub.text
          });
        }
      });
    });

    if (subtitlesToRetry.length === 0) return;

    setIsProcessing(true);
    cancelRef.current = false;

    for (const item of subtitlesToRetry) {
      if (cancelRef.current) break;
      await regenerateSingleTTS(item.sceneId, item.subtitleIndex);
      await delay(TTS_DELAY_MS);
    }

    setIsProcessing(false);
  };

  // === 선택된 이미지 재생성 ===
  const regenerateSelectedImages = async () => {
    const selectedScenes = scenes.filter(s => s.selected);
    if (selectedScenes.length === 0) return;

    setIsProcessing(true);
    cancelRef.current = false;

    for (const scene of selectedScenes) {
      if (cancelRef.current) break;
      await generateSceneImage(scene.id);
    }

    setIsProcessing(false);
  };

  // === 선택된 TTS 재생성 ===
  const regenerateSelectedTTS = async () => {
    if (!elApiKey || !voiceId) return;

    const subtitlesToRegenerate: { sceneId: string; subtitleIndex: number; text: string }[] = [];

    scenes.forEach(scene => {
      if (!scene.selected) return;
      scene.subtitles.forEach((sub, idx) => {
        if (sub.text.trim()) {
          subtitlesToRegenerate.push({
            sceneId: scene.id,
            subtitleIndex: idx,
            text: sub.text
          });
        }
      });
    });

    if (subtitlesToRegenerate.length === 0) return;

    setIsProcessing(true);
    cancelRef.current = false;

    for (const item of subtitlesToRegenerate) {
      if (cancelRef.current) break;
      await regenerateSingleTTS(item.sceneId, item.subtitleIndex);
      await delay(TTS_DELAY_MS);
    }

    setIsProcessing(false);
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
        script, // 원본 대본 저장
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
      setScript(project.script || ''); // 원본 대본 복원
      setScenes(project.scenes || []);
      // 스타일은 SettingsContext에서 관리됨 (프로젝트별 스타일 저장은 향후 구현)
      // voiceId 유효성 검사 - 15자 이상 영숫자가 아니면 기본값 사용
      const isValidVoiceId = /^[a-zA-Z0-9]{15,}$/.test(project.settings.voice);
      setVoiceId(isValidVoiceId ? project.settings.voice : 'uyVNoMrnUku1dZyVEXwD');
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
            script, // 원본 대본 저장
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
  }, [scenes, script, currentProjectId, projectName, stylePrompt, voiceId, subtitlesPerScene]);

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

  // === 비밀번호 인증 (가장 먼저 확인) ===
  if (!isAuthenticated) {
    return <PasswordModal onSuccess={() => setIsAuthenticated(true)} />;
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
          onPanelChange={(panel) => {
            if (panel === 'settings') {
              // settings는 모달로 열기
              setSettingsInitialTab('production');
              setShowSettings(true);
            } else {
              setActivePanel(panel);
            }
          }}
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
            onClose={() => setActivePanel(null)}
          />
        )}

        {activePanel === 'references' && (
          <ReferencesPanel
            onClose={() => setActivePanel(null)}
          />
        )}

        {/* settings panel은 NavigationRail에서 모달로 열림 */}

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
              {/* 일괄 효과 설정 패널 (토글 가능) */}
              {showBatchEffectsPanel && (
                <BatchEffectsPanel
                  totalScenes={scenes.length}
                  selectedCount={selectedSceneCount}
                  onSelectAll={selectAllScenes}
                  onDeselectAll={deselectAllScenes}
                  onApplyMotion={applyMotionToSelectedScenes}
                  onApplyTransition={applyTransitionToSelectedScenes}
                  onApplyPreset={applyEffectPreset}
                />
              )}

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
                        <img
                          src={scene.imageUrl}
                          alt={`Scene ${index + 1}`}
                          onClick={(e) => { e.stopPropagation(); setLightboxSceneIndex(index); }}
                          title="클릭하여 확대 보기"
                          style={{ cursor: 'zoom-in' }}
                        />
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

                    {/* 효과 배지 */}
                    <div className="scene-effect-badges">
                      <span className="effect-badge motion" title={`모션: ${MOTION_OPTIONS.find(o => o.value === scene.motionType)?.label || scene.motionType}`}>
                        {MOTION_OPTIONS.find(o => o.value === scene.motionType)?.icon || '🎬'}
                      </span>
                      <span className="effect-badge transition" title={`전환: ${TRANSITION_OPTIONS.find(o => o.value === scene.transitionType)?.label || scene.transitionType || '컷'}`}>
                        {TRANSITION_OPTIONS.find(o => o.value === scene.transitionType)?.icon || '✂️'}
                      </span>
                    </div>

                    {/* 간단한 상태 표시 (자막 상세는 클릭 시 SceneEditor에서) */}
                    <div className="scene-status-bar">
                      <span className="status-item">자막 {scene.subtitles.length}</span>
                      {enableAudio && scene.imageUrl && (
                        <span className={`status-item tts ${
                          scene.subtitles.every(s => s.audioUrl) ? 'complete' :
                          scene.subtitles.some(s => s.audioUrl) ? 'partial' : ''
                        }`}>
                          <Volume2 size={10} />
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

          {/* Step Regeneration Panel */}
          {scenes.length > 0 && (
            <StepRegeneration
              scenes={scenes}
              isProcessing={isProcessing}
              onRetryFailedImages={retryFailedImages}
              onRetryFailedTTS={retryFailedTTS}
              onRegenerateAllImages={generateAllImages}
              onRegenerateAllTTS={generateAllTTS}
              onRegenerateSelectedImages={regenerateSelectedImages}
              onRegenerateSelectedTTS={regenerateSelectedTTS}
            />
          )}

          {/* Action Bar */}
          <ActionBar
            progress={productionProgress}
            isProcessing={isProcessing}
            canStartProduction={!isProcessing && !!script.trim() && !!geminiApiKey}
            canExportVideo={canExportVideo && !isProcessing}
            pendingImageCount={pendingImageCount}
            pendingTTSCount={pendingTTSCount}
            existingImageCount={existingImageCount}
            existingTTSCount={existingTTSCount}
            onStartProduction={startProduction}
            onGenerateImages={generateAllImages}
            onRegenerateAllImages={regenerateAllImages}
            onGenerateTTS={generateAllTTS}
            onRegenerateAllTTS={regenerateAllTTS}
            onExportVideo={exportVideo}
            onCancel={cancelProcessing}
            enableAudio={enableAudio}
            hasScenes={scenes.length > 0}
            showBatchEffects={showBatchEffectsPanel}
            onToggleBatchEffects={() => setShowBatchEffectsPanel(prev => !prev)}
            selectedSceneCount={selectedSceneCount}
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
            onOpenLightbox={() => setLightboxSceneIndex(selectedSceneIndex)}
          />
        )}
      </main>

      {/* === 설정 패널 (고급) === */}
      <SettingsPanel
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        initialTab={settingsInitialTab}
      />

      {/* === 가이드 모달 === */}
      {showGuide && <GuideModal onClose={() => setShowGuide(false)} />}

      {/* === JSON 스타일 가져오기 모달 === */}
      <StyleImportModal
        isOpen={showStyleImportModal}
        onClose={() => setShowStyleImportModal(false)}
        onApply={(importedPrompt) => setAdditionalPrompt(importedPrompt)}
        currentStylePrompt={stylePrompt}
      />

      {/* === 이미지 라이트박스 === */}
      {lightboxSceneIndex !== null && scenes[lightboxSceneIndex]?.imageUrl && (
        <ImageLightbox
          imageUrl={scenes[lightboxSceneIndex].imageUrl!}
          sceneIndex={lightboxSceneIndex}
          totalScenes={scenes.length}
          onClose={() => setLightboxSceneIndex(null)}
          onPrevious={() => {
            // 이전 이미지가 있는 씬 찾기
            for (let i = lightboxSceneIndex - 1; i >= 0; i--) {
              if (scenes[i].imageUrl) {
                setLightboxSceneIndex(i);
                return;
              }
            }
          }}
          onNext={() => {
            // 다음 이미지가 있는 씬 찾기
            for (let i = lightboxSceneIndex + 1; i < scenes.length; i++) {
              if (scenes[i].imageUrl) {
                setLightboxSceneIndex(i);
                return;
              }
            }
          }}
        />
      )}
    </div>
  );
}
