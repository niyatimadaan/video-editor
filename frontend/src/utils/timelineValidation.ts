/**
 * Timeline State Validation Utilities
 * 
 * Prevents invalid timeline states and operations with real-time validation
 * and user feedback for timeline editing operations.
 */

import { Track, Clip, Effect, Transform } from '../types/timeline'
import { validateClipTiming, validateClipTrim, validateTrackVolume, validateEffectParameters, validateTransformParameters, ValidationResult, FieldValidationResult } from './inputValidation'

export interface TimelineValidationResult extends ValidationResult {
  canPlay: boolean
  canExport: boolean
  hasContent: boolean
  duration: number
  trackCount: number
}

export interface ClipOperationResult {
  isValid: boolean
  error?: string
  warning?: string
  suggestedPosition?: number
  conflictingClips?: string[]
}

/**
 * Comprehensive timeline state validator
 */
export class TimelineValidator {
  private tracks: Track[]
  private validationCache: Map<string, any> = new Map()

  constructor(tracks: Track[]) {
    this.tracks = tracks
  }

  /**
   * Validates the entire timeline state
   */
  validateTimeline(): TimelineValidationResult {
    const cacheKey = this.getTimelineCacheKey()
    const cached = this.validationCache.get(cacheKey)
    if (cached) return cached

    const errors: string[] = []
    const warnings: string[] = []
    let duration = 0
    let hasVideo = false
    let hasAudio = false

    // Validate each track
    this.tracks.forEach((track, index) => {
      const trackValidation = this.validateTrack(track, index)
      errors.push(...trackValidation.errors)
      warnings.push(...trackValidation.warnings)

      // Calculate timeline duration and content
      track.clips.forEach(clip => {
        const clipEnd = clip.startTime + clip.duration
        if (clipEnd > duration) {
          duration = clipEnd
        }

        if (track.type === 'video') hasVideo = true
        if (track.type === 'audio') hasAudio = true
      })
    })

    // Timeline-level validations
    if (this.tracks.length === 0) {
      warnings.push('Timeline has no tracks')
    }

    if (!hasVideo && !hasAudio) {
      warnings.push('Timeline has no content')
    } else if (!hasVideo) {
      warnings.push('Timeline has no video content')
    } else if (!hasAudio) {
      warnings.push('Timeline has audio content only')
    }

    // Check for timeline consistency issues
    const consistencyIssues = this.validateTimelineConsistency()
    errors.push(...consistencyIssues.errors)
    warnings.push(...consistencyIssues.warnings)

    const result: TimelineValidationResult = {
      isValid: errors.length === 0,
      errors,
      warnings,
      canPlay: errors.length === 0 && (hasVideo || hasAudio),
      canExport: errors.length === 0 && hasVideo, // Need video for export
      hasContent: hasVideo || hasAudio,
      duration,
      trackCount: this.tracks.length
    }

    this.validationCache.set(cacheKey, result)
    return result
  }

