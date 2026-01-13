# Motion Animation Stuttering - Root Cause Analysis

**Date**: 2026-01-11
**Status**: Analysis Complete
**Priority**: Critical

---

## 1. Problem Statement

**Symptom**: Scene animations are stuttering/jerky ("뚝뚝 끊김")

**Duration**: Multiple fix attempts over extended period with no resolution

---

## 2. Root Cause: FFmpeg Bug #4298

### 2.1 The Core Issue

FFmpeg's `zoompan` filter has a **fundamental limitation**:
- It uses **integer pixel coordinates only**
- Any fractional x/y values are **rounded up or down**
- This causes **uneven motion** and visible "jumps"

Source: [DataRecoveryUnion - FFmpeg smooth zoompan](https://www.datarecoveryunion.com/video-ffmpeg-smooth-zoompan-with-no-jiggle/)

> "Basically, the filter is rounding the values from the x and y expressions, which may be either rounded up or down."

### 2.2 Technical Explanation

For a 5-second clip at 30fps (150 frames) with slow pan:
```
Frame 0-29:   x = 100.0 → rounded to 100
Frame 30-59:  x = 100.7 → rounded to 101  ← 1 pixel JUMP!
Frame 60-89:  x = 101.4 → rounded to 101  ← no movement
Frame 90-119: x = 102.1 → rounded to 102  ← 1 pixel JUMP!
```

This irregular pattern creates the "stuttering" effect.

---

## 3. Industry-Standard Solution

### 3.1 The Fix: Upscale to 8000px Before zoompan

All major sources agree on the same solution:

| Source | Recommendation |
|--------|----------------|
| [Bannerbear](https://www.bannerbear.com/blog/how-to-do-a-ken-burns-style-effect-with-ffmpeg/) | `scale=8000:-1` before zoompan |
| [mko.re](https://mko.re/blog/ken-burns-ffmpeg/) | "scaling the image to 8,000 pixels wide" |
| [Creatomate](https://creatomate.com/blog/how-to-zoom-images-and-videos-using-ffmpeg) | `scale=8000:-1` for smooth zoom |
| [GitHub Issues](https://github.com/kkroening/ffmpeg-python/issues/876) | Upscale to avoid jitter |

### 3.2 Why 8000px?

```
8000 / 1920 = 4.17x multiplier

At 4x resolution:
- 1 pixel movement at 1080p = 4 pixels at 8000px
- FFmpeg rounds 4 pixels → appears as 1 smooth pixel
- Result: Sub-pixel precision achieved
```

### 3.3 Recommended FFmpeg Command

```bash
ffmpeg -loop 1 -i image.jpg \
  -vf "scale=8000:-1,zoompan=z='zoom+0.001':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=150:s=1920x1080:fps=30" \
  -t 5 -c:v libx264 -pix_fmt yuv420p output.mp4
```

Key: `scale=8000:-1` BEFORE zoompan

---

## 4. Current Code Analysis

### 4.1 What's Currently Implemented

File: `FFmpegService.ts` - `getSmoothMotionFilter()` (L523-631)

```typescript
const SCALE_MULT = 3;
const hiResW = width * SCALE_MULT;   // 5760
const hiResH = height * SCALE_MULT;  // 3240

return `scale=${hiResW}:${hiResH}:flags=lanczos,${zoompanFilter},scale=${width}:${height}:flags=lanczos`;
```

### 4.2 The Problem

| Aspect | Current | Recommended | Gap |
|--------|---------|-------------|-----|
| Scale Multiplier | **3x** | **4x+** | Insufficient |
| Intermediate Width | 5760px | 8000px | 2240px short |
| Intermediate Height | 3240px | 4500px | 1260px short |

**3x upscale may not be enough to mask integer rounding artifacts.**

### 4.3 Additional Issue: Filter Chain Order

Current code in `createMotionClip()` (L689-699):
```typescript
const motionFilter = this.getSmoothMotionFilter(...);
const filterChain = motionFilter;
```

The filter is returned as:
```
scale=5760:3240:flags=lanczos,zoompan=...,scale=1920:1080:flags=lanczos
```

**Potential Issue**: The input image might not be upscaled properly before the chain starts.

---

## 5. Why Previous Fixes Failed

### 5.1 Timeline of Attempts

| Attempt | Method | Result | Why Failed |
|---------|--------|--------|------------|
| 1 | Direct zoompan at 1080p | Stuttering | Integer pixel limitation |
| 2 | getScaleMotionFilter (scale+crop) | Stuttering | Complex filter chain issues |
| 3 | getSmoothMotionFilter (3x upscale) | Still stuttering | 3x not sufficient |

### 5.2 Common Mistake

Multiple filter methods exist in the codebase:
- `getMotionFilter()` - direct zoompan (broken)
- `getScaleMotionFilter()` - scale+crop (untested)
- `getSmoothMotionFilter()` - 3x upscale (insufficient)

Switching between them without understanding the core issue (8000px requirement) leads to repeated failures.

---

## 6. Recommended Solution

### 6.1 Increase Scale Multiplier

```typescript
// Change from:
const SCALE_MULT = 3;

// To:
const SCALE_MULT = 5;  // or calculate: Math.ceil(8000 / width)
```

This gives:
- 1920 × 5 = 9600px (exceeds 8000px recommendation)
- 1080 × 5 = 5400px

### 6.2 Verify Input Upscaling

Ensure the input image is **actually** being scaled to high resolution before zoompan processes it.

### 6.3 Consider Frame Rate

Higher FPS (60) reduces visible stuttering:
```typescript
// Current: 30fps
// Consider: 60fps for smoother animation
```

---

## 7. Testing Checklist

Before any fix:

1. [ ] Generate test video with **single image, 5 seconds**
2. [ ] Check FFmpeg log for actual filter chain applied
3. [ ] Verify intermediate resolution in debug output
4. [ ] Compare 3x vs 5x upscale side-by-side
5. [ ] Test with panLeft/panRight (most visible stuttering)

---

## 8. References

1. [FFmpeg Filters Documentation](https://ffmpeg.org/ffmpeg-filters.html)
2. [Smooth Zoom with FFmpeg: Fixing Shaky Effects](https://usercomp.com/news/1214682/smoothing-out-ffmpeg-zoom)
3. [Ken Burns Effect Slideshows with FFMpeg](https://mko.re/blog/ken-burns-ffmpeg/)
4. [How to Create Ken Burns Effect - Bannerbear](https://www.bannerbear.com/blog/how-to-do-a-ken-burns-style-effect-with-ffmpeg/)
5. [FFmpeg zoompan issue #876](https://github.com/kkroening/ffmpeg-python/issues/876)

---

## 9. Conclusion

**The fix is NOT about which filter method to use.**

**The fix IS about upscaling to 8000px+ before applying zoompan.**

Current implementation uses 3x (5760px) which is below the 8000px threshold recommended by all major sources. Increasing to 5x (9600px) should resolve the stuttering issue.

---

## 10. Action Items

1. **Verify**: Confirm 3x upscale is actually being applied (check FFmpeg logs)
2. **Increase**: Change SCALE_MULT from 3 to 5
3. **Test**: Run single-scene test with slow pan motion
4. **Compare**: Side-by-side comparison before/after
5. **Document**: Record test results for future reference
