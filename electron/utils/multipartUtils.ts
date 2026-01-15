/**
 * Multipart/form-data 유틸리티
 *
 * Node.js/Electron 메인 프로세스에서 FormData 대신 사용
 * 파일 업로드를 위한 multipart/form-data 바디 수동 구성
 */

import { readFileSync, statSync } from 'fs';
import * as path from 'path';

/**
 * MIME 타입 매핑 (오디오)
 */
const AUDIO_MIME_TYPES: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.webm': 'audio/webm',
  '.aac': 'audio/aac',
};

/**
 * 파일 확장자로 MIME 타입 추론
 */
export function getAudioMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return AUDIO_MIME_TYPES[ext] || 'application/octet-stream';
}

/**
 * 고유한 boundary 문자열 생성
 */
export function generateBoundary(): string {
  return `----FormBoundary${Date.now()}${Math.random().toString(36).slice(2)}`;
}

/**
 * multipart/form-data 바디 생성
 *
 * @param filePath - 업로드할 파일 경로
 * @param fileFieldName - 파일 필드 이름 (기본값: 'file')
 * @param boundary - boundary 문자열
 * @param fields - 추가 필드 (key-value)
 * @returns Buffer - multipart/form-data 바디
 */
export function createMultipartBody(
  filePath: string,
  fileFieldName: string,
  boundary: string,
  fields: Record<string, string> = {}
): Buffer {
  const CRLF = '\r\n';
  const parts: Buffer[] = [];

  // 1. 일반 텍스트 필드들
  for (const [key, value] of Object.entries(fields)) {
    parts.push(Buffer.from(
      `--${boundary}${CRLF}` +
      `Content-Disposition: form-data; name="${key}"${CRLF}${CRLF}` +
      `${value}${CRLF}`
    ));
  }

  // 2. 파일 필드
  const fileContent = readFileSync(filePath);
  const filename = path.basename(filePath);
  const mimeType = getAudioMimeType(filePath);

  parts.push(Buffer.from(
    `--${boundary}${CRLF}` +
    `Content-Disposition: form-data; name="${fileFieldName}"; filename="${filename}"${CRLF}` +
    `Content-Type: ${mimeType}${CRLF}${CRLF}`
  ));
  parts.push(fileContent);
  parts.push(Buffer.from(CRLF));

  // 3. 종료 boundary
  parts.push(Buffer.from(`--${boundary}--${CRLF}`));

  return Buffer.concat(parts);
}

/**
 * multipart/form-data 바디 생성 (버퍼 직접 전달용)
 *
 * @param fileBuffer - 파일 데이터 버퍼
 * @param filename - 파일 이름
 * @param fileFieldName - 파일 필드 이름
 * @param boundary - boundary 문자열
 * @param fields - 추가 필드
 * @param mimeType - MIME 타입
 * @returns Buffer
 */
export function createMultipartBodyFromBuffer(
  fileBuffer: Buffer,
  filename: string,
  fileFieldName: string,
  boundary: string,
  fields: Record<string, string> = {},
  mimeType: string = 'application/octet-stream'
): Buffer {
  const CRLF = '\r\n';
  const parts: Buffer[] = [];

  // 일반 필드
  for (const [key, value] of Object.entries(fields)) {
    parts.push(Buffer.from(
      `--${boundary}${CRLF}` +
      `Content-Disposition: form-data; name="${key}"${CRLF}${CRLF}` +
      `${value}${CRLF}`
    ));
  }

  // 파일 필드
  parts.push(Buffer.from(
    `--${boundary}${CRLF}` +
    `Content-Disposition: form-data; name="${fileFieldName}"; filename="${filename}"${CRLF}` +
    `Content-Type: ${mimeType}${CRLF}${CRLF}`
  ));
  parts.push(fileBuffer);
  parts.push(Buffer.from(CRLF));

  // 종료 boundary
  parts.push(Buffer.from(`--${boundary}--${CRLF}`));

  return Buffer.concat(parts);
}

/**
 * 파일 크기 확인 (바이트)
 */
export function getFileSize(filePath: string): number {
  const stats = statSync(filePath);
  return stats.size;
}

/**
 * 파일 크기 포맷팅 (사람이 읽기 쉬운 형식)
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
