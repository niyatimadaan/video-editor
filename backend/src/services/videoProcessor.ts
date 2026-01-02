/**
 * Video Processing Service
 * 
 * Core video processing engine using FFmpeg for video operations including:
 * - Video trimming and concatenation
 * - Video cropping and scaling
 * - Audio mixing for multiple tracks
 * - Format conversion and encoding
 */

import ffmpeg from 'fluent-ffmpeg';
import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { 
  Clip, 
  Transform, 
  Effect, 
  ProcessedClip, 
  AudioTrack, 
  Project, 
  ExportSettings,
  CropArea 
} from '../types/timeline';
import { ValidationError } from '../types/validation';
import { effectsProcessor } from './effectsProcessor';
import { keyframeProcessor } from './keyframeProcessor';
import { formatEncoder } from './formatEncoder';
import { memoryManager } from './memoryManager';

export class VideoProcessor {
  private tempDir: string;
  private outputDir: string;

  constructor() {
    this.tempDir = process.env.TEMP_DIR || path.join(process.cwd(), 'temp');
    this.outputDir = process.env.OUTPUT_DIR || path.join(process.cwd(), 'output');
    this.ensureDirectories();
  }

  /**
   * Ensure temp and output directories exist
   */
  private async ensureDirectories(): Promise<void> {
    try {
      await fs.mkdir(this.tempDir, { recursive: true });
      await fs.mkdir(this.outputDir, { recursive: true });
    } catch (error) {
      console.error('Failed to create directories:', error);
    }
  }

  /**
   * Download video from YouTube URL using yt-dlp
   */
  private async downloadYouTubeVideo(url: string, quality: string = 'best'): Promise<string> {
    const outputPath = path.join(this.tempDir, `${uuidv4()}.%(ext)s`);
    
    return new Promise((resolve, reject) => {
      const ytdlp = spawn('yt-dlp', [
        '--format', quality,
        '--output', outputPath,
        url
      ]);

      let stderr = '';
      let downloadedFile = '';

      ytdlp.stdout.on('data', (data) => {
        const output = data.toString();
        // Extract the actual downloaded filename
        const match = output.match(/\[download\] Destination: (.+)/);
        if (match) {
          downloadedFile = match[1];
        }
      });

      ytdlp.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      ytdlp.on('close', (code) => {
        if (code === 0 && downloadedFile) {
          resolve(downloadedFile);
        } else {
          reject(new ValidationError(`Failed to download video: ${stderr}`));
        }
      });

      ytdlp.on('error', (error) => {
        reject(new ValidationError(`yt-dlp execution failed: ${error.message}`));
      });
    });
  }

  /**
   * Trim a video clip to specified start and end times
   */
  async trimClip(sourceFile: string, startTime: number, endTime: number): Promise<string> {
    const outputPath = path.join(this.tempDir, `trimmed_${uuidv4()}.mp4`);
    const duration = endTime - startTime;

    if (duration <= 0) {
      throw new ValidationError('End time must be greater than start time');
    }

    return new Promise((resolve, reject) => {
      ffmpeg(sourceFile)
        .seekInput(startTime)
        .duration(duration)
        .videoCodec('libx264')
        .audioCodec('aac')
        .output(outputPath)
        .on('end', () => resolve(outputPath))
        .on('error', (error) => reject(new ValidationError(`Trimming failed: ${error.message}`)))
        .run();
    });
  }

  /**
   * Crop video to specified area
   */
  async cropVideo(sourceFile: string, cropArea: CropArea): Promise<string> {
    const outputPath = path.join(this.tempDir, `cropped_${uuidv4()}.mp4`);

    if (cropArea.width <= 0 || cropArea.height <= 0) {
      throw new ValidationError('Crop width and height must be positive');
    }

    return new Promise((resolve, reject) => {
      ffmpeg(sourceFile)
        .videoFilter(`crop=${cropArea.width}:${cropArea.height}:${cropArea.x}:${cropArea.y}`)
        .videoCodec('libx264')
        .audioCodec('copy')
        .output(outputPath)
        .on('end', () => resolve(outputPath))
        .on('error', (error) => reject(new ValidationError(`Cropping failed: ${error.message}`)))
        .run();
    });
  }

