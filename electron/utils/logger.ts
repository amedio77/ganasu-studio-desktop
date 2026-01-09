/**
 * Unified Logging System for Ganasu Studio Desktop - Main Process
 *
 * Node.js compatible version for Electron Main process
 */

import { app } from 'electron';
import { join } from 'path';
import { existsSync, mkdirSync, appendFileSync, writeFileSync, readFileSync } from 'fs';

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
  writeToFile: boolean;
  colorize: boolean;
}

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_CONFIG: LoggerConfig = {
  minLevel: LogLevel.DEBUG,
  enabledModules: '*',
  maxEntries: 1000,
  writeToFile: true,
  colorize: true
};

const LEVEL_NAMES: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: 'DEBUG',
  [LogLevel.INFO]: 'INFO',
  [LogLevel.WARN]: 'WARN',
  [LogLevel.ERROR]: 'ERROR',
  [LogLevel.NONE]: 'NONE'
};

const LEVEL_ICONS: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: '🔍',
  [LogLevel.INFO]: '💡',
  [LogLevel.WARN]: '⚠️',
  [LogLevel.ERROR]: '❌',
  [LogLevel.NONE]: ''
};

// ANSI Colors for terminal
const COLORS = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m'
};

const LEVEL_COLORS: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: COLORS.gray,
  [LogLevel.INFO]: COLORS.blue,
  [LogLevel.WARN]: COLORS.yellow,
  [LogLevel.ERROR]: COLORS.red,
  [LogLevel.NONE]: ''
};

const MODULE_COLORS: Record<string, string> = {
  'Main': COLORS.magenta,
  'ProjectService': COLORS.cyan,
  'API': COLORS.yellow,
  'FFmpeg': COLORS.green,
  'IPC': COLORS.blue,
  'File': COLORS.cyan,
  'Update': COLORS.green,
  'default': COLORS.gray
};

// =============================================================================
// Logger Class
// =============================================================================

class MainLogger {
  private config: LoggerConfig;
  private entries: LogEntry[] = [];
  private sequence: number = 0;
  private sessionId: string;
  private logDir: string | null = null;
  private logFile: string | null = null;
  private initialized: boolean = false;

  constructor(config: Partial<LoggerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.sessionId = this.generateSessionId();
  }

  // ===========================================================================
  // Initialization (call after app.whenReady())
  // ===========================================================================

