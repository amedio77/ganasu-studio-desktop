/**
 * Queue Service
 *
 * 작업 큐 관리 및 API 호출 제어
 * - Rate Limit 준수 (RPM/RPD 관리)
 * - 재시도 로직 (지수 백오프)
 * - 작업 우선순위 관리
 */

import { EventEmitter } from 'events';
import { logInfo, logWarn, logDebug } from '../utils/logger';

// ==================== 타입 정의 ====================

export type TaskType = 'image' | 'audio' | 'script';
export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

// 작업별 데이터 타입
export interface ImageTaskData {
  prompt: string;
  sceneId: string;
  style?: string;
  referenceImages?: string[];
}

export interface AudioTaskData {
  text: string;
  sceneId: string;
  subtitleId: string;
  voiceId: string;
  stability?: number;
  similarity?: number;
}

export interface ScriptTaskData {
  script: string;
  projectId?: string;
  targetSceneCount?: number;
  targetDuration?: number;
}

// 작업 데이터 유니온 타입
export type TaskData = ImageTaskData | AudioTaskData | ScriptTaskData;

// 작업 결과 타입
export interface ImageTaskResult {
  imageData: string;
  imagePath?: string;
}

export interface AudioTaskResult {
  audioData: ArrayBuffer;
  audioPath?: string;
  duration?: number;
}

export interface ScriptTaskResult {
  scenes: Array<{
    texts: string[];
    visualPrompt: string;
    motionType: string;
    transitionType: string;
  }>;
  globalContext?: string;
}

export type TaskResult = ImageTaskResult | AudioTaskResult | ScriptTaskResult;

// Rate Limit 상태 타입
export interface RateLimitStatus {
  minuteRemaining: number;
  dailyRemaining: number;
}

export interface QueueTask<T extends TaskData = TaskData, R extends TaskResult = TaskResult> {
  id: string;
  type: TaskType;
  priority: number;
  data: T;
  status: TaskStatus;
  retries: number;
  maxRetries: number;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  error?: string;
  result?: R;
}

export interface QueueStatus {
  total: number;
  completed: number;
  failed: number;
  pending: number;
  running: number;
  currentItem?: string;
}

export interface RateLimitConfig {
  requestsPerMinute: number;
  requestsPerDay: number;
  concurrentLimit: number;
}

// ==================== Rate Limiter ====================

class RateLimiter {
  private requestTimestamps: number[] = [];
  private dailyCount = 0;
  private lastDayReset: number;
  private config: RateLimitConfig;

  constructor(config: RateLimitConfig) {
    this.config = config;
    this.lastDayReset = Date.now();
  }

  async waitForSlot(): Promise<void> {
    // 일일 리셋 확인
    const now = Date.now();
    if (now - this.lastDayReset > 24 * 60 * 60 * 1000) {
      this.dailyCount = 0;
      this.lastDayReset = now;
    }

    // 일일 한도 확인
    if (this.dailyCount >= this.config.requestsPerDay) {
      const resetTime = this.lastDayReset + 24 * 60 * 60 * 1000;
      throw new Error(`Daily limit reached. Resets at ${new Date(resetTime).toISOString()}`);
    }

    // 분당 한도 확인 및 대기
    const oneMinuteAgo = now - 60 * 1000;
    this.requestTimestamps = this.requestTimestamps.filter(t => t > oneMinuteAgo);

    if (this.requestTimestamps.length >= this.config.requestsPerMinute) {
      const oldestRequest = this.requestTimestamps[0];
      const waitTime = oldestRequest + 60 * 1000 - now + 100; // 100ms 버퍼

      if (waitTime > 0) {
        await this.sleep(waitTime);
      }
    }

    // 요청 기록
    this.requestTimestamps.push(Date.now());
    this.dailyCount++;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  getStatus(): { minuteRemaining: number; dailyRemaining: number } {
    const oneMinuteAgo = Date.now() - 60 * 1000;
    const recentRequests = this.requestTimestamps.filter(t => t > oneMinuteAgo).length;

    return {
      minuteRemaining: this.config.requestsPerMinute - recentRequests,
      dailyRemaining: this.config.requestsPerDay - this.dailyCount
    };
  }
}

// ==================== Queue Service ====================

export class QueueService extends EventEmitter {
  private queue: QueueTask[] = [];
  private runningTasks = 0;
  private maxConcurrent = 10;  // Tier 2: 동시 10개
  private isPaused = false;
  private isCancelled = false;

  // API별 Rate Limiter (Tier 2 설정)
  private rateLimiters = {
    gemini: new RateLimiter({
      requestsPerMinute: 20,  // Gemini Tier 2
      requestsPerDay: 10000,
      concurrentLimit: 10
    }),
    elevenlabs: new RateLimiter({
      requestsPerMinute: 30,
      requestsPerDay: 15000,
      concurrentLimit: 5
    })
  };

  constructor() {
    super();
  }

