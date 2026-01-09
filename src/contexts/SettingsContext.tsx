/**
 * Ganasu Studio Desktop - 설정 컨텍스트
 *
 * 설정 시스템 계층 구조:
 * - Global Settings (전역 기본값) → electron-store
 * - Profile Settings (프로파일) → electron-store
 * - Project Settings (프로젝트별) → 프로젝트 파일
 *
 * 우선순위: Project > Profile > Global > Defaults
 */

import React, {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useCallback,
  useMemo,
  ReactNode
} from 'react';
import {
  UnifiedSettings,
  SettingsProfile,
  SettingsScope,
  SettingsChangeEvent,
  DeepPartial,
  DEFAULT_UNIFIED_SETTINGS,
  ContentTypeSettings,
  ImageGenerationSettings,
  ScriptAnalysisSettings,
  AudioSettings,
  VideoOutputSettings,
  migrateSettings
} from '../types/settings';

// ============================================================
// 상태 타입
// ============================================================

interface SettingsState {
  // 설정 데이터
  global: UnifiedSettings;
  profile: Partial<UnifiedSettings> | null;
  project: Partial<UnifiedSettings> | null;

  // 병합된 런타임 설정
  merged: UnifiedSettings;

  // 프로파일 목록
  profiles: SettingsProfile[];
  activeProfileId: string | null;

  // 상태
  isLoading: boolean;
  isDirty: boolean;
  error: string | null;

  // 변경 이력
  history: SettingsChangeEvent[];
}

const initialState: SettingsState = {
  global: DEFAULT_UNIFIED_SETTINGS,
  profile: null,
  project: null,
  merged: DEFAULT_UNIFIED_SETTINGS,
  profiles: [],
  activeProfileId: null,
  isLoading: true,
  isDirty: false,
  error: null,
  history: []
};

// ============================================================
// 액션 타입
// ============================================================

type SettingsAction =
  | { type: 'LOAD_START' }
  | { type: 'LOAD_SUCCESS'; payload: { global: UnifiedSettings; profiles: SettingsProfile[] } }
  | { type: 'LOAD_ERROR'; payload: string }
  | { type: 'UPDATE_SETTING'; payload: { path: string; value: unknown; scope: SettingsScope } }
  | { type: 'RESET_SETTING'; payload: { path: string; scope: SettingsScope } }
  | { type: 'SET_PROFILE'; payload: SettingsProfile | null }
  | { type: 'SET_PROJECT_SETTINGS'; payload: Partial<UnifiedSettings> | null }
  | { type: 'SAVE_PROFILE'; payload: SettingsProfile }
  | { type: 'DELETE_PROFILE'; payload: string }
  | { type: 'APPLY_CONTENT_PRESET'; payload: string }
  | { type: 'MARK_CLEAN' }
  | { type: 'UNDO_CHANGE' };

// ============================================================
// 유틸리티 함수
// ============================================================

// 레거시 설정 타입 (마이그레이션용)
interface LegacySettings {
  style_prompt?: string;
  image_constraints?: {
    aspect_ratio?: string;
    max_width?: number;
    max_height?: number;
  } | null;
  additional_prompt?: string;
  target_scenes?: number;
  voice_id?: string;
  script_mode?: string;
}

// 깊은 병합 - DeepPartial 지원
function deepMerge<T extends object>(target: T, ...sources: (DeepPartial<T> | Partial<T> | null | undefined)[]): T {
  const result = { ...target } as Record<string, unknown>;

  for (const source of sources) {
    if (!source) continue;

    const sourceRecord = source as Record<string, unknown>;
    for (const key in sourceRecord) {
      const sourceValue = sourceRecord[key];
      const targetValue = result[key];

      if (sourceValue !== undefined) {
        if (
          typeof sourceValue === 'object' &&
          sourceValue !== null &&
          !Array.isArray(sourceValue) &&
          typeof targetValue === 'object' &&
          targetValue !== null &&
          !Array.isArray(targetValue)
        ) {
          result[key] = deepMerge(targetValue as object, sourceValue as object);
        } else {
          result[key] = sourceValue;
        }
      }
    }
  }

  return result as T;
}

// 경로로 값 가져오기
function getByPath(obj: object, path: string): unknown {
  const parts = path.split('.');
  let current: unknown = obj;

  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    current = (current as Record<string, unknown>)[part];
  }

  return current;
}

