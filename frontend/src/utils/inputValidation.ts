/**
 * Comprehensive Input Validation Utilities
 * 
 * Provides immediate validation feedback for all user inputs
 * and prevents invalid timeline states and operations.
 */

import { Track, Clip, Effect, Transform, Project, ExportSettings } from '../types'

export interface ValidationResult {
  isValid: boolean
  errors: string[]
  warnings: string[]
}

export interface FieldValidationResult {
  isValid: boolean
  error?: string
  warning?: string
}

// YouTube URL validation patterns
const YOUTUBE_URL_PATTERNS = [
  /^https?:\/\/(www\.)?youtube\.com\/watch\?v=[\w-]+(&[\w=]*)?$/,
  /^https?:\/\/(www\.)?youtu\.be\/[\w-]+(\?[\w=]*)?$/,
  /^https?:\/\/(www\.)?youtube\.com\/embed\/[\w-]+(\?[\w=]*)?$/,
  /^https?:\/\/(www\.)?youtube\.com\/v\/[\w-]+(\?[\w=]*)?$/
]

/**
 * Validates YouTube URL format with detailed feedback
 */
export function validateYouTubeUrl(url: string): FieldValidationResult {
  if (!url || typeof url !== 'string') {
    return {
      isValid: false,
      error: 'URL is required'
    }
  }

  const trimmedUrl = url.trim()
  
  if (!trimmedUrl) {
    return {
      isValid: false,
      error: 'URL cannot be empty'
    }
  }

  // Check if it looks like a URL at all
  if (!trimmedUrl.startsWith('http://') && !trimmedUrl.startsWith('https://')) {
    return {
      isValid: false,
      error: 'URL must start with http:// or https://'
    }
  }

  // Check YouTube domain
  if (!trimmedUrl.includes('youtube.com') && !trimmedUrl.includes('youtu.be')) {
    return {
      isValid: false,
      error: 'URL must be from YouTube (youtube.com or youtu.be)'
    }
  }

  // Check against specific patterns
  const isValidPattern = YOUTUBE_URL_PATTERNS.some(pattern => pattern.test(trimmedUrl))
  
  if (!isValidPattern) {
    return {
      isValid: false,
      error: 'Invalid YouTube URL format. Supported formats: youtube.com/watch?v=ID, youtu.be/ID, youtube.com/embed/ID'
    }
  }

  // Check for suspicious patterns
  if (trimmedUrl.includes('playlist') && !trimmedUrl.includes('&list=')) {
    return {
      isValid: true,
      warning: 'This appears to be a playlist URL. Only the first video will be used.'
    }
  }

  if (trimmedUrl.includes('&t=') || trimmedUrl.includes('?t=')) {
    return {
      isValid: true,
      warning: 'Timestamp parameters in URL will be ignored. Use timeline trimming instead.'
    }
  }

  return { isValid: true }
}

/**
 * Validates project name with immediate feedback
 */
