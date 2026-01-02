import { Keyframe, AnimatedProperty, Transform } from '../types/timeline'

export type EasingFunction = (t: number) => number

// Easing functions
export const easingFunctions: Record<string, EasingFunction> = {
  linear: (t: number) => t,
  'ease-in': (t: number) => t * t,
  'ease-out': (t: number) => 1 - Math.pow(1 - t, 2),
  'ease-in-out': (t: number) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

// Interpolate between two values based on easing function
export function interpolateValue(
  startValue: any,
  endValue: any,
  progress: number,
  easing: string = 'linear'
): any {
  const easingFn = easingFunctions[easing] || easingFunctions.linear
  const t = easingFn(progress)

  // Handle different value types
  if (typeof startValue === 'number' && typeof endValue === 'number') {
    return startValue + (endValue - startValue) * t
  }

  if (typeof startValue === 'object' && typeof endValue === 'object') {
    if (startValue.x !== undefined && startValue.y !== undefined) {
      // Handle 2D vectors (scale, position)
      return {
        x: startValue.x + (endValue.x - startValue.x) * t,
        y: startValue.y + (endValue.y - startValue.y) * t
      }
    }

    if (startValue.width !== undefined && startValue.height !== undefined) {
      // Handle crop areas
      return {
        x: startValue.x + (endValue.x - startValue.x) * t,
        y: startValue.y + (endValue.y - startValue.y) * t,
        width: startValue.width + (endValue.width - startValue.width) * t,
        height: startValue.height + (endValue.height - startValue.height) * t
      }
    }
  }

  // Fallback: return start value if interpolation not supported
  return startValue
}

// Find keyframes surrounding a given time
export function findSurroundingKeyframes(
  keyframes: Keyframe[],
  time: number
): { before: Keyframe | null; after: Keyframe | null } {
  if (keyframes.length === 0) {
    return { before: null, after: null }
  }

  // Sort keyframes by time
  const sortedKeyframes = [...keyframes].sort((a, b) => a.time - b.time)

  let before: Keyframe | null = null
  let after: Keyframe | null = null

  for (let i = 0; i < sortedKeyframes.length; i++) {
    const keyframe = sortedKeyframes[i]
    
    if (keyframe.time <= time) {
      before = keyframe
    }
    
    if (keyframe.time >= time && !after) {
      after = keyframe
      break
    }
  }

  return { before, after }
}

// Calculate interpolated value at a specific time
export function getInterpolatedValue(
  animatedProperty: AnimatedProperty,
  time: number,
  defaultValue: any
): any {
  if (!animatedProperty.enabled || animatedProperty.keyframes.length === 0) {
    return defaultValue
  }

  const { before, after } = findSurroundingKeyframes(animatedProperty.keyframes, time)

  // If no keyframes, return default
  if (!before && !after) {
    return defaultValue
  }

  // If only one keyframe or time is before first keyframe
  if (!before) {
    return after!.value
  }

  // If time is after last keyframe
  if (!after) {
    return before.value
  }

  // If time exactly matches a keyframe
  if (before.time === time) {
    return before.value
  }

  if (after.time === time) {
    return after.value
  }

  // Interpolate between keyframes
  const duration = after.time - before.time
  if (duration === 0) {
    return before.value
  }

  const progress = (time - before.time) / duration
  return interpolateValue(before.value, after.value, progress, before.easing)
}

// Get interpolated transform for a clip at a specific time
export function getInterpolatedTransform(
  animatedProperties: AnimatedProperty[],
  time: number,
  baseTransform: Transform
): Transform {
  const result: Transform = {
    crop: { ...baseTransform.crop },
    scale: { ...baseTransform.scale },
    rotation: baseTransform.rotation,
    position: { ...baseTransform.position }
  }

  // Apply interpolated values for each animated property
  animatedProperties.forEach(animatedProperty => {
    if (!animatedProperty.enabled) return

    const interpolatedValue = getInterpolatedValue(
      animatedProperty,
      time,
      (result as any)[animatedProperty.property]
    )

    if (interpolatedValue !== undefined) {
      (result as any)[animatedProperty.property] = interpolatedValue
    }
  })

  return result
}

// Generate animation curve points for visualization
export function generateAnimationCurve(
  animatedProperty: AnimatedProperty,
  startTime: number,
  endTime: number,
  steps: number = 100
): Array<{ time: number; value: any }> {
  const points: Array<{ time: number; value: any }> = []
  const duration = endTime - startTime
  const stepSize = duration / steps

  for (let i = 0; i <= steps; i++) {
    const time = startTime + i * stepSize
    const value = getInterpolatedValue(animatedProperty, time, null)
    
    if (value !== null) {
      points.push({ time, value })
    }
  }

  return points
}

// Validate keyframe timing and values
export function validateKeyframe(keyframe: Keyframe, clipDuration: number): string[] {
  const errors: string[] = []

  if (keyframe.time < 0) {
    errors.push('Keyframe time cannot be negative')
  }

  if (keyframe.time > clipDuration) {
    errors.push('Keyframe time cannot exceed clip duration')
  }

  // Validate property-specific values
  switch (keyframe.property) {
    case 'crop':
      if (typeof keyframe.value === 'object') {
        const crop = keyframe.value
        if (crop.x < 0 || crop.y < 0 || crop.width <= 0 || crop.height <= 0) {
          errors.push('Crop values must be positive')
        }
        if (crop.x + crop.width > 1 || crop.y + crop.height > 1) {
          errors.push('Crop area cannot exceed video bounds')
        }
      }
      break

    case 'scale':
      if (typeof keyframe.value === 'object') {
        const scale = keyframe.value
        if (scale.x <= 0 || scale.y <= 0) {
          errors.push('Scale values must be positive')
        }
      }
      break

    case 'rotation':
      if (typeof keyframe.value !== 'number') {
        errors.push('Rotation value must be a number')
      }
      break

    case 'position':
      if (typeof keyframe.value === 'object') {
        const position = keyframe.value
        if (typeof position.x !== 'number' || typeof position.y !== 'number') {
          errors.push('Position values must be numbers')
        }
      }
      break
  }

  return errors
}

// Optimize keyframes by removing redundant ones
export function optimizeKeyframes(keyframes: Keyframe[]): Keyframe[] {
  if (keyframes.length <= 2) {
    return keyframes
  }

  const optimized: Keyframe[] = []
  const sorted = [...keyframes].sort((a, b) => a.time - b.time)

  optimized.push(sorted[0]) // Always keep first keyframe

  for (let i = 1; i < sorted.length - 1; i++) {
    const prev = sorted[i - 1]
    const current = sorted[i]
    const next = sorted[i + 1]

    // Check if current keyframe is necessary for interpolation
    const interpolatedValue = interpolateValue(
      prev.value,
      next.value,
      (current.time - prev.time) / (next.time - prev.time),
      prev.easing
    )

    // Keep keyframe if interpolated value differs significantly from actual value
    if (!valuesAreEqual(interpolatedValue, current.value, 0.001)) {
      optimized.push(current)
    }
  }

  optimized.push(sorted[sorted.length - 1]) // Always keep last keyframe

  return optimized
}

// Helper function to compare values with tolerance
function valuesAreEqual(a: any, b: any, tolerance: number = 0.001): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) < tolerance
  }

  if (typeof a === 'object' && typeof b === 'object') {
    if (a.x !== undefined && b.x !== undefined) {
      return Math.abs(a.x - b.x) < tolerance && Math.abs(a.y - b.y) < tolerance
    }

    if (a.width !== undefined && b.width !== undefined) {
      return (
        Math.abs(a.x - b.x) < tolerance &&
        Math.abs(a.y - b.y) < tolerance &&
        Math.abs(a.width - b.width) < tolerance &&
        Math.abs(a.height - b.height) < tolerance
      )
    }
  }

  return JSON.stringify(a) === JSON.stringify(b)
}