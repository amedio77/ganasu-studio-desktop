/**
 * 참조 이미지 매니저 컴포넌트
 *
 * - 캐릭터, 배경, 스타일, 오브젝트별 참조 이미지 관리
 * - 드래그 앤 드롭 업로드
 * - 참조 강도 조절
 * - 썸네일 프리뷰
 */

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ImagePlus, Trash2, User, Mountain, Palette, Box,
  ChevronDown, ChevronUp, Eye, EyeOff, Settings, Loader2, Sparkles
} from 'lucide-react';
import { useImageGenerationSettings } from '../../contexts/SettingsContext';
import { ReferenceImage, ReferenceImageType, ReferenceImagePool } from '../../types/settings';

// 샘플 스타일 참조 이미지 정보
const SAMPLE_STYLE_IMAGES = [
  {
    name: '시네마틱',
    color1: '#1a1a2e',
    color2: '#16213e',
    icon: '🎬'
  },
  {
    name: '지브리',
    color1: '#87CEEB',
    color2: '#98D8C8',
    icon: '🍃'
  },
  {
    name: '픽사',
    color1: '#FF6B6B',
    color2: '#4ECDC4',
    icon: '🎨'
  },
  {
    name: '수채화',
    color1: '#E8D5B7',
    color2: '#B8D4E3',
    icon: '💧'
  }
];

// 샘플 캐릭터 참조 이미지 (스틱맨 캐릭터들)
const SAMPLE_CHARACTER_IMAGES = [
  { name: '고양이', file: '/image/cat-stickman.png' },
  { name: '여우가면', file: '/image/foxmask-stickman.png' },
  { name: '원숭이', file: '/image/monkey-stickman.png' },
  { name: '종이봉투', file: '/image/paperbag-stickman.png' },
  { name: '토끼', file: '/image/rabbit-stickman.png' },
  { name: '호랑이소녀', file: '/image/tigergirl-stickman.png' },
  { name: '백호', file: '/image/whitetiger-stickman.png' }
];

// Canvas API로 PNG 플레이스홀더 이미지 생성 (Gemini API 호환)
const createPlaceholderImage = (name: string, color1: string, color2: string, icon: string): Promise<string> => {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 200;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      // Fallback: 단색 이미지
      resolve('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
      return;
    }

    // 그라데이션 배경
    const gradient = ctx.createLinearGradient(0, 0, 200, 200);
    gradient.addColorStop(0, color1);
    gradient.addColorStop(1, color2);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 200, 200);

    // 아이콘 (이모지)
    ctx.font = '48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icon, 100, 80);

    // 텍스트 (이름)
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = 'white';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 4;
    ctx.fillText(name, 100, 140);

    // PNG로 변환
    resolve(canvas.toDataURL('image/png'));
  });
};

// 카테고리 정의
const CATEGORIES: {
  id: ReferenceImageType;
  name: string;
  icon: React.ReactNode;
  description: string;
}[] = [
  {
    id: 'character',
    name: '캐릭터',
    icon: <User size={16} />,
    description: '등장인물 참조 이미지'
  },
  {
    id: 'background',
    name: '배경',
    icon: <Mountain size={16} />,
    description: '씬 배경 참조 이미지'
  },
  {
    id: 'style',
    name: '스타일',
    icon: <Palette size={16} />,
    description: '화풍 및 스타일 참조'
  },
  {
    id: 'object',
    name: '오브젝트',
    icon: <Box size={16} />,
    description: '특정 사물 참조 이미지'
  }
];

interface ReferenceImageManagerProps {
  expanded?: boolean;
}

