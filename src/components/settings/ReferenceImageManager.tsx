/**
 * 참조 이미지 매니저 컴포넌트
 *
 * - 캐릭터, 배경, 스타일, 오브젝트별 참조 이미지 관리
 * - 드래그 앤 드롭 업로드
 * - 참조 강도 조절
 * - 썸네일 프리뷰
 */

import React, { useState, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ImagePlus, Trash2, User, Mountain, Palette, Box,
  ChevronDown, ChevronUp, Eye, EyeOff, Settings, Loader2, Sparkles
} from 'lucide-react';
import { useImageGenerationSettings } from '../../contexts/SettingsContext';
import { ReferenceImage, ReferenceImageType, ReferenceImagePool } from '../../types/settings';

// 샘플 스타일 참조 이미지 (SVG 기반 플레이스홀더)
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

// SVG 기반 플레이스홀더 이미지 생성
const createPlaceholderImage = (name: string, color1: string, color2: string, icon: string): string => {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:${color1};stop-opacity:1" />
          <stop offset="100%" style="stop-color:${color2};stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="200" height="200" fill="url(#grad)"/>
      <text x="100" y="90" font-size="48" text-anchor="middle">${icon}</text>
      <text x="100" y="140" font-size="16" fill="white" text-anchor="middle" font-family="sans-serif">${name}</text>
    </svg>
  `;
  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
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
        strength: 0.7,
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

  // 참조 강도 변경
  const handleStrengthChange = useCallback((
    type: ReferenceImageType,
    imageId: string,
    strength: number
  ) => {
    const poolKey = getPoolKey(type);
    const currentImages = getCategoryImages(type);
    const updatedImages = currentImages.map(img =>
      img.id === imageId ? { ...img, strength } : img
    );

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

  // 전역 강도 변경
  const handleGlobalStrengthChange = useCallback((strength: number) => {
    updateImageGeneration({
      referenceImages: {
        ...referenceImages,
        globalStrength: strength
      }
    });
  }, [referenceImages, updateImageGeneration]);

  // 샘플 스타일 이미지 추가
  const handleAddSampleStyleImages = useCallback(() => {
    const newStyleImages: ReferenceImage[] = SAMPLE_STYLE_IMAGES.map((sample, index) => ({
      id: `sample-style-${Date.now()}-${index}`,
      type: 'style' as ReferenceImageType,
      name: sample.name,
      imageData: createPlaceholderImage(sample.name, sample.color1, sample.color2, sample.icon),
      thumbnail: createPlaceholderImage(sample.name, sample.color1, sample.color2, sample.icon),
      strength: 0.7,
      enabled: false,  // 기본 비선택
      createdAt: new Date().toISOString()
    }));

    updateImageGeneration({
      referenceImages: {
        ...referenceImages,
        styles: [...referenceImages.styles, ...newStyleImages]
      }
    });

    // 스타일 카테고리로 이동
    setActiveCategory('style');
  }, [referenceImages, updateImageGeneration]);

  // 샘플 캐릭터 이미지 추가 (중복 체크)
  const handleAddSampleCharacterImages = useCallback(() => {
    // 이미 추가된 샘플 캐릭터 파일명 목록
    const existingFiles = referenceImages.characters
      .map(img => img.imageData || img.thumbnail)
      .filter(Boolean);

    // 아직 추가되지 않은 샘플만 필터링
    const samplesToAdd = SAMPLE_CHARACTER_IMAGES.filter(
      sample => !existingFiles.includes(sample.file)
    );

    if (samplesToAdd.length === 0) {
      alert('모든 샘플 캐릭터가 이미 추가되어 있습니다.');
      return;
    }

    const newCharacterImages: ReferenceImage[] = samplesToAdd.map((sample, index) => ({
      id: `sample-character-${Date.now()}-${index}`,
      type: 'character' as ReferenceImageType,
      name: sample.name,
      imageData: sample.file,
      thumbnail: sample.file,
      strength: 0.8,
      enabled: false,  // 기본 비선택
      createdAt: new Date().toISOString()
    }));

    updateImageGeneration({
      referenceImages: {
        ...referenceImages,
        characters: [...referenceImages.characters, ...newCharacterImages]
      }
    });

    // 캐릭터 카테고리로 이동
    setActiveCategory('character');

    // 추가된 캐릭터 알림
    const addedNames = samplesToAdd.map(s => s.name).join(', ');
    alert(`${samplesToAdd.length}개 캐릭터가 추가되었습니다: ${addedNames}`);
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
          <span className="rim-strength">
            전역 강도: {Math.round(referenceImages.globalStrength * 100)}%
          </span>
          {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </div>
      </div>

      {isExpanded && (
        <div className="rim-content">
          {/* 전역 설정 */}
          <div className="rim-global-settings">
            <div className="slider-row">
              <label>
                {t('settings.referenceImages.globalStrength', '전역 참조 강도')}
                <span className="slider-value">
                  {Math.round(referenceImages.globalStrength * 100)}%
                </span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={referenceImages.globalStrength * 100}
                onChange={(e) => handleGlobalStrengthChange(parseInt(e.target.value) / 100)}
              />
            </div>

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
                  onClick={() => handleToggleImage(activeCategory, image.id)}
                >
                  <div className="rim-image-preview">
                    <img
                      src={image.thumbnail || image.imageData}
                      alt={image.name}
                    />
                    <div className="rim-image-status">
                      {image.enabled !== false ? (
                        <Eye size={16} className="status-icon enabled" />
                      ) : (
                        <EyeOff size={16} className="status-icon disabled" />
                      )}
                    </div>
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
                    <div className="rim-strength-slider" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={image.strength * 100}
                        onChange={(e) => handleStrengthChange(
                          activeCategory,
                          image.id,
                          parseInt(e.target.value) / 100
                        )}
                      />
                      <span className="strength-value">
                        {Math.round(image.strength * 100)}%
                      </span>
                    </div>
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
