/**
 * Mock Electron API for Web Testing
 *
 * 웹 환경에서 Electron API를 시뮬레이션하여 UI 테스트 가능하게 함
 * - localStorage를 사용한 설정 저장
 * - 실제 API 호출로 기능 테스트 (Gemini, ElevenLabs)
 */

import type { ElectronAPI, ScriptAnalysisResult, ScriptMode } from '../types';

// API Keys from environment (Vite)
const getApiKeys = () => ({
  gemini: localStorage.getItem('ganasu_geminiApiKey')?.replace(/"/g, '') || import.meta.env.VITE_GEMINI_API_KEY || '',
  elevenlabs: localStorage.getItem('ganasu_elevenLabsApiKey')?.replace(/"/g, '') || import.meta.env.VITE_ELEVENLABS_API_KEY || '',
  elevenLabsVoiceId: localStorage.getItem('ganasu_elevenLabsVoiceId')?.replace(/"/g, '') || import.meta.env.VITE_ELEVENLABS_VOICE_ID || '',
});

// 모의 이미지 (1x1 투명 PNG base64)
const MOCK_IMAGE_PLACEHOLDER = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

// 모의 오디오 (짧은 무음 MP3)
const MOCK_AUDIO_PLACEHOLDER = new ArrayBuffer(0);

// 진행률 콜백 저장
let progressCallback: ((info: any) => void) | null = null;
let queueCallback: ((status: any) => void) | null = null;
let errorCallback: ((error: any) => void) | null = null;

// 모의 프로젝트 데이터
const mockProjects: Map<string, any> = new Map();

/**
 * Mock Electron API 구현
 */
export const mockElectronAPI: ElectronAPI = {
  // === 앱 정보 ===
  async getAppInfo() {
    return {
      name: 'Ganasu Studio (Web Test)',
      version: '0.0.1-web-test',
      userData: '/mock/userData',
      temp: '/mock/temp',
    };
  },

  // === 설정 (localStorage) ===
  async storeGet<T>(key: string, defaultValue?: T): Promise<T> {
    try {
      const stored = localStorage.getItem(`ganasu_${key}`);
      if (stored === null) {
        return defaultValue as T;
      }
      return JSON.parse(stored) as T;
    } catch {
      return defaultValue as T;
    }
  },

  async storeSet(key: string, value: unknown): Promise<boolean> {
    try {
      localStorage.setItem(`ganasu_${key}`, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },

  // === 다이얼로그 (모의) ===
  async showSaveDialog(options) {
    // 웹에서는 항상 모의 경로 반환
    const filename = options.defaultPath || 'output.mp4';
    return {
      canceled: false,
      filePath: `/mock/downloads/${filename}`,
    };
  },

  async showOpenDialog(options) {
    // 웹에서는 빈 배열 반환 (파일 선택 불가)
    return {
      canceled: true,
      filePaths: [],
    };
  },

  // === AI API (실제 API 호출) ===
  async analyzeScript(script: string, options?: {
    targetSceneCount?: number;
    targetDuration?: number;
    subtitlesPerScene?: string;
    scriptMode?: ScriptMode;
    sceneMode?: 'auto' | 'fixed';  // 씬 생성 모드 (1문장=1씬)
    stylePrompt?: string;
  }): Promise<ScriptAnalysisResult> {
    const { gemini: apiKey } = getApiKeys();

    if (!apiKey) {
      console.error('[Web Mock] Gemini API key not configured');
      return { success: false, error: 'Gemini API key not configured' };
    }

    console.log('[Web Mock] Calling real Gemini API for script analysis...');

    const {
      targetSceneCount = 0,
      targetDuration = 0,
      subtitlesPerScene = '3-20',
      scriptMode = 'preserve',
      stylePrompt = ''
    } = options || {};

    const scriptLength = script.replace(/\s+/g, '').length;
    const minOutput = Math.round(scriptLength * 0.9);
    const maxOutput = Math.round(scriptLength * 1.1);

    let sceneCountGuide = '30분 영상 기준 40~60개 Scene이 적절';
    if (targetSceneCount > 0) {
      sceneCountGuide = `정확히 약 ${targetSceneCount}개의 Scene으로 나누세요`;
    } else if (targetDuration > 0) {
      const estimatedScenes = Math.round(targetDuration * 2);
      sceneCountGuide = `${targetDuration}분 영상이므로 약 ${estimatedScenes}개의 Scene으로 나누세요`;
    }

    const scriptModeGuide = scriptMode === 'preserve'
      ? `[원문 100% 보존 모드] 모든 문장을 그대로 유지하세요. 요약/생략/압축 금지!`
      : `[재생성 모드] 원문을 자연스럽게 다듬되 분량(${minOutput}~${maxOutput}자)을 유지하세요.`;

    const systemInstruction = `당신은 애니메이션 제작 감독입니다.
사용자가 제공하는 대본을 분석하여 지식 영상을 위한 장면(Scene)으로 나누세요.

[스타일] ${stylePrompt || '일반적인 애니메이션 스타일'}

${scriptModeGuide}

핵심 규칙:
1. 자막 분할: 각 Scene의 texts 배열에 15~35자 단위로 자막들을 넣으세요. Scene당 ${subtitlesPerScene}개 자막 권장.
2. ${sceneCountGuide}
3. visualPrompt: 영어로 작성, 'full 16:9 edge-to-edge background' 형식.
4. JSON 응답: scenes, globalContext, mainCharacters 포함.

모션 타입: zoomIn, zoomOut, panLeft, panRight, zoomInSlow, zoomOutSlow, shake, pulse, kenBurnsLeftUp, kenBurnsRightDown, rotate, tiltShift, breathe, float
전환 효과: cut, fade, crossfade, slideLeft, slideRight, slideUp, slideDown, zoomFade, blur, wipeLeft, wipeRight`;

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: script }] }],
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: 'OBJECT',
                properties: {
                  scenes: {
                    type: 'ARRAY',
                    items: {
                      type: 'OBJECT',
                      properties: {
                        texts: { type: 'ARRAY', items: { type: 'STRING' } },
                        visualPrompt: { type: 'STRING' },
                        motionType: { type: 'STRING' },
                        transitionType: { type: 'STRING' }
                      },
                      required: ['texts', 'visualPrompt', 'motionType', 'transitionType']
                    }
                  },
                  globalContext: { type: 'STRING' },
                  mainCharacters: { type: 'ARRAY', items: { type: 'STRING' } }
                },
                required: ['scenes', 'globalContext', 'mainCharacters']
              }
            }
          })
        }
      );

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        console.error('[Web Mock] Gemini API error:', errData);
        return { success: false, error: `Gemini API 오류: ${errData.error?.message || response.status}` };
      }

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!text) {
        return { success: false, error: '대본 분석 실패: 응답 없음' };
      }

      const result = JSON.parse(text);
      const outputLength = result.scenes.reduce((sum: number, scene: any) =>
        sum + scene.texts.join('').replace(/\s+/g, '').length, 0
      );

      console.log(`[Web Mock] Script analysis complete: ${result.scenes.length} scenes, ${outputLength} chars`);

      return {
        success: true,
        scenes: result.scenes,
        globalContext: result.globalContext || '',
        mainCharacters: result.mainCharacters || [],
        totalTextLength: outputLength
      };

    } catch (error: any) {
      console.error('[Web Mock] Script analysis failed:', error);
      return { success: false, error: error.message || 'Unknown error' };
    }
  },

  async generateImage(prompt: string, options?: {
    style?: string;
    aspectRatio?: string;  // 지원 모델: gemini-2.5-flash-image, gemini-3-pro-image-preview
    imageSize?: '1K' | '2K' | '4K';  // gemini-3-pro-image-preview 전용 (4K 고품질)
    referenceImages?: string[];
    maxRetries?: number;
    seed?: number;  // 배치 이미지 일관성을 위한 시드값
    model?: string;  // 이미지 생성 모델 (Gemini 모델 ID)
  }) {
    const { gemini: apiKey } = getApiKeys();

    if (!apiKey) {
      console.error('[Web Mock] Gemini API key not configured');
      return { success: false, error: 'Gemini API key not configured' };
    }

    console.log('[Web Mock] Calling real Gemini API for image generation...');

    const maxRetries = options?.maxRetries ?? 3;
    let lastError: string | null = null;

    // 프롬프트 구성
    let fullPrompt = prompt;
    if (options?.style) {
      fullPrompt = `[Style: ${options.style}] ${fullPrompt}`;
    }

    // 참조 이미지 처리
    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];

    if (options?.referenceImages && options.referenceImages.length > 0) {
      console.log(`[Web Mock] Processing ${options.referenceImages.length} reference images...`);

      for (const imgData of options.referenceImages) {
        // data:image/xxx;base64,xxx 형식 파싱
        const base64Match = imgData.match(/^data:([^;]+);base64,(.+)$/);
        if (base64Match) {
          parts.push({
            inlineData: {
              mimeType: base64Match[1],
              data: base64Match[2]
            }
          });
          console.log(`[Web Mock] Added reference image: ${base64Match[1]}`);
        } else {
          console.warn('[Web Mock] Unknown image format, trying as base64');
          parts.push({
            inlineData: {
              mimeType: 'image/png',
              data: imgData
            }
          });
        }
      }

      // 참조 이미지와 함께 프롬프트 추가
      parts.push({
        text: `Using these reference images for style and character consistency, generate: ${fullPrompt}`
      });

      console.log(`[Web Mock] Sending ${parts.length - 1} images with prompt to Gemini`);
    } else {
      // 참조 이미지 없는 경우 텍스트만
      parts.push({ text: fullPrompt });
    }

    // 모델 필수 검증 (폴백 없음)
    const modelId = options?.model;
    if (!modelId) {
      return { success: false, error: '이미지 생성 모델이 지정되지 않았습니다. 설정에서 모델을 선택해주세요.' };
    }

    // 새로운 이미지 생성 모델 (gemini-2.5-flash-image, gemini-3-pro-image-preview)은
    // aspectRatio와 imageSize를 지원함
    const MODELS_WITH_IMAGE_CONFIG = ['gemini-2.5-flash-image', 'gemini-3-pro-image-preview'];
    const supportsImageConfig = MODELS_WITH_IMAGE_CONFIG.includes(modelId);

    // imageConfig 구성 (지원 모델에만 적용)
    const imageConfig: Record<string, string> = {};
    if (supportsImageConfig) {
      imageConfig.aspectRatio = options?.aspectRatio || '16:9';
      if (modelId === 'gemini-3-pro-image-preview' && options?.imageSize) {
        imageConfig.imageSize = options.imageSize;
      }
    }

    console.log('[Web Mock] Image generation config:', { modelId, supportsImageConfig, imageConfig });

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        // Gemini 이미지 생성 API 호출
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: {
                responseModalities: ['TEXT', 'IMAGE'],
                ...(options?.seed !== undefined && { seed: options.seed }),
                // 새 모델(gemini-2.5-flash-image, gemini-3-pro-image-preview)에만 imageConfig 적용
                ...(supportsImageConfig && Object.keys(imageConfig).length > 0 && { imageConfig })
              }
            })
          }
        );

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          lastError = errData.error?.message || `HTTP ${response.status}`;
          console.warn(`[Attempt ${attempt}/${maxRetries}] Gemini API error:`, lastError);

          if (attempt < maxRetries) {
            await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
            continue;
          }
          break;
        }

        const data = await response.json();
        const responseParts = data.candidates?.[0]?.content?.parts;

        if (!responseParts || responseParts.length === 0) {
          lastError = 'Empty response parts';
          if (attempt < maxRetries) {
            await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
            continue;
          }
          break;
        }

        // 이미지 데이터 찾기
        const imagePart = responseParts.find((p: any) => p.inlineData);
        if (imagePart?.inlineData?.data) {
          const mimeType = imagePart.inlineData.mimeType || 'image/png';
          console.log('[Web Mock] Image generated successfully');
          return {
            success: true,
            imageData: `data:${mimeType};base64,${imagePart.inlineData.data}`,
            imageUrl: `data:${mimeType};base64,${imagePart.inlineData.data}`
          };
        }

        // 텍스트 응답 확인 (거부 메시지일 수 있음)
        const textPart = responseParts.find((p: any) => p.text);
        if (textPart?.text) {
          console.warn(`[Attempt ${attempt}/${maxRetries}] Text response:`, textPart.text);
          if (textPart.text.includes('safety') || textPart.text.includes('policy')) {
            return { success: false, error: `이미지 생성 거부: ${textPart.text.substring(0, 100)}` };
          }
        }

        lastError = 'No image data in response';
        if (attempt < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
          continue;
        }

      } catch (error: any) {
        console.error(`[Attempt ${attempt}/${maxRetries}] Error:`, error);
        lastError = error.message;

        if (attempt < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
          continue;
        }
      }
    }

    return {
      success: false,
      error: `이미지 생성 실패 (${maxRetries}회 시도): ${lastError || '알 수 없는 오류'}`
    };
  },

  async generateTTS(text: string, voiceId: string, options?: {
    stability?: number;
    similarity?: number;
    modelId?: string;
  }) {
    const { elevenlabs: apiKey } = getApiKeys();

    if (!apiKey) {
      console.error('[Web Mock] ElevenLabs API key not configured');
      return { success: false, error: 'ElevenLabs API key not configured' };
    }

    if (!voiceId) {
      return { success: false, error: '선택된 목소리가 없습니다.' };
    }

    console.log('[Web Mock] Calling real ElevenLabs API for TTS...');

    try {
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text,
          model_id: options?.modelId ?? 'eleven_multilingual_v2',
          voice_settings: {
            stability: options?.stability ?? 0.5,
            similarity_boost: options?.similarity ?? 0.75,
            style: 0.0,
            use_speaker_boost: true
          }
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const detail = errorData.detail?.message || `HTTP ${response.status}`;
        if (response.status === 404) {
          return { success: false, error: `선택하신 목소리(ID: ${voiceId})를 찾을 수 없습니다.` };
        }
        return { success: false, error: `ElevenLabs 오류: ${detail}` };
      }

      const audioBuffer = await response.arrayBuffer();
      const estimatedDuration = audioBuffer.byteLength / (128 * 1000 / 8);

      console.log('[Web Mock] TTS generated successfully');
      return {
        success: true,
        audioData: audioBuffer,
        duration: estimatedDuration
      };

    } catch (error: any) {
      console.error('[Web Mock] TTS generation failed:', error);
      return { success: false, error: error.message || 'Unknown error' };
    }
  },

  async getVoices() {
    const { elevenlabs: apiKey } = getApiKeys();

    if (!apiKey) {
      console.log('[Web Mock] ElevenLabs API key not configured, returning mock voices');
      return {
        success: true,
        voices: [
          { voice_id: 'mock_voice_1', name: '(API 키 필요)' },
        ],
      };
    }

    console.log('[Web Mock] Fetching real voice list from ElevenLabs...');

    try {
      const response = await fetch('https://api.elevenlabs.io/v1/voices', {
        method: 'GET',
        headers: { 'xi-api-key': apiKey }
      });

      if (!response.ok) {
        return { success: false, error: '목소리 목록을 불러올 수 없습니다.' };
      }

      const data = await response.json();
      const voices = data.voices.map((v: any) => ({
        voice_id: v.voice_id,
        name: v.name,
        preview_url: v.preview_url
      }));

      console.log(`[Web Mock] Found ${voices.length} voices`);
      return { success: true, voices };

    } catch (error: any) {
      console.error('[Web Mock] Get voices failed:', error);
      return { success: false, error: error.message || 'Unknown error' };
    }
  },

  async testElevenLabs(voiceId?: string) {
    const { elevenlabs: apiKey } = getApiKeys();

    if (!apiKey) {
      return { success: false, message: 'ElevenLabs API key not configured' };
    }

    console.log('[Web Mock] Testing ElevenLabs connection...');

    try {
      const url = voiceId
        ? `https://api.elevenlabs.io/v1/voices/${voiceId}`
        : 'https://api.elevenlabs.io/v1/user';

      const response = await fetch(url, {
        method: 'GET',
        headers: { 'xi-api-key': apiKey }
      });

      if (response.ok) {
        return { success: true, message: '연동 성공!' };
      } else {
        const err = await response.json().catch(() => ({}));
        return { success: false, message: err.detail?.message || '잘못된 설정' };
      }
    } catch (e: any) {
      return { success: false, message: e.message || '연결 실패' };
    }
  },

  async validateApiKey(type: 'gemini' | 'elevenlabs', apiKey: string) {
    console.log(`[Web Mock] Validating ${type} API key...`);

    try {
      if (type === 'gemini') {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
        );
        return response.ok;
      } else {
        const response = await fetch('https://api.elevenlabs.io/v1/user', {
          headers: { 'xi-api-key': apiKey }
        });
        return response.ok;
      }
    } catch {
      return false;
    }
  },

  // Phase 7: 스마트 스타일 입력
  async parseStyle(request: { type: 'text' | 'image'; content: string; imageData?: string }) {
    console.log(`[Web Mock] Parsing style (${request.type})...`);

    const { gemini: apiKey } = getApiKeys();
    if (!apiKey) {
      return { success: false, error: 'Gemini API key not configured' };
    }

    try {
      let prompt: string;

      if (request.type === 'text') {
        prompt = `당신은 이미지 생성 스타일 분석 전문가입니다.
사용자의 스타일 설명을 분석하여 구조화된 JSON으로 변환하세요.

## 사용 가능한 전체 스타일 (화풍)
- cinematic: 시네마틱 (영화 같은 시네마틱 스타일)
- ghibli: 지브리 (스튜디오 지브리 애니메이션)
- pixar: 픽사 (픽사 3D 애니메이션)
- watercolor: 수채화 (수채화 스타일)
- minimal: 미니멀 (미니멀 플랫 디자인)
- webtoon: 웹툰 (한국 웹툰 스타일)
- retro: 레트로 (레트로/픽셀아트)
- realistic: 실사 (실사/포토리얼리스틱)

## 사용 가능한 캐릭터 스타일
- stickman, paperbag, cat, tiger, fox, none

## 입력
"${request.content}"

## 출력 형식 (JSON만 출력)
{
  "name": "스타일 이름 (한글, 2-6글자)",
  "globalStyle": { "base": "프리셋ID 또는 null", "additionalPrompt": "영어 프롬프트" },
  "characterStyle": { "base": "프리셋ID 또는 none", "additionalPrompt": "영어" },
  "constraints": { "noText": true, "singleCut": true, "fullFrame": true },
  "confidence": 0.0-1.0,
  "reasoning": "판단 근거 (한글)"
}`;
      } else {
        // 이미지 분석 - 현재는 텍스트 기반으로 처리
        prompt = `이미지 스타일 분석: "${request.content || '이 스타일 분석'}"
JSON 형식으로 출력: { name, globalStyle: {base, additionalPrompt}, characterStyle: {base, additionalPrompt}, constraints, confidence, reasoning }`;
      }

      // Gemini REST API 직접 호출
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.7 }
          })
        }
      );

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const data = await response.json();
      const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

      // JSON 추출
      const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/) ||
                       [null, responseText.trim()];
      const jsonStr = jsonMatch[1]?.trim();

      if (jsonStr && jsonStr.startsWith('{')) {
        const parsed = JSON.parse(jsonStr);
        return { success: true, result: parsed };
      }

      return { success: false, error: 'Failed to parse response' };

    } catch (error: unknown) {
      console.error('[Web Mock] Style parsing failed:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, error: message };
    }
  },

  async regenerateVisualPrompt(request: { subtitles: string[]; currentPrompt?: string; globalContext?: string; sceneIndex?: number }) {
    console.log('[Web Mock] Regenerating visualPrompt from subtitles...');

    const { gemini: apiKey } = getApiKeys();
    if (!apiKey) {
      return { success: false, error: 'Gemini API key not configured' };
    }

    if (!request.subtitles || request.subtitles.length === 0) {
      return { success: false, error: '자막이 없습니다.' };
    }

    try {
      const subtitleText = request.subtitles.join('\n');
      const contextInfo = request.globalContext ? `\n\n전체 스토리 컨텍스트: ${request.globalContext}` : '';
      const currentPromptInfo = request.currentPrompt ? `\n\n현재 visualPrompt (참고용): ${request.currentPrompt}` : '';

      const prompt = `당신은 영상 제작을 위한 시각 프롬프트 생성 전문가입니다.

다음 자막 내용을 기반으로 이 씬의 시각적 묘사(visualPrompt)를 생성해주세요.
${contextInfo}
${currentPromptInfo}

## 자막 내용
${subtitleText}

## 규칙
1. 영어로 작성
2. "full 16:9 edge-to-edge background" 형식 사용
3. 자막 내용을 시각적으로 표현할 수 있는 장면 묘사
4. 구체적인 배경, 인물 배치, 조명, 분위기 포함
5. 100-200 단어 이내로 간결하게
6. 텍스트나 자막 자체를 이미지에 포함하지 않음

## 출력
visualPrompt만 출력하세요. 다른 설명이나 마크다운 없이 순수 프롬프트 텍스트만.`;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }]
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error?.message || 'API request failed');
      }

      const data = await response.json();
      const visualPrompt = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

      if (!visualPrompt) {
        return { success: false, error: 'visualPrompt 생성 실패' };
      }

      return { success: true, visualPrompt };

    } catch (error: unknown) {
      console.error('[Web Mock] visualPrompt regeneration failed:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, error: message };
    }
  },

  // === 프로젝트 관리 (localStorage) ===
  async createProject(name: string) {
    const id = `project_${Date.now()}`;
    const project = {
      id,
      name,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      settings: {
        style: '',
        voice: 'uyVNoMrnUku1dZyVEXwD', // 김서연 (여성) - ElevenLabs voice ID
        resolution: { width: 1920, height: 1080 },
        fps: 30,
        subtitlesPerScene: '3-8',
      },
      scenes: [],
    };

    mockProjects.set(id, project);
    localStorage.setItem(`ganasu_project_${id}`, JSON.stringify(project));

    // 최근 프로젝트 목록 업데이트
    const recentIds = JSON.parse(localStorage.getItem('ganasu_recent_projects') || '[]');
    recentIds.unshift(id);
    localStorage.setItem('ganasu_recent_projects', JSON.stringify(recentIds.slice(0, 10)));

    return project;
  },

  async saveProject(project: any) {
    mockProjects.set(project.id, project);
    localStorage.setItem(`ganasu_project_${project.id}`, JSON.stringify(project));
    return true;
  },

  async loadProject(projectId: string) {
    const stored = localStorage.getItem(`ganasu_project_${projectId}`);
    if (stored) {
      return JSON.parse(stored);
    }
    throw new Error('Project not found');
  },

  async getRecentProjects() {
    const recentIds = JSON.parse(localStorage.getItem('ganasu_recent_projects') || '[]');
    const projects: any[] = [];

    for (const id of recentIds) {
      const stored = localStorage.getItem(`ganasu_project_${id}`);
      if (stored) {
        const project = JSON.parse(stored);
        projects.push({
          id: project.id,
          name: project.name,
          updatedAt: project.updatedAt,
          sceneCount: project.scenes?.length || 0,
        });
      }
    }

    return projects;
  },

  async deleteProject(projectId: string) {
    mockProjects.delete(projectId);
    localStorage.removeItem(`ganasu_project_${projectId}`);

    const recentIds = JSON.parse(localStorage.getItem('ganasu_recent_projects') || '[]');
    const filtered = recentIds.filter((id: string) => id !== projectId);
    localStorage.setItem('ganasu_recent_projects', JSON.stringify(filtered));

    return true;
  },

  // === 파일 작업 (모의) ===
  async saveImageToProject(projectId, sceneId, imageData) {
    return `/mock/projects/${projectId}/images/${sceneId}.png`;
  },

  async saveAudioToProject(projectId, sceneId, subtitleId, audioData) {
    return `/mock/projects/${projectId}/audio/${sceneId}_${subtitleId}.mp3`;
  },

  async getProjectPath(projectId) {
    return `/mock/projects/${projectId}`;
  },

  async readStaticImage(relativePath: string): Promise<string | null> {
    // 웹 환경에서는 fetch로 이미지 읽기 시도
    try {
      const response = await fetch(relativePath);
      if (!response.ok) {
        console.error('[Mock] Failed to fetch image:', relativePath);
        return null;
      }
      const blob = await response.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (error) {
      console.error('[Mock] Failed to read static image:', relativePath, error);
      return null;
    }
  },

  async downloadAllImages(images: { data: string; filename: string }[], folderPath: string): Promise<{ success: boolean; savedCount: number; error?: string }> {
    // 웹 환경에서는 개별 다운로드로 폴백
    console.log('[Mock] downloadAllImages - would save to:', folderPath);
    for (const image of images) {
      const link = document.createElement('a');
      link.href = image.data;
      link.download = image.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    return { success: true, savedCount: images.length };
  },

  // === 스크립트 분석 이력 (모의) ===
  async loadLatestScriptAnalysis(projectId: string) {
    const stored = localStorage.getItem(`ganasu_script_latest_${projectId}`);
    if (stored) {
      return JSON.parse(stored);
    }
    return null;
  },

  async getScriptAnalysisHistory(projectId: string) {
    const historyKey = `ganasu_script_history_${projectId}`;
    const stored = localStorage.getItem(historyKey);
    if (stored) {
      return JSON.parse(stored);
    }
    return [];
  },

  async loadScriptAnalysis(projectId: string, fileName: string) {
    const stored = localStorage.getItem(`ganasu_script_${projectId}_${fileName}`);
    if (stored) {
      return JSON.parse(stored);
    }
    return null;
  },

  // === 비디오 인코딩 (모의) ===
  async encodeVideo(options) {
    // 인코딩 시뮬레이션
    for (let i = 0; i <= 100; i += 10) {
      await new Promise(resolve => setTimeout(resolve, 200));
      if (progressCallback) {
        progressCallback({
          type: 'encode',
          percent: i,
          stage: `인코딩 중... ${i}%`,
        });
      }
    }
    return '/mock/output/video.mp4';
  },

  async encodeVideoDirect(options) {
    // 인코딩 시뮬레이션
    const totalScenes = options.scenes?.length || 1;
    for (let i = 0; i <= 100; i += 5) {
      await new Promise(resolve => setTimeout(resolve, 100));
      if (progressCallback) {
        progressCallback({
          type: 'encode',
          percent: i,
          stage: i < 100 ? `인코딩 중... ${i}%` : '완료!',
        });
      }
    }
    return {
      success: true,
      outputPath: options.outputPath || '/mock/output/video.mp4',
    };
  },

  async cancelEncode() {
    return true;
  },

  // === Python/MoviePy (모의) ===
  async checkPython() {
    return {
      pythonAvailable: false,
      moviepyInstalled: false,
      scriptPath: '/mock/python/motion_generator.py'
    };
  },

  async checkPythonDetailed() {
    return {
      pythonAvailable: false,
      pythonVersion: undefined,
      pythonPath: undefined,
      usingEmbeddedPython: false,
      moviepyInstalled: false,
      moviepyVersion: undefined,
      pillowInstalled: false,
      pillowVersion: undefined,
      numpyInstalled: false,
      numpyVersion: undefined,
      ffmpegAvailable: false,
      nvencAvailable: false,
      allRequirementsMet: false,
      missingPackages: ['Python 3.x (웹 환경에서는 사용 불가)'],
      installCommand: 'Python 환경은 데스크톱 앱에서만 지원됩니다.',
      scriptPath: '/mock/python/motion_generator.py'
    };
  },

  async installPythonRequirements() {
    console.log('[Web Mock] Python requirements installation not available in web mode');
    return {
      success: false,
      output: '',
      error: 'Python 패키지 설치는 데스크톱 앱에서만 가능합니다.'
    };
  },

  async encodeVideoMoviePy(options) {
    console.log('[Web Mock] MoviePy encoding not available in web mode');
    return {
      success: false,
      error: 'MoviePy encoding is only available in Electron desktop app'
    };
  },

  // === 큐 관리 (모의) ===
  async getQueueStatus() {
    return { pending: 0, processing: 0, completed: 0 };
  },

  async cancelCurrentTask() {
    return true;
  },

  // === 이벤트 리스너 ===
  onProgress(callback) {
    progressCallback = callback;
    return () => { progressCallback = null; };
  },

  onQueueUpdate(callback) {
    queueCallback = callback;
    return () => { queueCallback = null; };
  },

  onError(callback) {
    errorCallback = callback;
    return () => { errorCallback = null; };
  },

  // === Auto Update (Mock) ===
  async checkForUpdates() {
    console.log('[Mock] Check for updates (web mode - skipped)');
    return null;
  },

  async downloadUpdate() {
    console.log('[Mock] Download update (web mode - skipped)');
    return false;
  },

  async installUpdate() {
    console.log('[Mock] Install update (web mode - skipped)');
  },

  async getVersion() {
    return '1.0.0-web';
  },

  onUpdateStatus(callback) {
    console.log('[Mock] Update status listener registered');
    return () => {};
  },

  // === Authentication (Mock) ===
  async authInit() {
    // 웹 테스트 환경에서는 항상 성공
    return { success: true };
  },

  async authVerify(password: string) {
    // 웹 테스트 환경에서는 5005로 고정
    if (password === '5005') {
      return { success: true };
    }
    return { success: false, error: '비밀번호가 올바르지 않습니다.', attemptsLeft: 2 };
  },

  async authCheck() {
    return { isAuthenticated: false };
  },

  async authExit() {
    console.log('[Mock] App exit requested');
  },

  // === 음성 인식 (STT) Mock ===
  async transcribeAudio(audioPath: string, options?: { languageCode?: string; timestampGranularity?: 'word' | 'character' }) {
    console.log('[Mock] Transcribe audio', { audioPath, options });
    // Mock response with sample words
    return {
      success: true,
      text: '안녕하세요. 이것은 테스트 음성입니다.',
      words: [
        { text: '안녕하세요', start: 0.0, end: 0.8, type: 'word' as const },
        { text: '.', start: 0.8, end: 0.9, type: 'punctuation' as const },
        { text: ' ', start: 0.9, end: 1.0, type: 'spacing' as const },
        { text: '이것은', start: 1.0, end: 1.5, type: 'word' as const },
        { text: ' ', start: 1.5, end: 1.6, type: 'spacing' as const },
        { text: '테스트', start: 1.6, end: 2.2, type: 'word' as const },
        { text: ' ', start: 2.2, end: 2.3, type: 'spacing' as const },
        { text: '음성입니다', start: 2.3, end: 3.0, type: 'word' as const },
        { text: '.', start: 3.0, end: 3.1, type: 'punctuation' as const },
      ],
      languageCode: options?.languageCode || 'ko',
      totalDuration: 3.1,
    };
  },

  async saveUploadedAudio(bufferData: number[], fileName: string, projectId?: string) {
    console.log('[Mock] Save uploaded audio', { fileSize: bufferData.length, fileName, projectId });
    return {
      success: true,
      savedPath: `/mock/audio/${fileName}`,
      duration: 30.0, // Mock duration
    };
  },
};

/**
 * 웹 환경인지 확인
 */
export function isWebEnvironment(): boolean {
  return typeof window !== 'undefined' && !window.electronAPI;
}

/**
 * Mock API 주입
 */
export function injectMockAPI(): void {
  if (isWebEnvironment()) {
    console.log('[Mock] Injecting Mock Electron API for web testing');
    (window as any).electronAPI = mockElectronAPI;
  }
}

export default mockElectronAPI;