  /**
   * 작업 추가
   */
  addTask(
    type: TaskType,
    data: TaskData,
    options?: { priority?: number; maxRetries?: number }
  ): string {
    const id = `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const task: QueueTask = {
      id,
      type,
      priority: options?.priority ?? 1,
      data,
      status: 'pending',
      retries: 0,
      maxRetries: options?.maxRetries ?? 3,
      createdAt: new Date()
    };

    // 우선순위에 따라 삽입 위치 결정
    const insertIndex = this.queue.findIndex(t => t.priority < task.priority);
    if (insertIndex === -1) {
      this.queue.push(task);
    } else {
      this.queue.splice(insertIndex, 0, task);
    }

    this.emit('task-added', task);
    this.emitStatus();

    // 자동 시작
    this.processNext();

    return id;
  }

  /**
   * 다수 작업 일괄 추가
   */
  addBatch(tasks: Array<{ type: TaskType; data: TaskData; priority?: number }>): string[] {
    const ids: string[] = [];

    for (const task of tasks) {
      const id = this.addTask(task.type, task.data, { priority: task.priority });
      ids.push(id);
    }

    return ids;
  }

  /**
   * 다음 작업 처리
   */
  private async processNext(): Promise<void> {
    if (this.isPaused || this.isCancelled) return;
    if (this.runningTasks >= this.maxConcurrent) return;

    const nextTask = this.queue.find(t => t.status === 'pending');
    if (!nextTask) return;

    nextTask.status = 'running';
    nextTask.startedAt = new Date();
    this.runningTasks++;

    this.emit('task-started', nextTask);
    this.emitStatus();

    try {
      // Rate Limit 대기
      const limiter = nextTask.type === 'audio'
        ? this.rateLimiters.elevenlabs
        : this.rateLimiters.gemini;

      await limiter.waitForSlot();

      // 작업 실행 (실제 실행은 외부에서 처리)
      this.emit('execute-task', nextTask);

    } catch (error) {
      const errorObj = error instanceof Error ? error : new Error(String(error));
      await this.handleTaskError(nextTask, errorObj);
    }
  }

  /**
   * 작업 완료 처리
   */
  completeTask(taskId: string, result?: TaskResult): void {
    const task = this.queue.find(t => t.id === taskId);
    if (!task) return;

    task.status = 'completed';
    task.completedAt = new Date();
    task.result = result;
    this.runningTasks--;

    this.emit('task-completed', task);
    this.emitStatus();

    // 다음 작업 시작
    this.processNext();
  }

  /**
   * 작업 실패 처리
   */
  async failTask(taskId: string, error: string): Promise<void> {
    const task = this.queue.find(t => t.id === taskId);
    if (!task) return;

    await this.handleTaskError(task, new Error(error));
  }

  /**
   * 에러 처리 (재시도 로직 포함)
   */
  private async handleTaskError(task: QueueTask, error: Error): Promise<void> {
    task.retries++;
    task.error = error.message;

    if (task.retries < task.maxRetries && !this.isCancelled) {
      // 지수 백오프 대기
      const backoffTime = Math.min(1000 * Math.pow(2, task.retries), 30000);

      logWarn('QueueService', 'Task failed, retrying', {
        taskId: task.id,
        backoffMs: backoffTime,
        retry: task.retries,
        maxRetries: task.maxRetries
      });

      task.status = 'pending';
      this.runningTasks--;

      await this.sleep(backoffTime);

      if (!this.isCancelled) {
        this.processNext();
      }
    } else {
      // 최종 실패
      task.status = 'failed';
      task.completedAt = new Date();
      this.runningTasks--;

      this.emit('task-failed', task);
      this.emitStatus();

      // 다음 작업 시작
      this.processNext();
    }
  }

  /**
   * 큐 상태 조회
   */
  getStatus(): QueueStatus {
    const completed = this.queue.filter(t => t.status === 'completed').length;
    const failed = this.queue.filter(t => t.status === 'failed').length;
    const pending = this.queue.filter(t => t.status === 'pending').length;
    const running = this.queue.filter(t => t.status === 'running').length;
    const currentTask = this.queue.find(t => t.status === 'running');

    return {
      total: this.queue.length,
      completed,
      failed,
      pending,
      running,
      currentItem: currentTask?.id
    };
  }

  /**
   * 작업 조회
   */
  getTask(taskId: string): QueueTask | undefined {
    return this.queue.find(t => t.id === taskId);
  }

  /**
   * 현재 작업 취소
   */
  cancelCurrent(): void {
    const currentTask = this.queue.find(t => t.status === 'running');
    if (currentTask) {
      currentTask.status = 'cancelled';
      currentTask.completedAt = new Date();
      this.runningTasks--;

      this.emit('task-cancelled', currentTask);
      this.emitStatus();

      // 다음 작업 시작
      this.processNext();
    }
  }

  /**
   * 전체 큐 취소
   */
  cancelAll(): void {
    this.isCancelled = true;

    for (const task of this.queue) {
      if (task.status === 'pending' || task.status === 'running') {
        task.status = 'cancelled';
        task.completedAt = new Date();
      }
    }

    this.runningTasks = 0;
    this.emit('queue-cancelled');
    this.emitStatus();
  }

  /**
   * 큐 일시정지
   */
  pause(): void {
    this.isPaused = true;
    this.emit('queue-paused');
  }

  /**
   * 큐 재개
   */
  resume(): void {
    this.isPaused = false;
    this.emit('queue-resumed');
    this.processNext();
  }

  /**
   * 큐 초기화
   */
  clear(): void {
    this.queue = [];
    this.runningTasks = 0;
    this.isPaused = false;
    this.isCancelled = false;
    this.emitStatus();
  }

  /**
   * 동시 실행 수 설정
   */
  setConcurrency(max: number): void {
    this.maxConcurrent = Math.max(1, Math.min(max, 5));
  }

  /**
   * 상태 이벤트 발행
   */
  private emitStatus(): void {
    this.emit('status-update', this.getStatus());
  }

  /**
   * Rate Limit 상태 조회
   */
  getRateLimitStatus(): { gemini: RateLimitStatus; elevenlabs: RateLimitStatus } {
    return {
      gemini: this.rateLimiters.gemini.getStatus(),
      elevenlabs: this.rateLimiters.elevenlabs.getStatus()
    };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
