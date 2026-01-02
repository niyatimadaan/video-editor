/**
 * Timeline Data Structures
 * 
 * TypeScript interfaces for the YouTube Video Editor timeline system.
 * These interfaces define the structure of timeline data, clips, tracks,
 * effects, and transformations as specified in the design document.
 */

export interface TimelineData {
  tracks: Track[];
  duration: number;
  settings: {
    fps: number;
    resolution: string;
    sampleRate: number;
  };
}

export interface Track {
  id: string;
  type: 'video' | 'audio';
  clips: Clip[];
  volume: number;
  muted: boolean;
  locked: boolean;
}

export interface Clip {
  id: string;
  sourceUrl: string;
  sourceType: 'youtube-video' | 'youtube-audio';
  startTime: number; // Position on timeline
  duration: number;  // Clip duration on timeline
  trimStart: number; // Trim from source start
  trimEnd: number;   // Trim from source end
  volume: number;
  effects: Effect[];
  transforms: Transform[];
  animatedProperties?: AnimatedProperty[]; // Keyframe animations
}

export interface Effect {
  id: string;
  type: 'fade-in' | 'fade-out' | 'blur' | 'brightness' | 'contrast' | 'saturation' | 'volume-adjust';
  parameters: Record<string, number>;
  startTime: number;
  duration: number;
}

export interface Transform {
  crop: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  scale: {
    x: number;
    y: number;
  };
  rotation: number;
  position: {
    x: number;
    y: number;
  };
}

export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MediaInfo {
  url: string;
  title: string;
  duration: number;
  formats: VideoFormat[];
  thumbnails: string[];
}

export interface VideoFormat {
  formatId: string;
  resolution: string;
  fps: number;
  filesize: number;
}

export interface Project {
  id: string;
  name: string;
  tracks: Track[];
  createdAt: Date;
  updatedAt: Date;
  exportSettings: ExportSettings;
}

export interface ExportSettings {
  resolution: '720p' | '1080p' | '4K';
  framerate: number;
  bitrate: number;
  format: 'mp4' | 'webm';
  quality?: 'low' | 'medium' | 'high' | 'ultra';
  audioCodec?: 'aac' | 'opus' | 'vorbis';
  videoCodec?: 'h264' | 'h265' | 'vp8' | 'vp9' | 'av1';
}

export interface ExportJob {
  id: string;
  projectId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  outputUrl?: string;
  error?: string;
}

export interface ProcessedClip {
  id: string;
  filePath: string;
  startTime: number;
  duration: number;
}

export interface AudioTrack {
  id: string;
  filePath: string;
  volume: number;
  startTime: number;
  duration: number;
}
export interface Keyframe {
  id: string;
  time: number; // Time position relative to clip start
  property: 'crop' | 'scale' | 'position' | 'rotation';
  value: any; // The value at this keyframe
  easing: 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';
}

export interface AnimatedProperty {
  property: 'crop' | 'scale' | 'position' | 'rotation';
  keyframes: Keyframe[];
  enabled: boolean;
}