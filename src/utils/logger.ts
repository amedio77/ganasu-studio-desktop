/**
 * Unified Logging System for Ganasu Studio Desktop
 *
 * Features:
 * - Log levels (DEBUG, INFO, WARN, ERROR)
 * - Module-based filtering
 * - Structured data logging
 * - Export to file/clipboard
 * - Performance tracking
 * - Session persistence
 *
 * Usage:
 *   import { logger } from './utils/logger';
 *   logger.info('ProjectService', 'Project loaded', { id: 'abc', scenes: 10 });
 *   logger.error('API', 'Request failed', { error: err.message });
 */

// =============================================================================
// Types
// =============================================================================

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  NONE = 4
}

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  levelName: string;
  module: string;
  message: string;
  data?: Record<string, unknown>;
  sessionId: string;
  sequence: number;
}

export interface LoggerConfig {
  minLevel: LogLevel;
  enabledModules: string[] | '*';
  maxEntries: number;
  persistToStorage: boolean;
  colorize: boolean;
}

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_CONFIG: LoggerConfig = {
  minLevel: LogLevel.DEBUG,
  enabledModules: '*',
  maxEntries: 1000,
  persistToStorage: true,
  colorize: true
};

const LEVEL_STYLES: Record<LogLevel, { emoji: string; color: string; bg: string }> = {
  [LogLevel.DEBUG]: { emoji: '🔍', color: '#9ca3af', bg: '#374151' },
  [LogLevel.INFO]: { emoji: '💡', color: '#60a5fa', bg: '#1e3a5f' },
  [LogLevel.WARN]: { emoji: '⚠️', color: '#fbbf24', bg: '#78350f' },
  [LogLevel.ERROR]: { emoji: '❌', color: '#f87171', bg: '#7f1d1d' },
  [LogLevel.NONE]: { emoji: '', color: '', bg: '' }
};

const LEVEL_NAMES: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: 'DEBUG',
  [LogLevel.INFO]: 'INFO',
  [LogLevel.WARN]: 'WARN',
  [LogLevel.ERROR]: 'ERROR',
  [LogLevel.NONE]: 'NONE'
};

const MODULE_COLORS: Record<string, string> = {
  'App': '#8b5cf6',
  'ProjectService': '#06b6d4',
  'API': '#f59e0b',
  'FFmpeg': '#10b981',
  'Settings': '#ec4899',
  'Scene': '#3b82f6',
  'Image': '#84cc16',
  'TTS': '#f97316',
  'IPC': '#6366f1',
  'default': '#9ca3af'
};

// =============================================================================
// Logger Class
// =============================================================================

class Logger {
  private config: LoggerConfig;
  private entries: LogEntry[] = [];
  private sequence: number = 0;
  private sessionId: string;
  private performanceMarks: Map<string, number> = new Map();

  constructor(config: Partial<LoggerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.sessionId = this.generateSessionId();
    this.loadFromStorage();

    // Log session start
    this.info('Logger', 'Session started', {
      sessionId: this.sessionId,
      config: this.config
    });
  }

  // ===========================================================================
  // Public Logging Methods
  // ===========================================================================

  debug(module: string, message: string, data?: Record<string, unknown>): void {
    this.log(LogLevel.DEBUG, module, message, data);
  }

  info(module: string, message: string, data?: Record<string, unknown>): void {
    this.log(LogLevel.INFO, module, message, data);
  }

  warn(module: string, message: string, data?: Record<string, unknown>): void {
    this.log(LogLevel.WARN, module, message, data);
  }

  error(module: string, message: string, data?: Record<string, unknown>): void {
    this.log(LogLevel.ERROR, module, message, data);
  }

  // ===========================================================================
  // Performance Tracking
  // ===========================================================================

  startTimer(label: string): void {
    this.performanceMarks.set(label, performance.now());
    this.debug('Performance', `Timer started: ${label}`);
  }

  endTimer(label: string): number {
    const start = this.performanceMarks.get(label);
    if (!start) {
      this.warn('Performance', `Timer not found: ${label}`);
      return 0;
    }

    const duration = performance.now() - start;
    this.performanceMarks.delete(label);
    this.info('Performance', `Timer ended: ${label}`, {
      duration: `${duration.toFixed(2)}ms`
    });

    return duration;
  }

