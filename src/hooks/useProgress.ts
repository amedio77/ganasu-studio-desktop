/**
 * useProgress - 진행률 이벤트 훅
 */

import { useEffect, useState } from 'react';
import type { ProgressInfo, EncodeProgressInfo } from '@/types';

export function useProgress() {
  const [progress, setProgress] = useState<ProgressInfo | null>(null);
  const [encodeProgress, setEncodeProgress] = useState<EncodeProgressInfo | null>(null);

  useEffect(() => {
    if (!window.electronAPI) return;

    const unsubscribe = window.electronAPI.onProgress((info) => {
      if (info.type === 'encode') {
        setEncodeProgress(info as EncodeProgressInfo);
      } else {
        setProgress(info);
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const clearProgress = () => {
    setProgress(null);
    setEncodeProgress(null);
  };

  return {
    progress,
    encodeProgress,
    clearProgress,
    isGenerating: progress !== null,
    isEncoding: encodeProgress !== null,
  };
}
