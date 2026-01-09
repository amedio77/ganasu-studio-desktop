/**
 * DevTools Console API Test Script
 *
 * Electron 앱의 DevTools 콘솔에서 실행
 * 복사하여 붙여넣기로 실행
 *
 * 사용법:
 * 1. Electron 앱 실행
 * 2. DevTools 열기 (Ctrl+Shift+I)
 * 3. Console 탭에서 이 스크립트 전체 복사 붙여넣기
 * 4. 자동으로 테스트 실행
 */

(async function runAPITests() {
  const api = window.electronAPI;
  const results = [];

  function log(msg, type = 'info') {
    const styles = {
      info: 'color: #3b82f6',
      pass: 'color: #22c55e; font-weight: bold',
      fail: 'color: #ef4444; font-weight: bold',
      skip: 'color: #f59e0b',
      test: 'color: #8b5cf6; font-weight: bold'
    };
    console.log(`%c${msg}`, styles[type] || styles.info);
  }

  function addResult(test, status, message, duration) {
    results.push({ test, status, message, duration });
    const icon = status === 'pass' ? '✅' : status === 'fail' ? '❌' : '⏭️';
    log(`${icon} ${test}: ${message}${duration ? ` (${duration}ms)` : ''}`, status);
  }

  // Check API availability
  if (!api) {
    log('❌ window.electronAPI not found. Are you in Electron?', 'fail');
    return;
  }

  log('========================================', 'test');
  log('🧪 Ganasu Studio API Tests (DevTools)', 'test');
  log('========================================', 'test');

  // ==================== Test 1: Store API ====================
  log('\n📦 Testing Store API...', 'test');

  try {
    const start = Date.now();
    await api.storeSet('test_api_key', 'test_value_123');
    const value = await api.storeGet('test_api_key', null);

    if (value === 'test_value_123') {
      await api.storeSet('test_api_key', null); // Cleanup
      addResult('Store API', 'pass', 'Set/Get works', Date.now() - start);
    } else {
      addResult('Store API', 'fail', `Expected 'test_value_123', got '${value}'`);
    }
  } catch (e) {
    addResult('Store API', 'fail', e.message);
  }

  // ==================== Test 2: Project Create ====================
  log('\n📁 Testing Project API...', 'test');

  let testProjectId = null;

  try {
    const start = Date.now();
    const project = await api.createProject('API_Test_' + Date.now());

    if (project && project.id) {
      testProjectId = project.id;
      addResult('Project Create', 'pass', `Created: ${project.id}`, Date.now() - start);
    } else {
      addResult('Project Create', 'fail', 'No project returned');
    }
  } catch (e) {
    addResult('Project Create', 'fail', e.message);
  }

  // ==================== Test 3: Project Load ====================
  if (testProjectId) {
    try {
      const start = Date.now();
      const loaded = await api.loadProject(testProjectId);

      if (loaded && loaded.id === testProjectId) {
        addResult('Project Load', 'pass', `Loaded: ${loaded.name}`, Date.now() - start);
      } else {
        addResult('Project Load', 'fail', 'Project mismatch');
      }
    } catch (e) {
      addResult('Project Load', 'fail', e.message);
    }
  }

  // ==================== Test 4: Recent Projects ====================
  try {
    const start = Date.now();
    const recent = await api.getRecentProjects();

    if (Array.isArray(recent)) {
      addResult('Recent Projects', 'pass', `Found ${recent.length} projects`, Date.now() - start);
    } else {
      addResult('Recent Projects', 'fail', 'Not an array');
    }
  } catch (e) {
    addResult('Recent Projects', 'fail', e.message);
  }

  // ==================== Test 5: FFmpeg Check ====================
  log('\n🎬 Testing FFmpeg...', 'test');

  try {
    const start = Date.now();
    const result = await api.checkFFmpeg();

    if (result && result.available) {
      addResult('FFmpeg Check', 'pass', `Version: ${result.version}`, Date.now() - start);
    } else {
      addResult('FFmpeg Check', 'fail', 'FFmpeg not available');
    }
  } catch (e) {
    addResult('FFmpeg Check', 'fail', e.message);
  }

  // ==================== Test 6: Gemini API Key ====================
  log('\n🤖 Testing Gemini API...', 'test');

  const geminiKey = await api.storeGet('geminiApiKey', '');

  if (geminiKey) {
    addResult('Gemini API Key', 'pass', 'Key is configured');

    // Test actual API call with minimal request
    try {
      const start = Date.now();
      const testScript = '테스트입니다.';

      // This will make an actual API call
      const result = await api.analyzeScript(testScript, {
        targetSceneCount: 1,
        subtitlesPerScene: '1-2'
      });

      if (result && result.success) {
        addResult('Gemini Script Analysis', 'pass',
          `${result.scenes?.length || 0} scenes generated`, Date.now() - start);
      } else {
        addResult('Gemini Script Analysis', 'fail', result?.error || 'Unknown error');
      }
    } catch (e) {
      addResult('Gemini Script Analysis', 'fail', e.message);
    }
  } else {
    addResult('Gemini API Key', 'skip', 'Not configured');
    addResult('Gemini Script Analysis', 'skip', 'No API key');
  }

  // ==================== Test 7: ElevenLabs API ====================
  log('\n🔊 Testing ElevenLabs API...', 'test');

  const elKey = await api.storeGet('elevenLabsApiKey', '');

  if (elKey) {
    addResult('ElevenLabs API Key', 'pass', 'Key is configured');

    try {
      const start = Date.now();
      const voiceId = await api.storeGet('elevenLabsVoiceId', 'uyVNoMrnUku1dZyVEXwD');

      const result = await api.testElevenLabs(voiceId);

      if (result && result.success) {
        addResult('ElevenLabs Connection', 'pass', result.message, Date.now() - start);
      } else {
        addResult('ElevenLabs Connection', 'fail', result?.message || 'Failed');
      }
    } catch (e) {
      addResult('ElevenLabs Connection', 'fail', e.message);
    }
  } else {
    addResult('ElevenLabs API Key', 'skip', 'Not configured');
    addResult('ElevenLabs Connection', 'skip', 'No API key');
  }

  // ==================== Cleanup ====================
  log('\n🧹 Cleanup...', 'test');

  if (testProjectId) {
    try {
      const start = Date.now();
      const deleted = await api.deleteProject(testProjectId);

      if (deleted) {
        addResult('Project Delete', 'pass', `Cleaned up: ${testProjectId}`, Date.now() - start);
      } else {
        addResult('Project Delete', 'fail', 'Delete returned false');
      }
    } catch (e) {
      addResult('Project Delete', 'fail', e.message);
    }
  }

  // ==================== Summary ====================
  log('\n========================================', 'test');
  log('📊 Test Summary', 'test');
  log('========================================', 'test');

  const passed = results.filter(r => r.status === 'pass').length;
  const failed = results.filter(r => r.status === 'fail').length;
  const skipped = results.filter(r => r.status === 'skip').length;

  log(`✅ Passed:  ${passed}`, passed > 0 ? 'pass' : 'info');
  log(`❌ Failed:  ${failed}`, failed > 0 ? 'fail' : 'info');
  log(`⏭️ Skipped: ${skipped}`, skipped > 0 ? 'skip' : 'info');
  log(`📌 Total:   ${results.length}`, 'info');

  // Return results for programmatic access
  window.__apiTestResults = results;
  log('\n💡 Results saved to window.__apiTestResults', 'info');

  return results;
})();
