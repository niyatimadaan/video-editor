/**
 * Format Encoder Service
 * 
 * Handles format-specific encoding settings and codec selection for different
 * export formats (MP4, WebM) with quality and resolution options.
 */

import ffmpeg from 'fluent-ffmpeg';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { ExportSettings } from '../types/timeline';
import { ValidationError } from '../types/validation';

export interface EncodingProfile {
  videoCodec: string;
  audioCodec: string;
  container: string;
  videoBitrate: number;
  audioBitrate: string;
  additionalOptions: string[];
}

export class FormatEncoder {
  private outputDir: string;

  constructor(outputDir: string) {
    this.outputDir = outputDir;
  }

  /**
   * Get encoding profile for specific format and quality
   */
  getEncodingProfile(exportSettings: ExportSettings): EncodingProfile {
    const { format, quality = 'medium', resolution } = exportSettings;

    // Base bitrates by resolution and quality
    const baseBitrates = {
      '720p': { low: 1500000, medium: 2500000, high: 4000000, ultra: 6000000 },
      '1080p': { low: 3000000, medium: 5000000, high: 8000000, ultra: 12000000 },
      '4K': { low: 8000000, medium: 15000000, high: 25000000, ultra: 40000000 }
    };

    const videoBitrate = exportSettings.bitrate || baseBitrates[resolution][quality];

    switch (format) {
      case 'mp4':
        return this.getMp4Profile(exportSettings, videoBitrate);
      case 'webm':
        return this.getWebmProfile(exportSettings, videoBitrate);
      default:
        throw new ValidationError(`Unsupported format: ${format}`);
    }
  }

  /**
   * Get MP4 encoding profile
   */
  private getMp4Profile(exportSettings: ExportSettings, videoBitrate: number): EncodingProfile {
    const { videoCodec = 'h264', audioCodec = 'aac', quality = 'medium' } = exportSettings;

    let codec: string;
    let additionalOptions: string[] = [];

    switch (videoCodec) {
      case 'h264':
        codec = 'libx264';
        // H.264 quality presets
        switch (quality) {
          case 'low':
            additionalOptions = ['-preset', 'fast', '-crf', '28'];
            break;
          case 'medium':
            additionalOptions = ['-preset', 'medium', '-crf', '23'];
            break;
          case 'high':
            additionalOptions = ['-preset', 'slow', '-crf', '18'];
            break;
          case 'ultra':
            additionalOptions = ['-preset', 'veryslow', '-crf', '15'];
            break;
        }
        break;
      case 'h265':
        codec = 'libx265';
        // H.265 quality presets (more efficient, smaller files)
        switch (quality) {
          case 'low':
            additionalOptions = ['-preset', 'fast', '-crf', '30'];
            break;
          case 'medium':
            additionalOptions = ['-preset', 'medium', '-crf', '25'];
            break;
          case 'high':
            additionalOptions = ['-preset', 'slow', '-crf', '20'];
            break;
          case 'ultra':
            additionalOptions = ['-preset', 'veryslow', '-crf', '17'];
            break;
        }
        break;
      default:
        throw new ValidationError(`Unsupported video codec for MP4: ${videoCodec}`);
    }

    const audioCodecName = audioCodec === 'aac' ? 'aac' : 'libmp3lame';
    const audioBitrate = this.getAudioBitrate(audioCodec, quality);

    return {
      videoCodec: codec,
      audioCodec: audioCodecName,
      container: 'mp4',
      videoBitrate,
      audioBitrate,
      additionalOptions
    };
  }

