/**
 * Ganasu Studio Desktop - 스타일 내보내기/가져오기 유틸리티
 * Phase 6: 스타일 관리 강화
 */

import {
  CustomGlobalStyle,
  CustomCharacter,
  StyleExportData,
  StyleImportResult
} from '../types/settings';

// 현재 앱 버전
const APP_VERSION = '1.0.0';
const EXPORT_VERSION = '2.0';

/**
 * 스타일 내보내기
 * @param globalStyles 커스텀 전체 스타일 배열
 * @param characterStyles 커스텀 캐릭터 스타일 배열
 * @returns JSON 문자열
 */
export const exportStyles = (
  globalStyles: CustomGlobalStyle[],
  characterStyles: CustomCharacter[]
): string => {
  const data: StyleExportData = {
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    globalStyles,
    characterStyles,
    metadata: {
      appVersion: APP_VERSION,
      totalStyles: globalStyles.length + characterStyles.length
    }
  };

  return JSON.stringify(data, null, 2);
};

/**
 * 스타일 가져오기 파싱 (검증 포함)
 * @param jsonString JSON 문자열
 * @returns 파싱 결과
 */
export const parseStyleImport = (jsonString: string): {
  success: boolean;
  data?: StyleExportData;
  error?: string;
} => {
  try {
    const data = JSON.parse(jsonString);

    // 필수 필드 체크
    if (!data.version || !data.globalStyles || !data.characterStyles) {
      return { success: false, error: '유효하지 않은 스타일 파일 형식입니다.' };
    }

    // 버전 호환성 체크
    if (data.version !== EXPORT_VERSION) {
      // 향후 마이그레이션 로직 추가 가능
      return { success: false, error: `지원하지 않는 버전입니다: ${data.version}. 필요 버전: ${EXPORT_VERSION}` };
    }

    // 배열 타입 검증
    if (!Array.isArray(data.globalStyles) || !Array.isArray(data.characterStyles)) {
      return { success: false, error: '스타일 데이터가 배열 형식이 아닙니다.' };
    }

    return { success: true, data };
  } catch (e) {
    return { success: false, error: `JSON 파싱 오류: ${e instanceof Error ? e.message : '알 수 없는 오류'}` };
  }
};

/**
 * 개별 스타일 검증
 * @param style 검증할 스타일
 * @param type 스타일 타입
 * @returns 유효성 여부와 오류 메시지
 */
export const validateStyle = (
  style: unknown,
  type: 'global' | 'character'
): { valid: boolean; error?: string } => {
  if (!style || typeof style !== 'object') {
    return { valid: false, error: '스타일이 객체가 아닙니다.' };
  }

  const s = style as Record<string, unknown>;

  // 공통 필수 필드
  if (!s.id || typeof s.id !== 'string') {
    return { valid: false, error: 'id 필드가 없거나 유효하지 않습니다.' };
  }
  if (!s.name || typeof s.name !== 'string') {
    return { valid: false, error: 'name 필드가 없거나 유효하지 않습니다.' };
  }
  if (!s.prompt || typeof s.prompt !== 'string') {
    return { valid: false, error: 'prompt 필드가 없거나 유효하지 않습니다.' };
  }

  // 캐릭터 스타일 추가 검증
  if (type === 'character') {
    // imageData는 선택사항이지만 있다면 문자열이어야 함
    if (s.imageData !== undefined && typeof s.imageData !== 'string') {
      return { valid: false, error: 'imageData가 문자열이 아닙니다.' };
    }
  }

  return { valid: true };
};

/**
 * 스타일 병합 (중복 체크)
 * @param existing 기존 스타일
 * @param importing 가져올 스타일
 * @returns 병합 결과 및 통계
 */
export const mergeStyles = (
  existing: { globals: CustomGlobalStyle[]; characters: CustomCharacter[] },
  importing: { globals: CustomGlobalStyle[]; characters: CustomCharacter[] }
): {
  merged: { globals: CustomGlobalStyle[]; characters: CustomCharacter[] };
  stats: { added: number; skipped: number };
} => {
  const existingGlobalIds = new Set(existing.globals.map(s => s.id));
  const existingCharIds = new Set(existing.characters.map(c => c.id));

  // 중복 ID 제외
  const newGlobals = importing.globals.filter(s => !existingGlobalIds.has(s.id));
  const newChars = importing.characters.filter(c => !existingCharIds.has(c.id));

  // source를 'import'로 변경하고 updatedAt 갱신
  const importedGlobals = newGlobals.map(s => ({
    ...s,
    source: 'import' as const,
    updatedAt: new Date().toISOString()
  }));

  const importedChars = newChars.map(c => ({
    ...c,
    source: 'import' as const,
    updatedAt: new Date().toISOString()
  }));

  return {
    merged: {
      globals: [...existing.globals, ...importedGlobals],
      characters: [...existing.characters, ...importedChars]
    },
    stats: {
      added: newGlobals.length + newChars.length,
      skipped: (importing.globals.length - newGlobals.length) +
               (importing.characters.length - newChars.length)
    }
  };
};

/**
 * 스타일 교체 (기존 스타일 대체)
 * @param importing 가져올 스타일
 * @returns 교체 결과
 */
