/**
 * DropdownButton Component
 *
 * 드롭다운 메뉴가 있는 버튼 컴포넌트
 * ActionBar에서 이미지/TTS 메뉴에 사용
 */

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';

export interface DropdownItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  count?: number;
  onClick: () => void;
  disabled?: boolean;
}

interface DropdownButtonProps {
  label: string;
  icon: React.ReactNode;
  items: DropdownItem[];
  variant?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  badge?: number;  // 버튼에 표시할 총 숫자
}

export const DropdownButton: React.FC<DropdownButtonProps> = ({
  label,
  icon,
  items,
  variant = 'secondary',
  disabled = false,
  badge
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // 외부 클릭 시 닫기
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // ESC 키로 닫기
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleItemClick = (item: DropdownItem) => {
    if (!item.disabled) {
      item.onClick();
      setIsOpen(false);
    }
  };

  // 활성화된 항목이 있는지 확인
  const hasActiveItems = items.some(item => !item.disabled);

  return (
    <div className="dropdown-container" ref={containerRef}>
      <button
        className={`btn btn-${variant} dropdown-btn ${isOpen ? 'open' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        disabled={disabled || !hasActiveItems}
      >
        {icon}
        <span>{label}</span>
        {badge !== undefined && badge > 0 && (
          <span className="dropdown-badge">{badge}</span>
        )}
        <ChevronDown size={14} className="dropdown-arrow" />
      </button>

      {isOpen && (
        <div className="dropdown-menu">
          {items.map((item) => (
            <button
              key={item.id}
              className={`dropdown-item ${item.disabled ? 'disabled' : ''}`}
              onClick={() => handleItemClick(item)}
              disabled={item.disabled}
            >
              {item.icon && <span className="dropdown-item-icon">{item.icon}</span>}
              <span className="dropdown-item-label">{item.label}</span>
              {item.count !== undefined && item.count > 0 && (
                <span className="dropdown-item-count">{item.count}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default DropdownButton;
