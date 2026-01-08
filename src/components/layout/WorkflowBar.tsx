/**
 * Workflow Bar Component
 *
 * 워크플로우 단계 표시
 * - 완료/진행중/대기 상태 시각화
 * - 클릭 시 해당 패널로 이동
 */

import React from 'react';
import { Check, Circle, Loader2 } from 'lucide-react';
import { PanelType } from './NavigationRail';

export interface WorkflowStep {
  id: string;
  label: string;
  panel?: PanelType;
  status: 'completed' | 'active' | 'pending';
}

interface WorkflowBarProps {
  steps: WorkflowStep[];
  onStepClick?: (step: WorkflowStep) => void;
}

export const WorkflowBar: React.FC<WorkflowBarProps> = ({
  steps,
  onStepClick
}) => {
  return (
    <div className="workflow-bar">
      {steps.map((step, index) => (
        <React.Fragment key={step.id}>
          <button
            className={`workflow-step ${step.status}`}
            onClick={() => onStepClick?.(step)}
            disabled={!step.panel}
          >
            <span className="workflow-step-icon">
              {step.status === 'completed' && <Check size={14} />}
              {step.status === 'active' && <Loader2 size={14} className="spin" />}
              {step.status === 'pending' && <Circle size={14} />}
            </span>
            <span className="workflow-step-label">{step.label}</span>
          </button>

          {index < steps.length - 1 && (
            <div className={`workflow-connector ${step.status === 'completed' ? 'completed' : ''}`} />
          )}
        </React.Fragment>
      ))}
    </div>
  );
};

export default WorkflowBar;
