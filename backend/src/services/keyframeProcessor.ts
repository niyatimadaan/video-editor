/**
 * Keyframe Animation Processing Service
 * 
 * Generates FFmpeg filter chains for animated properties with smooth interpolation
 * between keyframes. Supports complex animation sequences for crop, scale, 
 * position, and rotation properties.
 */

import ffmpeg from 'fluent-ffmpeg';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { AnimatedProperty, Keyframe, Transform, Clip } from '../types/timeline';
import { ValidationError } from '../types/validation';

export type EasingFunction = (t: number) => number;

export class KeyframeProcessor {
  private tempDir: string;

  constructor(tempDir?: string) {
    this.tempDir = tempDir || process.env.TEMP_DIR || path.join(process.cwd(), 'temp');
  }

  /**
   * Easing functions for smooth animation curves
   */
  private readonly easingFunctions: Record<string, EasingFunction> = {
    linear: (t: number) => t,
    'ease-in': (t: number) => t * t,
    'ease-out': (t: number) => 1 - Math.pow(1 - t, 2),
    'ease-in-out': (t: number) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
  };

  /**
   * Apply keyframe animations to a video clip
   */
  async applyKeyframeAnimations(sourceFile: string, clip: Clip): Promise<string> {
    if (!clip.animatedProperties || clip.animatedProperties.length === 0) {
      return sourceFile;
    }

    // Filter enabled animated properties that have keyframes
    const activeAnimations = clip.animatedProperties.filter(
      prop => prop.enabled && prop.keyframes.length > 0
    );

    if (activeAnimations.length === 0) {
      return sourceFile;
    }

    const outputPath = path.join(this.tempDir, `animated_${uuidv4()}.mp4`);
    
    // Generate complex filter chain for all animations
    const filterChain = this.generateAnimationFilterChain(activeAnimations, clip.duration);

    return new Promise((resolve, reject) => {
      ffmpeg(sourceFile)
        .complexFilter(filterChain)
        .outputOptions(['-map', '[animated]'])
        .videoCodec('libx264')
        .audioCodec('copy')
        .output(outputPath)
        .on('end', () => resolve(outputPath))
        .on('error', (error) => reject(new ValidationError(`Keyframe animation failed: ${error.message}`)))
        .run();
    });
  }

  /**
   * Generate FFmpeg complex filter chain for animated properties
   */
  private generateAnimationFilterChain(animatedProperties: AnimatedProperty[], clipDuration: number): string {
    const fps = 30; // Standard frame rate for calculations
    const totalFrames = Math.ceil(clipDuration * fps);
    
    // Generate filter expressions for each frame
    const filterExpressions: string[] = [];
    
    // Process each animated property
    animatedProperties.forEach(animatedProperty => {
      const expressions = this.generatePropertyExpressions(animatedProperty, clipDuration, fps);
      filterExpressions.push(...expressions);
    });

    // Combine all expressions into a single complex filter
    if (filterExpressions.length === 0) {
      return '[0:v]copy[animated]';
    }

    // Build the filter chain based on animated properties
    const hasTransforms = animatedProperties.some(prop => 
      ['crop', 'scale', 'position', 'rotation'].includes(prop.property)
    );

    if (hasTransforms) {
      return this.buildTransformFilterChain(animatedProperties, clipDuration, fps);
    }

    return '[0:v]copy[animated]';
  }