  /**
   * Validates a single track
   */
  private validateTrack(track: Track, index: number): ValidationResult {
    const errors: string[] = []
    const warnings: string[] = []

    // Basic track validation
    if (!track.id) {
      errors.push(`Track ${index + 1} is missing an ID`)
    }

    if (track.type !== 'video' && track.type !== 'audio') {
      errors.push(`Track ${index + 1} has invalid type: ${track.type}`)
    }

    if (!Array.isArray(track.clips)) {
      errors.push(`Track ${index + 1} clips must be an array`)
      return { isValid: false, errors, warnings }
    }

    // Volume validation
    const volumeValidation = validateTrackVolume(track.volume)
    if (!volumeValidation.isValid) {
      errors.push(`Track ${index + 1} volume: ${volumeValidation.error}`)
    } else if (volumeValidation.warning) {
      warnings.push(`Track ${index + 1} volume: ${volumeValidation.warning}`)
    }

    // Validate clips
    const clipIds = new Set<string>()
    track.clips.forEach((clip, clipIndex) => {
      // Check for duplicate IDs
      if (!clip.id) {
        errors.push(`Track ${index + 1}, Clip ${clipIndex + 1} is missing an ID`)
      } else if (clipIds.has(clip.id)) {
        errors.push(`Track ${index + 1} has duplicate clip ID: ${clip.id}`)
      } else {
        clipIds.add(clip.id)
      }

      // Validate clip timing
      const otherClips = track.clips.filter(c => c.id !== clip.id)
      const timingResult = validateClipTiming(clip, otherClips)
      if (!timingResult.isValid) {
        errors.push(`Track ${index + 1}, Clip ${clipIndex + 1}: ${timingResult.error}`)
      } else if (timingResult.warning) {
        warnings.push(`Track ${index + 1}, Clip ${clipIndex + 1}: ${timingResult.warning}`)
      }

      // Validate effects
      clip.effects.forEach((effect, effectIndex) => {
        const effectValidation = validateEffectParameters(effect)
        if (!effectValidation.isValid) {
          errors.push(`Track ${index + 1}, Clip ${clipIndex + 1}, Effect ${effectIndex + 1}: ${effectValidation.error}`)
        } else if (effectValidation.warning) {
          warnings.push(`Track ${index + 1}, Clip ${clipIndex + 1}, Effect ${effectIndex + 1}: ${effectValidation.warning}`)
        }
      })

      // Validate transforms
      clip.transforms.forEach((transform, transformIndex) => {
        const transformValidation = validateTransformParameters(transform)
        if (!transformValidation.isValid) {
          errors.push(`Track ${index + 1}, Clip ${clipIndex + 1}, Transform ${transformIndex + 1}: ${transformValidation.error}`)
        } else if (transformValidation.warning) {
          warnings.push(`Track ${index + 1}, Clip ${clipIndex + 1}, Transform ${transformIndex + 1}: ${transformValidation.warning}`)
        }
      })
    })

    // Check for gaps in video tracks
    if (track.type === 'video' && track.clips.length > 1) {
      const sortedClips = [...track.clips].sort((a, b) => a.startTime - b.startTime)
      for (let i = 0; i < sortedClips.length - 1; i++) {
        const currentEnd = sortedClips[i].startTime + sortedClips[i].duration
        const nextStart = sortedClips[i + 1].startTime
        
        if (nextStart > currentEnd + 0.1) { // Allow small gaps
          warnings.push(`Track ${index + 1} has a gap between clips at ${currentEnd.toFixed(2)}s - ${nextStart.toFixed(2)}s`)
        }
      }
    }

    return { isValid: errors.length === 0, errors, warnings }
  }

  /**
   * Validates timeline consistency across tracks
   */
  private validateTimelineConsistency(): ValidationResult {
    const errors: string[] = []
    const warnings: string[] = []

    // Check for overlapping clips across video tracks
    const videoTracks = this.tracks.filter(track => track.type === 'video')
    if (videoTracks.length > 1) {
      // For now, warn about multiple video tracks
      warnings.push('Multiple video tracks detected. Ensure proper layering and compositing.')
    }

    // Check for audio/video length mismatches
    let maxVideoDuration = 0
    let maxAudioDuration = 0

    this.tracks.forEach(track => {
      track.clips.forEach(clip => {
        const clipEnd = clip.startTime + clip.duration
        if (track.type === 'video' && clipEnd > maxVideoDuration) {
          maxVideoDuration = clipEnd
        } else if (track.type === 'audio' && clipEnd > maxAudioDuration) {
          maxAudioDuration = clipEnd
        }
      })
    })

    const durationDiff = Math.abs(maxVideoDuration - maxAudioDuration)
    if (durationDiff > 1) { // More than 1 second difference
      warnings.push(`Audio and video durations differ by ${durationDiff.toFixed(2)} seconds`)
    }

    return { isValid: errors.length === 0, errors, warnings }
  }

