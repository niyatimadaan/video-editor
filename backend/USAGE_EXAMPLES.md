# YouTube Video Editor API Usage Examples

This document provides practical examples of how to use the YouTube Video Editor API for common workflows.

## Table of Contents

1. [Basic Setup](#basic-setup)
2. [Media Validation and Metadata](#media-validation-and-metadata)
3. [Project Management](#project-management)
4. [Timeline Operations](#timeline-operations)
5. [Export Workflow](#export-workflow)
6. [Error Handling](#error-handling)
7. [Performance Monitoring](#performance-monitoring)
8. [Advanced Features](#advanced-features)

## Basic Setup

### Environment Configuration

```bash
# Backend environment variables
PORT=3001
NODE_ENV=development
FRONTEND_URL=http://localhost:3000
DATABASE_URL=postgresql://user:password@localhost:5432/video_editor
```

### Starting the API Server

```bash
cd backend
npm install
npm run dev
```

### Health Check

```javascript
// Check if the API is running
const healthCheck = async () => {
  try {
    const response = await fetch('http://localhost:3001/api/health');
    const health = await response.json();
    console.log('API Status:', health.status);
    console.log('Uptime:', health.uptime, 'seconds');
  } catch (error) {
    console.error('API is not available:', error.message);
  }
};

healthCheck();
```

## Media Validation and Metadata

### Validate Single YouTube URL

```javascript
const validateYouTubeUrl = async (url) => {
  try {
    const response = await fetch('http://localhost:3001/api/media/validate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url })
    });

    const result = await response.json();
    
    if (result.valid) {
      console.log('✅ Valid YouTube URL:', url);
      console.log('Video ID:', result.videoId);
    } else {
      console.log('❌ Invalid URL:', result.error);
      console.log('Suggestions:', result.suggestions);
    }
    
    return result;
  } catch (error) {
    console.error('Validation error:', error);
  }
};

// Example usage
validateYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
```

### Extract Video Metadata

```javascript
const extractMetadata = async (url) => {
  try {
    const response = await fetch('http://localhost:3001/api/media/metadata', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error);
    }

    const metadata = await response.json();
    
    console.log('📹 Video Title:', metadata.title);
    console.log('⏱️ Duration:', metadata.duration, 'seconds');
    console.log('🖼️ Thumbnail:', metadata.thumbnail);
    console.log('📊 Available Formats:', metadata.formats.length);
    
    return metadata;
  } catch (error) {
    console.error('Metadata extraction failed:', error.message);
  }
};

// Example usage
extractMetadata('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
```

### Batch Process Multiple URLs

```javascript
const batchProcessUrls = async (urls) => {
  try {
    const response = await fetch('http://localhost:3001/api/media/batch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ urls })
    });

    const result = await response.json();
    
    result.results.forEach((item, index) => {
      if (item.success) {
        console.log(`✅ URL ${index + 1}: ${item.metadata.title}`);
      } else {
        console.log(`❌ URL ${index + 1}: ${item.error} (${item.errorCode})`);
      }
    });
    
    return result;
  } catch (error) {
    console.error('Batch processing failed:', error);
  }
};

// Example usage
const urls = [
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  'https://www.youtube.com/watch?v=oHg5SJYRHA0',
  'https://youtu.be/invalid-id'
];

batchProcessUrls(urls);
```

## Project Management

### Create New Project

```javascript
const createProject = async (projectData) => {
  try {
    const response = await fetch('http://localhost:3001/api/projects', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: projectData.name,
        userId: projectData.userId,
        timelineData: {
          tracks: [],
          duration: 0,
          settings: {
            fps: 30,
            resolution: '1080p',
            sampleRate: 44100
          }
        }
      })
    });

    const project = await response.json();
    console.log('📁 Project created:', project.name);
    console.log('🆔 Project ID:', project.id);
    
    return project;
  } catch (error) {
    console.error('Project creation failed:', error);
  }
};

// Example usage
createProject({
  name: 'My Awesome Video',
  userId: 'user123'
});
```

### List User Projects

```javascript
const listProjects = async (userId, options = {}) => {
  try {
    const params = new URLSearchParams({
      userId,
      limit: options.limit || 10,
      offset: options.offset || 0,
      sortBy: options.sortBy || 'updatedAt',
      sortOrder: options.sortOrder || 'desc'
    });

    const response = await fetch(`http://localhost:3001/api/projects?${params}`);
    const result = await response.json();
    
    console.log(`📋 Found ${result.total} projects:`);
    result.projects.forEach(project => {
      console.log(`  • ${project.name} (${project.clipCount} clips, ${project.duration}s)`);
    });
    
    return result;
  } catch (error) {
    console.error('Failed to list projects:', error);
  }
};

// Example usage
listProjects('user123', { limit: 5 });
```

### Update Project with Timeline Data

```javascript
const updateProject = async (projectId, updates) => {
  try {
    const response = await fetch(`http://localhost:3001/api/projects/${projectId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updates)
    });

    const project = await response.json();
    console.log('✅ Project updated:', project.name);
    
    return project;
  } catch (error) {
    console.error('Project update failed:', error);
  }
};

// Example usage - Add a video clip to the timeline
const addVideoClip = async (projectId, clipData) => {
  const timelineData = {
    tracks: [
      {
        id: 'track1',
        type: 'video',
        clips: [
          {
            id: 'clip1',
            sourceUrl: clipData.url,
            sourceType: 'youtube-video',
            startTime: 0,
            duration: clipData.duration,
            trimStart: 0,
            trimEnd: 0,
            volume: 1,
            effects: [],
            transforms: {
              crop: { x: 0, y: 0, width: 1920, height: 1080 },
              scale: { x: 1, y: 1 },
              rotation: 0,
              position: { x: 0, y: 0 }
            }
          }
        ],
        volume: 1,
        muted: false,
        locked: false
      }
    ],
    duration: clipData.duration,
    settings: {
      fps: 30,
      resolution: '1080p',
      sampleRate: 44100
    }
  };

  return updateProject(projectId, { timelineData });
};
```

### Auto-Save Project Changes

```javascript
class ProjectAutoSaver {
  constructor(projectId, debounceMs = 2000) {
    this.projectId = projectId;
    this.debounceMs = debounceMs;
    this.saveTimeout = null;
  }

  scheduleAutoSave(timelineData) {
    // Clear existing timeout
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }

    // Schedule new save
    this.saveTimeout = setTimeout(() => {
      this.performAutoSave(timelineData);
    }, this.debounceMs);
  }

  async performAutoSave(timelineData) {
    try {
      const response = await fetch(`http://localhost:3001/api/projects/${this.projectId}/autosave`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ timelineData })
      });

      const result = await response.json();
      if (result.saved) {
        console.log('💾 Auto-saved at:', result.timestamp);
      }
    } catch (error) {
      console.error('Auto-save failed:', error);
    }
  }
}

// Example usage
const autoSaver = new ProjectAutoSaver('proj_abc123');

// Call this whenever timeline changes
const onTimelineChange = (newTimelineData) => {
  autoSaver.scheduleAutoSave(newTimelineData);
};
```

## Timeline Operations

### Add Multiple Clips to Timeline

```javascript
const buildTimeline = async (projectId, clips) => {
  const tracks = [];
  let currentTime = 0;

  // Create video track
  const videoTrack = {
    id: 'video-track-1',
    type: 'video',
    clips: [],
    volume: 1,
    muted: false,
    locked: false
  };

  // Create audio track
  const audioTrack = {
    id: 'audio-track-1',
    type: 'audio',
    clips: [],
    volume: 0.8,
    muted: false,
    locked: false
  };

  // Add clips sequentially
  clips.forEach((clip, index) => {
    const videoClip = {
      id: `video-clip-${index + 1}`,
      sourceUrl: clip.videoUrl,
      sourceType: 'youtube-video',
      startTime: currentTime,
      duration: clip.duration,
      trimStart: clip.trimStart || 0,
      trimEnd: clip.trimEnd || 0,
      volume: 1,
      effects: clip.effects || [],
      transforms: clip.transforms || {
        crop: { x: 0, y: 0, width: 1920, height: 1080 },
        scale: { x: 1, y: 1 },
        rotation: 0,
        position: { x: 0, y: 0 }
      }
    };

    videoTrack.clips.push(videoClip);

    // Add audio clip if provided
    if (clip.audioUrl) {
      const audioClip = {
        id: `audio-clip-${index + 1}`,
        sourceUrl: clip.audioUrl,
        sourceType: 'youtube-audio',
        startTime: currentTime,
        duration: clip.duration,
        trimStart: clip.trimStart || 0,
        trimEnd: clip.trimEnd || 0,
        volume: clip.audioVolume || 0.8,
        effects: [],
        transforms: []
      };

      audioTrack.clips.push(audioClip);
    }

    currentTime += clip.duration;
  });

  tracks.push(videoTrack);
  if (audioTrack.clips.length > 0) {
    tracks.push(audioTrack);
  }

  const timelineData = {
    tracks,
    duration: currentTime,
    settings: {
      fps: 30,
      resolution: '1080p',
      sampleRate: 44100
    }
  };

  return updateProject(projectId, { timelineData });
};

// Example usage
const clips = [
  {
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    audioUrl: 'https://www.youtube.com/watch?v=audio-track-1',
    duration: 30,
    trimStart: 5,
    audioVolume: 0.6
  },
  {
    videoUrl: 'https://www.youtube.com/watch?v=oHg5SJYRHA0',
    duration: 25,
    effects: [
      {
        id: 'fade-in-1',
        type: 'fade-in',
        parameters: { duration: 2 },
        startTime: 0,
        duration: 2
      }
    ]
  }
];

buildTimeline('proj_abc123', clips);
```

### Apply Visual Effects

```javascript
const applyVisualEffects = async (projectId, clipId, effects) => {
  // First, get current project data
  const response = await fetch(`http://localhost:3001/api/projects/${projectId}`);
  const project = await response.json();

  // Find and update the clip
  const updatedTracks = project.timelineData.tracks.map(track => {
    if (track.type === 'video') {
      const updatedClips = track.clips.map(clip => {
        if (clip.id === clipId) {
          return {
            ...clip,
            effects: [...clip.effects, ...effects]
          };
        }
        return clip;
      });
      return { ...track, clips: updatedClips };
    }
    return track;
  });

  const updatedTimelineData = {
    ...project.timelineData,
    tracks: updatedTracks
  };

  return updateProject(projectId, { timelineData: updatedTimelineData });
};

// Example usage - Add blur and brightness effects
const effects = [
  {
    id: 'blur-1',
    type: 'blur',
    parameters: { radius: 5 },
    startTime: 10,
    duration: 5
  },
  {
    id: 'brightness-1',
    type: 'brightness',
    parameters: { value: 1.2 },
    startTime: 0,
    duration: 30
  }
];

applyVisualEffects('proj_abc123', 'video-clip-1', effects);
```

## Export Workflow

### Start Export Job

```javascript
const startExport = async (projectId, exportSettings) => {
  try {
    const response = await fetch(`http://localhost:3001/api/projects/${projectId}/export`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        settings: exportSettings
      })
    });

    const exportJob = await response.json();
    console.log('🚀 Export started:', exportJob.jobId);
    console.log('📊 Status:', exportJob.status);
    
    return exportJob;
  } catch (error) {
    console.error('Export failed to start:', error);
  }
};

// Example usage
const exportSettings = {
  resolution: '1080p',
  framerate: 30,
  bitrate: 5000000,
  format: 'mp4'
};

startExport('proj_abc123', exportSettings);
```

### Monitor Export Progress

```javascript
const monitorExport = async (projectId, jobId) => {
  const checkProgress = async () => {
    try {
      const response = await fetch(
        `http://localhost:3001/api/projects/${projectId}/export/status?jobId=${jobId}`
      );
      const status = await response.json();

      console.log(`📈 Progress: ${status.progress}% (${status.status})`);
      
      if (status.estimatedTimeRemaining) {
        console.log(`⏰ Time remaining: ${status.estimatedTimeRemaining}s`);
      }

      if (status.status === 'completed') {
        console.log('✅ Export completed!');
        console.log('📥 Download URL:', status.outputUrl);
        return status;
      } else if (status.status === 'failed') {
        console.log('❌ Export failed:', status.error);
        return status;
      } else if (status.status === 'processing' || status.status === 'queued') {
        // Continue monitoring
        setTimeout(checkProgress, 5000); // Check every 5 seconds
      }
    } catch (error) {
      console.error('Failed to check export status:', error);
    }
  };

  checkProgress();
};

// Example usage
monitorExport('proj_abc123', 'export_xyz789');
```

### Download Completed Export

```javascript
const downloadExport = async (jobId, filename) => {
  try {
    // Get download info first
    const infoResponse = await fetch(`http://localhost:3001/api/exports/info/${jobId}`);
    const info = await infoResponse.json();
    
    console.log('📁 File:', info.filename);
    console.log('📏 Size:', (info.filesize / 1024 / 1024).toFixed(2), 'MB');
    console.log('⏱️ Duration:', info.duration, 'seconds');

    // Create download link
    const downloadUrl = `http://localhost:3001/api/exports/download/${jobId}`;
    
    // For browser environment
    if (typeof window !== 'undefined') {
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename || info.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      // For Node.js environment
      console.log('Download URL:', downloadUrl);
    }
    
  } catch (error) {
    console.error('Download failed:', error);
  }
};

// Example usage
downloadExport('export_xyz789', 'my-video.mp4');
```

### Complete Export Workflow

```javascript
const completeExportWorkflow = async (projectId, exportSettings) => {
  try {
    // 1. Start export
    console.log('🚀 Starting export...');
    const exportJob = await startExport(projectId, exportSettings);
    
    if (!exportJob) {
      throw new Error('Failed to start export');
    }

    // 2. Monitor progress
    console.log('📊 Monitoring progress...');
    const finalStatus = await new Promise((resolve, reject) => {
      const checkStatus = async () => {
        try {
          const response = await fetch(
            `http://localhost:3001/api/projects/${projectId}/export/status?jobId=${exportJob.jobId}`
          );
          const status = await response.json();

          console.log(`Progress: ${status.progress}%`);

          if (status.status === 'completed') {
            resolve(status);
          } else if (status.status === 'failed') {
            reject(new Error(status.error));
          } else {
            setTimeout(checkStatus, 3000);
          }
        } catch (error) {
          reject(error);
        }
      };
      
      checkStatus();
    });

    // 3. Download result
    console.log('📥 Downloading result...');
    await downloadExport(exportJob.jobId);
    
    console.log('✅ Export workflow completed successfully!');
    return finalStatus;
    
  } catch (error) {
    console.error('❌ Export workflow failed:', error);
  }
};

// Example usage
completeExportWorkflow('proj_abc123', {
  resolution: '1080p',
  framerate: 30,
  bitrate: 8000000,
  format: 'mp4'
});
```

## Error Handling

### Robust Error Handling Wrapper

```javascript
class APIClient {
  constructor(baseUrl = 'http://localhost:3001/api') {
    this.baseUrl = baseUrl;
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    
    try {
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          ...options.headers
        },
        ...options
      });

      const data = await response.json();

      if (!response.ok) {
        throw new APIError(data.error, data.code, data.retryable, data.suggestions);
      }

      return data;
    } catch (error) {
      if (error instanceof APIError) {
        throw error;
      }
      
      // Network or parsing error
      throw new APIError(
        'Network error or invalid response',
        'NETWORK_ERROR',
        true,
        ['Check your internet connection', 'Verify the API server is running']
      );
    }
  }
}