  /**
   * Scale video to specified dimensions
   */
  async scaleVideo(sourceFile: string, scaleX: number, scaleY: number): Promise<string> {
    const outputPath = path.join(this.tempDir, `scaled_${uuidv4()}.mp4`);

    if (scaleX <= 0 || scaleY <= 0) {
      throw new ValidationError('Scale values must be positive');
    }

    return new Promise((resolve, reject) => {
      ffmpeg(sourceFile)
        .videoFilter(`scale=iw*${scaleX}:ih*${scaleY}`)
        .videoCodec('libx264')
        .audioCodec('copy')
        .output(outputPath)
        .on('end', () => resolve(outputPath))
        .on('error', (error) => reject(new ValidationError(`Scaling failed: ${error.message}`)))
        .run();
    });
  }

  /**
   * Apply transform (crop, scale, position, rotation) to video
   */
  async applyTransform(sourceFile: string, transform: Transform): Promise<string> {
    const outputPath = path.join(this.tempDir, `transformed_${uuidv4()}.mp4`);
    
    // Build complex filter for all transformations
    const filters: string[] = [];
    
    // Apply crop
    if (transform.crop.width > 0 && transform.crop.height > 0) {
      filters.push(`crop=${transform.crop.width}:${transform.crop.height}:${transform.crop.x}:${transform.crop.y}`);
    }
    
    // Apply scale
    if (transform.scale.x !== 1 || transform.scale.y !== 1) {
      filters.push(`scale=iw*${transform.scale.x}:ih*${transform.scale.y}`);
    }
    
    // Apply rotation (convert degrees to radians)
    if (transform.rotation !== 0) {
      const radians = (transform.rotation * Math.PI) / 180;
      filters.push(`rotate=${radians}`);
    }

    // Apply position offset using pad filter
    if (transform.position.x !== 0 || transform.position.y !== 0) {
      filters.push(`pad=iw+${Math.abs(transform.position.x)}:ih+${Math.abs(transform.position.y)}:${Math.max(0, transform.position.x)}:${Math.max(0, transform.position.y)}`);
    }

    const filterChain = filters.join(',');

    return new Promise((resolve, reject) => {
      const command = ffmpeg(sourceFile)
        .videoCodec('libx264')
        .audioCodec('copy')
        .output(outputPath);

      if (filterChain) {
        command.videoFilter(filterChain);
      }

      command
        .on('end', () => resolve(outputPath))
        .on('error', (error) => reject(new ValidationError(`Transform failed: ${error.message}`)))
        .run();
    });
  }

  /**
   * Concatenate multiple video clips into a single video
   */
  async concatenateClips(clips: ProcessedClip[]): Promise<string> {
    if (clips.length === 0) {
      throw new ValidationError('No clips provided for concatenation');
    }

    if (clips.length === 1) {
      return clips[0].filePath;
    }

    const outputPath = path.join(this.tempDir, `concatenated_${uuidv4()}.mp4`);
    const listFilePath = path.join(this.tempDir, `concat_list_${uuidv4()}.txt`);

    // Create concat list file
    const listContent = clips
      .map(clip => `file '${path.resolve(clip.filePath)}'`)
      .join('\n');

    await fs.writeFile(listFilePath, listContent);

    return new Promise((resolve, reject) => {
      ffmpeg()
        .input(listFilePath)
        .inputOptions(['-f', 'concat', '-safe', '0'])
        .videoCodec('libx264')
        .audioCodec('aac')
        .output(outputPath)
        .on('end', async () => {
          // Clean up list file
          try {
            await fs.unlink(listFilePath);
          } catch (error) {
            console.warn('Failed to clean up concat list file:', error);
          }
          resolve(outputPath);
        })
        .on('error', async (error) => {
          // Clean up list file on error
          try {
            await fs.unlink(listFilePath);
          } catch (cleanupError) {
            console.warn('Failed to clean up concat list file:', cleanupError);
          }
          reject(new ValidationError(`Concatenation failed: ${error.message}`));
        })
        .run();
    });
  }