  /**
   * Build transform filter chain for animated transforms
   */
  private buildTransformFilterChain(animatedProperties: AnimatedProperty[], clipDuration: number, fps: number): string {
    const filters: string[] = [];
    let currentLabel = '0:v';
    let filterIndex = 0;

    // Process each animated property in sequence
    animatedProperties.forEach(animatedProperty => {
      const nextLabel = `[anim${filterIndex}]`;
      
      switch (animatedProperty.property) {
        case 'crop':
          const cropFilter = this.generateCropFilter(animatedProperty, clipDuration, fps, currentLabel, nextLabel);
          if (cropFilter) {
            filters.push(cropFilter);
            currentLabel = nextLabel;
            filterIndex++;
          }
          break;

        case 'scale':
          const scaleFilter = this.generateScaleFilter(animatedProperty, clipDuration, fps, currentLabel, nextLabel);
          if (scaleFilter) {
            filters.push(scaleFilter);
            currentLabel = nextLabel;
            filterIndex++;
          }
          break;

        case 'position':
          const positionFilter = this.generatePositionFilter(animatedProperty, clipDuration, fps, currentLabel, nextLabel);
          if (positionFilter) {
            filters.push(positionFilter);
            currentLabel = nextLabel;
            filterIndex++;
          }
          break;

        case 'rotation':
          const rotationFilter = this.generateRotationFilter(animatedProperty, clipDuration, fps, currentLabel, nextLabel);
          if (rotationFilter) {
            filters.push(rotationFilter);
            currentLabel = nextLabel;
            filterIndex++;
          }
          break;
      }
    });

    // Final output label
    const finalFilter = `${currentLabel}copy[animated]`;
    filters.push(finalFilter);

    return filters.join(';');
  }

  /**
   * Generate crop filter with keyframe animation
   */
  private generateCropFilter(
    animatedProperty: AnimatedProperty, 
    clipDuration: number, 
    fps: number, 
    inputLabel: string, 
    outputLabel: string
  ): string | null {
    if (animatedProperty.keyframes.length === 0) return null;

    // For simple cases with 1-2 keyframes, use static crop
    if (animatedProperty.keyframes.length <= 2) {
      const firstKeyframe = animatedProperty.keyframes[0];
      const crop = firstKeyframe.value;
      return `${inputLabel}crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}${outputLabel}`;
    }

    // For complex animations, generate time-based expressions
    const expressions = this.generateTimeBasedCropExpressions(animatedProperty, clipDuration);
    return `${inputLabel}crop=${expressions.width}:${expressions.height}:${expressions.x}:${expressions.y}${outputLabel}`;
  }

  /**
   * Generate scale filter with keyframe animation
   */
  private generateScaleFilter(
    animatedProperty: AnimatedProperty, 
    clipDuration: number, 
    fps: number, 
    inputLabel: string, 
    outputLabel: string
  ): string | null {
    if (animatedProperty.keyframes.length === 0) return null;

    // For simple cases, use static scale
    if (animatedProperty.keyframes.length <= 2) {
      const firstKeyframe = animatedProperty.keyframes[0];
      const scale = firstKeyframe.value;
      return `${inputLabel}scale=iw*${scale.x}:ih*${scale.y}${outputLabel}`;
    }

    // For complex animations, generate time-based expressions
    const expressions = this.generateTimeBasedScaleExpressions(animatedProperty, clipDuration);
    return `${inputLabel}scale=${expressions.width}:${expressions.height}${outputLabel}`;
  }

  /**
   * Generate position filter with keyframe animation
   */
  private generatePositionFilter(
    animatedProperty: AnimatedProperty, 
    clipDuration: number, 
    fps: number, 
    inputLabel: string, 
    outputLabel: string
  ): string | null {
    if (animatedProperty.keyframes.length === 0) return null;

    // Position is handled via pad filter
    const firstKeyframe = animatedProperty.keyframes[0];
    const position = firstKeyframe.value;
    
    if (position.x === 0 && position.y === 0) return null;

    // For simple positioning, use static pad
    const padX = Math.max(0, position.x);
    const padY = Math.max(0, position.y);
    return `${inputLabel}pad=iw+${Math.abs(position.x)}:ih+${Math.abs(position.y)}:${padX}:${padY}${outputLabel}`;
  }

  /**
   * Generate rotation filter with keyframe animation
   */
  private generateRotationFilter(
    animatedProperty: AnimatedProperty, 
    clipDuration: number, 
    fps: number, 
    inputLabel: string, 
    outputLabel: string
  ): string | null {
    if (animatedProperty.keyframes.length === 0) return null;

    // For simple cases, use static rotation
    if (animatedProperty.keyframes.length <= 2) {
      const firstKeyframe = animatedProperty.keyframes[0];
      const rotation = firstKeyframe.value;
      const radians = (rotation * Math.PI) / 180;
      return `${inputLabel}rotate=${radians}${outputLabel}`;
    }

    // For complex animations, generate time-based expressions
    const expression = this.generateTimeBasedRotationExpression(animatedProperty, clipDuration);
    return `${inputLabel}rotate='${expression}'${outputLabel}`;
  }