  // ===========================================================================
  // Group Logging
  // ===========================================================================

  group(module: string, label: string): void {
    if (!this.shouldLog(LogLevel.DEBUG, module)) return;

    const style = this.getModuleStyle(module);
    console.group(
      `%c${LEVEL_STYLES[LogLevel.INFO].emoji} [${module}] ${label}`,
      `color: ${style}; font-weight: bold;`
    );
  }

  groupEnd(): void {
    console.groupEnd();
  }

  // ===========================================================================
  // Log Management
  // ===========================================================================

  getEntries(filter?: {
    level?: LogLevel;
    module?: string;
    limit?: number;
    since?: string;
  }): LogEntry[] {
    let result = [...this.entries];

    if (filter?.level !== undefined) {
      result = result.filter(e => e.level >= filter.level!);
    }

    if (filter?.module) {
      result = result.filter(e => e.module === filter.module);
    }

    if (filter?.since) {
      const sinceTime = new Date(filter.since).getTime();
      result = result.filter(e => new Date(e.timestamp).getTime() >= sinceTime);
    }

    if (filter?.limit) {
      result = result.slice(-filter.limit);
    }

    return result;
  }

  exportToJSON(): string {
    return JSON.stringify({
      sessionId: this.sessionId,
      exportedAt: new Date().toISOString(),
      entryCount: this.entries.length,
      entries: this.entries
    }, null, 2);
  }

  exportToClipboard(): void {
    const json = this.exportToJSON();
    navigator.clipboard.writeText(json).then(() => {
      this.info('Logger', 'Logs exported to clipboard', {
        entryCount: this.entries.length
      });
    });
  }

  clear(): void {
    this.entries = [];
    this.sequence = 0;
    this.saveToStorage();
    this.info('Logger', 'Logs cleared');
  }

  setConfig(config: Partial<LoggerConfig>): void {
    this.config = { ...this.config, ...config };
    this.info('Logger', 'Config updated', { config: this.config });
  }

  // ===========================================================================
  // Summary & Statistics
  // ===========================================================================

  getSummary(): {
    totalEntries: number;
    byLevel: Record<string, number>;
    byModule: Record<string, number>;
    sessionDuration: string;
  } {
    const byLevel: Record<string, number> = {};
    const byModule: Record<string, number> = {};

    this.entries.forEach(e => {
      byLevel[e.levelName] = (byLevel[e.levelName] || 0) + 1;
      byModule[e.module] = (byModule[e.module] || 0) + 1;
    });

    const firstEntry = this.entries[0];
    const lastEntry = this.entries[this.entries.length - 1];
    let sessionDuration = '0s';

    if (firstEntry && lastEntry) {
      const durationMs = new Date(lastEntry.timestamp).getTime() -
                         new Date(firstEntry.timestamp).getTime();
      sessionDuration = this.formatDuration(durationMs);
    }

    return {
      totalEntries: this.entries.length,
      byLevel,
      byModule,
      sessionDuration
    };
  }

  printSummary(): void {
    const summary = this.getSummary();

    console.group('%c📊 Log Summary', 'font-size: 14px; font-weight: bold;');
    console.log('Total Entries:', summary.totalEntries);
    console.log('Session Duration:', summary.sessionDuration);
    console.table(summary.byLevel);
    console.table(summary.byModule);
    console.groupEnd();
  }

  // ===========================================================================
  // Private Methods
  // ===========================================================================

  private log(
    level: LogLevel,
    module: string,
    message: string,
    data?: Record<string, unknown>
  ): void {
    if (!this.shouldLog(level, module)) return;

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      levelName: LEVEL_NAMES[level],
      module,
      message,
      data,
      sessionId: this.sessionId,
      sequence: ++this.sequence
    };

    this.entries.push(entry);

    // Trim if exceeds max entries
    if (this.entries.length > this.config.maxEntries) {
      this.entries = this.entries.slice(-this.config.maxEntries);
    }