  /**
   * Mix multiple audio tracks with a video
   */
  async mixAudio(videoFile: string, audioTracks: AudioTrack[]): Promise<string> {
    if (audioTracks.length === 0) {
      return videoFile; // No audio to mix
    }

    const outputPath = path.join(this.tempDir, `mixed_audio_${uuidv4()}.mp4`);

    return new Promise((resolve, reject) => {
      const command = ffmpeg(videoFile);

      // Add all audio inputs
      audioTracks.forEach(track => {
        command.input(track.filePath);
      });

      // Build complex filter for audio mixing
      const audioFilters: string[] = [];
      const audioInputs: string[] = ['0:a']; // Original video audio

      audioTracks.forEach((track, index) => {
        const inputIndex = index + 1;
        // Apply volume adjustment
        if (track.volume !== 1) {
          audioFilters.push(`[${inputIndex}:a]volume=${track.volume}[a${inputIndex}]`);
          audioInputs.push(`[a${inputIndex}]`);
        } else {
          audioInputs.push(`[${inputIndex}:a]`);
        }
      });

      // Mix all audio streams
      const mixFilter = `${audioInputs.join('')}amix=inputs=${audioInputs.length}:duration=longest[aout]`;
      audioFilters.push(mixFilter);

      command
        .complexFilter(audioFilters)
        .outputOptions(['-map', '0:v', '-map', '[aout]'])
        .videoCodec('copy')
        .audioCodec('aac')
        .output(outputPath)
        .on('end', () => resolve(outputPath))
        .on('error', (error) => reject(new ValidationError(`Audio mixing failed: ${error.message}`)))
        .run();
    });
  }