export const ReferenceImageManager: React.FC<ReferenceImageManagerProps> = ({
  expanded = false
}) => {
  const { t } = useTranslation();
  const { imageGeneration, updateImageGeneration } = useImageGenerationSettings();
  const referenceImages = imageGeneration.referenceImages;

  const [isExpanded, setIsExpanded] = useState(expanded);
  const [activeCategory, setActiveCategory] = useState<ReferenceImageType>('character');
  const [isUploading, setIsUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const migrationInProgress = useRef(false);
  const migrationCompleted = useRef(false);
  const [isMigrating, setIsMigrating] = useState(false);

  // 기존 파일 경로 캐릭터를 자동으로 base64로 변환 (마이그레이션)
  useEffect(() => {
    // 이미 완료되었으면 스킵
    if (migrationCompleted.current) return;
    // 마이그레이션 중이면 스킵
    if (migrationInProgress.current) return;

    // 파일 경로로 저장된 캐릭터 찾기 (base64가 아닌 것)
    const charactersNeedingMigration = referenceImages.characters.filter(
      img => img.imageData && img.imageData.startsWith('/') && !img.imageData.startsWith('data:')
    );

    // 마이그레이션 필요 없으면 완료 표시
    if (charactersNeedingMigration.length === 0) {
      migrationCompleted.current = true;
      return;
    }

    migrationInProgress.current = true;
    setIsMigrating(true);
    console.log('[Migration] Found characters with file paths:', charactersNeedingMigration.length);

    const migrateCharacters = async () => {
      try {
        // 현재 characters를 캡처하여 사용
        const currentCharacters = [...referenceImages.characters];

        const migratedCharacters = await Promise.all(
          currentCharacters.map(async (img) => {
            // 이미 base64면 그대로 반환
            if (!img.imageData || !img.imageData.startsWith('/') || img.imageData.startsWith('data:')) {
              return img;
            }

            try {
              // Electron IPC를 통해 파일 읽기
              const base64 = await window.electronAPI.readStaticImage(img.imageData);

              if (base64) {
                console.log('[Migration] Converted:', img.name);
                return {
                  ...img,
                  imageData: base64,
                  thumbnail: base64
                };
              } else {
                console.error('[Migration] Failed to read:', img.name, '- File not found');
                // 파일을 찾지 못한 경우 해당 캐릭터 제거 (깨진 데이터 정리)
                return null;
              }
            } catch (error) {
              console.error('[Migration] Failed to convert:', img.name, error);
              return null; // 실패한 캐릭터 제거
            }
          })
        );

        // null 제거 (실패한 캐릭터 제외)
        const validCharacters = migratedCharacters.filter((c): c is ReferenceImage => c !== null);

        // 변환된 캐릭터만 업데이트 (deepMerge가 나머지를 처리)
        updateImageGeneration({
          referenceImages: {
            characters: validCharacters
          }
        });

        migrationCompleted.current = true;
        console.log('[Migration] Complete -', validCharacters.length, 'characters migrated');
      } catch (error) {
        console.error('[Migration] Error:', error);
      } finally {
        migrationInProgress.current = false;
        setIsMigrating(false);
      }
    };

    migrateCharacters();
  }, [referenceImages.characters, updateImageGeneration]);

  // 카테고리별 이미지 목록 가져오기
  const getCategoryImages = (type: ReferenceImageType): ReferenceImage[] => {
    switch (type) {
      case 'character': return referenceImages.characters;
      case 'background': return referenceImages.backgrounds;
      case 'style': return referenceImages.styles;
      case 'object': return referenceImages.objects;
      default: return [];
    }
  };

  // 총 이미지 수
  const totalImages =
    referenceImages.characters.length +
    referenceImages.backgrounds.length +
    referenceImages.styles.length +
    referenceImages.objects.length;

  // 이미지 추가
  const handleAddImage = useCallback(async (file: File, type: ReferenceImageType) => {
    setIsUploading(true);

    try {
      // 이미지를 base64로 변환
      const reader = new FileReader();
      const imageData = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      // 썸네일 생성 (300px)
      const thumbnail = await createThumbnail(imageData, 300);

      const newImage: ReferenceImage = {
        id: `ref-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        type,
        name: file.name.replace(/\.[^/.]+$/, ''),
        imageData,
        thumbnail,
        enabled: true,
        createdAt: new Date().toISOString()
      };

      // 카테고리에 추가
      const poolKey = getPoolKey(type);
      const currentImages = getCategoryImages(type);

      updateImageGeneration({
        referenceImages: {
          ...referenceImages,
          [poolKey]: [...currentImages, newImage]
        }
      });
    } catch (error) {
      console.error('Failed to add reference image:', error);
    } finally {
      setIsUploading(false);
    }
  }, [referenceImages, updateImageGeneration]);

  // 썸네일 생성
  const createThumbnail = (imageData: string, maxSize: number): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        let { width, height } = img;
        if (width > height) {
          if (width > maxSize) {
            height = (height * maxSize) / width;
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width = (width * maxSize) / height;
            height = maxSize;
          }
        }

        canvas.width = width;
        canvas.height = height;
        ctx?.drawImage(img, 0, 0, width, height);

        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.src = imageData;
    });
  };

  // 풀 키 가져오기
  const getPoolKey = (type: ReferenceImageType): keyof ReferenceImagePool => {
    switch (type) {
      case 'character': return 'characters';
      case 'background': return 'backgrounds';
      case 'style': return 'styles';
      case 'object': return 'objects';
    }
  };

  // 이미지 삭제
  const handleDeleteImage = useCallback((type: ReferenceImageType, imageId: string) => {
    // 삭제 확인 메시지
    const currentImages = getCategoryImages(type);
    const imageToDelete = currentImages.find(img => img.id === imageId);
    const imageName = imageToDelete?.name || '이 이미지';

    if (!confirm(`"${imageName}"을(를) 삭제하시겠습니까?`)) {
      return;
    }

    const poolKey = getPoolKey(type);
    const updatedImages = currentImages.filter(img => img.id !== imageId);

    updateImageGeneration({
      referenceImages: {
        ...referenceImages,
        [poolKey]: updatedImages
      }
    });
  }, [referenceImages, updateImageGeneration]);

  // 이미지 선택/해제 토글
  const handleToggleImage = useCallback((
    type: ReferenceImageType,
    imageId: string
  ) => {
    const poolKey = getPoolKey(type);
    const currentImages = getCategoryImages(type);
    const updatedImages = currentImages.map(img =>
      img.id === imageId ? { ...img, enabled: !img.enabled } : img
    );

    updateImageGeneration({
      referenceImages: {
        ...referenceImages,
        [poolKey]: updatedImages
      }
    });
  }, [referenceImages, updateImageGeneration]);

  // 샘플 스타일 이미지 추가 (PNG로 생성)
  const handleAddSampleStyleImages = useCallback(async () => {
    setIsUploading(true);

    try {
      const newStyleImages: ReferenceImage[] = [];

      for (let index = 0; index < SAMPLE_STYLE_IMAGES.length; index++) {
        const sample = SAMPLE_STYLE_IMAGES[index];
        const imageData = await createPlaceholderImage(sample.name, sample.color1, sample.color2, sample.icon);

        newStyleImages.push({
          id: `sample-style-${Date.now()}-${index}`,
          type: 'style' as ReferenceImageType,
          name: sample.name,
          imageData,
          thumbnail: imageData,
          enabled: true,
          createdAt: new Date().toISOString()
        });
      }

      updateImageGeneration({
        referenceImages: {
          ...referenceImages,
          styles: [...referenceImages.styles, ...newStyleImages]
        }
      });

      // 스타일 카테고리로 이동
      setActiveCategory('style');
    } catch (error) {
      console.error('샘플 스타일 이미지 생성 실패:', error);
    } finally {
      setIsUploading(false);
    }
  }, [referenceImages, updateImageGeneration]);

  // 샘플 캐릭터 이미지 추가 (중복 체크, base64 변환)
  const handleAddSampleCharacterImages = useCallback(async () => {
    // 이미 추가된 샘플 캐릭터 이름 목록
    const existingNames = referenceImages.characters
      .map(img => img.name)
      .filter(Boolean);

    // 아직 추가되지 않은 샘플만 필터링
    const samplesToAdd = SAMPLE_CHARACTER_IMAGES.filter(
      sample => !existingNames.includes(sample.name)
    );

    if (samplesToAdd.length === 0) {
      alert('모든 샘플 캐릭터가 이미 추가되어 있습니다.');
      return;
    }

    setIsUploading(true);

    try {
      // 각 샘플 이미지를 Electron IPC를 통해 base64로 변환
      const newCharacterImages: ReferenceImage[] = [];
      const failedImages: string[] = [];

      for (let index = 0; index < samplesToAdd.length; index++) {
        const sample = samplesToAdd[index];

        try {
          // Electron IPC를 통해 파일 읽기
          const imageData = await window.electronAPI.readStaticImage(sample.file);

          if (!imageData) {
            console.error('[SampleCharacter] Failed to read:', sample.file);
            failedImages.push(sample.name);
            continue;
          }

          const thumbnail = await createThumbnail(imageData, 300);

          newCharacterImages.push({
            id: `sample-character-${Date.now()}-${index}`,
            type: 'character' as ReferenceImageType,
            name: sample.name,
            imageData,
            thumbnail,
            enabled: true,
            createdAt: new Date().toISOString()
          });

          console.log('[SampleCharacter] Loaded:', sample.name);
        } catch (error) {
          console.error('[SampleCharacter] Error loading:', sample.name, error);
          failedImages.push(sample.name);
        }
      }

      if (newCharacterImages.length > 0) {
        updateImageGeneration({
          referenceImages: {
            ...referenceImages,
            characters: [...referenceImages.characters, ...newCharacterImages]
          }
        });

        // 캐릭터 카테고리로 이동
        setActiveCategory('character');

        // 추가된 캐릭터 알림
        const addedNames = newCharacterImages.map(c => c.name).join(', ');
        if (failedImages.length > 0) {
          alert(`${newCharacterImages.length}개 캐릭터 추가됨: ${addedNames}\n\n실패: ${failedImages.join(', ')}`);
        } else {
          alert(`${newCharacterImages.length}개 캐릭터가 추가되었습니다: ${addedNames}`);
        }
      } else {
        alert('샘플 캐릭터 이미지를 불러올 수 없습니다. 파일이 존재하는지 확인하세요.');
      }
    } catch (error) {
      console.error('Failed to add sample character images:', error);
      alert('샘플 캐릭터 이미지 추가 중 오류가 발생했습니다.');
    } finally {
      setIsUploading(false);
    }
  }, [referenceImages, updateImageGeneration]);

  // 파일 입력 핸들러
  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      Array.from(files).forEach(file => {
        if (file.type.startsWith('image/')) {
          handleAddImage(file, activeCategory);
        }
      });
    }
    e.target.value = '';
  };

  // 드래그 앤 드롭 핸들러
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      Array.from(files).forEach(file => {
        if (file.type.startsWith('image/')) {
          handleAddImage(file, activeCategory);
        }
      });
    }
  }, [activeCategory, handleAddImage]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const currentCategoryImages = getCategoryImages(activeCategory);

  return (
    <div className="reference-image-manager">
      <div
        className="rim-header"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="rim-title">
          <ImagePlus size={18} />
          <span>{t('settings.referenceImages.title', '참조 이미지')}</span>
        </div>
        <div className="rim-summary">
          <span className="rim-count">{totalImages}개 이미지</span>
          {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </div>
      </div>

      {isExpanded && (
        <div className="rim-content">
          {/* 마이그레이션 진행 중 표시 */}
          {isMigrating && (
            <div className="rim-migration-notice">
              <Loader2 size={16} className="spin" />
              <span>참조 이미지 변환 중...</span>
            </div>
          )}

          {/* 샘플 이미지 추가 버튼들 */}
          <div className="rim-sample-buttons">
              {referenceImages.characters.length === 0 && (
                <button
                  className="btn-secondary rim-sample-btn"
                  onClick={handleAddSampleCharacterImages}
                >
                  <Sparkles size={14} />
                  샘플 캐릭터 추가
                </button>
              )}
              {referenceImages.styles.length === 0 && (
                <button
                  className="btn-secondary rim-sample-btn"
                  onClick={handleAddSampleStyleImages}
                >
                  <Sparkles size={14} />
                  샘플 스타일 추가
                </button>
              )}
            </div>

          {/* 카테고리 탭 */}
          <div className="rim-categories">
            {CATEGORIES.map(cat => (
              <button
                key={cat.id}
                className={`rim-category-btn ${activeCategory === cat.id ? 'active' : ''}`}
                onClick={() => setActiveCategory(cat.id)}
              >
                {cat.icon}
                <span>{cat.name}</span>
                <span className="category-count">
                  {getCategoryImages(cat.id).length}
                </span>
              </button>
            ))}
          </div>

          {/* 업로드 영역 */}
          <div
            className={`rim-upload-area ${dragOver ? 'drag-over' : ''}`}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onClick={() => fileInputRef.current?.click()}
          >
            {isUploading ? (
              <div className="upload-loading">
                <Loader2 size={24} className="spin" />
                <span>업로드 중...</span>
              </div>
            ) : (
              <>
                <ImagePlus size={32} />
                <span>이미지를 드래그하거나 클릭하여 업로드</span>
                <span className="upload-hint">
                  PNG, JPG, WebP 지원 (최대 10MB)
                </span>
              </>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            style={{ display: 'none' }}
            onChange={handleFileInput}
          />

          {/* 이미지 목록 */}
          {currentCategoryImages.length > 0 ? (
            <div className="rim-image-grid">
              {currentCategoryImages.map(image => (
                <div
                  key={image.id}
                  className={`rim-image-card ${image.enabled !== false ? 'enabled' : 'disabled'}`}
                >
                  {/* 명확한 체크박스 - 항상 보이는 위치에 */}
                  <label
                    className="rim-checkbox-container"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={image.enabled !== false}
                      onChange={() => handleToggleImage(activeCategory, image.id)}
                      className="rim-checkbox"
                    />
                    <span className="rim-checkbox-custom">
                      {image.enabled !== false ? '✓' : ''}
                    </span>
                    <span className="rim-checkbox-label">
                      {image.enabled !== false ? '사용중' : '미사용'}
                    </span>
                  </label>

                  <div className="rim-image-preview">
                    <img
                      src={image.thumbnail || image.imageData}
                      alt={image.name}
                    />
                    {/* 활성화 상태 오버레이 */}
                    {image.enabled === false && (
                      <div className="rim-disabled-overlay">
                        <EyeOff size={24} />
                        <span>비활성화됨</span>
                      </div>
                    )}
                    <div className="rim-image-overlay">
                      <button
                        className="btn-icon sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteImage(activeCategory, image.id);
                        }}
                        title="삭제"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="rim-image-info">
                    <span className="rim-image-name">{image.name}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rim-empty">
              <span>{CATEGORIES.find(c => c.id === activeCategory)?.description}</span>
              <span className="rim-empty-hint">
                위 영역을 클릭하여 이미지를 추가하세요
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ReferenceImageManager;