  /**
   * Get WebM encoding profile
   */
  private getWebmProfile(exportSettings: ExportSettings, videoBitrate: number): EncodingProfile {
    const { videoCodec = 'vp9', audioCodec = 'opus', quality = 'medium' } = exportSettings;

    let codec: string;
    let additionalOptions: string[] = [];

    switch (videoCodec) {
      case 'vp8':
        codec = 'libvpx';
        // VP8 quality settings
        switch (quality) {
          case 'low':
            additionalOptions = ['-cpu-used', '4', '-crf', '35'];
            break;
          case 'medium':
            additionalOptions = ['-cpu-used', '2', '-crf', '30'];
            break;
          case 'high':
            additionalOptions = ['-cpu-used', '1', '-crf', '25'];
            break;
          case 'ultra':
            additionalOptions = ['-cpu-used', '0', '-crf', '20'];
            break;
        }
        break;
      case 'vp9':
        codec = 'libvpx-vp9';
        // VP9 quality settings (more efficient than VP8)
        switch (quality) {
          case 'low':
            additionalOptions = ['-cpu-used', '4', '-crf', '37'];
            break;
          case 'medium':
            additionalOptions = ['-cpu-used', '2', '-crf', '32'];
            break;
          case 'high':
            additionalOptions = ['-cpu-used', '1', '-crf', '27'];
            break;
          case 'ultra':
            additionalOptions = ['-cpu-used', '0', '-crf', '22'];
            break;
        }
        break;
      case 'av1':
        codec = 'libaom-av1';
        // AV1 quality settings (most efficient, but slower encoding)
        switch (quality) {
          case 'low':
            additionalOptions = ['-cpu-used', '8', '-crf', '40'];
            break;
          case 'medium':
            additionalOptions = ['-cpu-used', '6', '-crf', '35'];
            break;
          case 'high':
            additionalOptions = ['-cpu-used', '4', '-crf', '30'];
            break;
          case 'ultra':
            additionalOptions = ['-cpu-used', '2', '-crf', '25'];
            break;
        }
        break;
      default:
        throw new ValidationError(`Unsupported video codec for WebM: ${videoCodec}`);
    }

    const audioCodecName = audioCodec === 'opus' ? 'libopus' : 'libvorbis';
    const audioBitrate = this.getAudioBitrate(audioCodec, quality);

    return {
      videoCodec: codec,
      audioCodec: audioCodecName,
      container: 'webm',
      videoBitrate,
      audioBitrate,
      additionalOptions
    };
  }

  /**
   * Get appropriate audio bitrate based on codec and quality
   */
  private getAudioBitrate(audioCodec: string, quality: string): string {
    const bitrates = {
      aac: { low: '96k', medium: '128k', high: '192k', ultra: '256k' },
      opus: { low: '96k', medium: '128k', high: '160k', ultra: '192k' },
      vorbis: { low: '112k', medium: '160k', high: '192k', ultra: '256k' }
    };

    return bitrates[audioCodec as keyof typeof bitrates]?.[quality as keyof typeof bitrates.aac] || '128k';
  }

  /**
   * Encode video with format-specific settings
   */
  async encodeVideo(
    sourceFile: string, 
    exportSettings: ExportSettings, 
    outputFileName?: string
  ): Promise<string> {
    const profile = this.getEncodingProfile(exportSettings);
    const fileName = outputFileName || `export_${uuidv4()}.${profile.container}`;
    const outputPath = path.join(this.outputDir, fileName);

    return new Promise((resolve, reject) => {
      const command = ffmpeg(sourceFile);

      // Set resolution
      const resolutionMap = {
        '720p': '1280x720',
        '1080p': '1920x1080',
        '4K': '3840x2160'
      };

      command
        .size(resolutionMap[exportSettings.resolution])
        .fps(exportSettings.framerate)
        .videoBitrate(profile.videoBitrate)
        .videoCodec(profile.videoCodec)
        .audioCodec(profile.audioCodec)
        .audioBitrate(profile.audioBitrate);

      // Add format-specific options
      if (profile.additionalOptions.length > 0) {
        command.outputOptions(profile.additionalOptions);
      }

      // Add format-specific optimizations
      if (profile.container === 'mp4') {
        // MP4 optimizations
        command.outputOptions([
          '-movflags', '+faststart', // Enable fast start for web streaming
          '-pix_fmt', 'yuv420p'      // Ensure compatibility
        ]);
      } else if (profile.container === 'webm') {
        // WebM optimizations
        command.outputOptions([
          '-f', 'webm',
          '-row-mt', '1'  // Enable row-based multithreading for VP9/AV1
        ]);
      }

      command
        .output(outputPath)
        .on('start', (commandLine) => {
          console.log('FFmpeg encoding started:', commandLine);
        })
        .on('progress', (progress) => {
          console.log(`Encoding progress: ${progress.percent}%`);
        })
        .on('end', () => {
          console.log(`Encoding completed: ${outputPath}`);
          resolve(outputPath);
        })
        .on('error', (error) => {
          console.error('Encoding failed:', error);
          reject(new ValidationError(`Encoding failed: ${error.message}`));
        })
        .run();
    });
  }