// 경로로 값 설정하기
function setByPath<T extends object>(obj: T, path: string, value: unknown): T {
  const parts = path.split('.');
  const result = { ...obj } as Record<string, unknown>;
  let current: Record<string, unknown> = result;

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    current[part] = { ...(current[part] as Record<string, unknown>) };
    current = current[part] as Record<string, unknown>;
  }

  current[parts[parts.length - 1]] = value;
  return result as T;
}

// 설정 병합
function mergeSettings(
  global: UnifiedSettings,
  profile: Partial<UnifiedSettings> | null,
  project: Partial<UnifiedSettings> | null
): UnifiedSettings {
  return deepMerge(global, profile || {}, project || {});
}

// ============================================================
// 리듀서
// ============================================================

function settingsReducer(state: SettingsState, action: SettingsAction): SettingsState {
  switch (action.type) {
    case 'LOAD_START':
      return { ...state, isLoading: true, error: null };

    case 'LOAD_SUCCESS': {
      const { global, profiles } = action.payload;
      return {
        ...state,
        global,
        profiles,
        merged: mergeSettings(global, state.profile, state.project),
        isLoading: false,
        error: null
      };
    }

    case 'LOAD_ERROR':
      return { ...state, isLoading: false, error: action.payload };

    case 'UPDATE_SETTING': {
      const { path, value, scope } = action.payload;
      const oldValue = getByPath(state.merged, path);

      // 변경 이벤트 생성
      const changeEvent: SettingsChangeEvent = {
        path,
        oldValue,
        newValue: value,
        scope,
        timestamp: new Date().toISOString()
      };

      // 스코프에 따라 적절한 설정 업데이트
      let newState = { ...state };

      switch (scope) {
        case 'global':
          newState.global = setByPath(state.global, path, value);
          break;
        case 'profile':
          newState.profile = setByPath(state.profile || {}, path, value);
          break;
        case 'project':
          newState.project = setByPath(state.project || {}, path, value);
          break;
      }

      // 병합된 설정 다시 계산
      newState.merged = mergeSettings(newState.global, newState.profile, newState.project);
      newState.isDirty = true;
      newState.history = [...state.history.slice(-49), changeEvent]; // 최대 50개 유지

      return newState;
    }

    case 'RESET_SETTING': {
      const { path, scope } = action.payload;

      let newState = { ...state };

      switch (scope) {
        case 'global': {
          const defaultValue = getByPath(DEFAULT_UNIFIED_SETTINGS, path);
          newState.global = setByPath(state.global, path, defaultValue);
          break;
        }
        case 'profile':
          // 프로파일에서 해당 경로 제거 (상위 값으로 폴백)
          if (state.profile) {
            const parts = path.split('.');
            const newProfile = { ...state.profile } as Record<string, unknown>;
            let current: Record<string, unknown> = newProfile;
            for (let i = 0; i < parts.length - 1; i++) {
              if (current[parts[i]]) {
                current[parts[i]] = { ...(current[parts[i]] as Record<string, unknown>) };
                current = current[parts[i]] as Record<string, unknown>;
              }
            }
            delete current[parts[parts.length - 1]];
            newState.profile = newProfile as Partial<UnifiedSettings>;
          }
          break;
        case 'project':
          // 프로젝트에서 해당 경로 제거
          if (state.project) {
            const parts = path.split('.');
            const newProject = { ...state.project } as Record<string, unknown>;
            let current: Record<string, unknown> = newProject;
            for (let i = 0; i < parts.length - 1; i++) {
              if (current[parts[i]]) {
                current[parts[i]] = { ...(current[parts[i]] as Record<string, unknown>) };
                current = current[parts[i]] as Record<string, unknown>;
              }
            }
            delete current[parts[parts.length - 1]];
            newState.project = newProject as Partial<UnifiedSettings>;
          }
          break;
      }

      newState.merged = mergeSettings(newState.global, newState.profile, newState.project);
      newState.isDirty = true;

      return newState;
    }

    case 'SET_PROFILE': {
      const profile = action.payload;
      // 프로파일 설정을 Partial<UnifiedSettings>로 변환
      const profileSettings: Partial<UnifiedSettings> | null = profile?.settings
        ? {
            contentType: profile.settings.contentType as ContentTypeSettings | undefined,
            imageGeneration: profile.settings.imageGeneration as ImageGenerationSettings | undefined,
            scriptAnalysis: profile.settings.scriptAnalysis as ScriptAnalysisSettings | undefined,
            audio: profile.settings.audio as AudioSettings | undefined,
            videoOutput: profile.settings.videoOutput as VideoOutputSettings | undefined
          }
        : null;

      return {
        ...state,
        profile: profileSettings,
        activeProfileId: profile?.id || null,
        merged: mergeSettings(state.global, profileSettings, state.project),
        isDirty: true
      };
    }

    case 'SET_PROJECT_SETTINGS': {
      const project = action.payload;

      return {
        ...state,
        project,
        merged: mergeSettings(state.global, state.profile, project),
        isDirty: true
      };
    }

    case 'SAVE_PROFILE': {
      const profile = action.payload;
      const existingIndex = state.profiles.findIndex(p => p.id === profile.id);

      let newProfiles: SettingsProfile[];
      if (existingIndex >= 0) {
        newProfiles = [...state.profiles];
        newProfiles[existingIndex] = profile;
      } else {
        newProfiles = [...state.profiles, profile];
      }

      return {
        ...state,
        profiles: newProfiles,
        isDirty: true
      };
    }

    case 'DELETE_PROFILE': {
      const profileId = action.payload;
      const newProfiles = state.profiles.filter(p => p.id !== profileId);

      let newState = {
        ...state,
        profiles: newProfiles,
        isDirty: true
      };

      // 삭제된 프로파일이 활성화되어 있었으면 해제
      if (state.activeProfileId === profileId) {
        newState.activeProfileId = null;
        newState.profile = null;
        newState.merged = mergeSettings(state.global, null, state.project);
      }

      return newState;
    }

    case 'MARK_CLEAN':
      return { ...state, isDirty: false };

    case 'UNDO_CHANGE': {
      if (state.history.length === 0) return state;

      const lastChange = state.history[state.history.length - 1];
      let newState = { ...state };

      // 이전 값으로 복원
      switch (lastChange.scope) {
        case 'global':
          newState.global = setByPath(state.global, lastChange.path, lastChange.oldValue);
          break;
        case 'profile':
          if (state.profile) {
            newState.profile = setByPath(state.profile, lastChange.path, lastChange.oldValue);
          }
          break;
        case 'project':
          if (state.project) {
            newState.project = setByPath(state.project, lastChange.path, lastChange.oldValue);
          }
          break;
      }

      newState.merged = mergeSettings(newState.global, newState.profile, newState.project);
      newState.history = state.history.slice(0, -1);

      return newState;
    }

    default:
      return state;
  }
}

