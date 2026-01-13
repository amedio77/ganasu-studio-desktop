/**
 * ImageLightbox - 이미지 확대 보기 모달
 *
 * 씬 이미지를 전체 화면으로 확대해서 볼 수 있는 라이트박스
 */

import { useEffect, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight, ZoomIn, Download } from 'lucide-react';

export interface ImageLightboxProps {
  imageUrl: string;
  sceneIndex: number;
  totalScenes: number;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  imageUrl,
  sceneIndex,
  totalScenes,
  onClose,
  onPrevious,
  onNext
}) => {
  // 키보드 이벤트 처리
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    switch (e.key) {
      case 'Escape':
        onClose();
        break;
      case 'ArrowLeft':
        if (onPrevious && sceneIndex > 0) onPrevious();
        break;
      case 'ArrowRight':
        if (onNext && sceneIndex < totalScenes - 1) onNext();
        break;
    }
  }, [onClose, onPrevious, onNext, sceneIndex, totalScenes]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    // 스크롤 방지
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [handleKeyDown]);

  // 배경 클릭 시 닫기
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  // 이미지 다운로드
  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = `scene_${sceneIndex + 1}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const hasPrevious = onPrevious && sceneIndex > 0;
  const hasNext = onNext && sceneIndex < totalScenes - 1;

  return (
    <div className="image-lightbox-overlay" onClick={handleBackdropClick}>
      {/* 헤더 */}
      <div className="lightbox-header">
        <div className="lightbox-title">
          <ZoomIn size={18} />
          <span>씬 {sceneIndex + 1} / {totalScenes}</span>
        </div>
        <div className="lightbox-actions">
          <button
            className="btn-icon"
            onClick={handleDownload}
            title="이미지 다운로드"
          >
            <Download size={18} />
          </button>
          <button
            className="btn-icon"
            onClick={onClose}
            title="닫기 (Esc)"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* 이전 버튼 */}
      {hasPrevious && (
        <button
          className="lightbox-nav lightbox-nav-prev"
          onClick={onPrevious}
          title="이전 씬 (←)"
        >
          <ChevronLeft size={32} />
        </button>
      )}

      {/* 이미지 */}
      <div className="lightbox-content">
        <img
          src={imageUrl}
          alt={`Scene ${sceneIndex + 1}`}
          className="lightbox-image"
        />
      </div>

      {/* 다음 버튼 */}
      {hasNext && (
        <button
          className="lightbox-nav lightbox-nav-next"
          onClick={onNext}
          title="다음 씬 (→)"
        >
          <ChevronRight size={32} />
        </button>
      )}

      {/* 하단 안내 */}
      <div className="lightbox-footer">
        <span>Esc 닫기 | ← → 이동</span>
      </div>
    </div>
  );
};

export default ImageLightbox;