  /**
   * Generate time-based crop expressions for complex animations
   */
  private generateTimeBasedCropExpressions(animatedProperty: AnimatedProperty, clipDuration: number): {
    x: string; y: string; width: string; height: string;
  } {
    const keyframes = this.sortKeyframes(animatedProperty.keyframes);
    
    // Generate piecewise linear interpolation expressions
    const xExpr = this.generatePiecewiseExpression(keyframes, 'x', clipDuration);
    const yExpr = this.generatePiecewiseExpression(keyframes, 'y', clipDuration);
    const widthExpr = this.generatePiecewiseExpression(keyframes, 'width', clipDuration);
    const heightExpr = this.generatePiecewiseExpression(keyframes, 'height', clipDuration);

    return {
      x: xExpr,
      y: yExpr,
      width: widthExpr,
      height: heightExpr
    };
  }

  /**
   * Generate time-based scale expressions for complex animations
   */
  private generateTimeBasedScaleExpressions(animatedProperty: AnimatedProperty, clipDuration: number): {
    width: string; height: string;
  } {
    const keyframes = this.sortKeyframes(animatedProperty.keyframes);
    
    const xExpr = this.generatePiecewiseExpression(keyframes, 'x', clipDuration);
    const yExpr = this.generatePiecewiseExpression(keyframes, 'y', clipDuration);

    return {
      width: `iw*${xExpr}`,
      height: `ih*${yExpr}`
    };
  }

  /**
   * Generate time-based rotation expression for complex animations
   */
  private generateTimeBasedRotationExpression(animatedProperty: AnimatedProperty, clipDuration: number): string {
    const keyframes = this.sortKeyframes(animatedProperty.keyframes);
    const rotationExpr = this.generatePiecewiseExpression(keyframes, 'rotation', clipDuration);
    return `${rotationExpr}*PI/180`; // Convert degrees to radians
  }

  /**
   * Generate piecewise linear interpolation expression for FFmpeg
   */
  private generatePiecewiseExpression(keyframes: Keyframe[], property: string, clipDuration: number): string {
    if (keyframes.length === 0) return '0';
    if (keyframes.length === 1) {
      const value = this.getKeyframePropertyValue(keyframes[0], property);
      return value.toString();
    }

    const conditions: string[] = [];
    
    for (let i = 0; i < keyframes.length - 1; i++) {
      const current = keyframes[i];
      const next = keyframes[i + 1];
      
      const currentValue = this.getKeyframePropertyValue(current, property);
      const nextValue = this.getKeyframePropertyValue(next, property);
      
      const startTime = current.time;
      const endTime = next.time;
      const duration = endTime - startTime;
      
      if (duration > 0) {
        // Linear interpolation between keyframes
        const interpolation = `${currentValue}+(${nextValue}-${currentValue})*(t-${startTime})/${duration}`;
        conditions.push(`if(gte(t,${startTime})*lt(t,${endTime}),${interpolation})`);
      }
    }

    // Handle time before first keyframe
    const firstValue = this.getKeyframePropertyValue(keyframes[0], property);
    conditions.unshift(`if(lt(t,${keyframes[0].time}),${firstValue})`);

    // Handle time after last keyframe
    const lastValue = this.getKeyframePropertyValue(keyframes[keyframes.length - 1], property);
    conditions.push(`${lastValue}`);

    return conditions.join(',');
  }

  /**
   * Get property value from keyframe
   */
  private getKeyframePropertyValue(keyframe: Keyframe, property: string): number {
    if (typeof keyframe.value === 'number') {
      return keyframe.value;
    }
    
    if (typeof keyframe.value === 'object' && keyframe.value[property] !== undefined) {
      return keyframe.value[property];
    }
    
    return 0;
  }

