/**
 * Data Validation Functions
 * 
 * Validation functions for timeline data structures to ensure data integrity
 * and prevent invalid states in the YouTube Video Editor.
 */

import { TimelineData, Track, Clip, Effect, Transform, ExportSettings, Project } from './timeline';

export class ValidationError extends Error {
  public readonly code: string;
  public readonly retryable: boolean;

  constructor(message: string, code: string = 'VALIDATION_ERROR', retryable: boolean = false) {
    super(message);
    this.name = 'ValidationError';
    this.code = code;
    this.retryable = retryable;
  }
}

// Specific YouTube error types
export class YouTubeContentError extends ValidationError {
  constructor(message: string, code: string, retryable: boolean = false) {
    super(message, code, retryable);
    this.name = 'YouTubeContentError';
  }
}

export class NetworkError extends ValidationError {
  constructor(message: string, retryable: boolean = true) {
    super(message, 'NETWORK_ERROR', retryable);
    this.name = 'NetworkError';
  }
}

/**
 * Validates timeline data structure
 */
export function validateTimelineData(data: TimelineData): void {
  if (!data.tracks || !Array.isArray(data.tracks)) {
    throw new ValidationError('Timeline data must contain a tracks array');
  }

  if (typeof data.duration !== 'number' || data.duration < 0) {
    throw new ValidationError('Timeline duration must be a non-negative number');
  }

  if (!data.settings) {
    throw new ValidationError('Timeline data must contain settings');
  }

  validateTimelineSettings(data.settings);

  data.tracks.forEach((track, index) => {
    try {
      validateTrack(track);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new ValidationError(`Invalid track at index ${index}: ${errorMessage}`);
    }
  });
}

/**
 * Validates timeline settings
 */
export function validateTimelineSettings(settings: TimelineData['settings']): void {
  if (typeof settings.fps !== 'number' || settings.fps <= 0) {
    throw new ValidationError('FPS must be a positive number');
  }

  if (typeof settings.resolution !== 'string' || !settings.resolution.trim()) {
    throw new ValidationError('Resolution must be a non-empty string');
  }

  if (typeof settings.sampleRate !== 'number' || settings.sampleRate <= 0) {
    throw new ValidationError('Sample rate must be a positive number');
  }
}

/**
 * Validates track data structure
 */
export function validateTrack(track: Track): void {
  if (!track.id || typeof track.id !== 'string') {
    throw new ValidationError('Track must have a valid string ID');
  }

  if (track.type !== 'video' && track.type !== 'audio') {
    throw new ValidationError('Track type must be either "video" or "audio"');
  }

  if (!Array.isArray(track.clips)) {
    throw new ValidationError('Track must contain a clips array');
  }

  if (typeof track.volume !== 'number' || track.volume < 0 || track.volume > 1) {
    throw new ValidationError('Track volume must be a number between 0 and 1');
  }

  if (typeof track.muted !== 'boolean') {
    throw new ValidationError('Track muted property must be a boolean');
  }

  if (typeof track.locked !== 'boolean') {
    throw new ValidationError('Track locked property must be a boolean');
  }

  track.clips.forEach((clip, index) => {
    try {
      validateClip(clip);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new ValidationError(`Invalid clip at index ${index}: ${errorMessage}`);
    }
  });

  // Validate clip positioning - no overlaps
  validateClipPositioning(track.clips);
}

/**
 * Validates clip data structure
 */
export function validateClip(clip: Clip): void {
  if (!clip.id || typeof clip.id !== 'string') {
    throw new ValidationError('Clip must have a valid string ID');
  }

  if (!clip.sourceUrl || typeof clip.sourceUrl !== 'string') {
    throw new ValidationError('Clip must have a valid source URL');
  }

  if (clip.sourceType !== 'youtube-video' && clip.sourceType !== 'youtube-audio') {
    throw new ValidationError('Clip source type must be either "youtube-video" or "youtube-audio"');
  }

  if (typeof clip.startTime !== 'number' || clip.startTime < 0) {
    throw new ValidationError('Clip start time must be a non-negative number');
  }

  if (typeof clip.duration !== 'number' || clip.duration <= 0) {
    throw new ValidationError('Clip duration must be a positive number');
  }

  if (typeof clip.trimStart !== 'number' || clip.trimStart < 0) {
    throw new ValidationError('Clip trim start must be a non-negative number');
  }

  if (typeof clip.trimEnd !== 'number' || clip.trimEnd < 0) {
    throw new ValidationError('Clip trim end must be a non-negative number');
  }

  if (typeof clip.volume !== 'number' || clip.volume < 0 || clip.volume > 1) {
    throw new ValidationError('Clip volume must be a number between 0 and 1');
  }

  if (!Array.isArray(clip.effects)) {
    throw new ValidationError('Clip must contain an effects array');
  }

  if (!Array.isArray(clip.transforms)) {
    throw new ValidationError('Clip must contain a transforms array');
  }

  clip.effects.forEach((effect, index) => {
    try {
      validateEffect(effect);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new ValidationError(`Invalid effect at index ${index}: ${errorMessage}`);
    }
  });

  clip.transforms.forEach((transform, index) => {
    try {
      validateTransform(transform);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new ValidationError(`Invalid transform at index ${index}: ${errorMessage}`);
    }
  });
}