class APIError extends Error {
  constructor(message, code, retryable = false, suggestions = []) {
    super(message);
    this.name = 'APIError';
    this.code = code;
    this.retryable = retryable;
    this.suggestions = suggestions;
  }
}

// Usage with retry logic
const apiClient = new APIClient();

const withRetry = async (operation, maxRetries = 3) => {
  let lastError;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      
      if (error instanceof APIError && !error.retryable) {
        // Don't retry non-retryable errors
        throw error;
      }
      
      if (attempt === maxRetries) {
        // Last attempt failed
        throw error;
      }
      
      // Wait before retry (exponential backoff)
      const delay = Math.pow(2, attempt - 1) * 1000;
      console.log(`Attempt ${attempt} failed, retrying in ${delay}ms...`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
};

// Example usage
const validateUrlWithRetry = async (url) => {
  try {
    return await withRetry(() => 
      apiClient.request('/media/validate', {
        method: 'POST',
        body: JSON.stringify({ url })
      })
    );
  } catch (error) {
    console.error('Validation failed after retries:', error.message);
    if (error.suggestions) {
      console.log('Suggestions:', error.suggestions);
    }
  }
};
```

### Specific Error Handling Examples

```javascript
// Handle YouTube content errors
const handleYouTubeErrors = async (url) => {
  try {
    const metadata = await apiClient.request('/media/metadata', {
      method: 'POST',
      body: JSON.stringify({ url })
    });
    
    return metadata;
  } catch (error) {
    switch (error.code) {
      case 'YOUTUBE_PRIVATE':
        console.log('❌ Video is private. Try a public video.');
        break;
      case 'YOUTUBE_UNAVAILABLE':
        console.log('❌ Video is unavailable in your region.');
        break;
      case 'YOUTUBE_AGE_RESTRICTED':
        console.log('❌ Video is age-restricted.');
        break;
      case 'INVALID_URL_FORMAT':
        console.log('❌ Invalid URL format. Use: https://www.youtube.com/watch?v=VIDEO_ID');
        break;
      default:
        console.log('❌ Unexpected error:', error.message);
    }
    
    if (error.suggestions) {
      console.log('💡 Suggestions:');
      error.suggestions.forEach(suggestion => console.log(`  • ${suggestion}`));
    }
  }
};

// Handle export errors
const handleExportErrors = async (projectId, settings) => {
  try {
    const exportJob = await apiClient.request(`/projects/${projectId}/export`, {
      method: 'POST',
      body: JSON.stringify({ settings })
    });
    
    return exportJob;
  } catch (error) {
    switch (error.code) {
      case 'PROJECT_NOT_FOUND':
        console.log('❌ Project not found. Check the project ID.');
        break;
      case 'INVALID_EXPORT_SETTINGS':
        console.log('❌ Invalid export settings.');
        break;
      case 'STORAGE_FULL':
        console.log('❌ Not enough storage space for export.');
        break;
      case 'EXPORT_QUEUE_FULL':
        console.log('❌ Export queue is full. Try again later.');
        break;
      default:
        console.log('❌ Export failed:', error.message);
    }
  }
};
```

## Performance Monitoring

### Monitor System Health

```javascript
const monitorSystemHealth = async () => {
  try {
    const response = await fetch('http://localhost:3001/api/performance/health');
    const health = await response.json();
    
    console.log('🏥 System Health:', health.status);
    console.log('📊 Health Checks:');
    
    Object.entries(health.checks).forEach(([service, check]) => {
      const status = check.status === 'ok' ? '✅' : '❌';
      console.log(`  ${status} ${service}: ${check.status}`);
      
      if (check.responseTime) {
        console.log(`    Response time: ${check.responseTime}ms`);
      }
      if (check.freeSpace) {
        console.log(`    Free space: ${check.freeSpace}`);
      }
      if (check.usage) {
        console.log(`    Usage: ${check.usage}`);
      }
    });
    
    return health;
  } catch (error) {
    console.error('Failed to get system health:', error);
  }
};

// Monitor periodically
setInterval(monitorSystemHealth, 30000); // Every 30 seconds
```

### Memory Usage Monitoring

```javascript
const monitorMemoryUsage = async () => {
  try {
    const response = await fetch('http://localhost:3001/api/performance/memory/stats');
    const memory = await response.json();
    
    const formatBytes = (bytes) => (bytes / 1024 / 1024).toFixed(2) + ' MB';
    
    console.log('🧠 Memory Usage:');
    console.log(`  RSS: ${formatBytes(memory.usage.rss)}`);
    console.log(`  Heap Used: ${formatBytes(memory.usage.heapUsed)}`);
    console.log(`  Heap Total: ${formatBytes(memory.usage.heapTotal)}`);
    console.log(`  External: ${formatBytes(memory.usage.external)}`);
    
    // Check if memory usage is high
    const heapUsagePercent = (memory.usage.heapUsed / memory.limits.maxHeapSize) * 100;
    if (heapUsagePercent > 80) {
      console.log('⚠️ High memory usage detected, triggering optimization...');
      
      const optimizeResponse = await fetch('http://localhost:3001/api/performance/memory/optimize', {
        method: 'POST'
      });
      const result = await optimizeResponse.json();
      
      console.log(`✅ Memory optimized, freed: ${result.memoryFreed}`);
    }
    
    return memory;
  } catch (error) {
    console.error('Failed to get memory stats:', error);
  }
};
```

### Cache Performance Monitoring

```javascript
const monitorCachePerformance = async () => {
  try {
    const response = await fetch('http://localhost:3001/api/performance/cache/stats');
    const cache = await response.json();
    
    console.log('💾 Cache Performance:');
    console.log(`  Media Cache: ${cache.mediaCache.entries} entries, ${cache.mediaCache.hitRate * 100}% hit rate`);
    console.log(`  Project Cache: ${cache.projectCache.entries} entries, ${cache.projectCache.hitRate * 100}% hit rate`);
    
    // Cleanup if hit rate is low
    if (cache.mediaCache.hitRate < 0.7) {
      console.log('🧹 Low cache hit rate, cleaning up...');
      
      const cleanupResponse = await fetch('http://localhost:3001/api/performance/cache/cleanup', {
        method: 'POST'
      });
      const result = await cleanupResponse.json();
      
      console.log(`✅ Cache cleaned, space saved: ${result.spaceSaved}`);
    }
    
    return cache;
  } catch (error) {
    console.error('Failed to get cache stats:', error);
  }
};
```

## Advanced Features

### Batch Operations with Progress Tracking

```javascript
class BatchProcessor {
  constructor(concurrency = 3) {
    this.concurrency = concurrency;
    this.queue = [];
    this.running = [];
    this.results = [];
  }

  async processUrls(urls, onProgress) {
    this.queue = urls.map((url, index) => ({ url, index }));
    this.results = new Array(urls.length);
    
    const promises = [];
    for (let i = 0; i < Math.min(this.concurrency, urls.length); i++) {
      promises.push(this.worker(onProgress));
    }
    
    await Promise.all(promises);
    return this.results;
  }

  async worker(onProgress) {
    while (this.queue.length > 0) {
      const item = this.queue.shift();
      this.running.push(item);
      
      try {
        const metadata = await apiClient.request('/media/metadata', {
          method: 'POST',
          body: JSON.stringify({ url: item.url })
        });
        
        this.results[item.index] = { success: true, metadata };
      } catch (error) {
        this.results[item.index] = { 
          success: false, 
          error: error.message, 
          code: error.code 
        };
      }
      
      this.running = this.running.filter(r => r !== item);
      
      if (onProgress) {
        const completed = this.results.filter(r => r !== undefined).length;
        const total = this.results.length;
        onProgress(completed, total, this.results[item.index]);
      }
    }
  }
}

// Example usage
const batchProcessor = new BatchProcessor(5); // 5 concurrent requests

const urls = [
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  'https://www.youtube.com/watch?v=oHg5SJYRHA0',
  // ... more URLs
];

batchProcessor.processUrls(urls, (completed, total, lastResult) => {
  console.log(`Progress: ${completed}/${total} (${Math.round(completed/total*100)}%)`);
  
  if (lastResult.success) {
    console.log(`✅ Processed: ${lastResult.metadata.title}`);
  } else {
    console.log(`❌ Failed: ${lastResult.error}`);
  }
}).then(results => {
  const successful = results.filter(r => r.success).length;
  console.log(`🎉 Batch complete: ${successful}/${results.length} successful`);
});
```

### Real-time Project Collaboration (WebSocket Example)

```javascript
// Note: This is a conceptual example for future WebSocket implementation
class ProjectCollaborator {
  constructor(projectId, userId) {
    this.projectId = projectId;
    this.userId = userId;
    this.ws = null;
    this.listeners = new Map();
  }

  connect() {
    this.ws = new WebSocket(`ws://localhost:3001/projects/${this.projectId}/collaborate`);
    
    this.ws.onopen = () => {
      console.log('🔗 Connected to project collaboration');
      this.send('join', { userId: this.userId });
    };
    
    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      this.handleMessage(message);
    };
    
    this.ws.onclose = () => {
      console.log('🔌 Disconnected from project collaboration');
    };
  }

  send(type, data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, data, userId: this.userId }));
    }
  }

  handleMessage(message) {
    const listeners = this.listeners.get(message.type) || [];
    listeners.forEach(listener => listener(message.data));
  }

  on(eventType, listener) {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, []);
    }
    this.listeners.get(eventType).push(listener);
  }

  // Collaborative editing methods
  broadcastTimelineChange(timelineData) {
    this.send('timeline_change', { timelineData });
  }

  broadcastCursorPosition(position) {
    this.send('cursor_position', { position });
  }

  broadcastClipSelection(clipId) {
    this.send('clip_selection', { clipId });
  }
}

// Example usage
const collaborator = new ProjectCollaborator('proj_abc123', 'user123');

collaborator.on('timeline_change', (data) => {
  console.log('👥 Collaborator updated timeline:', data.timelineData);
  // Update local timeline display
});

collaborator.on('cursor_position', (data) => {
  console.log('👆 Collaborator cursor at:', data.position);
  // Show collaborator cursor
});

collaborator.on('user_joined', (data) => {
  console.log('👋 User joined:', data.userId);
});

collaborator.connect();
```

This comprehensive set of examples covers all major API functionality and provides practical patterns for building applications with the YouTube Video Editor API.