export function validateProjectName(name: string): FieldValidationResult {
  if (!name || typeof name !== 'string') {
    return {
      isValid: false,
      error: 'Project name is required'
    }
  }

  const trimmedName = name.trim()
  
  if (!trimmedName) {
    return {
      isValid: false,
      error: 'Project name cannot be empty'
    }
  }

  if (trimmedName.length < 2) {
    return {
      isValid: false,
      error: 'Project name must be at least 2 characters long'
    }
  }

  if (trimmedName.length > 100) {
    return {
      isValid: false,
      error: 'Project name cannot exceed 100 characters'
    }
  }

  // Check for invalid characters
  const invalidChars = /[<>:"/\\|?*\x00-\x1f]/
  if (invalidChars.test(trimmedName)) {
    return {
      isValid: false,
      error: 'Project name contains invalid characters. Avoid: < > : " / \\ | ? *'
    }
  }

  // Check for reserved names
  const reservedNames = ['CON', 'PRN', 'AUX', 'NUL', 'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9', 'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9']
  if (reservedNames.includes(trimmedName.toUpperCase())) {
    return {
      isValid: false,
      error: 'Project name cannot be a reserved system name'
    }
  }

  // Warnings for potentially problematic names
  if (trimmedName.startsWith('.') || trimmedName.endsWith('.')) {
    return {
      isValid: true,
      warning: 'Project names starting or ending with dots may cause issues on some systems'
    }
  }

  if (trimmedName.includes('  ')) {
    return {
      isValid: true,
      warning: 'Multiple consecutive spaces in project name will be normalized'
    }
  }

  return { isValid: true }
}

/**
 * Validates clip timing and positioning
 */
export function validateClipTiming(clip: Partial<Clip>, existingClips: Clip[] = []): FieldValidationResult {
  if (typeof clip.startTime !== 'number') {
    return {
      isValid: false,
      error: 'Start time must be a number'
    }
  }

  if (clip.startTime < 0) {
    return {
      isValid: false,
      error: 'Start time cannot be negative'
    }
  }

  if (typeof clip.duration !== 'number') {
    return {
      isValid: false,
      error: 'Duration must be a number'
    }
  }

  if (clip.duration <= 0) {
    return {
      isValid: false,
      error: 'Duration must be greater than 0'
    }
  }

  if (clip.duration < 0.1) {
    return {
      isValid: false,
      error: 'Duration must be at least 0.1 seconds'
    }
  }

  if (clip.duration > 3600) {
    return {
      isValid: true,
      warning: 'Clips longer than 1 hour may cause performance issues'
    }
  }

  // Check for overlaps with existing clips
  const clipEnd = clip.startTime + clip.duration
  for (const existingClip of existingClips) {
    if (clip.id && existingClip.id === clip.id) continue // Skip self
    
    const existingEnd = existingClip.startTime + existingClip.duration
    
    // Check for overlap
    if (clip.startTime < existingEnd && clipEnd > existingClip.startTime) {
      return {
        isValid: false,
        error: `Clip overlaps with existing clip at ${existingClip.startTime.toFixed(2)}s - ${existingEnd.toFixed(2)}s`
      }
    }
  }

  return { isValid: true }
}

/**
 * Validates clip trimming operation
 */
export function validateClipTrim(
  clipId: string,
  newStartTime: number,
  newEndTime: number,
  existingClips: Clip[]
): FieldValidationResult {
  if (typeof newStartTime !== 'number' || typeof newEndTime !== 'number') {
    return {
      isValid: false,
      error: 'Start and end times must be numbers'
    }
  }

  if (newStartTime < 0) {
    return {
      isValid: false,
      error: 'Start time cannot be negative'
    }
  }

  if (newEndTime <= newStartTime) {
    return {
      isValid: false,
      error: 'End time must be greater than start time'
    }
  }

  const duration = newEndTime - newStartTime
  if (duration < 0.1) {
    return {
      isValid: false,
      error: 'Clip duration must be at least 0.1 seconds'
    }
  }

  // Check for overlaps with other clips
  for (const clip of existingClips) {
    if (clip.id === clipId) continue // Skip the clip being trimmed
    
    const clipEnd = clip.startTime + clip.duration
    
    if (newStartTime < clipEnd && newEndTime > clip.startTime) {
      return {
        isValid: false,
        error: `Trimmed clip would overlap with clip at ${clip.startTime.toFixed(2)}s - ${clipEnd.toFixed(2)}s`
      }
    }
  }

  return { isValid: true }
}

/**
 * Validates track volume settings
 */
export function validateTrackVolume(volume: number): FieldValidationResult {
  if (typeof volume !== 'number') {
    return {
      isValid: false,
      error: 'Volume must be a number'
    }
  }

  if (volume < 0) {
    return {
      isValid: false,
      error: 'Volume cannot be negative'
    }
  }

  if (volume > 2) {
    return {
      isValid: false,
      error: 'Volume cannot exceed 200% (2.0)'
    }
  }

  if (volume > 1) {
    return {
      isValid: true,
      warning: 'Volume above 100% may cause audio distortion'
    }
  }

  return { isValid: true }
}

/**
 * Validates export settings
 */
export function validateExportSettings(settings: Partial<ExportSettings>): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  // Resolution validation
  const validResolutions = ['720p', '1080p', '4K']
  if (settings.resolution && !validResolutions.includes(settings.resolution)) {
    errors.push(`Resolution must be one of: ${validResolutions.join(', ')}`)
  }

  // Framerate validation
  if (settings.framerate !== undefined) {
    if (typeof settings.framerate !== 'number') {
      errors.push('Framerate must be a number')
    } else if (settings.framerate <= 0) {
      errors.push('Framerate must be greater than 0')
    } else if (settings.framerate > 120) {
      errors.push('Framerate cannot exceed 120 fps')
    } else if (settings.framerate < 15) {
      warnings.push('Framerate below 15 fps may result in choppy video')
    } else if (settings.framerate > 60) {
      warnings.push('High framerate may increase file size significantly')
    }
  }

  // Bitrate validation
  if (settings.bitrate !== undefined) {
    if (typeof settings.bitrate !== 'number') {
      errors.push('Bitrate must be a number')
    } else if (settings.bitrate <= 0) {
      errors.push('Bitrate must be greater than 0')
    } else if (settings.bitrate > 50000000) { // 50 Mbps
      errors.push('Bitrate cannot exceed 50 Mbps')
    } else if (settings.bitrate < 500000) { // 500 Kbps
      warnings.push('Low bitrate may result in poor video quality')
    } else if (settings.bitrate > 20000000) { // 20 Mbps
      warnings.push('High bitrate will result in large file sizes')
    }
  }

  // Format validation
  const validFormats = ['mp4', 'webm']
  if (settings.format && !validFormats.includes(settings.format)) {
    errors.push(`Format must be one of: ${validFormats.join(', ')}`)
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  }
}