/**
 * Validates effect data structure
 */
export function validateEffect(effect: Effect): void {
  if (!effect.id || typeof effect.id !== 'string') {
    throw new ValidationError('Effect must have a valid string ID');
  }

  const validEffectTypes = ['fade-in', 'fade-out', 'blur', 'brightness', 'contrast', 'saturation', 'volume-adjust'];
  if (!validEffectTypes.includes(effect.type)) {
    throw new ValidationError(`Effect type must be one of: ${validEffectTypes.join(', ')}`);
  }

  if (!effect.parameters || typeof effect.parameters !== 'object') {
    throw new ValidationError('Effect must have parameters object');
  }

  if (typeof effect.startTime !== 'number' || effect.startTime < 0) {
    throw new ValidationError('Effect start time must be a non-negative number');
  }

  if (typeof effect.duration !== 'number' || effect.duration <= 0) {
    throw new ValidationError('Effect duration must be a positive number');
  }
}

/**
 * Validates transform data structure
 */
export function validateTransform(transform: Transform): void {
  if (!transform.crop || typeof transform.crop !== 'object') {
    throw new ValidationError('Transform must have a crop object');
  }

  const { crop, scale, position } = transform;

  // Validate crop
  if (typeof crop.x !== 'number' || typeof crop.y !== 'number' ||
      typeof crop.width !== 'number' || typeof crop.height !== 'number') {
    throw new ValidationError('Crop values must be numbers');
  }

  if (crop.width <= 0 || crop.height <= 0) {
    throw new ValidationError('Crop width and height must be positive');
  }

  // Validate scale
  if (!scale || typeof scale !== 'object') {
    throw new ValidationError('Transform must have a scale object');
  }

  if (typeof scale.x !== 'number' || typeof scale.y !== 'number') {
    throw new ValidationError('Scale values must be numbers');
  }

  if (scale.x <= 0 || scale.y <= 0) {
    throw new ValidationError('Scale values must be positive');
  }

  // Validate rotation
  if (typeof transform.rotation !== 'number') {
    throw new ValidationError('Rotation must be a number');
  }

  // Validate position
  if (!position || typeof position !== 'object') {
    throw new ValidationError('Transform must have a position object');
  }

  if (typeof position.x !== 'number' || typeof position.y !== 'number') {
    throw new ValidationError('Position values must be numbers');
  }
}

/**
 * Validates export settings
 */
export function validateExportSettings(settings: ExportSettings): void {
  const validResolutions = ['720p', '1080p', '4K'];
  if (!validResolutions.includes(settings.resolution)) {
    throw new ValidationError(`Resolution must be one of: ${validResolutions.join(', ')}`);
  }

  if (typeof settings.framerate !== 'number' || settings.framerate <= 0) {
    throw new ValidationError('Framerate must be a positive number');
  }

  if (typeof settings.bitrate !== 'number' || settings.bitrate <= 0) {
    throw new ValidationError('Bitrate must be a positive number');
  }

  const validFormats = ['mp4', 'webm'];
  if (!validFormats.includes(settings.format)) {
    throw new ValidationError(`Format must be one of: ${validFormats.join(', ')}`);
  }
}

/**
 * Validates clip positioning to prevent overlaps
 */
export function validateClipPositioning(clips: Clip[]): void {
  const sortedClips = [...clips].sort((a, b) => a.startTime - b.startTime);

  for (let i = 0; i < sortedClips.length - 1; i++) {
    const currentClip = sortedClips[i];
    const nextClip = sortedClips[i + 1];
    
    const currentEnd = currentClip.startTime + currentClip.duration;
    
    if (currentEnd > nextClip.startTime) {
      throw new ValidationError(
        `Clip overlap detected: Clip ${currentClip.id} ends at ${currentEnd} but clip ${nextClip.id} starts at ${nextClip.startTime}`
      );
    }
  }
}

/**
 * Validates YouTube URL format
 */
export function validateYouTubeUrl(url: string): boolean {
  const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]+(&[\w=]*)?$/;
  return youtubeRegex.test(url);
}

/**
 * Validates project data structure
 */
export function validateProject(project: Partial<Project>): void {
  if (!project.name || typeof project.name !== 'string' || !project.name.trim()) {
    throw new ValidationError('Project must have a valid name');
  }

  if (project.tracks && Array.isArray(project.tracks)) {
    project.tracks.forEach((track: Track, index: number) => {
      try {
        validateTrack(track);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        throw new ValidationError(`Invalid track at index ${index}: ${errorMessage}`);
      }
    });
  }

  if (project.exportSettings) {
    validateExportSettings(project.exportSettings);
  }
}

// Type guard functions
export function isValidTimelineData(data: any): data is TimelineData {
  try {
    validateTimelineData(data);
    return true;
  } catch {
    return false;
  }
}

export function isValidTrack(track: any): track is Track {
  try {
    validateTrack(track);
    return true;
  } catch {
    return false;
  }
}

export function isValidClip(clip: any): clip is Clip {
  try {
    validateClip(clip);
    return true;
  } catch {
    return false;
  }
}