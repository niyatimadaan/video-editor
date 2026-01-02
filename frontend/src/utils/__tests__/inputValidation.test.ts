/**
 * Input Validation Tests
 * 
 * Tests for comprehensive input validation utilities
 */

import {
  validateYouTubeUrl,
  validateProjectName,
  validateClipTiming,
  validateTrackVolume,
  validateExportSettings,
  validateTimelineState,
  ValidationDebouncer
} from '../inputValidation';

describe('YouTube URL Validation', () => {
  test('validates correct YouTube URLs', () => {
    const validUrls = [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://youtube.com/watch?v=dQw4w9WgXcQ',
      'http://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ'
    ];

    validUrls.forEach(url => {
      const result = validateYouTubeUrl(url);
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });
  });

  test('rejects invalid YouTube URLs', () => {
    const invalidUrls = [
      '',
      'not a url',
      'https://google.com',
      'https://vimeo.com/123456',
      'ftp://youtube.com/watch?v=123',
      'javascript:alert("xss")'
    ];

    invalidUrls.forEach(url => {
      const result = validateYouTubeUrl(url);
      expect(result.isValid).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  test('provides warnings for suspicious URLs', () => {
    const result = validateYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s');
    expect(result.isValid).toBe(true);
    expect(result.warning).toContain('Timestamp parameters');
  });
});

describe('Project Name Validation', () => {
  test('validates correct project names', () => {
    const validNames = [
      'My Project',
      'Video Edit 2024',
      'test-project',
      'Project_123'
    ];

    validNames.forEach(name => {
      const result = validateProjectName(name);
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });
  });

  test('rejects invalid project names', () => {
    const invalidNames = [
      '',
      ' ',
      'a', // too short
      'x'.repeat(101), // too long
      'project<test>',
      'project/test',
      'CON', // reserved name
      'PRN' // reserved name
    ];

    invalidNames.forEach(name => {
      const result = validateProjectName(name);
      expect(result.isValid).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  test('provides warnings for problematic names', () => {
    const result = validateProjectName('.hidden-project.');
    expect(result.isValid).toBe(true);
    expect(result.warning).toContain('dots');
  });
});

describe('ValidationDebouncer', () => {
  test('debounces validation calls', (done) => {
    const debouncer = new ValidationDebouncer();
    let callCount = 0;

    const validator = (value: string) => {
      callCount++;
      return { isValid: true };
    };

    const callback = (result: any) => {
      expect(callCount).toBe(1);
      expect(result.isValid).toBe(true);
      debouncer.clear();
      done();
    };

    // Make multiple rapid calls
    debouncer.validate('test', 'value1', validator, callback, 100);
    debouncer.validate('test', 'value2', validator, callback, 100);
    debouncer.validate('test', 'value3', validator, callback, 100);
  });

  test('clears timeouts on clear', () => {
    const debouncer = new ValidationDebouncer();
    let called = false;

    const validator = () => ({ isValid: true });
    const callback = () => { called = true; };

    debouncer.validate('test', 'value', validator, callback, 100);
    debouncer.clear();

    setTimeout(() => {
      expect(called).toBe(false);
    }, 150);
  });
});