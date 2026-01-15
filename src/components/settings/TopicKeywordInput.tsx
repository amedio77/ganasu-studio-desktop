/**
 * 주제 키워드 입력 컴포넌트 (v3.2)
 *
 * 콘텐츠의 주제와 맥락을 설정하는 입력 필드
 * - 주제 키워드 입력
 * - 예시 제안 칩
 * - 자동 스타일 연동 안내
 */

import React from 'react';
import { Target, Lightbulb } from 'lucide-react';

interface TopicKeywordInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  showHelp?: boolean;
  compact?: boolean;
}

const TOPIC_EXAMPLES = [
  '조선시대 역사',
  '우주 과학',
  '요리 레시피',
  '여행 브이로그',
  '공포 이야기',
  '기술 리뷰'
];

export const TopicKeywordInput: React.FC<TopicKeywordInputProps> = ({
  value,
  onChange,
  placeholder = '예: 조선시대 역사, 우주 과학',
  required = false,
  showHelp = true,
  compact = false
}) => {
  const isEmpty = !value || !value.trim();

  return (
    <div className={`topic-keyword-input ${compact ? 'compact' : ''}`}>
      <label className="section-label">
        <Target size={14} />
        <span>주제 키워드{required && <span className="required">*</span>}</span>
      </label>

      <input
        type="text"
        className={`input-field ${required && isEmpty ? 'warning' : ''}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />

      {showHelp && (
        <div className="topic-help">
          <Lightbulb size={12} />
          <span>이 키워드가 이미지 스타일과 분위기에 영향을 줍니다</span>
        </div>
      )}

      {isEmpty && !compact && (
        <div className="topic-suggestions">
          <span className="suggestions-label">예시:</span>
          <div className="suggestion-chips">
            {TOPIC_EXAMPLES.slice(0, 4).map((example) => (
              <button
                key={example}
                className="suggestion-chip"
                onClick={() => onChange(example)}
                type="button"
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default TopicKeywordInput;