  /**
   * Validates a clip move operation
   */
  validateClipMove(clipId: string, newPosition: number, targetTrackId?: string): ClipOperationResult {
    const clip = this.findClip(clipId)
    if (!clip) {
      return { isValid: false, error: 'Clip not found' }
    }

    const targetTrack = targetTrackId ? this.tracks.find(t => t.id === targetTrackId) : clip.track
    if (!targetTrack) {
      return { isValid: false, error: 'Target track not found' }
    }

    // Check if track is locked
    if (targetTrack.locked) {
      return { isValid: false, error: 'Cannot move clip to locked track' }
    }

    // Check for conflicts with other clips
    const otherClips = targetTrack.clips.filter(c => c.id !== clipId)
    const clipEnd = newPosition + clip.clip.duration

    const conflictingClips: string[] = []
    for (const otherClip of otherClips) {
      const otherEnd = otherClip.startTime + otherClip.duration
      
      if (newPosition < otherEnd && clipEnd > otherClip.startTime) {
        conflictingClips.push(otherClip.id)
      }
    }

    if (conflictingClips.length > 0) {
      // Try to find a nearby valid position
      const suggestedPosition = this.findNearestValidPosition(
        targetTrack,
        clip.clip.duration,
        newPosition,
        clipId
      )

      return {
        isValid: false,
        error: `Clip would overlap with existing clips`,
        conflictingClips,
        suggestedPosition
      }
    }

    // Check for negative position
    if (newPosition < 0) {
      return {
        isValid: false,
        error: 'Clip position cannot be negative',
        suggestedPosition: 0
      }
    }

    return { isValid: true }
  }

  /**
   * Validates a clip trim operation
   */
  validateClipTrimOperation(
    clipId: string,
    newStartTime: number,
    newEndTime: number
  ): ClipOperationResult {
    const clip = this.findClip(clipId)
    if (!clip) {
      return { isValid: false, error: 'Clip not found' }
    }

    if (clip.track.locked) {
      return { isValid: false, error: 'Cannot trim clip on locked track' }
    }

    const otherClips = clip.track.clips.filter(c => c.id !== clipId)
    const trimResult = validateClipTrim(clipId, newStartTime, newEndTime, otherClips)

    if (!trimResult.isValid) {
      return { isValid: false, error: trimResult.error }
    }

    if (trimResult.warning) {
      return { isValid: true, warning: trimResult.warning }
    }

    return { isValid: true }
  }

  /**
   * Validates adding a new clip to a track
   */
  validateClipAdd(trackId: string, duration: number, position: number): ClipOperationResult {
    const track = this.tracks.find(t => t.id === trackId)
    if (!track) {
      return { isValid: false, error: 'Track not found' }
    }

    if (track.locked) {
      return { isValid: false, error: 'Cannot add clip to locked track' }
    }

    // Check for conflicts
    const clipEnd = position + duration
    const conflictingClips: string[] = []

    for (const clip of track.clips) {
      const otherEnd = clip.startTime + clip.duration
      
      if (position < otherEnd && clipEnd > clip.startTime) {
        conflictingClips.push(clip.id)
      }
    }

    if (conflictingClips.length > 0) {
      const suggestedPosition = this.findNearestValidPosition(track, duration, position)
      
      return {
        isValid: false,
        error: 'Position conflicts with existing clips',
        conflictingClips,
        suggestedPosition
      }
    }

    if (position < 0) {
      return {
        isValid: false,
        error: 'Position cannot be negative',
        suggestedPosition: 0
      }
    }

    return { isValid: true }
  }

