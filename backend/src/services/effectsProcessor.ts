/**
 * Visual Effects Processing Service
 * 
 * Handles application of visual effects to video clips using FFmpeg filters.
 * Supports blur, brightness, contrast, saturation adjustments and ensures
 * effects are applied in the correct order for optimal results.
 */

import ffmpeg from 'fluent-ffmpeg';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { Effect } from '../types/timeline';
import { ValidationError } from '../types/validation';

export class EffectsProcessor {
  private tempDir: string;

  constructor(tempDir?: string) {
    this.tempDir = tempDir || process.env.TEMP_DIR || path.join(process.cwd(), 'temp');
  }

  /**
   * Apply a single effect to a video file
   */
  async applySingleEffect(sourceFile: string, effect: Effect): Promise<string> {
    const outputPath = path.join(this.tempDir, `effect_${effect.type}_${uuidv4()}.mp4`);
    
    const filterString = this.buildEffectFilter(effect);
    
    return new Promise((resolve, reject) => {
      ffmpeg(sourceFile)
        .videoFilter(filterString)
        .videoCodec('libx264')
        .audioCodec('copy')
        .output(outputPath)
        .on('end', () => resolve(outputPath))
        .on('error', (error) => reject(new ValidationError(`Effect ${effect.type} failed: ${error.message}`)))
        .run();
    });
  }

  /**
   * Apply multiple effects to a video file in the correct order
   * Effects are applied in this order for optimal results:
   * 1. Brightness/Contrast adjustments
   * 2. Saturation adjustments  
   * 3. Blur effects
   * 4. Fade effects
   */
  async applyEffects(sourceFile: string, effects: Effect[]): Promise<string> {
    if (effects.length === 0) {
      return sourceFile;
    }

    // Sort effects by priority order
    const sortedEffects = this.sortEffectsByPriority(effects);
    
    // Build combined filter chain for better performance
    const filterChain = this.buildCombinedFilterChain(sortedEffects);
    
    const outputPath = path.join(this.tempDir, `effects_applied_${uuidv4()}.mp4`);

    return new Promise((resolve, reject) => {
      ffmpeg(sourceFile)
        .videoFilter(filterChain)
        .videoCodec('libx264')
        .audioCodec('copy')
        .output(outputPath)
        .on('end', () => resolve(outputPath))
        .on('error', (error) => reject(new ValidationError(`Effects application failed: ${error.message}`)))
        .run();
    });
  }

  /**
   * Build FFmpeg filter string for a single effect
   */
  private buildEffectFilter(effect: Effect): string {
    switch (effect.type) {
      case 'blur':
        const blurRadius = effect.parameters.radius || 5;
        return `boxblur=${blurRadius}:${blurRadius}`;

      case 'brightness':
        const brightness = effect.parameters.value || 0;
        // FFmpeg eq filter: brightness range is -1 to 1
        const brightnessValue = Math.max(-1, Math.min(1, brightness));
        return `eq=brightness=${brightnessValue}`;

      case 'contrast':
        const contrast = effect.parameters.value || 1;
        // FFmpeg eq filter: contrast range is 0 to 4 (1 = normal)
        const contrastValue = Math.max(0, Math.min(4, contrast));
        return `eq=contrast=${contrastValue}`;

      case 'saturation':
        const saturation = effect.parameters.value || 1;
        // FFmpeg eq filter: saturation range is 0 to 3 (1 = normal)
        const saturationValue = Math.max(0, Math.min(3, saturation));
        return `eq=saturation=${saturationValue}`;

      case 'fade-in':
        const fadeInDuration = effect.duration;
        const fadeInStart = effect.startTime;
        return `fade=t=in:st=${fadeInStart}:d=${fadeInDuration}`;

      case 'fade-out':
        const fadeOutDuration = effect.duration;
        const fadeOutStart = effect.startTime;
        return `fade=t=out:st=${fadeOutStart}:d=${fadeOutDuration}`;

      default:
        throw new ValidationError(`Unsupported effect type: ${effect.type}`);
    }
  }

  /**
   * Sort effects by application priority for optimal results
   */
  private sortEffectsByPriority(effects: Effect[]): Effect[] {
    const priorityOrder = {
      'brightness': 1,
      'contrast': 2,
      'saturation': 3,
      'blur': 4,
      'fade-in': 5,
      'fade-out': 6
    };

    return [...effects].sort((a, b) => {
      const priorityA = priorityOrder[a.type as keyof typeof priorityOrder] || 999;
      const priorityB = priorityOrder[b.type as keyof typeof priorityOrder] || 999;
      return priorityA - priorityB;
    });
  }

