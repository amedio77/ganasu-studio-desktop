#!/usr/bin/env python3
"""
MoviePy Motion Video Generator
- PIL LANCZOS interpolation으로 서브픽셀 보간 (FFmpeg zoompan 정수 픽셀 문제 해결)
- Ken Burns 효과 (zoom, pan) 구현
- ASS 자막 번인 지원
- NVIDIA NVENC GPU 가속 지원
"""

import sys
import json
import subprocess
import tempfile
import shutil
import os

# imageio-ffmpeg에서 FFmpeg 경로 가져오기 (자체 번들된 FFmpeg 사용)
try:
    import imageio_ffmpeg
    FFMPEG_PATH = imageio_ffmpeg.get_ffmpeg_exe()
    print(f"Using imageio_ffmpeg bundled FFmpeg: {FFMPEG_PATH}", file=sys.stderr)
except Exception as e:
    # 환경변수 또는 기본값 사용
    FFMPEG_PATH = os.environ.get('IMAGEIO_FFMPEG_EXE', 'ffmpeg')
    print(f"imageio_ffmpeg not available, using: {FFMPEG_PATH}", file=sys.stderr)

# MoviePy 2.x import
from moviepy import VideoClip, CompositeVideoClip, concatenate_videoclips, AudioFileClip, CompositeAudioClip

from PIL import Image
import numpy as np

# GPU 가속 설정
_nvenc_available = None
_gpu_preference = 'auto'  # 'auto', 'gpu', 'cpu'


def set_gpu_preference(preference: str):
    """GPU 사용 설정

    Args:
        preference: 'auto' (자동), 'gpu' (강제 GPU), 'cpu' (강제 CPU)
    """
    global _gpu_preference
    _gpu_preference = preference
    print(f"GPU preference set to: {preference}", file=sys.stderr)


def check_nvenc_available():
    """NVIDIA NVENC 지원 여부 확인"""
    global _nvenc_available
    if _nvenc_available is not None:
        return _nvenc_available

    try:
        result = subprocess.run(
            [FFMPEG_PATH, '-hide_banner', '-encoders'],
            capture_output=True, text=True, timeout=5
        )
        _nvenc_available = 'h264_nvenc' in result.stdout
        if _nvenc_available:
            print("GPU acceleration: NVENC available", file=sys.stderr)
        else:
            print("GPU acceleration: NVENC not available, using CPU", file=sys.stderr)
    except Exception as e:
        print(f"NVENC check failed: {e}", file=sys.stderr)
        _nvenc_available = False

    return _nvenc_available


def should_use_gpu():
    """GPU 사용 여부 결정 (사용자 설정 + 하드웨어 지원 고려)"""
    global _gpu_preference

    if _gpu_preference == 'cpu':
        print("Using CPU (user preference)", file=sys.stderr)
        return False
    elif _gpu_preference == 'gpu':
        if check_nvenc_available():
            return True
        else:
            print("GPU requested but NVENC not available, falling back to CPU", file=sys.stderr)
            return False
    else:  # auto
        return check_nvenc_available()


def get_video_codec():
    """사용할 비디오 코덱 반환"""
    return 'h264_nvenc' if should_use_gpu() else 'libx264'


def get_ffmpeg_params():
    """FFmpeg 파라미터 반환 (GPU/CPU에 따라 다름)"""
    if should_use_gpu():
        # NVENC GPU 인코딩 - 매우 빠름
        return [
            '-c:v', 'h264_nvenc',
            '-preset', 'p4',        # p1(fastest) ~ p7(slowest), p4는 균형
            '-rc', 'vbr',           # 가변 비트레이트
            '-cq', '23',            # 품질 (낮을수록 고품질, 18-28 권장)
            '-pix_fmt', 'yuv420p'
        ]
    else:
        # CPU 인코딩
        return [
            '-c:v', 'libx264',
            '-preset', 'medium',
            '-crf', '18',
            '-pix_fmt', 'yuv420p'
        ]