// ============================================================
// 컨텍스트 타입
// ============================================================

interface SettingsContextValue {
  // 상태
  settings: UnifiedSettings;
  isLoading: boolean;
  isDirty: boolean;
  error: string | null;

  // 프로파일
  profiles: SettingsProfile[];
  activeProfileId: string | null;

  // 설정 업데이트
  updateSetting: (path: string, value: unknown, scope?: SettingsScope) => void;
  resetSetting: (path: string, scope?: SettingsScope) => void;

  // 카테고리별 업데이트 (편의 메서드)
  updateContentType: (updates: DeepPartial<ContentTypeSettings>) => void;
  updateImageGeneration: (updates: DeepPartial<ImageGenerationSettings>) => void;
  updateScriptAnalysis: (updates: DeepPartial<ScriptAnalysisSettings>) => void;
  updateAudio: (updates: DeepPartial<AudioSettings>) => void;
  updateVideoOutput: (updates: DeepPartial<VideoOutputSettings>) => void;

  // 프로파일 관리
  setActiveProfile: (profileId: string | null) => void;
  createProfile: (name: string, description?: string) => SettingsProfile;
  saveProfile: (profile: SettingsProfile) => void;
  deleteProfile: (profileId: string) => void;
  duplicateProfile: (profileId: string, newName: string) => SettingsProfile | null;
  exportProfile: (profileId: string) => string;
  importProfile: (json: string) => SettingsProfile | null;

  // 프로젝트 설정
  setProjectSettings: (settings: Partial<UnifiedSettings> | null) => void;

  // 콘텐츠 프리셋 적용
  applyContentPreset: (presetId: string) => void;

  // 저장 및 실행취소
  saveSettings: () => Promise<void>;
  undoLastChange: () => void;

  // 리셋
  resetToDefaults: (scope?: SettingsScope) => void;
}

// ============================================================
// 컨텍스트 생성
// ============================================================