    this.printToConsole(entry);
    this.saveToStorage();
  }

  private shouldLog(level: LogLevel, module: string): boolean {
    if (level < this.config.minLevel) return false;

    if (this.config.enabledModules === '*') return true;

    return this.config.enabledModules.includes(module);
  }

  private printToConsole(entry: LogEntry): void {
    const { emoji, color } = LEVEL_STYLES[entry.level];
    const moduleColor = this.getModuleStyle(entry.module);
    const time = new Date(entry.timestamp).toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3
    });

    const prefix = this.config.colorize
      ? `%c${emoji} %c${time} %c[${entry.module}]%c ${entry.message}`
      : `${emoji} ${time} [${entry.module}] ${entry.message}`;

    if (this.config.colorize) {
      const styles = [
        '', // emoji
        `color: ${color}; font-size: 10px;`, // time
        `color: ${moduleColor}; font-weight: bold;`, // module
        `color: ${color};` // message
      ];

      if (entry.data) {
        console.log(prefix, ...styles, entry.data);
      } else {
        console.log(prefix, ...styles);
      }
    } else {
      if (entry.data) {
        console.log(prefix, entry.data);
      } else {
        console.log(prefix);
      }
    }
  }

  private getModuleStyle(module: string): string {
    return MODULE_COLORS[module] || MODULE_COLORS['default'];
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private formatDuration(ms: number): string {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    if (ms < 3600000) return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
    return `${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m`;
  }

  private saveToStorage(): void {
    if (!this.config.persistToStorage) return;

    try {
      const toSave = {
        sessionId: this.sessionId,
        sequence: this.sequence,
        entries: this.entries.slice(-100) // Only persist last 100
      };
      localStorage.setItem('ganasu_logs', JSON.stringify(toSave));
    } catch {
      // Storage full or unavailable
    }
  }

  private loadFromStorage(): void {
    if (!this.config.persistToStorage) return;

    try {
      const saved = localStorage.getItem('ganasu_logs');
      if (saved) {
        const parsed = JSON.parse(saved);
        // Only restore if same session (app not restarted)
        // this.entries = parsed.entries || [];
        // this.sequence = parsed.sequence || 0;
      }
    } catch {
      // Storage unavailable or corrupted
    }
  }
}

// =============================================================================
// Singleton Export
// =============================================================================

export const logger = new Logger();

// =============================================================================
// Global Debug Access
// =============================================================================

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__logger = {
    instance: logger,
    LogLevel,
    getEntries: (filter?: Parameters<Logger['getEntries']>[0]) => logger.getEntries(filter),
    export: () => logger.exportToJSON(),
    exportToClipboard: () => logger.exportToClipboard(),
    clear: () => logger.clear(),
    summary: () => logger.printSummary(),
    setLevel: (level: LogLevel) => logger.setConfig({ minLevel: level }),
    enableModule: (module: string) => {
      const config = logger['config'];
      if (config.enabledModules === '*') return;
      config.enabledModules.push(module);
    },
    help: () => {
      console.log(`
🔧 Ganasu Logger Debug Commands:

__logger.summary()                    - Print log summary
__logger.getEntries({ limit: 10 })    - Get recent entries
__logger.getEntries({ module: 'API' }) - Filter by module
__logger.getEntries({ level: 2 })     - Filter by level (0=DEBUG, 1=INFO, 2=WARN, 3=ERROR)
__logger.export()                     - Export all logs as JSON string
__logger.exportToClipboard()          - Copy logs to clipboard
__logger.clear()                      - Clear all logs
__logger.setLevel(1)                  - Set minimum log level (INFO)

Log Levels: DEBUG(0), INFO(1), WARN(2), ERROR(3), NONE(4)
      `);
    }
  };

  console.log('%c🔧 Logger initialized. Type __logger.help() for commands.',
    'color: #8b5cf6; font-weight: bold;');
}

// =============================================================================
// Convenience Functions (for simple imports)
// =============================================================================

export const logDebug = (module: string, message: string, data?: Record<string, unknown>) =>
  logger.debug(module, message, data);

export const logInfo = (module: string, message: string, data?: Record<string, unknown>) =>
  logger.info(module, message, data);

export const logWarn = (module: string, message: string, data?: Record<string, unknown>) =>
  logger.warn(module, message, data);

export const logError = (module: string, message: string, data?: Record<string, unknown>) =>
  logger.error(module, message, data);