export const replaceStyles = (
  importing: { globals: CustomGlobalStyle[]; characters: CustomCharacter[] }
): {
  replaced: { globals: CustomGlobalStyle[]; characters: CustomCharacter[] };
  stats: { replaced: number };
} => {
  // source를 'import'로 변경하고 updatedAt 갱신
  const importedGlobals = importing.globals.map(s => ({
    ...s,
    source: 'import' as const,
    updatedAt: new Date().toISOString()
  }));

  const importedChars = importing.characters.map(c => ({
    ...c,
    source: 'import' as const,
    updatedAt: new Date().toISOString()
  }));

  return {
    replaced: {
      globals: importedGlobals,
      characters: importedChars
    },
    stats: {
      replaced: importedGlobals.length + importedChars.length
    }
  };
};

/**
 * 전체 가져오기 처리
 * @param jsonString JSON 문자열
 * @param existing 기존 스타일
 * @param mode 병합 모드
 * @returns 가져오기 결과
 */
export const importStyles = (
  jsonString: string,
  existing: { globals: CustomGlobalStyle[]; characters: CustomCharacter[] },
  mode: 'merge' | 'replace'
): StyleImportResult => {
  // 파싱
  const parseResult = parseStyleImport(jsonString);
  if (!parseResult.success || !parseResult.data) {
    return {
      success: false,
      imported: { globals: 0, characters: 0 },
      skipped: { globals: 0, characters: 0 },
      errors: [parseResult.error || '알 수 없는 파싱 오류']
    };
  }

  const { globalStyles, characterStyles } = parseResult.data;
  const errors: string[] = [];

  // 개별 스타일 검증
  const validGlobals: CustomGlobalStyle[] = [];
  const validCharacters: CustomCharacter[] = [];

  globalStyles.forEach((style, index) => {
    const validation = validateStyle(style, 'global');
    if (validation.valid) {
      validGlobals.push(style);
    } else {
      errors.push(`전체스타일[${index}]: ${validation.error}`);
    }
  });

  characterStyles.forEach((style, index) => {
    const validation = validateStyle(style, 'character');
    if (validation.valid) {
      validCharacters.push(style);
    } else {
      errors.push(`캐릭터스타일[${index}]: ${validation.error}`);
    }
  });

  // 모드에 따른 처리
  if (mode === 'replace') {
    const result = replaceStyles({ globals: validGlobals, characters: validCharacters });
    return {
      success: errors.length === 0,
      imported: {
        globals: result.replaced.globals.length,
        characters: result.replaced.characters.length
      },
      skipped: { globals: 0, characters: 0 },
      errors
    };
  } else {
    const result = mergeStyles(existing, { globals: validGlobals, characters: validCharacters });
    return {
      success: errors.length === 0,
      imported: {
        globals: validGlobals.length - (globalStyles.length - validGlobals.length),
        characters: validCharacters.length - (characterStyles.length - validCharacters.length)
      },
      skipped: {
        globals: globalStyles.length - validGlobals.length + (result.stats.skipped > 0 ?
          (globalStyles.length > 0 ? Math.floor(result.stats.skipped * globalStyles.length / (globalStyles.length + characterStyles.length)) : 0) : 0),
        characters: characterStyles.length - validCharacters.length + (result.stats.skipped > 0 ?
          (characterStyles.length > 0 ? Math.floor(result.stats.skipped * characterStyles.length / (globalStyles.length + characterStyles.length)) : 0) : 0)
      },
      errors
    };
  }
};

/**
 * 파일 다운로드 헬퍼
 * @param content 다운로드할 내용
 * @param filename 파일명 (기본값: ganasu-styles.json)
 */
export const downloadStyleFile = (
  content: string,
  filename: string = 'ganasu-styles.json'
): void => {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

/**
 * 파일 읽기 헬퍼 (Promise 기반)
 * @param file 파일 객체
 * @returns Promise<string>
 */
export const readStyleFile = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result;
      if (typeof result === 'string') {
        resolve(result);
      } else {
        reject(new Error('파일 읽기 실패: 문자열이 아닙니다.'));
      }
    };
    reader.onerror = () => reject(new Error('파일 읽기 오류'));
    reader.readAsText(file);
  });
};

/**
 * 스타일 검색
 * @param query 검색어
 * @param globals 전체 스타일 배열
 * @param characters 캐릭터 스타일 배열
 * @returns 검색 결과
 */
export const searchStyles = (
  query: string,
  globals: CustomGlobalStyle[],
  characters: CustomCharacter[]
): { globals: CustomGlobalStyle[]; characters: CustomCharacter[] } => {
  if (!query.trim()) {
    return { globals, characters };
  }

  const lowerQuery = query.toLowerCase().trim();

  const matchedGlobals = globals.filter(s =>
    s.name.toLowerCase().includes(lowerQuery) ||
    s.prompt.toLowerCase().includes(lowerQuery) ||
    s.tags.some(tag => tag.toLowerCase().includes(lowerQuery))
  );

  const matchedCharacters = characters.filter(c =>
    c.name.toLowerCase().includes(lowerQuery) ||
    c.prompt.toLowerCase().includes(lowerQuery) ||
    c.tags.some(tag => tag.toLowerCase().includes(lowerQuery))
  );

  return { globals: matchedGlobals, characters: matchedCharacters };
};