  /**
   * Process a single clip with all its transformations and effects
   */
  async processClip(clip: Clip): Promise<ProcessedClip> {
    const jobId = `clip_${clip.id}_${Date.now()}`;
    
    try {
      // Since we're streaming from disk with FFmpeg, we don't need heavy memory management
      // Just register the job for tracking purposes
      memoryManager.registerJob({
        id: jobId,
        type: 'video',
        estimatedMemory: 50 * 1024 * 1024, // 50MB - FFmpeg streams efficiently from disk
        tempFiles: [],
        priority: 75
      });

      console.log(`Processing clip ${clip.id}...`);

      // Download the source video to disk (already streams, doesn't load to RAM)
      let currentFile = await this.downloadYouTubeVideo(clip.sourceUrl);
      memoryManager.registerTempFile(currentFile);
      
      // Update memory usage
      const fileSize = await this.getFileSize(currentFile);
      memoryManager.updateJobMemory(jobId, fileSize);
      
      // Apply trimming if needed
      if (clip.trimStart > 0 || clip.trimEnd > 0) {
        const sourceInfo = await this.getVideoInfo(currentFile);
        const sourceDuration = sourceInfo.duration;
        const startTime = clip.trimStart;
        const endTime = sourceDuration - clip.trimEnd;
        
        const trimmedFile = await this.trimClip(currentFile, startTime, endTime);
        
        // Clean up previous file and update tracking
        await this.cleanupFile(currentFile);
        memoryManager.unregisterTempFile(currentFile);
        memoryManager.registerTempFile(trimmedFile);
        currentFile = trimmedFile;
        
        // Update memory usage
        const newFileSize = await this.getFileSize(currentFile);
        memoryManager.updateJobMemory(jobId, newFileSize);
      }

      // Apply static transforms if any (non-animated)
      if (clip.transforms.length > 0) {
        for (const transform of clip.transforms) {
          const transformedFile = await this.applyTransform(currentFile, transform);
          
          // Clean up previous file and update tracking
          await this.cleanupFile(currentFile);
          memoryManager.unregisterTempFile(currentFile);
          memoryManager.registerTempFile(transformedFile);
          currentFile = transformedFile;
          
          // Update memory usage
          const newFileSize = await this.getFileSize(currentFile);
          memoryManager.updateJobMemory(jobId, newFileSize);
        }
      }

      // Apply keyframe animations if any
      if (clip.animatedProperties && clip.animatedProperties.length > 0) {
        const animatedFile = await keyframeProcessor.applyKeyframeAnimations(currentFile, clip);
        
        // Clean up previous file if it was changed
        if (animatedFile !== currentFile) {
          await this.cleanupFile(currentFile);
          memoryManager.unregisterTempFile(currentFile);
          memoryManager.registerTempFile(animatedFile);
          currentFile = animatedFile;
          
          // Update memory usage
          const newFileSize = await this.getFileSize(currentFile);
          memoryManager.updateJobMemory(jobId, newFileSize);
        }
      }

      // Apply effects if any
      if (clip.effects.length > 0) {
        const effectsFile = await effectsProcessor.applyEffects(currentFile, clip.effects);
        
        // Clean up previous file and update tracking
        await this.cleanupFile(currentFile);
        memoryManager.unregisterTempFile(currentFile);
        memoryManager.registerTempFile(effectsFile);
        currentFile = effectsFile;
        
        // Update memory usage
        const newFileSize = await this.getFileSize(currentFile);
        memoryManager.updateJobMemory(jobId, newFileSize);
      }

      // Complete the job
      await memoryManager.completeJob(jobId);

      return {
        id: clip.id,
        filePath: currentFile,
        startTime: clip.startTime,
        duration: clip.duration
      };

    } catch (error) {
      // Cancel the job on error
      await memoryManager.cancelJob(jobId);
      throw new ValidationError(`Failed to process clip ${clip.id}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get video information using ffprobe
   */
  private async getVideoInfo(filePath: string): Promise<{ duration: number; width: number; height: number }> {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(filePath, (error, metadata) => {
        if (error) {
          reject(new ValidationError(`Failed to get video info: ${error.message}`));
          return;
        }

        const videoStream = metadata.streams.find(stream => stream.codec_type === 'video');
        if (!videoStream) {
          reject(new ValidationError('No video stream found'));
          return;
        }

        resolve({
          duration: metadata.format.duration || 0,
          width: videoStream.width || 0,
          height: videoStream.height || 0
        });
      });
    });
  }

  /**
   * Clean up temporary file
   */
  private async cleanupFile(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      console.warn(`Failed to cleanup file ${filePath}:`, error);
    }
  }

  /**
   * Clean up all files in temp directory older than specified hours
   */
  async cleanupTempFiles(olderThanHours: number = 24): Promise<void> {
    try {
      const files = await fs.readdir(this.tempDir);
      const cutoffTime = Date.now() - (olderThanHours * 60 * 60 * 1000);

      for (const file of files) {
        const filePath = path.join(this.tempDir, file);
        const stats = await fs.stat(filePath);
        
        if (stats.mtime.getTime() < cutoffTime) {
          await fs.unlink(filePath);
          memoryManager.unregisterTempFile(filePath);
          console.log(`Cleaned up old temp file: ${file}`);
        }
      }
    } catch (error) {
      console.error('Failed to cleanup temp files:', error);
    }
  }

  /**
   * Estimate memory usage for processing a clip
   */
  private estimateClipMemory(clip: Clip): number {
    // Base memory estimate (in bytes)
    let estimatedMemory = 100 * 1024 * 1024; // 100MB base

    // Add memory for duration (longer clips need more memory)
    estimatedMemory += clip.duration * 10 * 1024 * 1024; // 10MB per second

    // Add memory for effects
    estimatedMemory += clip.effects.length * 50 * 1024 * 1024; // 50MB per effect

    // Add memory for transforms
    estimatedMemory += clip.transforms.length * 30 * 1024 * 1024; // 30MB per transform

    // Add memory for keyframe animations
    if (clip.animatedProperties) {
      estimatedMemory += clip.animatedProperties.length * 40 * 1024 * 1024; // 40MB per animated property
    }

    return estimatedMemory;
  }

  /**
   * Wait for a job to start processing
   */
  private async waitForJobStart(jobId: string): Promise<void> {
    return new Promise((resolve) => {
      const handler = (job: any) => {
        if (job.id === jobId) {
          memoryManager.off('jobStarted', handler);
          resolve();
        }
      };
      memoryManager.on('jobStarted', handler);
      
      // Timeout after 30 seconds
      setTimeout(() => {
        memoryManager.off('jobStarted', handler);
        console.log(`Job ${jobId} start timeout, proceeding anyway`);
        resolve();
      }, 30000);
    });
  }

  /**
   * Get file size in bytes
   */
  private async getFileSize(filePath: string): Promise<number> {
    try {
      const stats = await fs.stat(filePath);
      return stats.size;
    } catch (error) {
      return 0;
    }
  }

  /**
   * Get temp directory path
   */
  getTempDir(): string {
    return this.tempDir;
  }

  /**
   * Get output directory path
   */
  getOutputDir(): string {
    return this.outputDir;
  }

  /**
   * Render final video from project data
   */
  async renderFinalVideo(project: Project): Promise<string> {
    try {
      const outputPath = path.join(this.outputDir, `final_${project.id}_${uuidv4()}.mp4`);
      
      // Process all video clips
      const processedVideoClips: ProcessedClip[] = [];
      const processedAudioTracks: AudioTrack[] = [];

      for (const track of project.tracks) {
        if (track.type === 'video') {
          for (const clip of track.clips) {
            const processedClip = await this.processClip(clip);
            processedVideoClips.push(processedClip);
          }
        } else if (track.type === 'audio') {
          for (const clip of track.clips) {
            // Download and process audio clips
            const audioFile = await this.downloadYouTubeVideo(clip.sourceUrl, 'bestaudio');
            
            // Apply audio trimming if needed
            let processedAudioFile = audioFile;
            if (clip.trimStart > 0 || clip.trimEnd > 0) {
              const sourceInfo = await this.getVideoInfo(audioFile);
              const sourceDuration = sourceInfo.duration;
              const startTime = clip.trimStart;
              const endTime = sourceDuration - clip.trimEnd;
              
              processedAudioFile = await this.trimClip(audioFile, startTime, endTime);
              await this.cleanupFile(audioFile);
            }

            processedAudioTracks.push({
              id: clip.id,
              filePath: processedAudioFile,
              volume: clip.volume * track.volume,
              startTime: clip.startTime,
              duration: clip.duration
            });
          }
        }
      }

      // Concatenate video clips if multiple
      let finalVideoFile: string;
      if (processedVideoClips.length === 0) {
        throw new ValidationError('No video clips to process');
      } else if (processedVideoClips.length === 1) {
        finalVideoFile = processedVideoClips[0].filePath;
      } else {
        finalVideoFile = await this.concatenateClips(processedVideoClips);
      }

      // Mix audio if any audio tracks exist
      let finalFile: string;
      if (processedAudioTracks.length > 0) {
        finalFile = await this.mixAudio(finalVideoFile, processedAudioTracks);
      } else {
        finalFile = finalVideoFile;
      }

      // Apply final encoding with export settings
      const encodedFile = await this.applyFinalEncoding(finalFile, project.exportSettings, outputPath);

      // Clean up intermediate files
      await this.cleanupProcessedFiles(processedVideoClips, processedAudioTracks);
      if (finalFile !== finalVideoFile && finalVideoFile !== processedVideoClips[0]?.filePath) {
        await this.cleanupFile(finalVideoFile);
      }
      if (finalFile !== encodedFile) {
        await this.cleanupFile(finalFile);
      }

      return encodedFile;

    } catch (error) {
      throw new ValidationError(`Failed to render final video: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Apply final encoding with export settings using format encoder
   */
  private async applyFinalEncoding(sourceFile: string, exportSettings: ExportSettings, outputPath: string): Promise<string> {
    try {
      // Validate export settings
      formatEncoder.validateExportSettings(exportSettings);

      // Use format encoder for encoding
      const encodedFile = await formatEncoder.encodeVideo(sourceFile, exportSettings, path.basename(outputPath));
      
      return encodedFile;
    } catch (error) {
      throw new ValidationError(`Final encoding failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Clean up processed files
   */
  private async cleanupProcessedFiles(videoClips: ProcessedClip[], audioTracks: AudioTrack[]): Promise<void> {
    const cleanupPromises: Promise<void>[] = [];

    videoClips.forEach(clip => {
      cleanupPromises.push(this.cleanupFile(clip.filePath));
    });

    audioTracks.forEach(track => {
      cleanupPromises.push(this.cleanupFile(track.filePath));
    });

    await Promise.allSettled(cleanupPromises);
  }
}

// Export singleton instance
export const videoProcessor = new VideoProcessor();