/**
 * Validates timeline state for consistency
 */
export function validateTimelineState(tracks: Track[]): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  if (!Array.isArray(tracks)) {
    errors.push('Tracks must be an array')
    return { isValid: false, errors, warnings }
  }

  // Check for at least one track
  if (tracks.length === 0) {
    warnings.push('Timeline has no tracks')
  }

  // Validate each track
  tracks.forEach((track, trackIndex) => {
    if (!track.id) {
      errors.push(`Track ${trackIndex + 1} is missing an ID`)
    }

    if (track.type !== 'video' && track.type !== 'audio') {
      errors.push(`Track ${trackIndex + 1} has invalid type: ${track.type}`)
    }

    if (!Array.isArray(track.clips)) {
      errors.push(`Track ${trackIndex + 1} clips must be an array`)
      return
    }

    // Validate clips within track
    const clipIds = new Set<string>()
    track.clips.forEach((clip, clipIndex) => {
      if (!clip.id) {
        errors.push(`Track ${trackIndex + 1}, Clip ${clipIndex + 1} is missing an ID`)
      } else if (clipIds.has(clip.id)) {
        errors.push(`Track ${trackIndex + 1} has duplicate clip ID: ${clip.id}`)
      } else {
        clipIds.add(clip.id)
      }

      // Validate clip timing
      const timingResult = validateClipTiming(clip, track.clips.filter(c => c.id !== clip.id))
      if (!timingResult.isValid) {
        errors.push(`Track ${trackIndex + 1}, Clip ${clipIndex + 1}: ${timingResult.error}`)
      } else if (timingResult.warning) {
        warnings.push(`Track ${trackIndex + 1}, Clip ${clipIndex + 1}: ${timingResult.warning}`)
      }
    })

    // Check for gaps in video tracks
    if (track.type === 'video' && track.clips.length > 1) {
      const sortedClips = [...track.clips].sort((a, b) => a.startTime - b.startTime)
      for (let i = 0; i < sortedClips.length - 1; i++) {
        const currentEnd = sortedClips[i].startTime + sortedClips[i].duration
        const nextStart = sortedClips[i + 1].startTime
        
        if (nextStart > currentEnd + 0.1) { // Allow small gaps
          warnings.push(`Track ${trackIndex + 1} has a gap between clips at ${currentEnd.toFixed(2)}s - ${nextStart.toFixed(2)}s`)
        }
      }
    }
  })

  // Check for timeline consistency
  let hasVideo = false
  let hasAudio = false
  
  tracks.forEach(track => {
    if (track.clips.length > 0) {
      if (track.type === 'video') hasVideo = true
      if (track.type === 'audio') hasAudio = true
    }
  })

  if (!hasVideo && !hasAudio) {
    warnings.push('Timeline has no clips')
  } else if (!hasVideo) {
    warnings.push('Timeline has no video clips')
  } else if (!hasAudio) {
    warnings.push('Timeline has no audio clips')
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  }
}

/**
 * Validates effect parameters
 */