def create_zoom_effect(img_path, output_path, duration, fps, width, height, motion_type='zoomIn'):
    """
    이미지에 줌/팬 효과를 적용하여 비디오 생성

    Args:
        img_path: 입력 이미지 경로
        output_path: 출력 비디오 경로
        duration: 비디오 길이 (초)
        fps: 프레임 레이트
        width: 출력 너비
        height: 출력 높이
        motion_type: 모션 타입 (zoomIn, zoomOut, panLeft, panRight, panUp, panDown, zoomInPanLeft, etc.)
    """

    # 이미지 로드
    pil_img = Image.open(img_path)
    img_w, img_h = pil_img.size

    # 출력 비율 계산
    output_ratio = width / height

    # 모션 파라미터 정의
    motion_params = get_motion_params(motion_type)
    import math

    def make_frame(t):
        """각 프레임 생성 함수 - PIL LANCZOS로 서브픽셀 보간"""
        progress = t / duration
        easing = motion_params.get('easing', 'linear')

        # 기본 줌/팬 계산 (선형)
        base_zoom = motion_params['start_zoom'] + (motion_params['end_zoom'] - motion_params['start_zoom']) * progress
        base_pan_x = motion_params['start_pan_x'] + (motion_params['end_pan_x'] - motion_params['start_pan_x']) * progress
        base_pan_y = motion_params['start_pan_y'] + (motion_params['end_pan_y'] - motion_params['start_pan_y']) * progress

        # 이징 효과 적용
        if easing == 'shake':
            # 흔들림 효과: 빠른 사인파로 위치 진동
            intensity = motion_params.get('shake_intensity', 0.03)
            frequency = motion_params.get('shake_frequency', 8)
            # X, Y 방향에 다른 위상으로 흔들림 적용
            shake_x = math.sin(t * frequency * 2 * math.pi) * intensity
            shake_y = math.sin(t * frequency * 2 * math.pi + math.pi / 3) * intensity
            pan_x = base_pan_x + shake_x
            pan_y = base_pan_y + shake_y
            zoom = base_zoom

        elif easing == 'pulse':
            # 펄스 효과: 주기적으로 확대/축소
            intensity = motion_params.get('pulse_intensity', 0.15)
            frequency = motion_params.get('pulse_frequency', 2)
            pulse = (1 + math.sin(t * frequency * 2 * math.pi)) / 2  # 0~1
            zoom = base_zoom * (1 + intensity * pulse)
            pan_x = base_pan_x
            pan_y = base_pan_y

        elif easing == 'breathe':
            # 호흡 효과: 느리게 확대/축소 (부드러운 사인파)
            intensity = motion_params.get('breathe_intensity', 0.1)
            frequency = motion_params.get('breathe_frequency', 0.3)
            breathe = (1 + math.sin(t * frequency * 2 * math.pi - math.pi / 2)) / 2  # 0~1, 시작점 최소
            zoom = base_zoom * (1 + intensity * breathe)
            pan_x = base_pan_x
            pan_y = base_pan_y

        elif easing == 'float':
            # 떠다니는 효과: 부드럽게 여러 방향으로 움직임
            intensity = motion_params.get('float_intensity', 0.05)
            frequency = motion_params.get('float_frequency', 0.5)
            # 리사쥬 곡선으로 부드러운 움직임
            float_x = math.sin(t * frequency * 2 * math.pi) * intensity
            float_y = math.sin(t * frequency * 2 * math.pi * 1.3 + math.pi / 4) * intensity
            pan_x = base_pan_x + float_x
            pan_y = base_pan_y + float_y
            # 살짝 줌 변화도 추가
            zoom = base_zoom * (1 + math.sin(t * frequency * math.pi) * intensity * 0.5)

        else:  # linear (기본)
            zoom = base_zoom
            pan_x = base_pan_x
            pan_y = base_pan_y

        # 팬 값 클램핑 (0~1 범위 유지)
        pan_x = max(0.0, min(1.0, pan_x))
        pan_y = max(0.0, min(1.0, pan_y))

        # 크롭 영역 계산
        crop_w = img_w / zoom
        crop_h = crop_w / output_ratio

        # 이미지 비율 조정
        if crop_h > img_h:
            crop_h = img_h / zoom
            crop_w = crop_h * output_ratio

        # 크롭 시작 위치 (팬 효과 적용)
        max_x = img_w - crop_w
        max_y = img_h - crop_h
        crop_x = max_x * pan_x
        crop_y = max_y * pan_y

        # PIL로 크롭 및 리사이즈 (LANCZOS = 서브픽셀 보간)
        cropped = pil_img.crop((
            int(crop_x),
            int(crop_y),
            int(crop_x + crop_w),
            int(crop_y + crop_h)
        ))
        resized = cropped.resize((width, height), Image.LANCZOS)

        return np.array(resized)

    # 비디오 클립 생성 (VideoClip은 make_frame 함수를 받음)
    clip = VideoClip(make_frame, duration=duration)
    clip = clip.with_fps(fps)

    # 비디오 출력 (GPU 가속 사용)
    codec = get_video_codec()
    ffmpeg_params = get_ffmpeg_params()

    clip.write_videofile(
        output_path,
        fps=fps,
        codec=codec,
        audio=False,
        ffmpeg_params=ffmpeg_params[ffmpeg_params.index('-pix_fmt'):]  # pix_fmt만 전달
    )

    return output_path


