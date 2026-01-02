/**
 * Types and Validation Exports
 * 
 * Central export point for all timeline data types and validation functions
 * used throughout the YouTube Video Editor backend.
 */

// Timeline data structures
export type {
  TimelineData,
  Track,
  Clip,
  Effect,
  Transform,
  CropArea,
  MediaInfo,
  VideoFormat,
  Project,
  ExportSettings,
  ExportJob,
  ProcessedClip,
  AudioTrack,
  Keyframe,
  AnimatedProperty
} from './timeline';

// Validation functions and error class
export {
  ValidationError,
  validateTimelineData,
  validateTimelineSettings,
  validateTrack,
  validateClip,
  validateEffect,
  validateTransform,
  validateExportSettings,
  validateClipPositioning,
  validateYouTubeUrl,
  validateProject,
  isValidTimelineData,
  isValidTrack,
  isValidClip
} from './validation';