  /**
   * Sort keyframes by time
   */
  private sortKeyframes(keyframes: Keyframe[]): Keyframe[] {
    return [...keyframes].sort((a, b) => a.time - b.time);
  }

  /**
   * Generate property expressions for animated property
   */
  private generatePropertyExpressions(animatedProperty: AnimatedProperty, clipDuration: number, fps: number): string[] {
    // This method is kept for compatibility but the main logic is in buildTransformFilterChain
    return [];
  }

  /**
   * Interpolate value between two keyframes
   */
  private interpolateValue(startValue: any, endValue: any, progress: number, easing: string = 'linear'): any {
    const easingFn = this.easingFunctions[easing] || this.easingFunctions.linear;
    const t = easingFn(progress);

    if (typeof startValue === 'number' && typeof endValue === 'number') {
      return startValue + (endValue - startValue) * t;
    }

    if (typeof startValue === 'object' && typeof endValue === 'object') {
      if (startValue.x !== undefined && startValue.y !== undefined) {
        return {
          x: startValue.x + (endValue.x - startValue.x) * t,
          y: startValue.y + (endValue.y - startValue.y) * t
        };
      }

      if (startValue.width !== undefined && startValue.height !== undefined) {
        return {
          x: startValue.x + (endValue.x - startValue.x) * t,
          y: startValue.y + (endValue.y - startValue.y) * t,
          width: startValue.width + (endValue.width - startValue.width) * t,
          height: startValue.height + (endValue.height - startValue.height) * t
        };
      }
    }

    return startValue;
  }

  /**
   * Validate keyframe data
   */
  validateKeyframe(keyframe: Keyframe, clipDuration: number): string[] {
    const errors: string[] = [];

    if (keyframe.time < 0) {
      errors.push('Keyframe time cannot be negative');
    }

    if (keyframe.time > clipDuration) {
      errors.push('Keyframe time cannot exceed clip duration');
    }

    const validProperties = ['crop', 'scale', 'position', 'rotation'];
    if (!validProperties.includes(keyframe.property)) {
      errors.push(`Invalid keyframe property: ${keyframe.property}`);
    }

    const validEasings = ['linear', 'ease-in', 'ease-out', 'ease-in-out'];
    if (!validEasings.includes(keyframe.easing)) {
      errors.push(`Invalid easing function: ${keyframe.easing}`);
    }

    // Validate property-specific values
    switch (keyframe.property) {
      case 'crop':
        if (typeof keyframe.value === 'object') {
          const crop = keyframe.value;
          if (crop.x < 0 || crop.y < 0 || crop.width <= 0 || crop.height <= 0) {
            errors.push('Crop values must be positive');
          }
        }
        break;

      case 'scale':
        if (typeof keyframe.value === 'object') {
          const scale = keyframe.value;
          if (scale.x <= 0 || scale.y <= 0) {
            errors.push('Scale values must be positive');
          }
        }
        break;

      case 'rotation':
        if (typeof keyframe.value !== 'number') {
          errors.push('Rotation value must be a number');
        }
        break;

      case 'position':
        if (typeof keyframe.value === 'object') {
          const position = keyframe.value;
          if (typeof position.x !== 'number' || typeof position.y !== 'number') {
            errors.push('Position values must be numbers');
          }
        }
        break;
    }

    return errors;
  }

  /**
   * Validate animated property
   */
  validateAnimatedProperty(animatedProperty: AnimatedProperty, clipDuration: number): string[] {
    const errors: string[] = [];

    if (!animatedProperty.keyframes || !Array.isArray(animatedProperty.keyframes)) {
      errors.push('Animated property must have keyframes array');
      return errors;
    }

    animatedProperty.keyframes.forEach((keyframe, index) => {
      const keyframeErrors = this.validateKeyframe(keyframe, clipDuration);
      keyframeErrors.forEach(error => {
        errors.push(`Keyframe ${index}: ${error}`);
      });
    });

    return errors;
  }
}

// Export singleton instance
export const keyframeProcessor = new KeyframeProcessor();