/**
 * 프레임 간 움직임 일관성 분석
 * - 연속 프레임 간 PSNR 측정
 * - PSNR 분산이 작을수록 부드러운 움직임
 */

const { execSync } = require('child_process');
const { join } = require('path');

const FFMPEG = 'C:\\FFmpeg\\bin\\ffmpeg.exe';
const TEST_DIR = join(__dirname, '..', 'test-output');

const videos = [
  { name: 'A_zoompan_기존', file: 'smooth_A_zoompan_기존.mp4', desc: 'zoompan 기본' },
  { name: 'B_scale_crop', file: 'smooth_B_scale_crop.mp4', desc: 'scale+crop (서브픽셀)' },
  { name: 'C_zoompan_60fps', file: 'smooth_C_zoompan_60fps.mp4', desc: '60fps→30fps' },
  { name: 'E_zoompan_tblend', file: 'smooth_E_zoompan_tblend.mp4', desc: 'tblend 블렌딩' }
];

async function analyzeVideo(video) {
  const videoPath = join(TEST_DIR, video.file);

  console.log(`\n분석: ${video.desc}`);
  console.log('-'.repeat(40));

  try {
    // 연속 프레임 간 PSNR 측정 (프레임 N vs N+1)
    // tpad로 1프레임 지연시킨 버전과 비교
    const cmd = `"${FFMPEG}" -i "${videoPath}" -filter_complex "[0:v]split[a][b];[a]trim=start_frame=0:end_frame=59[a1];[b]trim=start_frame=1:end_frame=60,setpts=PTS-STARTPTS[b1];[a1][b1]psnr=stats_file=-" -f null - 2>&1`;

    const output = execSync(cmd, { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });

    // PSNR 값 추출
    const psnrValues = [];
    const lines = output.split('\n');
    for (const line of lines) {
      const match = line.match(/psnr_avg:(\d+\.?\d*)/);
      if (match) {
        psnrValues.push(parseFloat(match[1]));
      }
    }

    if (psnrValues.length === 0) {
      // 대체 방식: 전체 평균만 추출
      const avgMatch = output.match(/average:(\d+\.?\d*)/);
      if (avgMatch) {
        console.log(`  평균 PSNR: ${avgMatch[1]} dB`);
        return { name: video.name, avgPsnr: parseFloat(avgMatch[1]) };
      }
      console.log('  PSNR 값 추출 실패');
      return null;
    }

    // 통계 계산
    const avg = psnrValues.reduce((a, b) => a + b, 0) / psnrValues.length;
    const variance = psnrValues.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / psnrValues.length;
    const stdDev = Math.sqrt(variance);
    const min = Math.min(...psnrValues);
    const max = Math.max(...psnrValues);

    console.log(`  프레임 수: ${psnrValues.length}`);
    console.log(`  평균 PSNR: ${avg.toFixed(2)} dB`);
    console.log(`  표준편차: ${stdDev.toFixed(3)} dB`);
    console.log(`  범위: ${min.toFixed(2)} ~ ${max.toFixed(2)} dB (차이: ${(max - min).toFixed(2)})`);

    // 일관성 점수 (표준편차가 작을수록 좋음)
    const consistency = Math.max(0, 100 - stdDev * 50);
    console.log(`  일관성 점수: ${consistency.toFixed(1)}%`);

    return {
      name: video.name,
      desc: video.desc,
      avgPsnr: avg,
      stdDev,
      range: max - min,
      consistency
    };
  } catch (err) {
    console.log(`  분석 실패: ${err.message.substring(0, 100)}`);
    return null;
  }
}

async function main() {
  console.log('='.repeat(60));
  console.log('프레임 간 움직임 일관성 분석');
  console.log('PSNR 분산이 작을수록 = 더 부드러운 움직임');
  console.log('='.repeat(60));

  const results = [];

  for (const video of videos) {
    const result = await analyzeVideo(video);
    if (result) results.push(result);
  }

  // 결과 비교
  console.log('\n' + '='.repeat(60));
  console.log('결과 비교 (일관성 점수 기준 정렬)');
  console.log('='.repeat(60));

  results.sort((a, b) => b.consistency - a.consistency);

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    const rank = i === 0 ? '🏆' : i === 1 ? '🥈' : i === 2 ? '🥉' : '  ';
    console.log(`${rank} ${r.name.padEnd(20)} 일관성: ${r.consistency.toFixed(1)}% (분산: ${r.stdDev.toFixed(3)})`);
  }

  if (results.length > 0) {
    console.log(`\n추천: ${results[0].desc} (${results[0].name})`);
  }
}

main().catch(console.error);
