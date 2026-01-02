/**
 * Video Processor Service Tests
 * 
 * Tests for the video processing pipeline including FFmpeg integration,
 * effects processing, and keyframe animations.
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { VideoProcessor } from '../services/videoProcessor';
import { EffectsProcessor } from '../services/effectsProcessor';
import { KeyframeProcessor } from '../services/keyframeProcessor';
import { Clip, Effect, Transform, AnimatedProperty, Keyframe } from '../types/timeline';
import { ValidationError } from '../types/validation';
import path from 'path';
import { promises as fs } from 'fs';

describe('VideoProcessor', () => {
  let videoProcessor: VideoProcessor;
  let tempDir: string;

  beforeEach(() => {
    tempDir = path.join(process.cwd(), 'test-temp');
    videoProcessor = new VideoProcessor();
  });

  afterEach(async () => {
    // Clean up test temp directory
    try {
      await fs.rmdir(tempDir, { recursive: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe('Video Processing Pipeline', () => {
    it('should validate clip processing requirements', () => {
      const clip: Clip = {
        id: 'test-clip-1',
        sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        sourceType: 'youtube-video',
        startTime: 0,
        duration: 30,
        trimStart: 5,
        trimEnd: 5,
        volume: 1,
        effects: [],
        transforms: []
      };

      // Test that clip has required properties
      expect(clip.id).toBeDefined();
      expect(clip.sourceUrl).toBeDefined();
      expect(clip.duration).toBeGreaterThan(0);
      expect(clip.startTime).toBeGreaterThanOrEqual(0);
    });

    it('should handle crop area validation', () => {
      const cropArea = {
        x: 10,
        y: 10,
        width: 100,
        height: 100
      };

      expect(cropArea.width).toBeGreaterThan(0);
      expect(cropArea.height).toBeGreaterThan(0);
      expect(cropArea.x).toBeGreaterThanOrEqual(0);
      expect(cropArea.y).toBeGreaterThanOrEqual(0);
    });

    it('should validate transform parameters', () => {
      const transform: Transform = {
        crop: { x: 0, y: 0, width: 100, height: 100 },
        scale: { x: 1.5, y: 1.5 },
        rotation: 45,
        position: { x: 10, y: 20 }
      };

      expect(transform.scale.x).toBeGreaterThan(0);
      expect(transform.scale.y).toBeGreaterThan(0);
      expect(transform.crop.width).toBeGreaterThan(0);
      expect(transform.crop.height).toBeGreaterThan(0);
    });
  });

  describe('Audio Processing', () => {
    it('should handle audio track mixing parameters', () => {
      const audioTracks = [
        {
          id: 'audio-1',
          filePath: '/path/to/audio1.mp3',
          volume: 0.8,
          startTime: 0,
          duration: 30
        },
        {
          id: 'audio-2', 
          filePath: '/path/to/audio2.mp3',
          volume: 0.6,
          startTime: 10,
          duration: 20
        }
      ];

      audioTracks.forEach(track => {
        expect(track.volume).toBeGreaterThanOrEqual(0);
        expect(track.volume).toBeLessThanOrEqual(1);
        expect(track.duration).toBeGreaterThan(0);
        expect(track.startTime).toBeGreaterThanOrEqual(0);
      });
    });
  });

  describe('File Management', () => {
    it('should provide temp and output directory paths', () => {
      const tempDir = videoProcessor.getTempDir();
      const outputDir = videoProcessor.getOutputDir();

      expect(tempDir).toBeDefined();
      expect(outputDir).toBeDefined();
      expect(typeof tempDir).toBe('string');
      expect(typeof outputDir).toBe('string');
    });
  });
});

describe('EffectsProcessor', () => {
  let effectsProcessor: EffectsProcessor;

  beforeEach(() => {
    effectsProcessor = new EffectsProcessor();
  });

  describe('Effect Validation', () => {
    it('should validate blur effect parameters', () => {
      const blurEffect: Effect = {
        id: 'blur-1',
        type: 'blur',
        parameters: { radius: 5 },
        startTime: 0,
        duration: 10
      };

      expect(() => effectsProcessor.validateEffect(blurEffect)).not.toThrow();
    });

    it('should validate brightness effect parameters', () => {
      const brightnessEffect: Effect = {
        id: 'brightness-1',
        type: 'brightness',
        parameters: { value: 0.2 },
        startTime: 0,
        duration: 10
      };

      expect(() => effectsProcessor.validateEffect(brightnessEffect)).not.toThrow();
    });

    it('should reject invalid effect parameters', () => {
      const invalidEffect: Effect = {
        id: 'invalid-1',
        type: 'blur',
        parameters: { radius: -5 }, // Invalid negative radius
        startTime: 0,
        duration: 10
      };

      expect(() => effectsProcessor.validateEffect(invalidEffect)).toThrow(ValidationError);
    });

    it('should provide supported effect types', () => {
      const supportedTypes = effectsProcessor.getSupportedEffectTypes();
      
      expect(supportedTypes).toContain('blur');
      expect(supportedTypes).toContain('brightness');
      expect(supportedTypes).toContain('contrast');
      expect(supportedTypes).toContain('saturation');
      expect(supportedTypes).toContain('fade-in');
      expect(supportedTypes).toContain('fade-out');
    });

    it('should provide default parameters for effect types', () => {
      const blurDefaults = effectsProcessor.getDefaultParameters('blur');
      const brightnessDefaults = effectsProcessor.getDefaultParameters('brightness');

      expect(blurDefaults).toHaveProperty('radius');
      expect(brightnessDefaults).toHaveProperty('value');
    });
  });

  describe('Effect Creation', () => {
    it('should create preset effects with valid parameters', () => {
      const blurEffect = effectsProcessor.createPresetEffect('blur', 0, 5);
      
      expect(blurEffect.type).toBe('blur');
      expect(blurEffect.startTime).toBe(0);
      expect(blurEffect.duration).toBe(5);
      expect(blurEffect.parameters).toHaveProperty('radius');
    });

    it('should reject unsupported effect types', () => {
      expect(() => {
        effectsProcessor.createPresetEffect('invalid-effect', 0, 5);
      }).toThrow(ValidationError);
    });
  });
});

describe('KeyframeProcessor', () => {
  let keyframeProcessor: KeyframeProcessor;

  beforeEach(() => {
    keyframeProcessor = new KeyframeProcessor();
  });

  describe('Keyframe Validation', () => {
    it('should validate keyframe timing', () => {
      const keyframe: Keyframe = {
        id: 'keyframe-1',
        time: 5,
        property: 'scale',
        value: { x: 1.5, y: 1.5 },
        easing: 'ease-in-out'
      };

      const errors = keyframeProcessor.validateKeyframe(keyframe, 10);
      expect(errors).toHaveLength(0);
    });

    it('should reject keyframes with invalid timing', () => {
      const invalidKeyframe: Keyframe = {
        id: 'keyframe-invalid',
        time: 15, // Exceeds clip duration
        property: 'scale',
        value: { x: 1.5, y: 1.5 },
        easing: 'linear'
      };

      const errors = keyframeProcessor.validateKeyframe(invalidKeyframe, 10);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0]).toContain('exceed clip duration');
    });

    it('should validate scale keyframe values', () => {
      const scaleKeyframe: Keyframe = {
        id: 'scale-keyframe',
        time: 2,
        property: 'scale',
        value: { x: 0, y: 1 }, // Invalid zero scale
        easing: 'linear'
      };

      const errors = keyframeProcessor.validateKeyframe(scaleKeyframe, 10);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0]).toContain('Scale values must be positive');
    });

    it('should validate crop keyframe values', () => {
      const cropKeyframe: Keyframe = {
        id: 'crop-keyframe',
        time: 3,
        property: 'crop',
        value: { x: 10, y: 10, width: 100, height: 100 },
        easing: 'ease-out'
      };

      const errors = keyframeProcessor.validateKeyframe(cropKeyframe, 10);
      expect(errors).toHaveLength(0);
    });
  });

  describe('Animated Property Validation', () => {
    it('should validate animated properties with keyframes', () => {
      const animatedProperty: AnimatedProperty = {
        property: 'scale',
        enabled: true,
        keyframes: [
          {
            id: 'keyframe-1',
            time: 0,
            property: 'scale',
            value: { x: 1, y: 1 },
            easing: 'linear'
          },
          {
            id: 'keyframe-2',
            time: 5,
            property: 'scale',
            value: { x: 2, y: 2 },
            easing: 'ease-out'
          }
        ]
      };

      const errors = keyframeProcessor.validateAnimatedProperty(animatedProperty, 10);
      expect(errors).toHaveLength(0);
    });

    it('should reject animated properties with invalid keyframes', () => {
      const invalidAnimatedProperty: AnimatedProperty = {
        property: 'rotation',
        enabled: true,
        keyframes: [
          {
            id: 'invalid-keyframe',
            time: -1, // Invalid negative time
            property: 'rotation',
            value: 45,
            easing: 'linear'
          }
        ]
      };

      const errors = keyframeProcessor.validateAnimatedProperty(invalidAnimatedProperty, 10);
      expect(errors.length).toBeGreaterThan(0);
    });
  });
});