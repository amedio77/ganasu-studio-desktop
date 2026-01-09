/**
 * API Flow Test Script
 *
 * Electron main process에서 실행되는 API 테스트
 * Usage: 개발 중 main.ts에서 import하여 테스트
 */

import { app } from 'electron';
import Store from 'electron-store';
import { ProjectService } from '../electron/services/ProjectService';
import { FFmpegService } from '../electron/services/FFmpegService';
import path from 'path';
import fs from 'fs';

interface TestResult {
  test: string;
  status: 'pass' | 'fail' | 'skip';
  message: string;
  duration?: number;
}

const results: TestResult[] = [];

function log(message: string) {
  console.log(`[API-TEST] ${message}`);
}

function addResult(test: string, status: 'pass' | 'fail' | 'skip', message: string, duration?: number) {
  results.push({ test, status, message, duration });
  const icon = status === 'pass' ? '✅' : status === 'fail' ? '❌' : '⏭️';
  log(`${icon} ${test}: ${message}${duration ? ` (${duration}ms)` : ''}`);
}

async function testStore(): Promise<void> {
  const start = Date.now();
  try {
    const store = new Store();

    // Write test
    store.set('test_key', 'test_value');
    const readValue = store.get('test_key');

    if (readValue === 'test_value') {
      // Cleanup
      store.delete('test_key');
      addResult('Electron Store', 'pass', 'Read/Write works', Date.now() - start);
    } else {
      addResult('Electron Store', 'fail', `Expected 'test_value', got '${readValue}'`);
    }
  } catch (error) {
    addResult('Electron Store', 'fail', `Error: ${error}`);
  }
}

async function testProjectService(): Promise<string | null> {
  const start = Date.now();
  try {
    const projectService = new ProjectService();

    // Test 1: Create project
    const testName = `Test_Project_${Date.now()}`;
    const project = await projectService.createProject(testName);

    if (!project || !project.id) {
      addResult('Project Create', 'fail', 'Failed to create project');
      return null;
    }
    addResult('Project Create', 'pass', `Created: ${project.id}`, Date.now() - start);

    // Test 2: Load project
    const start2 = Date.now();
    const loaded = await projectService.loadProject(project.id);
    if (!loaded || loaded.name !== testName) {
      addResult('Project Load', 'fail', 'Failed to load project');
      return project.id;
    }
    addResult('Project Load', 'pass', `Loaded: ${loaded.name}`, Date.now() - start2);

    // Test 3: Save project with scenes
    const start3 = Date.now();
    const updatedProject = {
      ...loaded,
      scenes: [{
        id: 'test-scene-1',
        subtitles: [{ text: '테스트 자막입니다.' }],
        visualPrompt: 'A beautiful sunset over mountains',
        motionType: 'zoomIn',
        status: 'pending' as const,
        selected: true
      }]
    };

    const saved = await projectService.saveProject(updatedProject);
    if (!saved) {
      addResult('Project Save', 'fail', 'Failed to save project');
      return project.id;
    }
    addResult('Project Save', 'pass', 'Saved with 1 scene', Date.now() - start3);

    // Test 4: Get recent projects
    const start4 = Date.now();
    const recent = await projectService.getRecentProjects();
    const found = recent.find(p => p.id === project.id);
    if (!found) {
      addResult('Recent Projects', 'fail', 'Project not in recent list');
      return project.id;
    }
    addResult('Recent Projects', 'pass', `Found ${recent.length} projects`, Date.now() - start4);

    return project.id;
  } catch (error) {
    addResult('Project Service', 'fail', `Error: ${error}`);
    return null;
  }
}

async function testProjectCleanup(projectId: string | null): Promise<void> {
  if (!projectId) {
    addResult('Project Delete', 'skip', 'No project to delete');
    return;
  }

  const start = Date.now();
  try {
    const projectService = new ProjectService();
    const deleted = await projectService.deleteProject(projectId);

    if (deleted) {
      addResult('Project Delete', 'pass', `Deleted: ${projectId}`, Date.now() - start);
    } else {
      addResult('Project Delete', 'fail', 'Delete returned false');
    }
  } catch (error) {
    addResult('Project Delete', 'fail', `Error: ${error}`);
  }
}

async function testFFmpegService(): Promise<void> {
  const start = Date.now();
  try {
    const ffmpegService = new FFmpegService();

    // Check FFmpeg availability
    const available = await ffmpegService.checkFFmpeg();

    if (available.available) {
      addResult('FFmpeg Check', 'pass', `Version: ${available.version}`, Date.now() - start);
    } else {
      addResult('FFmpeg Check', 'fail', 'FFmpeg not available');
    }
  } catch (error) {
    addResult('FFmpeg Check', 'fail', `Error: ${error}`);
  }
}

async function testGeminiAPI(): Promise<void> {
  const store = new Store();
  const apiKey = store.get('geminiApiKey') as string;

  if (!apiKey) {
    addResult('Gemini API Key', 'skip', 'No API key configured');
    return;
  }

  addResult('Gemini API Key', 'pass', 'API key is configured');

  // Note: Actual API call would be done through IPC handlers
  // This just verifies the key exists
}

async function testElevenLabsAPI(): Promise<void> {
  const store = new Store();
  const apiKey = store.get('elevenLabsApiKey') as string;

  if (!apiKey) {
    addResult('ElevenLabs API Key', 'skip', 'No API key configured');
    return;
  }

  addResult('ElevenLabs API Key', 'pass', 'API key is configured');
}

export async function runAllTests(): Promise<TestResult[]> {
  log('========================================');
  log('Starting API Flow Tests');
  log('========================================');

  // Clear previous results
  results.length = 0;

  // Test 1: Electron Store
  await testStore();

  // Test 2: FFmpeg Service
  await testFFmpegService();

  // Test 3: Project Service (CRUD)
  const projectId = await testProjectService();

  // Test 4: API Keys
  await testGeminiAPI();
  await testElevenLabsAPI();

  // Cleanup
  await testProjectCleanup(projectId);

  // Summary
  log('========================================');
  log('Test Summary');
  log('========================================');

  const passed = results.filter(r => r.status === 'pass').length;
  const failed = results.filter(r => r.status === 'fail').length;
  const skipped = results.filter(r => r.status === 'skip').length;

  log(`✅ Passed: ${passed}`);
  log(`❌ Failed: ${failed}`);
  log(`⏭️ Skipped: ${skipped}`);
  log(`📊 Total: ${results.length}`);

  return results;
}

// Export for use in main.ts
export { TestResult };