export function validateEffectParameters(effect: Partial<Effect>): FieldValidationResult {
  if (!effect.type) {
    return {
      isValid: false,
      error: 'Effect type is required'
    }
  }

  const validEffectTypes = ['fade-in', 'fade-out', 'blur', 'brightness', 'contrast', 'saturation', 'volume-adjust']
  if (!validEffectTypes.includes(effect.type)) {
    return {
      isValid: false,
      error: `Effect type must be one of: ${validEffectTypes.join(', ')}`
    }
  }

  if (!effect.parameters || typeof effect.parameters !== 'object') {
    return {
      isValid: false,
      error: 'Effect parameters are required'
    }
  }

  // Validate specific effect parameters
  switch (effect.type) {
    case 'blur':
      if (typeof effect.parameters.radius !== 'number' || effect.parameters.radius < 0 || effect.parameters.radius > 50) {
        return {
          isValid: false,
          error: 'Blur radius must be a number between 0 and 50'
        }
      }
      break

    case 'brightness':
    case 'contrast':
    case 'saturation':
      const value = effect.parameters.value
      if (typeof value !== 'number' || value < -100 || value > 100) {
        return {
          isValid: false,
          error: `${effect.type} value must be a number between -100 and 100`
        }
      }
      break

    case 'volume-adjust':
      const volume = effect.parameters.volume
      if (typeof volume !== 'number' || volume < 0 || volume > 2) {
        return {
          isValid: false,
          error: 'Volume adjustment must be a number between 0 and 2'
        }
      }
      break
  }

  if (typeof effect.duration !== 'number' || effect.duration <= 0) {
    return {
      isValid: false,
      error: 'Effect duration must be a positive number'
    }
  }

  if (effect.duration > 60) {
    return {
      isValid: true,
      warning: 'Long effect duration may impact performance'
    }
  }

  return { isValid: true }
}

/**
 * Validates transform parameters
 */
export function validateTransformParameters(transform: Partial<Transform>): FieldValidationResult {
  if (!transform.crop && !transform.scale && !transform.position && transform.rotation === undefined) {
    return {
      isValid: false,
      error: 'At least one transform property is required'
    }
  }

  // Validate crop
  if (transform.crop) {
    const { x, y, width, height } = transform.crop
    
    if (typeof x !== 'number' || typeof y !== 'number' || typeof width !== 'number' || typeof height !== 'number') {
      return {
        isValid: false,
        error: 'Crop values must be numbers'
      }
    }

    if (x < 0 || y < 0) {
      return {
        isValid: false,
        error: 'Crop position cannot be negative'
      }
    }

    if (width <= 0 || height <= 0) {
      return {
        isValid: false,
        error: 'Crop dimensions must be positive'
      }
    }

    if (width > 4096 || height > 4096) {
      return {
        isValid: false,
        error: 'Crop dimensions cannot exceed 4096 pixels'
      }
    }
  }

  // Validate scale
  if (transform.scale) {
    const { x, y } = transform.scale
    
    if (typeof x !== 'number' || typeof y !== 'number') {
      return {
        isValid: false,
        error: 'Scale values must be numbers'
      }
    }

    if (x <= 0 || y <= 0) {
      return {
        isValid: false,
        error: 'Scale values must be positive'
      }
    }

    if (x > 10 || y > 10) {
      return {
        isValid: false,
        error: 'Scale values cannot exceed 10x'
      }
    }

    if (x < 0.1 || y < 0.1) {
      return {
        isValid: true,
        warning: 'Very small scale values may result in invisible content'
      }
    }
  }

  // Validate rotation
  if (transform.rotation !== undefined) {
    if (typeof transform.rotation !== 'number') {
      return {
        isValid: false,
        error: 'Rotation must be a number'
      }
    }

    // Normalize rotation to 0-360 range for warning
    const normalizedRotation = ((transform.rotation % 360) + 360) % 360
    if (normalizedRotation % 90 !== 0) {
      return {
        isValid: true,
        warning: 'Non-90-degree rotations may cause quality loss'
      }
    }
  }

  return { isValid: true }
}

/**
 * Real-time validation debouncer
 */
export class ValidationDebouncer {
  private timeouts: Map<string, NodeJS.Timeout> = new Map()

  validate<T>(
    key: string,
    value: T,
    validator: (value: T) => FieldValidationResult,
    callback: (result: FieldValidationResult) => void,
    delay: number = 300
  ): void {
    // Clear existing timeout
    const existingTimeout = this.timeouts.get(key)
    if (existingTimeout) {
      clearTimeout(existingTimeout)
    }

    // Set new timeout
    const timeout = setTimeout(() => {
      const result = validator(value)
      callback(result)
      this.timeouts.delete(key)
    }, delay)

    this.timeouts.set(key, timeout)
  }

  clear(): void {
    this.timeouts.forEach(timeout => clearTimeout(timeout))
    this.timeouts.clear()
  }
}