  /**
   * Get supported formats and their capabilities
   */
  getSupportedFormats(): Record<string, any> {
    return {
      mp4: {
        container: 'MP4',
        videoCodecs: ['h264', 'h265'],
        audioCodecs: ['aac'],
        description: 'Most compatible format, works on all devices and browsers',
        fileExtension: 'mp4'
      },
      webm: {
        container: 'WebM',
        videoCodecs: ['vp8', 'vp9', 'av1'],
        audioCodecs: ['opus', 'vorbis'],
        description: 'Open format optimized for web, smaller file sizes',
        fileExtension: 'webm'
      }
    };
  }

  /**
   * Get quality presets for UI
   */
  getQualityPresets(): Record<string, any> {
    return {
      low: {
        name: 'Low Quality',
        description: 'Smallest file size, suitable for previews',
        recommendedFor: 'Social media, quick sharing'
      },
      medium: {
        name: 'Medium Quality',
        description: 'Balanced quality and file size',
        recommendedFor: 'General use, web streaming'
      },
      high: {
        name: 'High Quality',
        description: 'High quality with larger file size',
        recommendedFor: 'Professional use, archival'
      },
      ultra: {
        name: 'Ultra Quality',
        description: 'Maximum quality, largest file size',
        recommendedFor: 'Professional production, master copies'
      }
    };
  }

  /**
   * Validate export settings
   */
  validateExportSettings(exportSettings: ExportSettings): void {
    const supportedFormats = this.getSupportedFormats();
    
    if (!supportedFormats[exportSettings.format]) {
      throw new ValidationError(`Unsupported format: ${exportSettings.format}`);
    }

    const formatInfo = supportedFormats[exportSettings.format];
    
    if (exportSettings.videoCodec && !formatInfo.videoCodecs.includes(exportSettings.videoCodec)) {
      throw new ValidationError(
        `Video codec ${exportSettings.videoCodec} not supported for ${exportSettings.format}`
      );
    }

    if (exportSettings.audioCodec && !formatInfo.audioCodecs.includes(exportSettings.audioCodec)) {
      throw new ValidationError(
        `Audio codec ${exportSettings.audioCodec} not supported for ${exportSettings.format}`
      );
    }

    const validResolutions = ['720p', '1080p', '4K'];
    if (!validResolutions.includes(exportSettings.resolution)) {
      throw new ValidationError(`Invalid resolution: ${exportSettings.resolution}`);
    }

    if (exportSettings.framerate < 1 || exportSettings.framerate > 120) {
      throw new ValidationError('Framerate must be between 1 and 120 fps');
    }

    const validQualities = ['low', 'medium', 'high', 'ultra'];
    if (exportSettings.quality && !validQualities.includes(exportSettings.quality)) {
      throw new ValidationError(`Invalid quality preset: ${exportSettings.quality}`);
    }
  }
}

export const formatEncoder = new FormatEncoder(
  process.env.OUTPUT_DIR || path.join(process.cwd(), 'output')
);