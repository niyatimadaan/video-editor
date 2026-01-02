/**
 * Export System Tests
 * 
 * Tests for the export queue, format encoder, and download service.
 */

import { formatEncoder } from '../services/formatEncoder';
import { ExportSettings } from '../types/timeline';
import { ValidationError } from '../types/validation';

describe('Export System', () => {
  describe('Format Encoder', () => {
    test('should get encoding profile for MP4 format', () => {
      const exportSettings: ExportSettings = {
        resolution: '1080p',
        framerate: 30,
        bitrate: 5000000,
        format: 'mp4',
        quality: 'medium',
        videoCodec: 'h264',
        audioCodec: 'aac'
      };

      const profile = formatEncoder.getEncodingProfile(exportSettings);

      expect(profile.videoCodec).toBe('libx264');
      expect(profile.audioCodec).toBe('aac');
      expect(profile.container).toBe('mp4');
      expect(profile.videoBitrate).toBe(5000000);
      expect(profile.additionalOptions).toContain('-preset');
      expect(profile.additionalOptions).toContain('medium');
    });

    test('should get encoding profile for WebM format', () => {
      const exportSettings: ExportSettings = {
        resolution: '720p',
        framerate: 60,
        bitrate: 3000000,
        format: 'webm',
        quality: 'high',
        videoCodec: 'vp9',
        audioCodec: 'opus'
      };

      const profile = formatEncoder.getEncodingProfile(exportSettings);

      expect(profile.videoCodec).toBe('libvpx-vp9');
      expect(profile.audioCodec).toBe('libopus');
      expect(profile.container).toBe('webm');
      expect(profile.videoBitrate).toBe(3000000);
      expect(profile.additionalOptions).toContain('-cpu-used');
    });

    test('should validate export settings correctly', () => {
      const validSettings: ExportSettings = {
        resolution: '1080p',
        framerate: 30,
        bitrate: 5000000,
        format: 'mp4'
      };

      expect(() => formatEncoder.validateExportSettings(validSettings)).not.toThrow();
    });

    test('should throw error for invalid format', () => {
      const invalidSettings: ExportSettings = {
        resolution: '1080p',
        framerate: 30,
        bitrate: 5000000,
        format: 'avi' as any // Invalid format
      };

      expect(() => formatEncoder.validateExportSettings(invalidSettings))
        .toThrow(ValidationError);
    });

    test('should throw error for invalid resolution', () => {
      const invalidSettings: ExportSettings = {
        resolution: '480p' as any, // Invalid resolution
        framerate: 30,
        bitrate: 5000000,
        format: 'mp4'
      };

      expect(() => formatEncoder.validateExportSettings(invalidSettings))
        .toThrow(ValidationError);
    });

    test('should throw error for invalid framerate', () => {
      const invalidSettings: ExportSettings = {
        resolution: '1080p',
        framerate: 150, // Invalid framerate
        bitrate: 5000000,
        format: 'mp4'
      };

      expect(() => formatEncoder.validateExportSettings(invalidSettings))
        .toThrow(ValidationError);
    });

    test('should get supported formats', () => {
      const formats = formatEncoder.getSupportedFormats();

      expect(formats).toHaveProperty('mp4');
      expect(formats).toHaveProperty('webm');
      expect(formats.mp4.videoCodecs).toContain('h264');
      expect(formats.webm.videoCodecs).toContain('vp9');
    });

    test('should get quality presets', () => {
      const presets = formatEncoder.getQualityPresets();

      expect(presets).toHaveProperty('low');
      expect(presets).toHaveProperty('medium');
      expect(presets).toHaveProperty('high');
      expect(presets).toHaveProperty('ultra');
      expect(presets.medium).toHaveProperty('name');
      expect(presets.medium).toHaveProperty('description');
    });

    test('should handle H.265 codec for MP4', () => {
      const exportSettings: ExportSettings = {
        resolution: '4K',
        framerate: 24,
        bitrate: 15000000,
        format: 'mp4',
        quality: 'ultra',
        videoCodec: 'h265',
        audioCodec: 'aac'
      };

      const profile = formatEncoder.getEncodingProfile(exportSettings);

      expect(profile.videoCodec).toBe('libx265');
      expect(profile.additionalOptions).toContain('-preset');
      expect(profile.additionalOptions).toContain('veryslow');
    });

    test('should handle AV1 codec for WebM', () => {
      const exportSettings: ExportSettings = {
        resolution: '1080p',
        framerate: 30,
        bitrate: 8000000,
        format: 'webm',
        quality: 'high',
        videoCodec: 'av1',
        audioCodec: 'opus'
      };

      const profile = formatEncoder.getEncodingProfile(exportSettings);

      expect(profile.videoCodec).toBe('libaom-av1');
      expect(profile.audioCodec).toBe('libopus');
      expect(profile.additionalOptions).toContain('-cpu-used');
    });

    test('should throw error for unsupported codec combination', () => {
      const invalidSettings: ExportSettings = {
        resolution: '1080p',
        framerate: 30,
        bitrate: 5000000,
        format: 'mp4',
        videoCodec: 'vp9' as any, // VP9 not supported for MP4
        audioCodec: 'aac'
      };

      expect(() => formatEncoder.getEncodingProfile(invalidSettings))
        .toThrow(ValidationError);
    });

    test('should use default bitrate based on resolution and quality', () => {
      const exportSettings: ExportSettings = {
        resolution: '720p',
        framerate: 30,
        bitrate: 0, // Will use default
        format: 'mp4',
        quality: 'low'
      };

      const profile = formatEncoder.getEncodingProfile(exportSettings);

      // Should use low quality bitrate for 720p (1.5Mbps)
      expect(profile.videoBitrate).toBe(1500000);
    });
  });
});