const SettingsContext = createContext<SettingsContextValue | null>(null);

// ============================================================
// Provider 컴포넌트
// ============================================================

interface SettingsProviderProps {
  children: ReactNode;
}

export function SettingsProvider({ children }: SettingsProviderProps) {
  const [state, dispatch] = useReducer(settingsReducer, initialState);

  // 초기 로드
  useEffect(() => {
    const loadSettings = async () => {
      dispatch({ type: 'LOAD_START' });

      try {
        if (!window.electronAPI) {
          throw new Error('Electron API not available');
        }

        // 저장된 설정 로드
        const savedSettings = await window.electronAPI.storeGet<UnifiedSettings | null>('unified_settings', null);
        const savedProfiles = await window.electronAPI.storeGet<SettingsProfile[]>('settings_profiles', []);

        let globalSettings: UnifiedSettings;

        if (savedSettings) {
          // 버전 확인 및 마이그레이션
          const version = savedSettings.version || '1.0.0';
          if (version !== DEFAULT_UNIFIED_SETTINGS.version) {
            globalSettings = migrateSettings(savedSettings, version);
          } else {
            globalSettings = savedSettings;
          }
        } else {
          // 기존 설정에서 마이그레이션 시도
          const legacySettings = await loadLegacySettings();
          if (legacySettings) {
            globalSettings = migrateSettings(legacySettings, '1.0.0');
          } else {
            globalSettings = DEFAULT_UNIFIED_SETTINGS;
          }
        }

        dispatch({
          type: 'LOAD_SUCCESS',
          payload: { global: globalSettings, profiles: savedProfiles }
        });

      } catch (error) {
        console.error('Failed to load settings:', error);
        dispatch({
          type: 'LOAD_ERROR',
          payload: error instanceof Error ? error.message : String(error)
        });
      }
    };

    loadSettings();
  }, []);

  // 기존 설정 로드 (마이그레이션용)
  const loadLegacySettings = async (): Promise<LegacySettings | null> => {
    if (!window.electronAPI) return null;

    try {
      const [stylePrompt, constraints, additionalPrompt, targetScenes, voiceId, scriptMode] =
        await Promise.all([
          window.electronAPI.storeGet<string>('style_prompt', ''),
          window.electronAPI.storeGet<LegacySettings['image_constraints']>('image_constraints', null),
          window.electronAPI.storeGet<string>('additional_prompt', ''),
          window.electronAPI.storeGet<number>('target_scenes', 0),
          window.electronAPI.storeGet<string>('elevenLabsVoiceId', ''),
          window.electronAPI.storeGet<string>('script_mode', 'preserve')
        ]);

      if (!stylePrompt && !constraints) return null;

      return {
        style_prompt: stylePrompt,
        image_constraints: constraints,
        additional_prompt: additionalPrompt,
        target_scenes: targetScenes,
        voice_id: voiceId,
        script_mode: scriptMode
      };
    } catch {
      return null;
    }
  };

  // 설정 저장
  const saveSettings = useCallback(async () => {
    if (!window.electronAPI) return;

    try {
      await Promise.all([
        window.electronAPI.storeSet('unified_settings', state.global),
        window.electronAPI.storeSet('settings_profiles', state.profiles)
      ]);

      dispatch({ type: 'MARK_CLEAN' });
    } catch (error) {
      console.error('Failed to save settings:', error);
    }
  }, [state.global, state.profiles]);

  // 자동 저장 (디바운스)
  useEffect(() => {
    if (!state.isDirty || state.isLoading) return;

    const timer = setTimeout(() => {
      saveSettings();
    }, 1000);

    return () => clearTimeout(timer);
  }, [state.isDirty, state.isLoading, saveSettings]);

  // 설정 업데이트
  const updateSetting = useCallback((path: string, value: unknown, scope: SettingsScope = 'global') => {
    dispatch({ type: 'UPDATE_SETTING', payload: { path, value, scope } });
  }, []);

  // 설정 리셋
  const resetSetting = useCallback((path: string, scope: SettingsScope = 'global') => {
    dispatch({ type: 'RESET_SETTING', payload: { path, scope } });
  }, []);

  // 카테고리별 업데이트 헬퍼
  const updateContentType = useCallback((updates: DeepPartial<ContentTypeSettings>) => {
    const newSettings = deepMerge(state.merged.contentType, updates);
    updateSetting('contentType', newSettings);
  }, [state.merged.contentType, updateSetting]);

  const updateImageGeneration = useCallback((updates: DeepPartial<ImageGenerationSettings>) => {
    const newSettings = deepMerge(state.merged.imageGeneration, updates);
    updateSetting('imageGeneration', newSettings);
  }, [state.merged.imageGeneration, updateSetting]);

  const updateScriptAnalysis = useCallback((updates: DeepPartial<ScriptAnalysisSettings>) => {
    const newSettings = deepMerge(state.merged.scriptAnalysis, updates);
    updateSetting('scriptAnalysis', newSettings);
  }, [state.merged.scriptAnalysis, updateSetting]);

  const updateAudio = useCallback((updates: DeepPartial<AudioSettings>) => {
    const newSettings = deepMerge(state.merged.audio, updates);
    updateSetting('audio', newSettings);
  }, [state.merged.audio, updateSetting]);

  const updateVideoOutput = useCallback((updates: DeepPartial<VideoOutputSettings>) => {
    const newSettings = deepMerge(state.merged.videoOutput, updates);
    updateSetting('videoOutput', newSettings);
  }, [state.merged.videoOutput, updateSetting]);

  // 프로파일 관리
  const setActiveProfile = useCallback((profileId: string | null) => {
    if (!profileId) {
      dispatch({ type: 'SET_PROFILE', payload: null });
      return;
    }

    const profile = state.profiles.find(p => p.id === profileId);
    dispatch({ type: 'SET_PROFILE', payload: profile || null });
  }, [state.profiles]);

  const createProfile = useCallback((name: string, description?: string): SettingsProfile => {
    const profile: SettingsProfile = {
      id: `profile-${Date.now()}`,
      name,
      description,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: state.merged.version,
      settings: {
        imageGeneration: state.merged.imageGeneration,
        scriptAnalysis: state.merged.scriptAnalysis,
        audio: state.merged.audio,
        videoOutput: state.merged.videoOutput
      },
      meta: {
        isBuiltIn: false,
        isDefault: false,
        tags: [],
        usageCount: 0
      }
    };

    dispatch({ type: 'SAVE_PROFILE', payload: profile });
    return profile;
  }, [state.merged]);

  const saveProfile = useCallback((profile: SettingsProfile) => {
    const updated = {
      ...profile,
      updatedAt: new Date().toISOString()
    };
    dispatch({ type: 'SAVE_PROFILE', payload: updated });
  }, []);

  const deleteProfile = useCallback((profileId: string) => {
    dispatch({ type: 'DELETE_PROFILE', payload: profileId });
  }, []);

  const duplicateProfile = useCallback((profileId: string, newName: string): SettingsProfile | null => {
    const original = state.profiles.find(p => p.id === profileId);
    if (!original) return null;

    const duplicate: SettingsProfile = {
      ...original,
      id: `profile-${Date.now()}`,
      name: newName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      meta: {
        ...original.meta,
        isBuiltIn: false,
        isDefault: false,
        usageCount: 0
      }
    };

    dispatch({ type: 'SAVE_PROFILE', payload: duplicate });
    return duplicate;
  }, [state.profiles]);

  const exportProfile = useCallback((profileId: string): string => {
    const profile = state.profiles.find(p => p.id === profileId);
    if (!profile) return '';
    return JSON.stringify(profile, null, 2);
  }, [state.profiles]);

  const importProfile = useCallback((json: string): SettingsProfile | null => {
    try {
      const profile = JSON.parse(json) as SettingsProfile;

      // ID 재생성 (중복 방지)
      const imported: SettingsProfile = {
        ...profile,
        id: `profile-${Date.now()}`,
        name: `${profile.name} (가져옴)`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        meta: {
          ...profile.meta,
          isBuiltIn: false,
          isDefault: false,
          usageCount: 0
        }
      };

      dispatch({ type: 'SAVE_PROFILE', payload: imported });
      return imported;
    } catch (error) {
      console.error('Failed to import profile:', error);
      return null;
    }
  }, []);

  // 프로젝트 설정
  const setProjectSettings = useCallback((settings: Partial<UnifiedSettings> | null) => {
    dispatch({ type: 'SET_PROJECT_SETTINGS', payload: settings });
  }, []);

  // 콘텐츠 프리셋 적용
  const applyContentPreset = useCallback((presetId: string) => {
    dispatch({ type: 'APPLY_CONTENT_PRESET', payload: presetId });
  }, []);

  // 실행취소
  const undoLastChange = useCallback(() => {
    dispatch({ type: 'UNDO_CHANGE' });
  }, []);

  // 기본값으로 리셋
  const resetToDefaults = useCallback((scope: SettingsScope = 'global') => {
    if (scope === 'global') {
      dispatch({
        type: 'LOAD_SUCCESS',
        payload: { global: DEFAULT_UNIFIED_SETTINGS, profiles: state.profiles }
      });
    } else if (scope === 'profile') {
      dispatch({ type: 'SET_PROFILE', payload: null });
    } else if (scope === 'project') {
      dispatch({ type: 'SET_PROJECT_SETTINGS', payload: null });
    }
  }, [state.profiles]);

  // 컨텍스트 값
  const contextValue = useMemo<SettingsContextValue>(() => ({
    settings: state.merged,
    isLoading: state.isLoading,
    isDirty: state.isDirty,
    error: state.error,
    profiles: state.profiles,
    activeProfileId: state.activeProfileId,
    updateSetting,
    resetSetting,
    updateContentType,
    updateImageGeneration,
    updateScriptAnalysis,
    updateAudio,
    updateVideoOutput,
    setActiveProfile,
    createProfile,
    saveProfile,
    deleteProfile,
    duplicateProfile,
    exportProfile,
    importProfile,
    setProjectSettings,
    applyContentPreset,
    saveSettings,
    undoLastChange,
    resetToDefaults
  }), [
    state.merged,
    state.isLoading,
    state.isDirty,
    state.error,
    state.profiles,
    state.activeProfileId,
    updateSetting,
    resetSetting,
    updateContentType,
    updateImageGeneration,
    updateScriptAnalysis,
    updateAudio,
    updateVideoOutput,
    setActiveProfile,
    createProfile,
    saveProfile,
    deleteProfile,
    duplicateProfile,
    exportProfile,
    importProfile,
    setProjectSettings,
    applyContentPreset,
    saveSettings,
    undoLastChange,
    resetToDefaults
  ]);

  return (
    <SettingsContext.Provider value={contextValue}>
      {children}
    </SettingsContext.Provider>
  );
}