  /**
   * Build combined filter chain for multiple effects
   * This is more efficient than applying effects sequentially
   */
  private buildCombinedFilterChain(effects: Effect[]): string {
    const filters: string[] = [];
    
    // Group color adjustment effects (brightness, contrast, saturation) into single eq filter
    const colorEffects = effects.filter(e => ['brightness', 'contrast', 'saturation'].includes(e.type));
    if (colorEffects.length > 0) {
      const eqParams: string[] = [];
      
      colorEffects.forEach(effect => {
        switch (effect.type) {
          case 'brightness':
            const brightness = Math.max(-1, Math.min(1, effect.parameters.value || 0));
            eqParams.push(`brightness=${brightness}`);
            break;
          case 'contrast':
            const contrast = Math.max(0, Math.min(4, effect.parameters.value || 1));
            eqParams.push(`contrast=${contrast}`);
            break;
          case 'saturation':
            const saturation = Math.max(0, Math.min(3, effect.parameters.value || 1));
            eqParams.push(`saturation=${saturation}`);
            break;
        }
      });
      
      if (eqParams.length > 0) {
        filters.push(`eq=${eqParams.join(':')}`);
      }
    }

    // Add other effects individually
    const otherEffects = effects.filter(e => !['brightness', 'contrast', 'saturation'].includes(e.type));
    otherEffects.forEach(effect => {
      filters.push(this.buildEffectFilter(effect));
    });

    return filters.join(',');
  }

  /**
   * Validate effect parameters
   */
  validateEffect(effect: Effect): void {
    const validTypes = ['blur', 'brightness', 'contrast', 'saturation', 'fade-in', 'fade-out'];
    
    if (!validTypes.includes(effect.type)) {
      throw new ValidationError(`Invalid effect type: ${effect.type}`);
    }

    if (!effect.parameters || typeof effect.parameters !== 'object') {
      throw new ValidationError('Effect must have parameters object');
    }

    // Validate type-specific parameters
    switch (effect.type) {
      case 'blur':
        const radius = effect.parameters.radius;
        if (radius !== undefined && (typeof radius !== 'number' || radius < 0 || radius > 50)) {
          throw new ValidationError('Blur radius must be a number between 0 and 50');
        }
        break;

      case 'brightness':
        const brightness = effect.parameters.value;
        if (brightness !== undefined && (typeof brightness !== 'number' || brightness < -1 || brightness > 1)) {
          throw new ValidationError('Brightness value must be a number between -1 and 1');
        }
        break;

      case 'contrast':
        const contrast = effect.parameters.value;
        if (contrast !== undefined && (typeof contrast !== 'number' || contrast < 0 || contrast > 4)) {
          throw new ValidationError('Contrast value must be a number between 0 and 4');
        }
        break;

      case 'saturation':
        const saturation = effect.parameters.value;
        if (saturation !== undefined && (typeof saturation !== 'number' || saturation < 0 || saturation > 3)) {
          throw new ValidationError('Saturation value must be a number between 0 and 3');
        }
        break;

      case 'fade-in':
      case 'fade-out':
        if (typeof effect.duration !== 'number' || effect.duration <= 0) {
          throw new ValidationError('Fade effect duration must be a positive number');
        }
        if (typeof effect.startTime !== 'number' || effect.startTime < 0) {
          throw new ValidationError('Fade effect start time must be a non-negative number');
        }
        break;
    }
  }

  /**
   * Get supported effect types
   */
  getSupportedEffectTypes(): string[] {
    return ['blur', 'brightness', 'contrast', 'saturation', 'fade-in', 'fade-out'];
  }

  /**
   * Get default parameters for an effect type
   */
  getDefaultParameters(effectType: string): Record<string, number> {
    switch (effectType) {
      case 'blur':
        return { radius: 5 };
      case 'brightness':
        return { value: 0 };
      case 'contrast':
        return { value: 1 };
      case 'saturation':
        return { value: 1 };
      case 'fade-in':
      case 'fade-out':
        return {};
      default:
        return {};
    }
  }

  /**
   * Create a preset effect with default parameters
   */
  createPresetEffect(type: string, startTime: number, duration: number): Effect {
    this.validateEffectType(type);
    
    return {
      id: uuidv4(),
      type: type as Effect['type'],
      parameters: this.getDefaultParameters(type),
      startTime,
      duration
    };
  }

  /**
   * Validate effect type
   */
  private validateEffectType(type: string): void {
    const supportedTypes = this.getSupportedEffectTypes();
    if (!supportedTypes.includes(type)) {
      throw new ValidationError(`Unsupported effect type: ${type}. Supported types: ${supportedTypes.join(', ')}`);
    }
  }
}

// Export singleton instance
export const effectsProcessor = new EffectsProcessor();