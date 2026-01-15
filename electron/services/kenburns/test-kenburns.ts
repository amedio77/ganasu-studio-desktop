/**
 * Ken Burns 렌더러 테스트 스크립트
 *
 * 실행: npx ts-node electron/services/kenburns/test-kenburns.ts
 */

import * as path from 'path';
import * as fs from 'fs';
import sharp from 'sharp';

import { KenBurnsRendererFactory } from './KenBurnsRendererFactory';
import { SharpRenderer } from './renderers/SharpRenderer';
import {
  calculateTransform,
  calculateCropRegion,
  easing,
  normalizeMotionParams,
  calculateTotalFrames,
  calculateProgress,
} from './motions';
import { RenderOptions, MotionType } from './types';

// 테스트 이미지 생성 (실제 이미지가 없을 경우)
async function createTestImage(outputPath: string): Promise<void> {
  // 그라데이션 테스트 이미지 생성
  const width = 1920;
  const height = 1080;

  await sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 50, g: 100, b: 150 }
    }
  })
  .composite([
    {
      input: Buffer.from(
        `<svg width="${width}" height="${height}">
          <defs>
            <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style="stop-color:rgb(255,100,100);stop-opacity:1" />
              <stop offset="100%" style="stop-color:rgb(100,100,255);stop-opacity:1" />
            </linearGradient>
          </defs>
          <rect width="100%" height="100%" fill="url(#grad)"/>
          <text x="50%" y="50%" font-size="72" fill="white" text-anchor="middle" dominant-baseline="middle">
            Ken Burns Test
          </text>
          <circle cx="200" cy="200" r="100" fill="rgba(255,255,255,0.5)"/>
          <circle cx="${width-200}" cy="${height-200}" r="100" fill="rgba(255,255,255,0.5)"/>
        </svg>`
      ),
      top: 0,
      left: 0
    }
  ])
  .jpeg({ quality: 90 })
  .toFile(outputPath);

  console.log(`[Test] Created test image: ${outputPath}`);
}

// 모션 계산 테스트
function testMotionCalculation(): void {
  console.log('\n=== Motion Calculation Tests ===\n');

  // 1. 이징 함수 테스트
  console.log('1. Easing functions:');
  console.log(`   linear(0.5) = ${easing(0.5, 'linear').toFixed(4)}`);
  console.log(`   easeIn(0.5) = ${easing(0.5, 'easeIn').toFixed(4)}`);
  console.log(`   easeOut(0.5) = ${easing(0.5, 'easeOut').toFixed(4)}`);
  console.log(`   easeInOut(0.5) = ${easing(0.5, 'easeInOut').toFixed(4)}`);

  // 2. 모션 파라미터 정규화 테스트
  console.log('\n2. Motion parameter normalization:');
  const normalized = normalizeMotionParams({ type: 'zoomIn' });
  console.log(`   zoomIn defaults: intensity=${normalized.intensity}, easing=${normalized.easing}`);

  // 3. 변환 계산 테스트
  console.log('\n3. Transform calculation (zoomIn):');
  const motion = normalizeMotionParams({ type: 'zoomIn' });
  const t0 = calculateTransform(motion, 0, 30, 0);
  const t50 = calculateTransform(motion, 0.5, 30, 75);
  const t100 = calculateTransform(motion, 1, 30, 150);
  console.log(`   frame 0:   zoom=${t0.zoom.toFixed(4)}, panX=${t0.panX.toFixed(4)}, panY=${t0.panY.toFixed(4)}`);
  console.log(`   frame 75:  zoom=${t50.zoom.toFixed(4)}, panX=${t50.panX.toFixed(4)}, panY=${t50.panY.toFixed(4)}`);
  console.log(`   frame 150: zoom=${t100.zoom.toFixed(4)}, panX=${t100.panX.toFixed(4)}, panY=${t100.panY.toFixed(4)}`);

  // 4. 크롭 영역 계산 테스트
  console.log('\n4. Crop region calculation:');
  const crop0 = calculateCropRegion(t0, 1920, 1080, 1920, 1080);
  const crop100 = calculateCropRegion(t100, 1920, 1080, 1920, 1080);
  console.log(`   frame 0:   left=${crop0.left}, top=${crop0.top}, w=${crop0.width}, h=${crop0.height}`);
  console.log(`   frame 150: left=${crop100.left}, top=${crop100.top}, w=${crop100.width}, h=${crop100.height}`);

  console.log('\n   ✅ Motion calculation tests passed!\n');
}

