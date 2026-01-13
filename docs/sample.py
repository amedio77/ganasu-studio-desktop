from moviepy.editor import ImageClip, CompositeVideoClip


def create_pro_animation(img_path, output_path):
    duration = 5  # 5초 영상
    fps = 30

    # 1. 이미지 로드 (5초 동안 지속)
    clip = ImageClip(img_path).set_duration(duration)

    # 2. 애니메이션 정의 (시간 t에 따른 변화)
    # t: 현재 시간(초), 0에서 시작해서 duration까지 증가

    # [줌 효과] 1배에서 1.3배로 부드럽게 확대
    zoom_effect = lambda t: 1 + 0.05 * t

    # [위치 이동] 중심을 기준으로 미세하게 이동 (선택 사항)
    # clip.resize(zoom_effect)만 해도 충분히 부드럽습니다.
    animated_clip = clip.resize(zoom_effect).set_position('center')

    # 3. 최종 영상 제작
    # 배경을 검은색으로 깔아주는 CompositeVideoClip을 사용하면 더 안정적입니다.
    final_video = CompositeVideoClip([animated_clip], size=(1920, 1080))
    final_video.write_videofile(output_path, fps=fps, codec='libx264')


# 실행
create_pro_animation("your_image.jpg", "smooth_result.mp4")