def format_ass_time(seconds):
    """초를 ASS 시간 형식으로 변환 (H:MM:SS.CC)"""
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    cs = int((seconds % 1) * 100)
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def create_ass_subtitle(subtitles, output_path, width=1920, height=1080):
    """
    ASS 자막 파일 생성

    Args:
        subtitles: [{"text": "...", "startTime": 0.0, "endTime": 5.0}, ...]
        output_path: ASS 파일 출력 경로
        width: 비디오 너비
        height: 비디오 높이
    """
    # 해상도에 따른 폰트 크기 조정 (기본 1080p 기준)
    base_font_size = int(height * 0.07)  # 76px for 1080p
    margin_v = int(height * 0.05)  # 하단 여백

    # ASS 스타일 설명:
    # - PrimaryColour: &H00000000 = 검정 글씨
    # - BackColour: &H00FFFFFF = 하얀 배경
    # - BorderStyle: 3 = 불투명 박스 모드 (BackColour가 배경으로 사용됨)
    # - Outline: 12 = 박스 패딩 크기

    header = f"""[Script Info]
ScriptType: v4.00+
Title: Ganasu Studio Subtitles
PlayResX: {width}
PlayResY: {height}
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Malgun Gothic,{base_font_size},&H00000000,&H00000000,&H00FFFFFF,&H00FFFFFF,-1,0,0,0,100,100,0,0,3,12,0,2,50,50,{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""

    events = []
    for sub in subtitles:
        start = format_ass_time(sub['startTime'])
        end = format_ass_time(sub['endTime'])
        duration = sub['endTime'] - sub['startTime']
        text = sub['text'].replace('\n', '\\N')

        # Fade 애니메이션: 자막 길이의 10% 또는 최대 200ms
        fade_ms = min(200, int(duration * 1000 * 0.1))
        anim_tags = f"{{\\fad({fade_ms},{fade_ms})}}"

        events.append(f"Dialogue: 0,{start},{end},Default,,0,0,0,,{anim_tags}{text}")

    ass_content = header + '\n'.join(events)

    with open(output_path, 'w', encoding='utf-8') as f:
        f.write(ass_content)

    return output_path


def escape_ffmpeg_path(path):
    """
    FFmpeg 필터용 경로 이스케이프
    - 백슬래시 → 슬래시
    - 콜론, 작은따옴표, 대괄호, 세미콜론, 콤마 이스케이프
    """
    return (path
        .replace('\\', '/')
        .replace(':', '\\:')
        .replace("'", "'\\''")
        .replace('[', '\\[')
        .replace(']', '\\]')
        .replace(';', '\\;')
        .replace(',', '\\,'))


def burn_subtitles(video_path, ass_path, output_path):
    """
    FFmpeg으로 비디오에 자막 번인 (GPU 가속 지원)

    Args:
        video_path: 입력 비디오 경로
        ass_path: ASS 자막 파일 경로
        output_path: 출력 비디오 경로
    """
    # Windows 경로 이스케이프 (FFmpeg filter 문법용)
    escaped_ass = escape_ffmpeg_path(ass_path)
    fonts_dir = 'C\\:/Windows/Fonts'

    filter_str = f"ass='{escaped_ass}':fontsdir='{fonts_dir}'"

    # GPU/CPU 코덱 선택
    if check_nvenc_available():
        codec_params = ['-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', '23']
    else:
        codec_params = ['-c:v', 'libx264', '-preset', 'fast', '-crf', '18']

    cmd = [
        FFMPEG_PATH, '-y',
        '-i', video_path,
        '-vf', filter_str,
        *codec_params,
        '-c:a', 'copy',
        output_path
    ]

    print(f"Burning subtitles with FFmpeg...", file=sys.stderr)
    result = subprocess.run(cmd, capture_output=True, text=True)

    if result.returncode != 0:
        print(f"FFmpeg subtitle burn error: {result.stderr}", file=sys.stderr)
        raise RuntimeError(f"Failed to burn subtitles: {result.stderr}")

    return output_path


def get_motion_params(motion_type):
    """모션 타입에 따른 파라미터 반환

    easing 타입:
    - 'linear': 선형 보간 (기본)
    - 'shake': 빠른 흔들림 (진동)
    - 'pulse': 펄스 (확대-축소 반복)
    - 'breathe': 호흡 (느린 확대-축소)
    - 'float': 떠다니는 느낌 (부드러운 움직임)
    """
    import math

    # ========================================================================
    # 모션 강도 설정 (v2.0 - 부드러운 애니메이션을 위해 대폭 감소)
    #
    # 이전 문제: 과도한 모션 강도 (80% 줌, 100% 팬)로 인해
    #           PIL crop() 정수 좌표 한계가 더 두드러져 떨림 발생
    #
    # 해결책: 모션 강도를 대폭 줄여 프레임간 좌표 변화 최소화
    #        - 줌: 최대 15% (이전 80%)
    #        - 팬: 최대 30% (이전 100%)
    # ========================================================================
    params = {
        # === 기본 줌 효과 (부드러운 버전) ===
        'zoomIn': {
            'start_zoom': 1.0, 'end_zoom': 1.15,  # 80% → 15%로 대폭 감소
            'start_pan_x': 0.5, 'end_pan_x': 0.5,
            'start_pan_y': 0.5, 'end_pan_y': 0.5,
            'easing': 'linear'
        },
        'zoomOut': {
            'start_zoom': 1.15, 'end_zoom': 1.0,  # 80% → 15%로 대폭 감소
            'start_pan_x': 0.5, 'end_pan_x': 0.5,
            'start_pan_y': 0.5, 'end_pan_y': 0.5,
            'easing': 'linear'
        },
        # 느린 줌 (더 영화적, 미세한 움직임)
        'zoomInSlow': {
            'start_zoom': 1.0, 'end_zoom': 1.08,  # 30% → 8%로 감소
            'start_pan_x': 0.5, 'end_pan_x': 0.5,
            'start_pan_y': 0.5, 'end_pan_y': 0.5,
            'easing': 'linear'
        },
        'zoomOutSlow': {
            'start_zoom': 1.08, 'end_zoom': 1.0,  # 30% → 8%로 감소
            'start_pan_x': 0.5, 'end_pan_x': 0.5,
            'start_pan_y': 0.5, 'end_pan_y': 0.5,
            'easing': 'linear'
        },

        # === 팬 효과 (움직임 범위 대폭 축소) ===
        'panLeft': {
            'start_zoom': 1.2, 'end_zoom': 1.2,   # 1.5 → 1.2 (줌 감소)
            'start_pan_x': 0.7, 'end_pan_x': 0.3,  # 1.0→0.0을 0.7→0.3으로 (100% → 40%)
            'start_pan_y': 0.5, 'end_pan_y': 0.5,
            'easing': 'linear'
        },
        'panRight': {
            'start_zoom': 1.2, 'end_zoom': 1.2,   # 1.5 → 1.2
            'start_pan_x': 0.3, 'end_pan_x': 0.7,  # 0.0→1.0을 0.3→0.7으로
            'start_pan_y': 0.5, 'end_pan_y': 0.5,
            'easing': 'linear'
        },
        'panUp': {
            'start_zoom': 1.2, 'end_zoom': 1.2,   # 1.5 → 1.2
            'start_pan_x': 0.5, 'end_pan_x': 0.5,
            'start_pan_y': 0.7, 'end_pan_y': 0.3,  # 1.0→0.0을 0.7→0.3으로
            'easing': 'linear'
        },
        'panDown': {
            'start_zoom': 1.2, 'end_zoom': 1.2,   # 1.5 → 1.2
            'start_pan_x': 0.5, 'end_pan_x': 0.5,
            'start_pan_y': 0.3, 'end_pan_y': 0.7,  # 0.0→1.0을 0.3→0.7으로
            'easing': 'linear'
        },

        # === Ken Burns 효과 (다큐멘터리 스타일, 미세하게 조정) ===
        'kenBurnsLeftUp': {
            'start_zoom': 1.0, 'end_zoom': 1.12,   # 1.4 → 1.12 (40% → 12%)
            'start_pan_x': 0.6, 'end_pan_x': 0.4,  # 0.7→0.3을 0.6→0.4로 (40% → 20%)
            'start_pan_y': 0.6, 'end_pan_y': 0.4,
            'easing': 'linear'
        },
        'kenBurnsRightDown': {
            'start_zoom': 1.0, 'end_zoom': 1.12,   # 1.4 → 1.12
            'start_pan_x': 0.4, 'end_pan_x': 0.6,  # 0.3→0.7을 0.4→0.6으로
            'start_pan_y': 0.4, 'end_pan_y': 0.6,
            'easing': 'linear'
        },

        # === 복합 줌+팬 효과 (대폭 축소) ===
        'zoomInPanLeft': {
            'start_zoom': 1.0, 'end_zoom': 1.15,   # 1.8 → 1.15
            'start_pan_x': 0.65, 'end_pan_x': 0.35, # 1.0→0.0을 0.65→0.35로 (100% → 30%)
            'start_pan_y': 0.45, 'end_pan_y': 0.55,
            'easing': 'linear'
        },
        'zoomInPanRight': {
            'start_zoom': 1.0, 'end_zoom': 1.15,   # 1.8 → 1.15
            'start_pan_x': 0.35, 'end_pan_x': 0.65, # 0.0→1.0을 0.35→0.65로
            'start_pan_y': 0.55, 'end_pan_y': 0.45,
            'easing': 'linear'
        },
        'zoomOutPanLeft': {
            'start_zoom': 1.15, 'end_zoom': 1.0,   # 1.8 → 1.15
            'start_pan_x': 0.6, 'end_pan_x': 0.4,
            'start_pan_y': 0.4, 'end_pan_y': 0.6,
            'easing': 'linear'
        },
        'zoomOutPanRight': {
            'start_zoom': 1.15, 'end_zoom': 1.0,   # 1.8 → 1.15
            'start_pan_x': 0.4, 'end_pan_x': 0.6,
            'start_pan_y': 0.6, 'end_pan_y': 0.4,
            'easing': 'linear'
        },

        # === 특수 효과 (진동/펄스) - 강도 감소 버전 ===
        # shake: 빠른 흔들림 효과 (긴장감, 충격)
        'shake': {
            'start_zoom': 1.15, 'end_zoom': 1.15,  # 1.3 → 1.15
            'start_pan_x': 0.5, 'end_pan_x': 0.5,
            'start_pan_y': 0.5, 'end_pan_y': 0.5,
            'easing': 'shake',
            'shake_intensity': 0.015,  # 0.03 → 0.015 (50% 감소)
            'shake_frequency': 6       # 8 → 6 (느리게)
        },
        # pulse: 펄스 효과 (심장 박동, 강조)
        'pulse': {
            'start_zoom': 1.1, 'end_zoom': 1.1,   # 1.2 → 1.1
            'start_pan_x': 0.5, 'end_pan_x': 0.5,
            'start_pan_y': 0.5, 'end_pan_y': 0.5,
            'easing': 'pulse',
            'pulse_intensity': 0.08,   # 0.15 → 0.08 (약 50% 감소)
            'pulse_frequency': 1.5     # 2 → 1.5 (느리게)
        },
        # breathe: 호흡 효과 (평화로움, 명상)
        'breathe': {
            'start_zoom': 1.05, 'end_zoom': 1.05,  # 1.1 → 1.05
            'start_pan_x': 0.5, 'end_pan_x': 0.5,
            'start_pan_y': 0.5, 'end_pan_y': 0.5,
            'easing': 'breathe',
            'breathe_intensity': 0.05,  # 0.1 → 0.05 (50% 감소)
            'breathe_frequency': 0.25   # 0.3 → 0.25 (더 느리게)
        },
        # float: 떠다니는 효과 (꿈결, 판타지)
        'float': {
            'start_zoom': 1.1, 'end_zoom': 1.1,   # 1.2 → 1.1
            'start_pan_x': 0.5, 'end_pan_x': 0.5,
            'start_pan_y': 0.5, 'end_pan_y': 0.5,
            'easing': 'float',
            'float_intensity': 0.025,   # 0.05 → 0.025 (50% 감소)
            'float_frequency': 0.4      # 0.5 → 0.4 (느리게)
        },
        # rotate: 회전 효과 (혼란, 전환점) - 줌+팬으로 유사 구현
        'rotate': {
            'start_zoom': 1.0, 'end_zoom': 1.15,  # 1.5 → 1.15
            'start_pan_x': 0.4, 'end_pan_x': 0.6, # 0.3→0.7을 0.4→0.6으로
            'start_pan_y': 0.4, 'end_pan_y': 0.6,
            'easing': 'float',
            'float_intensity': 0.04,    # 0.08 → 0.04 (50% 감소)
            'float_frequency': 0.6      # 0.8 → 0.6 (느리게)
        },
        # tiltShift: 미니어처 효과 - 느린 줌으로 유사 구현
        'tiltShift': {
            'start_zoom': 1.0, 'end_zoom': 1.15,  # 1.6 → 1.15
            'start_pan_x': 0.5, 'end_pan_x': 0.5,
            'start_pan_y': 0.55, 'end_pan_y': 0.45,  # 0.6→0.4를 0.55→0.45로
            'easing': 'linear'
        },

        # === 정적 ===
        'static': {
            'start_zoom': 1.0, 'end_zoom': 1.0,
            'start_pan_x': 0.5, 'end_pan_x': 0.5,
            'start_pan_y': 0.5, 'end_pan_y': 0.5,
            'easing': 'linear'
        }
    }
    return params.get(motion_type, params['zoomIn'])


def process_scenes(scenes_json, output_path, fps=30, width=1920, height=1080):
    """
    여러 씬을 처리하여 하나의 비디오로 연결 (오디오 + 자막 포함)

    Args:
        scenes_json: JSON 문자열 - [{"imagePath": "...", "duration": 5, "motionType": "zoomIn", "audioPath": "...", "subtitles": [...]}, ...]
        output_path: 최종 출력 비디오 경로
        fps: 프레임 레이트
        width: 출력 너비
        height: 출력 높이
    """
    scenes = json.loads(scenes_json)
    clips = []
    audio_clips = []
    all_subtitles = []  # 전체 자막 수집
    current_time = 0
    total_scenes = len(scenes)

    for i, scene in enumerate(scenes):
        img_path = scene['imagePath']
        duration = scene.get('duration', 5)
        motion_type = scene.get('motionType', 'zoomIn')
        # 사용자 정의 모션 강도/주파수 (UI에서 전달)
        custom_intensity = scene.get('motionIntensity')
        custom_frequency = scene.get('motionFrequency')

        # 진행률 출력 (JSON 형식으로 stdout에 출력)
        progress = int((i / total_scenes) * 50)  # 씬 처리는 0-50%
        print(json.dumps({"progress": progress, "stage": f"씬 {i+1}/{total_scenes} 처리 중..."}), flush=True)
        print(f"Processing scene {i+1}/{total_scenes}: {motion_type}", file=sys.stderr)
        if custom_intensity is not None or custom_frequency is not None:
            print(f"  Custom motion params: intensity={custom_intensity}, frequency={custom_frequency}", file=sys.stderr)

        # 각 씬에 대한 make_frame 함수 생성
        pil_img = Image.open(img_path)
        img_w, img_h = pil_img.size
        output_ratio = width / height
        motion_params = get_motion_params(motion_type)

        # ====================================================================
        # 2x 업스케일 기법 (서브픽셀 정밀도 향상)
        #
        # 문제: PIL crop()은 정수 좌표만 지원하여 프레임간 1픽셀 점프 발생
        # 해결: 이미지를 2배로 업스케일하여 좌표 정밀도를 2배로 향상
        #       (4x는 메모리 사용량 문제로 2x 선택)
        #
        # 예시: 원본 1920x1080 → 업스케일 3840x2160
        #       원본에서 0.5픽셀 이동 = 업스케일에서 1픽셀 이동 (정수)
        # ====================================================================
        UPSCALE_FACTOR = 2
        upscaled_img = pil_img.resize(
            (img_w * UPSCALE_FACTOR, img_h * UPSCALE_FACTOR),
            Image.LANCZOS
        )
        upscaled_w = img_w * UPSCALE_FACTOR
        upscaled_h = img_h * UPSCALE_FACTOR

        # 원본 이미지 참조 해제 (메모리 최적화)
        del pil_img

        # 사용자 정의 강도/주파수 적용 (기본값 오버라이드)
        if custom_intensity is not None:
            # 특수 효과의 경우 해당 파라미터 오버라이드
            if 'shake_intensity' in motion_params:
                motion_params['shake_intensity'] = custom_intensity
            elif 'pulse_intensity' in motion_params:
                motion_params['pulse_intensity'] = custom_intensity
            elif 'breathe_intensity' in motion_params:
                motion_params['breathe_intensity'] = custom_intensity
            elif 'float_intensity' in motion_params:
                motion_params['float_intensity'] = custom_intensity
            else:
                # 줌 효과의 경우 줌 배율 조정 (intensity = 줌 증가량)
                base_zoom = 1.0
                if motion_type.startswith('zoomIn'):
                    motion_params['end_zoom'] = base_zoom + custom_intensity
                elif motion_type.startswith('zoomOut'):
                    motion_params['start_zoom'] = base_zoom + custom_intensity
                elif motion_type.startswith('kenBurns'):
                    motion_params['end_zoom'] = base_zoom + custom_intensity
                elif motion_type == 'tiltShift':
                    motion_params['end_zoom'] = base_zoom + custom_intensity

        if custom_frequency is not None:
            # 특수 효과의 주파수 오버라이드
            if 'shake_frequency' in motion_params:
                motion_params['shake_frequency'] = custom_frequency
            elif 'pulse_frequency' in motion_params:
                motion_params['pulse_frequency'] = custom_frequency
            elif 'breathe_frequency' in motion_params:
                motion_params['breathe_frequency'] = custom_frequency
            elif 'float_frequency' in motion_params:
                motion_params['float_frequency'] = custom_frequency

        def make_frame_for_scene(upscaled_img, upscaled_w, upscaled_h, original_w, original_h, output_ratio, motion_params, duration, upscale_factor):
            """
            프레임 생성 함수 (2x 업스케일 서브픽셀 정밀도 적용)

            Args:
                upscaled_img: 2x 업스케일된 PIL 이미지
                upscaled_w, upscaled_h: 업스케일된 이미지 크기
                original_w, original_h: 원본 이미지 크기 (좌표 계산용)
                output_ratio: 출력 종횡비
                motion_params: 모션 파라미터
                duration: 씬 지속 시간
                upscale_factor: 업스케일 배율 (기본 2)
            """
            import math
            def make_frame(t):
                progress = t / duration
                easing = motion_params.get('easing', 'linear')

                # 기본 줌/팬 계산 (선형)
                base_zoom = motion_params['start_zoom'] + (motion_params['end_zoom'] - motion_params['start_zoom']) * progress
                base_pan_x = motion_params['start_pan_x'] + (motion_params['end_pan_x'] - motion_params['start_pan_x']) * progress
                base_pan_y = motion_params['start_pan_y'] + (motion_params['end_pan_y'] - motion_params['start_pan_y']) * progress

                # 이징 효과 적용
                if easing == 'shake':
                    # 흔들림 효과: 빠른 사인파로 위치 진동
                    intensity = motion_params.get('shake_intensity', 0.03)
                    frequency = motion_params.get('shake_frequency', 8)
                    shake_x = math.sin(t * frequency * 2 * math.pi) * intensity
                    shake_y = math.sin(t * frequency * 2 * math.pi + math.pi / 3) * intensity
                    pan_x = base_pan_x + shake_x
                    pan_y = base_pan_y + shake_y
                    zoom = base_zoom

                elif easing == 'pulse':
                    # 펄스 효과: 주기적으로 확대/축소
                    intensity = motion_params.get('pulse_intensity', 0.15)
                    frequency = motion_params.get('pulse_frequency', 2)
                    pulse = (1 + math.sin(t * frequency * 2 * math.pi)) / 2
                    zoom = base_zoom * (1 + intensity * pulse)
                    pan_x = base_pan_x
                    pan_y = base_pan_y

                elif easing == 'breathe':
                    # 호흡 효과: 느리게 확대/축소
                    intensity = motion_params.get('breathe_intensity', 0.1)
                    frequency = motion_params.get('breathe_frequency', 0.3)
                    breathe = (1 + math.sin(t * frequency * 2 * math.pi - math.pi / 2)) / 2
                    zoom = base_zoom * (1 + intensity * breathe)
                    pan_x = base_pan_x
                    pan_y = base_pan_y

                elif easing == 'float':
                    # 떠다니는 효과: 리사쥬 곡선으로 부드러운 움직임
                    intensity = motion_params.get('float_intensity', 0.05)
                    frequency = motion_params.get('float_frequency', 0.5)
                    float_x = math.sin(t * frequency * 2 * math.pi) * intensity
                    float_y = math.sin(t * frequency * 2 * math.pi * 1.3 + math.pi / 4) * intensity
                    pan_x = base_pan_x + float_x
                    pan_y = base_pan_y + float_y
                    zoom = base_zoom * (1 + math.sin(t * frequency * math.pi) * intensity * 0.5)

                else:  # linear (기본)
                    zoom = base_zoom
                    pan_x = base_pan_x
                    pan_y = base_pan_y

                # 팬 값 클램핑 (0~1 범위 유지)
                pan_x = max(0.0, min(1.0, pan_x))
                pan_y = max(0.0, min(1.0, pan_y))

                # ============================================================
                # 업스케일 서브픽셀 정밀 crop
                #
                # 원본 좌표로 crop 영역을 계산한 후, 업스케일 배율을 곱하여
                # 업스케일된 이미지에서 crop. 이를 통해 서브픽셀 정밀도 확보.
                #
                # 예: 원본에서 crop_x = 100.3이면
                #     업스케일(2x)에서 crop_x = 200.6 → int(200.6) = 200
                #     원본에서 int(100.3) = 100과 비교하면 0.6픽셀 차이 보존
                # ============================================================

                # 원본 이미지 기준으로 crop 영역 계산 (float 유지)
                crop_w = original_w / zoom
                crop_h = crop_w / output_ratio
                if crop_h > original_h:
                    crop_h = original_h / zoom
                    crop_w = crop_h * output_ratio

                max_x = original_w - crop_w
                max_y = original_h - crop_h
                crop_x = max_x * pan_x
                crop_y = max_y * pan_y

                # 업스케일 좌표로 변환 (서브픽셀 정밀도 확보)
                up_crop_x = crop_x * upscale_factor
                up_crop_y = crop_y * upscale_factor
                up_crop_w = crop_w * upscale_factor
                up_crop_h = crop_h * upscale_factor

                # 업스케일된 이미지에서 crop
                cropped = upscaled_img.crop((
                    int(up_crop_x), int(up_crop_y),
                    int(up_crop_x + up_crop_w), int(up_crop_y + up_crop_h)
                ))

                # 최종 출력 크기로 리사이즈 (LANCZOS로 고품질 다운스케일)
                resized = cropped.resize((width, height), Image.LANCZOS)
                return np.array(resized)
            return make_frame

        clip = VideoClip(
            make_frame_for_scene(upscaled_img, upscaled_w, upscaled_h, img_w, img_h, output_ratio, motion_params, duration, UPSCALE_FACTOR),
            duration=duration
        )
        clip = clip.with_fps(fps)
        clips.append(clip)

        # 자막 및 오디오 처리 (각 자막별로 오디오 처리)
        subtitles = scene.get('subtitles', [])
        if subtitles:
            subtitle_offset = current_time
            collected_count = 0
            audio_count = 0
            print(f"  Processing {len(subtitles)} subtitles, scene starts at {current_time}s", file=sys.stderr)
            for sub in subtitles:
                text = sub.get('text', '').strip()
                if not text:  # 빈 자막 스킵
                    continue
                # duration이 None이거나 0이면 기본값 사용
                sub_duration = sub.get('duration') or (duration / len(subtitles))

                # 자막 수집
                all_subtitles.append({
                    'text': text,
                    'startTime': subtitle_offset,
                    'endTime': subtitle_offset + sub_duration
                })
                collected_count += 1

                # 자막별 오디오 처리
                sub_audio_path = sub.get('audioPath')
                print(f"    Subtitle '{text[:20]}...' audioPath: {sub_audio_path}", file=sys.stderr)
                if sub_audio_path and os.path.exists(sub_audio_path):
                    try:
                        audio_clip = AudioFileClip(sub_audio_path)
                        original_duration = audio_clip.duration
                        print(f"    Audio loaded: duration={original_duration}s, sub_duration={sub_duration}s", file=sys.stderr)

                        # 오디오 길이가 자막 길이보다 길면 자름
                        if audio_clip.duration > sub_duration:
                            audio_clip = audio_clip.subclipped(0, sub_duration)
                            print(f"    Audio clipped to {sub_duration}s", file=sys.stderr)

                        # 시작 시간 설정 (중요: with_start는 새 클립 반환)
                        audio_clip = audio_clip.with_start(subtitle_offset)
                        print(f"    Audio start set to {subtitle_offset}s, final duration: {audio_clip.duration}s", file=sys.stderr)

                        audio_clips.append(audio_clip)
                        audio_count += 1
                    except Exception as e:
                        print(f"  Audio error for subtitle: {e}", file=sys.stderr)
                        import traceback
                        traceback.print_exc(file=sys.stderr)
                else:
                    if sub_audio_path:
                        print(f"    Audio file not found: {sub_audio_path}", file=sys.stderr)

                subtitle_offset += sub_duration

            if collected_count > 0:
                print(f"  Subtitles: {collected_count}, Audio: {audio_count}", file=sys.stderr)

        current_time += duration

    # 클립 연결
    print(json.dumps({"progress": 50, "stage": "클립 연결 중..."}), flush=True)
    final = concatenate_videoclips(clips, method='compose')

    # 오디오 합성
    if audio_clips:
        print(json.dumps({"progress": 60, "stage": "오디오 합성 중..."}), flush=True)
        print(f"Creating CompositeAudioClip with {len(audio_clips)} clips", file=sys.stderr)
        for idx, ac in enumerate(audio_clips):
            print(f"  Audio clip {idx}: start={ac.start}s, duration={ac.duration}s, end={ac.end}s", file=sys.stderr)

        final_audio = CompositeAudioClip(audio_clips)
        print(f"CompositeAudioClip created: duration={final_audio.duration}s", file=sys.stderr)

        # 비디오 길이와 오디오 길이 확인
        print(f"Video duration: {final.duration}s, Audio duration: {final_audio.duration}s", file=sys.stderr)

        final = final.with_audio(final_audio)
        print(f"Audio attached to video. Has audio: {final.audio is not None}", file=sys.stderr)
        print(f"Audio tracks merged: {len(audio_clips)}", file=sys.stderr)
    else:
        print(f"No audio clips to merge", file=sys.stderr)

    # 자막이 있으면 임시 파일로 출력 후 자막 번인
    has_subtitles = len(all_subtitles) > 0

    if has_subtitles:
        # 임시 비디오 파일 경로 (확장자 안전하게 처리)
        base, ext = os.path.splitext(output_path)
        temp_video = f"{base}_temp_no_sub{ext}"
        final_output = output_path
    else:
        temp_video = output_path
        final_output = output_path

    # 비디오 출력 (GPU 가속 사용)
    total_sec = int(final.duration)
    codec = get_video_codec()
    codec_name = "NVENC GPU" if should_use_gpu() else "CPU"
    print(json.dumps({"progress": 70, "stage": f"{codec_name} 인코딩 시작... (총 {total_sec}초)"}), flush=True)

    # 오디오 코덱 설정 (오디오가 있으면 aac 사용)
    has_audio = final.audio is not None
    audio_codec_to_use = 'aac' if has_audio else None
    print(f"Writing video: codec={codec}, audio_codec={audio_codec_to_use}, has_audio={has_audio}", file=sys.stderr)
    print(f"Output path: {temp_video}", file=sys.stderr)

    final.write_videofile(
        temp_video,
        fps=fps,
        codec=codec,
        audio_codec=audio_codec_to_use,
        ffmpeg_params=['-pix_fmt', 'yuv420p']
    )

    print(json.dumps({"progress": 85, "stage": "인코딩 완료"}), flush=True)

    # 자막 번인
    if has_subtitles:
        print(json.dumps({"progress": 87, "stage": f"자막 번인 중... ({len(all_subtitles)}개)"}), flush=True)

        # ASS 자막 파일 생성 (확장자 안전하게 처리)
        base, _ = os.path.splitext(output_path)
        ass_path = f"{base}_subtitle.ass"
        create_ass_subtitle(all_subtitles, ass_path, width, height)
        print(f"ASS subtitle created: {ass_path}", file=sys.stderr)

        # FFmpeg으로 자막 번인
        try:
            burn_subtitles(temp_video, ass_path, final_output)
            print(f"Subtitles burned successfully", file=sys.stderr)

            # 임시 파일 정리
            if os.path.exists(temp_video) and temp_video != final_output:
                os.remove(temp_video)
            if os.path.exists(ass_path):
                os.remove(ass_path)
        except Exception as e:
            print(f"Subtitle burn failed, using video without subtitles: {e}", file=sys.stderr)
            # 실패 시 임시 비디오를 최종 출력으로 이동 (크로스 파일시스템 안전)
            if temp_video != final_output:
                shutil.move(temp_video, final_output)

    print(json.dumps({"progress": 95, "stage": "마무리 중..."}), flush=True)

    return final_output


if __name__ == '__main__':
    """
    CLI 인터페이스

    단일 이미지:
        python motion_generator.py single <img_path> <output_path> <duration> <fps> <width> <height> <motion_type>

    여러 씬:
        python motion_generator.py batch '<scenes_json>' <output_path> <fps> <width> <height>
    """
    if len(sys.argv) < 2:
        print("Usage: python motion_generator.py <mode> <args...>", file=sys.stderr)
        sys.exit(1)

    mode = sys.argv[1]

    if mode == 'single':
        if len(sys.argv) < 9:
            print("Usage: python motion_generator.py single <img_path> <output_path> <duration> <fps> <width> <height> <motion_type>", file=sys.stderr)
            sys.exit(1)

        img_path = sys.argv[2]
        output_path = sys.argv[3]
        duration = float(sys.argv[4])
        fps = int(sys.argv[5])
        width = int(sys.argv[6])
        height = int(sys.argv[7])
        motion_type = sys.argv[8]

        result = create_zoom_effect(img_path, output_path, duration, fps, width, height, motion_type)
        print(json.dumps({"success": True, "output": result}))

    elif mode == 'batch':
        if len(sys.argv) < 6:
            print("Usage: python motion_generator.py batch '<scenes_json>' <output_path> <fps> <width> <height> [gpu_mode]", file=sys.stderr)
            sys.exit(1)

        scenes_json = sys.argv[2]
        output_path = sys.argv[3]
        fps = int(sys.argv[4])
        width = int(sys.argv[5])
        height = int(sys.argv[6])

        # GPU 모드 설정 (선택적 인자)
        if len(sys.argv) >= 8:
            gpu_mode = sys.argv[7]  # 'auto', 'gpu', 'cpu'
            set_gpu_preference(gpu_mode)

        result = process_scenes(scenes_json, output_path, fps, width, height)
        print(json.dumps({"success": True, "output": result}))

    elif mode == 'batch-file':
        # 파일에서 씬 데이터 읽기 (Windows 명령줄 길이 제한 회피)
        if len(sys.argv) < 6:
            print("Usage: python motion_generator.py batch-file <scenes_json_file> <output_path> <fps> <width> <height> [gpu_mode]", file=sys.stderr)
            sys.exit(1)

        scenes_file = sys.argv[2]
        output_path = sys.argv[3]
        fps = int(sys.argv[4])
        width = int(sys.argv[5])
        height = int(sys.argv[6])

        # GPU 모드 설정 (선택적 인자)
        if len(sys.argv) >= 8:
            gpu_mode = sys.argv[7]  # 'auto', 'gpu', 'cpu'
            set_gpu_preference(gpu_mode)

        # JSON 파일에서 씬 데이터 읽기
        print(f"Reading scenes from file: {scenes_file}", file=sys.stderr)
        with open(scenes_file, 'r', encoding='utf-8') as f:
            scenes_json = f.read()

        result = process_scenes(scenes_json, output_path, fps, width, height)
        print(json.dumps({"success": True, "output": result}))

        # 임시 파일 삭제
        try:
            os.remove(scenes_file)
            print(f"Cleaned up temp file: {scenes_file}", file=sys.stderr)
        except Exception as e:
            print(f"Failed to cleanup temp file: {e}", file=sys.stderr)

    else:
        print(f"Unknown mode: {mode}", file=sys.stderr)
        sys.exit(1)