// ============================================================
// 커스텀 훅
// ============================================================

/**
 * 전체 설정 컨텍스트 사용
 */
export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}

/**
 * 특정 설정 값만 구독 (성능 최적화)
 */
export function useSettingsValue<T>(path: string): T {
  const { settings } = useSettings();

  return useMemo(() => {
    const parts = path.split('.');
    let value: unknown = settings;

    for (const part of parts) {
      if (value === null || value === undefined) return undefined as T;
      value = (value as Record<string, unknown>)[part];
    }

    return value as T;
  }, [settings, path]);
}

/**
 * 콘텐츠 타입 설정 훅
 */
export function useContentTypeSettings() {
  const { settings, updateContentType } = useSettings();
  return {
    contentType: settings.contentType,
    updateContentType
  };
}

/**
 * 이미지 생성 설정 훅
 */
export function useImageGenerationSettings() {
  const { settings, updateImageGeneration } = useSettings();
  return {
    imageGeneration: settings.imageGeneration,
    updateImageGeneration
  };
}

/**
 * 대본 분석 설정 훅
 */
export function useScriptAnalysisSettings() {
  const { settings, updateScriptAnalysis } = useSettings();
  return {
    scriptAnalysis: settings.scriptAnalysis,
    updateScriptAnalysis
  };
}

/**
 * 오디오 설정 훅
 */
export function useAudioSettings() {
  const { settings, updateAudio } = useSettings();
  return {
    audio: settings.audio,
    updateAudio
  };
}

/**
 * 비디오 출력 설정 훅
 */
export function useVideoOutputSettings() {
  const { settings, updateVideoOutput } = useSettings();
  return {
    videoOutput: settings.videoOutput,
    updateVideoOutput
  };
}

/**
 * 프로파일 관리 훅
 */
export function useSettingsProfiles() {
  const {
    profiles,
    activeProfileId,
    setActiveProfile,
    createProfile,
    saveProfile,
    deleteProfile,
    duplicateProfile,
    exportProfile,
    importProfile
  } = useSettings();

  return {
    profiles,
    activeProfileId,
    setActiveProfile,
    createProfile,
    saveProfile,
    deleteProfile,
    duplicateProfile,
    exportProfile,
    importProfile
  };
}

export default SettingsContext;
