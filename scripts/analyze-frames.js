/**
 * 프레임별 픽셀 변화 분석
 * - 연속 프레임 간 변화량 측정
 * - "점프" 패턴 감지 (끊김의 원인)
 */

const { execSync } = require('child_process');
const { join, basename } = require('path');
const { existsSync, mkdirSync, readdirSync, unlinkSync, readFileSync } = require('fs');

const FFMPEG = 'C:\\FFmpeg\\bin\\ffmpeg.exe';
const TEST_DIR = join(__dirname, '..', 'test-output');
const FRAME_DIR = join(TEST_DIR, 'frames');

async function analyzeVideo(videoPath) {
  const videoName = basename(videoPath, '.mp4');
  const frameDir = join(FRAME_DIR, videoName);

  console.log(`\n분석: ${videoName}`);
  console.log('-'.repeat(50));

  // 프레임 디렉토리 생성
  if (!existsSync(frameDir)) {
    mkdirSync(frameDir, { recursive: true });
  }

  // 처음 30프레임 추출 (1초분)
  try {
    execSync(`"${FFMPEG}" -y -i "${videoPath}" -vf "select='between(n,0,29)',crop=100:100:910:490" -vsync vfr "${frameDir}/frame_%03d.png"`, {
      stdio: 'pipe'
    });
  } catch (err) {
    console.error('프레임 추출 실패:', err.message);
    return null;
  }

  // 각 프레임의 평균 밝기 계산 (중앙 영역)
  const frames = readdirSync(frameDir).filter(f => f.endsWith('.png')).sort();
  const brightnesses = [];

  for (const frame of frames) {
    const framePath = join(frameDir, frame);
    try {
      // FFmpeg로 평균 밝기 추출
      const output = execSync(
        `"${FFMPEG}" -i "${framePath}" -vf "format=gray,stats" -f null - 2>&1`,
        { encoding: 'utf8' }
      );

      // mean 값 추출
      const meanMatch = output.match(/mean:\s*(\d+\.?\d*)/);
      if (meanMatch) {
        brightnesses.push(parseFloat(meanMatch[1]));
      }
    } catch (err) {
      // 무시
    }
  }

  // 프레임 간 변화량 계산
  const changes = [];
  for (let i = 1; i < brightnesses.length; i++) {
    changes.push(Math.abs(brightnesses[i] - brightnesses[i - 1]));
  }

  // 분석 결과
  const avgChange = changes.reduce((a, b) => a + b, 0) / changes.length;
  const maxChange = Math.max(...changes);
  const minChange = Math.min(...changes);
  const stdDev = Math.sqrt(
    changes.reduce((sum, c) => sum + Math.pow(c - avgChange, 2), 0) / changes.length
  );

  // "점프" 감지: 평균보다 2배 이상 큰 변화
  const jumps = changes.filter(c => c > avgChange * 2).length;
  // 거의 변화 없는 프레임: 평균의 50% 미만
  const stalls = changes.filter(c => c < avgChange * 0.5).length;

  console.log(`  프레임 수: ${brightnesses.length}`);
  console.log(`  평균 변화량: ${avgChange.toFixed(2)}`);
  console.log(`  표준편차: ${stdDev.toFixed(2)}`);
  console.log(`  최소/최대: ${minChange.toFixed(2)} / ${maxChange.toFixed(2)}`);
  console.log(`  점프 횟수 (평균의 2배 이상): ${jumps}`);
  console.log(`  정체 횟수 (평균의 50% 미만): ${stalls}`);

  // 변화 패턴 시각화 (ASCII)
  console.log('\n  변화 패턴 (처음 20프레임):');
  const maxBar = 20;
  const scale = maxBar / maxChange;
  for (let i = 0; i < Math.min(20, changes.length); i++) {
    const barLen = Math.round(changes[i] * scale);
    const bar = '█'.repeat(barLen) + '░'.repeat(maxBar - barLen);
    const indicator = changes[i] > avgChange * 2 ? ' ← JUMP!' :
                      changes[i] < avgChange * 0.5 ? ' ← stall' : '';
    console.log(`  ${String(i + 1).padStart(2)}: ${bar} ${changes[i].toFixed(1)}${indicator}`);
  }

  // 정리
  for (const frame of frames) {
    try {
      unlinkSync(join(frameDir, frame));
    } catch (e) {}
  }

  return {
    name: videoName,
    avgChange,
    stdDev,
    jumps,
    stalls,
    uniformity: 1 - (stdDev / avgChange)  // 균일도 (1에 가까울수록 부드러움)
  };
}

async function main() {
  console.log('='.repeat(60));
  console.log('프레임별 픽셀 변화 분석');
  console.log('='.repeat(60));

  const videos = [
    join(TEST_DIR, 'motion_old_3percent.mp4'),
    join(TEST_DIR, 'motion_new_8percent.mp4'),
    join(TEST_DIR, 'motion_new_8percent_4k.mp4')
  ];

  const results = [];

  for (const video of videos) {
    if (existsSync(video)) {
      const result = await analyzeVideo(video);
      if (result) results.push(result);
    }
  }

  // 최종 비교
  console.log('\n' + '='.repeat(60));
  console.log('최종 비교');
  console.log('='.repeat(60));

  console.log('\n균일도 (1.0 = 완벽히 부드러움, 0 = 불규칙):');
  for (const r of results) {
    const uniformBar = '█'.repeat(Math.round(r.uniformity * 20));
    const rating = r.uniformity > 0.7 ? '✓ 부드러움' :
                   r.uniformity > 0.5 ? '△ 보통' : '✗ 끊김';
    console.log(`  ${r.name.padEnd(25)} ${uniformBar.padEnd(20)} ${(r.uniformity * 100).toFixed(0)}% ${rating}`);
  }

  console.log('\n점프/정체 횟수 (적을수록 좋음):');
  for (const r of results) {
    console.log(`  ${r.name.padEnd(25)} 점프: ${r.jumps}회, 정체: ${r.stalls}회`);
  }

  console.log('\n결론:');
  const best = results.reduce((a, b) => a.uniformity > b.uniformity ? a : b);
  console.log(`  가장 부드러운 설정: ${best.name}`);
}

main().catch(console.error);