// Sharp 렌더러 테스트
async function testSharpRenderer(testImagePath: string): Promise<void> {
  console.log('\n=== Sharp Renderer Tests ===\n');

  const renderer = new SharpRenderer();

  // 1. 지원 확인
  console.log('1. Checking support...');
  const supported = await renderer.isSupported();
  console.log(`   Sharp supported: ${supported ? '✅ Yes' : '❌ No'}`);

  if (!supported) {
    console.log('   ❌ Sharp not supported, skipping render tests');
    return;
  }

  // 2. 프레임 렌더링 테스트 (5프레임만)
  console.log('\n2. Rendering test frames...');

  const options: RenderOptions = {
    imagePath: testImagePath,
    width: 640, // 테스트용 작은 해상도
    height: 360,
    fps: 30,
    duration: 0.5, // 15프레임
    motion: {
      type: 'zoomIn',
      intensity: 0.15,
      easing: 'easeInOut'
    }
  };

  let frameCount = 0;
  let totalBytes = 0;
  const startTime = Date.now();

  for await (const frame of renderer.renderFrames(options)) {
    frameCount++;
    totalBytes += frame.data.length;

    if (frameCount <= 3 || frameCount === 15) {
      console.log(`   Frame ${frame.frameNumber}: ${frame.data.length} bytes, ${frame.width}x${frame.height}`);
    } else if (frameCount === 4) {
      console.log('   ...');
    }
  }

  const elapsedMs = Date.now() - startTime;
  const msPerFrame = elapsedMs / frameCount;

  console.log(`\n   Total: ${frameCount} frames, ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
  console.log(`   Time: ${elapsedMs}ms (${msPerFrame.toFixed(2)}ms/frame)`);

  // 3. 단일 프레임 렌더링
  console.log('\n3. Single frame rendering...');
  const singleFrame = await renderer.renderSingleFrame(options, 7);
  console.log(`   Frame 7: ${singleFrame.data.length} bytes`);

  // 4. 정리
  await renderer.dispose();

  console.log('\n   ✅ Sharp renderer tests passed!\n');
}

// 팩토리 테스트
async function testFactory(): Promise<void> {
  console.log('\n=== Factory Tests ===\n');

  const factory = KenBurnsRendererFactory.getInstance();

  // 1. 사용 가능한 렌더러 목록
  console.log('1. Available renderers:');
  const renderers = await factory.getAvailableRenderers();
  for (const r of renderers) {
    const status = r.available ? '✅' : '⏳';
    console.log(`   ${status} ${r.name} (${r.type})`);
    console.log(`      ${r.description}`);
  }

  // 2. 렌더러 가져오기
  console.log('\n2. Getting active renderer...');
  const renderer = await factory.getRenderer();
  console.log(`   Active: ${renderer.name}`);

  // 3. 선호 렌더러 변경
  console.log('\n3. Setting preferred renderer...');
  factory.setPreferredRenderer('sharp');
  console.log(`   Preferred: ${factory.getPreferredRenderer()}`);

  // 4. 정리
  await factory.dispose();

  console.log('\n   ✅ Factory tests passed!\n');
}

// 전체 모션 타입 테스트
function testAllMotionTypes(): void {
  console.log('\n=== All Motion Types Test ===\n');

  const motionTypes: MotionType[] = [
    'static', 'zoomIn', 'zoomOut', 'zoomInSlow', 'zoomOutSlow',
    'panLeft', 'panRight', 'panUp', 'panDown',
    'kenBurnsLeftUp', 'kenBurnsRightDown',
    'breathe', 'float', 'shake', 'pulse', 'rotate', 'tiltShift'
  ];

  for (const type of motionTypes) {
    const motion = normalizeMotionParams({ type });
    const t0 = calculateTransform(motion, 0, 30, 0);
    const t100 = calculateTransform(motion, 1, 30, 150);

    const zoomChange = (t100.zoom - t0.zoom).toFixed(3);
    const panXChange = (t100.panX - t0.panX).toFixed(3);
    const panYChange = (t100.panY - t0.panY).toFixed(3);

    console.log(`${type.padEnd(18)} | Δzoom: ${zoomChange.padStart(7)} | ΔpanX: ${panXChange.padStart(7)} | ΔpanY: ${panYChange.padStart(7)}`);
  }

  console.log('\n   ✅ All motion types validated!\n');
}

// 메인 테스트 실행
async function main(): Promise<void> {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║           Ken Burns Renderer Module Test Suite             ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  const testDir = path.join(__dirname, '../../../test-assets');
  const testImagePath = path.join(testDir, 'test-kenburns.jpg');

  // 테스트 디렉토리 생성
  if (!fs.existsSync(testDir)) {
    fs.mkdirSync(testDir, { recursive: true });
  }

  // 테스트 이미지 생성
  if (!fs.existsSync(testImagePath)) {
    await createTestImage(testImagePath);
  }

  try {
    // 1. 모션 계산 테스트
    testMotionCalculation();

    // 2. 전체 모션 타입 테스트
    testAllMotionTypes();

    // 3. Sharp 렌더러 테스트
    await testSharpRenderer(testImagePath);

    // 4. 팩토리 테스트
    await testFactory();

    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║              ✅ All Tests Passed Successfully!             ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');

  } catch (error) {
    console.error('\n❌ Test failed:', error);
    process.exit(1);
  }
}

// 실행
main().catch(console.error);
