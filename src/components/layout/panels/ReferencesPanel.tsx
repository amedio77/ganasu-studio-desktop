/**
 * References Panel Component
 *
 * 참조 이미지 패널
 * - ReferenceImageManager를 래핑
 */

import React from 'react';
import { X, Image } from 'lucide-react';
import { ReferenceImageManager } from '../../settings/ReferenceImageManager';

interface ReferencesPanelProps {
  onClose: () => void;
}

export const ReferencesPanel: React.FC<ReferencesPanelProps> = ({
  onClose
}) => {
  return (
    <div className="expand-panel">
      <div className="expand-panel-header">
        <div className="expand-panel-title">
          <Image size={18} />
          <span>참조 이미지</span>
        </div>
        <button className="btn-icon sm" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="expand-panel-content">
        <ReferenceImageManager expanded={true} />
      </div>
    </div>
  );
};

export default ReferencesPanel;
