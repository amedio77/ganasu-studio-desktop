/**
 * BatchEffectsPanel - 씬 애니메이션 일괄 설정 패널
 * Phase 8: 씬 애니메이션 일괄 설정
 */

import { useState, useMemo } from 'react';
import { CheckSquare, Square, Layers, Wand2, ChevronDown, ChevronRight, Zap, Gauge } from 'lucide-react';
import {
  MotionType, TransitionType,
  MOTION_OPTIONS, TRANSITION_OPTIONS, MOTION_DEFAULTS,
  EffectPreset, DEFAULT_EFFECT_PRESETS
} from '../types';

interface BatchEffectsPanelProps {
  totalScenes: number;
  selectedCount: number;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onApplyMotion: (motion: MotionType, applyTo: 'selected' | 'all', intensity?: number, frequency?: number) => void;
  onApplyTransition: (transition: TransitionType, applyTo: 'selected' | 'all') => void;
  onApplyPreset: (preset: EffectPreset, applyTo: 'selected' | 'all') => void;
}

export function BatchEffectsPanel({
  totalScenes,
  selectedCount,
  onSelectAll,
  onDeselectAll,
  onApplyMotion,
  onApplyTransition,
  onApplyPreset
}: BatchEffectsPanelProps) {
  const [isExpanded, setIsExpanded] = useState(false); // 기본값: 숨김
  const [selectedMotion, setSelectedMotion] = useState<MotionType | null>(null);
  const [selectedTransition, setSelectedTransition] = useState<TransitionType | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [applyMode, setApplyMode] = useState<'selected' | 'all'>('selected');

  // 속도/강도 슬라이더 상태
  const [motionIntensity, setMotionIntensity] = useState<number | null>(null);
  const [motionFrequency, setMotionFrequency] = useState<number | null>(null);

  // 선택된 모션의 기본값과 범위
  const motionConfig = useMemo(() => {
    if (!selectedMotion) return null;
    return MOTION_DEFAULTS[selectedMotion];
  }, [selectedMotion]);

  // 모션 선택 시 기본값 설정
  const handleSelectMotion = (motion: MotionType | null) => {
    if (motion === selectedMotion) {
      setSelectedMotion(null);
      setMotionIntensity(null);
      setMotionFrequency(null);
    } else if (motion) {
      setSelectedMotion(motion);
      const defaults = MOTION_DEFAULTS[motion];
      setMotionIntensity(defaults.intensity);
      setMotionFrequency(defaults.frequency);
    }
  };

  const handleApplyMotion = () => {
    if (selectedMotion) {
      onApplyMotion(selectedMotion, applyMode, motionIntensity ?? undefined, motionFrequency ?? undefined);
      setSelectedMotion(null);
      setMotionIntensity(null);
      setMotionFrequency(null);
    }
  };

  const handleApplyTransition = () => {
    if (selectedTransition) {
      onApplyTransition(selectedTransition, applyMode);
      setSelectedTransition(null);
    }
  };

  const handleApplyPreset = (preset: EffectPreset) => {
    setSelectedPresetId(preset.id);
    onApplyPreset(preset, applyMode);
  };

  return (
    <div className={`batch-effects-panel ${isExpanded ? 'expanded' : 'collapsed'}`}>
      {/* 헤더 - 클릭하면 펼침/접기 */}
      <div
        className="batch-effects-header clickable"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="header-title">
          {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <Layers size={16} />
          <span>효과 일괄 설정</span>
        </div>
        <div className="selection-info">
          선택: {selectedCount} / {totalScenes}
        </div>
      </div>

      {/* 컨텐츠 - 펼쳐졌을 때만 표시 */}
      {isExpanded && (
        <>
      {/* 선택 컨트롤 */}
      <div className="selection-controls">
        <button
          className="select-btn"
          onClick={onSelectAll}
          disabled={selectedCount === totalScenes}
        >
          <CheckSquare size={14} />
          전체 선택
        </button>
        <button
          className="select-btn"
          onClick={onDeselectAll}
          disabled={selectedCount === 0}
        >
          <Square size={14} />
          선택 해제
        </button>
        <div className="apply-mode-toggle">
          <button
            className={`mode-btn ${applyMode === 'selected' ? 'active' : ''}`}
            onClick={() => setApplyMode('selected')}
          >
            선택 씬
          </button>
          <button
            className={`mode-btn ${applyMode === 'all' ? 'active' : ''}`}
            onClick={() => setApplyMode('all')}
          >
            전체 씬
          </button>
        </div>
      </div>

      {/* 프리셋 */}
      <div className="effects-section">
        <div className="section-label">
          <Wand2 size={12} />
          프리셋
        </div>
        <div className="preset-grid">
          {DEFAULT_EFFECT_PRESETS.map(preset => (
            <button
              key={preset.id}
              className={`preset-card ${selectedPresetId === preset.id ? 'selected' : ''}`}
              onClick={() => handleApplyPreset(preset)}
              title={preset.description}
            >
              <span className="preset-icon">{preset.icon}</span>
              <span className="preset-name">{preset.name}</span>
              <span className="preset-info">
                {MOTION_OPTIONS.find(o => o.value === preset.motionType)?.label}
                {' + '}
                {TRANSITION_OPTIONS.find(o => o.value === preset.transitionType)?.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 모션 효과 */}
      <div className="effects-section">
        <div className="section-label">모션 효과</div>
        <div className="effects-grid">
          {MOTION_OPTIONS.map(option => (
            <button
              key={option.value}
              className={`effect-chip ${selectedMotion === option.value ? 'selected' : ''}`}
              onClick={() => handleSelectMotion(option.value)}
            >
              <span className="chip-icon">{option.icon}</span>
              <span className="chip-label">{option.label}</span>
            </button>
          ))}
        </div>

        {/* 모션 세부 설정 (속도/강도) */}
        {selectedMotion && motionConfig && (
          <div className="motion-settings">
            {/* 강도 슬라이더 */}
            {motionConfig.hasIntensity && motionIntensity !== null && (
              <div className="slider-row">
                <div className="slider-label">
                  <Gauge size={14} />
                  <span>강도</span>
                </div>
                <input
                  type="range"
                  min={motionConfig.intensityRange.min}
                  max={motionConfig.intensityRange.max}
                  step={motionConfig.intensityRange.step}
                  value={motionIntensity}
                  onChange={(e) => setMotionIntensity(parseFloat(e.target.value))}
                  className="motion-slider"
                />
                <span className="slider-value">{motionIntensity.toFixed(2)}</span>
              </div>
            )}

            {/* 속도 슬라이더 */}
            {motionConfig.hasFrequency && motionFrequency !== null && (
              <div className="slider-row">
                <div className="slider-label">
                  <Zap size={14} />
                  <span>속도</span>
                </div>
                <input
                  type="range"
                  min={motionConfig.frequencyRange.min}
                  max={motionConfig.frequencyRange.max}
                  step={motionConfig.frequencyRange.step}
                  value={motionFrequency}
                  onChange={(e) => setMotionFrequency(parseFloat(e.target.value))}
                  className="motion-slider"
                />
                <span className="slider-value">{motionFrequency.toFixed(1)}</span>
              </div>
            )}
          </div>
        )}

        {selectedMotion && (
          <button className="apply-btn" onClick={handleApplyMotion}>
            {applyMode === 'selected' ? `선택 씬에 적용 (${selectedCount})` : `전체 씬에 적용 (${totalScenes})`}
          </button>
        )}
      </div>

      {/* 전환 효과 */}
      <div className="effects-section">
        <div className="section-label">전환 효과</div>
        <div className="effects-grid">
          {TRANSITION_OPTIONS.map(option => (
            <button
              key={option.value}
              className={`effect-chip ${selectedTransition === option.value ? 'selected' : ''}`}
              onClick={() => setSelectedTransition(
                selectedTransition === option.value ? null : option.value
              )}
            >
              <span className="chip-icon">{option.icon}</span>
              <span className="chip-label">{option.label}</span>
            </button>
          ))}
        </div>
        {selectedTransition && (
          <button className="apply-btn" onClick={handleApplyTransition}>
            {applyMode === 'selected' ? `선택 씬에 적용 (${selectedCount})` : `전체 씬에 적용 (${totalScenes})`}
          </button>
        )}
      </div>
        </>
      )}
    </div>
  );
}

export default BatchEffectsPanel;