  /**
   * Finds the nearest valid position for a clip
   */
  private findNearestValidPosition(
    track: Track,
    clipDuration: number,
    preferredPosition: number,
    excludeClipId?: string
  ): number {
    const clips = track.clips
      .filter(c => c.id !== excludeClipId)
      .sort((a, b) => a.startTime - b.startTime)

    // Try positions after each existing clip
    for (const clip of clips) {
      const candidatePosition = clip.startTime + clip.duration
      
      if (candidatePosition >= preferredPosition) {
        // Check if this position works
        const candidateEnd = candidatePosition + clipDuration
        const nextClip = clips.find(c => c.startTime > candidatePosition)
        
        if (!nextClip || candidateEnd <= nextClip.startTime) {
          return candidatePosition
        }
      }
    }

    // Try position at the end
    if (clips.length > 0) {
      const lastClip = clips[clips.length - 1]
      return lastClip.startTime + lastClip.duration
    }

    // Empty track
    return Math.max(0, preferredPosition)
  }

  /**
   * Finds a clip and its track
   */
  private findClip(clipId: string): { clip: Clip; track: Track } | null {
    for (const track of this.tracks) {
      const clip = track.clips.find(c => c.id === clipId)
      if (clip) {
        return { clip, track }
      }
    }
    return null
  }

  /**
   * Generates cache key for timeline state
   */
  private getTimelineCacheKey(): string {
    return JSON.stringify(this.tracks.map(track => ({
      id: track.id,
      type: track.type,
      volume: track.volume,
      muted: track.muted,
      locked: track.locked,
      clips: track.clips.map(clip => ({
        id: clip.id,
        startTime: clip.startTime,
        duration: clip.duration,
        effectsCount: clip.effects.length,
        transformsCount: clip.transforms.length
      }))
    })))
  }

  /**
   * Clears validation cache
   */
  clearCache(): void {
    this.validationCache.clear()
  }

  /**
   * Updates tracks and clears cache
   */
  updateTracks(tracks: Track[]): void {
    this.tracks = tracks
    this.clearCache()
  }
}

/**
 * Real-time timeline operation validator
 */
export class TimelineOperationValidator {
  private validator: TimelineValidator
  private operationHistory: Array<{ operation: string; timestamp: number; valid: boolean }> = []

  constructor(tracks: Track[]) {
    this.validator = new TimelineValidator(tracks)
  }

  /**
   * Validates and logs an operation
   */
  validateOperation(
    operation: 'move' | 'trim' | 'add' | 'delete' | 'split',
    params: any
  ): ClipOperationResult {
    let result: ClipOperationResult

    switch (operation) {
      case 'move':
        result = this.validator.validateClipMove(params.clipId, params.position, params.trackId)
        break
      
      case 'trim':
        result = this.validator.validateClipTrimOperation(params.clipId, params.startTime, params.endTime)
        break
      
      case 'add':
        result = this.validator.validateClipAdd(params.trackId, params.duration, params.position)
        break
      
      default:
        result = { isValid: true }
    }

    // Log operation
    this.operationHistory.push({
      operation,
      timestamp: Date.now(),
      valid: result.isValid
    })

    // Keep only recent operations
    if (this.operationHistory.length > 100) {
      this.operationHistory = this.operationHistory.slice(-50)
    }

    return result
  }

  /**
   * Gets operation statistics
   */
  getOperationStats(): {
    totalOperations: number
    validOperations: number
    invalidOperations: number
    recentFailureRate: number
  } {
    const total = this.operationHistory.length
    const valid = this.operationHistory.filter(op => op.valid).length
    const invalid = total - valid

    // Calculate failure rate for recent operations (last 20)
    const recent = this.operationHistory.slice(-20)
    const recentInvalid = recent.filter(op => !op.valid).length
    const recentFailureRate = recent.length > 0 ? (recentInvalid / recent.length) * 100 : 0

    return {
      totalOperations: total,
      validOperations: valid,
      invalidOperations: invalid,
      recentFailureRate
    }
  }

  /**
   * Updates tracks
   */
  updateTracks(tracks: Track[]): void {
    this.validator.updateTracks(tracks)
  }

  /**
   * Gets timeline validation result
   */
  getTimelineValidation(): TimelineValidationResult {
    return this.validator.validateTimeline()
  }
}