  initialize(): void {
    if (this.initialized) return;

    try {
      this.logDir = join(app.getPath('userData'), 'logs');
      if (!existsSync(this.logDir)) {
        mkdirSync(this.logDir, { recursive: true });
      }

      const date = new Date().toISOString().split('T')[0];
      this.logFile = join(this.logDir, `ganasu-${date}.log`);

      this.initialized = true;
      this.info('Logger', 'Main process logger initialized', {
        sessionId: this.sessionId,
        logFile: this.logFile
      });

      // Clean old logs (keep last 7 days)
      this.cleanOldLogs();
    } catch (error) {
      console.error('Failed to initialize logger:', error);
    }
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
  // Log Management
  // ===========================================================================

  getEntries(filter?: {
    level?: LogLevel;
    module?: string;
    limit?: number;
  }): LogEntry[] {
    let result = [...this.entries];

    if (filter?.level !== undefined) {
      result = result.filter(e => e.level >= filter.level!);
    }

    if (filter?.module) {
      result = result.filter(e => e.module === filter.module);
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

  getLogFilePath(): string | null {
    return this.logFile;
  }

  getLogDirectory(): string | null {
    return this.logDir;
  }

  clear(): void {
    this.entries = [];
    this.sequence = 0;
    this.info('Logger', 'Logs cleared');
  }

  setConfig(config: Partial<LoggerConfig>): void {
    this.config = { ...this.config, ...config };
    this.info('Logger', 'Config updated', { config: this.config });
  }

  // ===========================================================================
  // Summary
  // ===========================================================================

  getSummary(): {
    totalEntries: number;
    byLevel: Record<string, number>;
    byModule: Record<string, number>;
  } {
    const byLevel: Record<string, number> = {};
    const byModule: Record<string, number> = {};

    this.entries.forEach(e => {
      byLevel[e.levelName] = (byLevel[e.levelName] || 0) + 1;
      byModule[e.module] = (byModule[e.module] || 0) + 1;
    });

    return {
      totalEntries: this.entries.length,
      byLevel,
      byModule
    };
  }

  printSummary(): void {
    const summary = this.getSummary();
    console.log('\n📊 Log Summary');
    console.log('═'.repeat(40));
    console.log('Total Entries:', summary.totalEntries);
    console.log('\nBy Level:');
    Object.entries(summary.byLevel).forEach(([level, count]) => {
      console.log(`  ${level}: ${count}`);
    });
    console.log('\nBy Module:');
    Object.entries(summary.byModule).forEach(([module, count]) => {
      console.log(`  ${module}: ${count}`);
    });
    console.log('═'.repeat(40) + '\n');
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
    this.writeToLogFile(entry);
  }

  private shouldLog(level: LogLevel, module: string): boolean {
    if (level < this.config.minLevel) return false;

    if (this.config.enabledModules === '*') return true;

    return this.config.enabledModules.includes(module);
  }

  private printToConsole(entry: LogEntry): void {
    const icon = LEVEL_ICONS[entry.level];
    const levelColor = LEVEL_COLORS[entry.level];
    const moduleColor = MODULE_COLORS[entry.module] || MODULE_COLORS['default'];
    const time = new Date(entry.timestamp).toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    if (this.config.colorize) {
      const prefix = `${icon} ${COLORS.dim}${time}${COLORS.reset} ${moduleColor}[${entry.module}]${COLORS.reset} ${levelColor}${entry.message}${COLORS.reset}`;

      if (entry.data) {
        console.log(prefix, entry.data);
      } else {
        console.log(prefix);
      }
    } else {
      const prefix = `${icon} ${time} [${entry.module}] ${entry.message}`;

      if (entry.data) {
        console.log(prefix, JSON.stringify(entry.data));
      } else {
        console.log(prefix);
      }
    }
  }

  private writeToLogFile(entry: LogEntry): void {
    if (!this.config.writeToFile || !this.logFile) return;

    try {
      const line = JSON.stringify({
        t: entry.timestamp,
        l: entry.levelName,
        m: entry.module,
        msg: entry.message,
        d: entry.data
      }) + '\n';

      appendFileSync(this.logFile, line);
    } catch {
      // Ignore write errors
    }
  }

  private cleanOldLogs(): void {
    if (!this.logDir) return;

    try {
      const { readdirSync, unlinkSync, statSync } = require('fs');
      const files = readdirSync(this.logDir);
      const now = Date.now();
      const maxAge = 7 * 24 * 60 * 60 * 1000; // 7 days

      files.forEach((file: string) => {
        if (!file.startsWith('ganasu-') || !file.endsWith('.log')) return;

        const filePath = join(this.logDir!, file);
        const stat = statSync(filePath);
        const age = now - stat.mtimeMs;

        if (age > maxAge) {
          unlinkSync(filePath);
          this.debug('Logger', 'Deleted old log file', { file });
        }
      });
    } catch {
      // Ignore cleanup errors
    }
  }

  private generateSessionId(): string {
    return `main_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}

// =============================================================================
// Singleton Export
// =============================================================================

export const mainLogger = new MainLogger();

// =============================================================================
// Convenience Functions
// =============================================================================

export const logDebug = (module: string, message: string, data?: Record<string, unknown>) =>
  mainLogger.debug(module, message, data);

export const logInfo = (module: string, message: string, data?: Record<string, unknown>) =>
  mainLogger.info(module, message, data);

export const logWarn = (module: string, message: string, data?: Record<string, unknown>) =>
  mainLogger.warn(module, message, data);

export const logError = (module: string, message: string, data?: Record<string, unknown>) =>
  mainLogger.error(module, message, data);
