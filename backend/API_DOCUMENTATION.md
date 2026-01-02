# YouTube Video Editor API Documentation

## Overview

The YouTube Video Editor API is a RESTful service that enables users to create edited videos by combining YouTube video and audio content through a web-based timeline interface. The API handles media validation, project management, video processing, and export functionality.

**Base URL**: `http://localhost:3001/api`

**Version**: 1.0.0

## Authentication

Currently, the API does not require authentication. All endpoints are publicly accessible.

## Error Handling

All API endpoints return consistent error responses in the following format:

```json
{
  "error": "Human-readable error message",
  "code": "ERROR_CODE",
  "retryable": boolean,
  "suggestions": ["suggestion1", "suggestion2"],
  "recoveryActions": ["action1", "action2"],
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

### Common Error Codes

- `INVALID_INPUT` - Invalid request parameters
- `INVALID_URL_FORMAT` - Invalid YouTube URL format
- `YOUTUBE_PRIVATE` - YouTube video is private or restricted
- `YOUTUBE_UNAVAILABLE` - YouTube video is unavailable
- `NETWORK_ERROR` - Network connectivity issues
- `EXPORT_FAILED` - Video export processing failed
- `PROJECT_NOT_FOUND` - Requested project does not exist
- `STORAGE_FULL` - Insufficient storage space

## Rate Limiting

The API implements rate limiting to prevent abuse:
- 100 requests per minute per IP address
- 1000 requests per hour per IP address

Rate limit headers are included in responses:
- `X-RateLimit-Limit`: Request limit per window
- `X-RateLimit-Remaining`: Remaining requests in current window
- `X-RateLimit-Reset`: Time when the rate limit resets

## API Endpoints

### Health Check

#### GET /api/health

Returns the current status of the API service.

**Response:**
```json
{
  "status": "ok",
  "message": "YouTube Video Editor API is running",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "version": "1.0.0",
  "environment": "development",
  "uptime": 3600.5,
  "memory": {
    "rss": 50331648,
    "heapTotal": 20971520,
    "heapUsed": 15728640,
    "external": 1048576
  }
}
```

---

## Media Endpoints

### Validate YouTube URL

#### POST /api/media/validate

Validates a YouTube URL and checks if the content is accessible.

**Request Body:**
```json
{
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
}
```

**Response (Success):**
```json
{
  "valid": true,
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  "videoId": "dQw4w9WgXcQ",
  "accessible": true
}
```

**Response (Error):**
```json
{
  "valid": false,
  "error": "Invalid YouTube URL format",
  "code": "INVALID_URL_FORMAT",
  "suggestions": [
    "Use format: https://www.youtube.com/watch?v=VIDEO_ID",
    "Use format: https://youtu.be/VIDEO_ID"
  ]
}
```

### Extract Metadata

#### POST /api/media/metadata

Extracts metadata from a YouTube video including title, duration, and available formats.

**Request Body:**
```json
{
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
}
```

**Response:**
```json
{
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  "videoId": "dQw4w9WgXcQ",
  "title": "Rick Astley - Never Gonna Give You Up",
  "duration": 212,
  "thumbnail": "https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg",
  "formats": [
    {
      "formatId": "18",
      "resolution": "360p",
      "fps": 30,
      "filesize": 15728640
    },
    {
      "formatId": "22",
      "resolution": "720p",
      "fps": 30,
      "filesize": 52428800
    }
  ],
  "cached": false
}
```

### Batch Processing

#### POST /api/media/batch

Process multiple YouTube URLs in a single request.

**Request Body:**
```json
{
  "urls": [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=oHg5SJYRHA0"
  ]
}
```

**Response:**
```json
{
  "results": [
    {
      "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "success": true,
      "metadata": { /* metadata object */ }
    },
    {
      "url": "https://www.youtube.com/watch?v=oHg5SJYRHA0",
      "success": false,
      "error": "Video is private",
      "errorCode": "YOUTUBE_PRIVATE"
    }
  ]
}
```

### Get Video Qualities

#### POST /api/media/qualities

Get available video quality options for a YouTube video.

**Request Body:**
```json
{
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
}
```

**Response:**
```json
{
  "qualities": [
    {
      "formatId": "18",
      "resolution": "360p",
      "fps": 30,
      "bitrate": 500000,
      "codec": "avc1.42001E"
    },
    {
      "formatId": "22",
      "resolution": "720p",
      "fps": 30,
      "bitrate": 2000000,
      "codec": "avc1.64001F"
    }
  ]
}
```

### Cache Management

#### GET /api/media/cache/stats

Get statistics about the media cache.

**Response:**
```json
{
  "totalEntries": 150,
  "expiredEntries": 12,
  "cacheSize": "45.2 MB",
  "hitRate": 0.85,
  "oldestEntry": "2024-01-01T00:00:00.000Z",
  "newestEntry": "2024-01-02T12:30:00.000Z"
}
```

#### POST /api/media/cache/cleanup

Manually trigger cache cleanup to remove expired entries.

**Response:**
```json
{
  "cleaned": 12,
  "remaining": 138,
  "spaceSaved": "5.8 MB"
}
```

#### DELETE /api/media/cache

Invalidate the entire media cache.

**Request Body (Optional):**
```json
{
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
}
```

**Response:**
```json
{
  "invalidated": 1,
  "message": "Cache entry invalidated"
}
```

---

## Project Endpoints

### Create Project

#### POST /api/projects

Create a new video editing project.

**Request Body:**
```json
{
  "name": "My Video Project",
  "userId": "user123",
  "timelineData": {
    "tracks": [],
    "duration": 0,
    "settings": {
      "fps": 30,
      "resolution": "1080p",
      "sampleRate": 44100
    }
  }
}
```

**Response:**
```json
{
  "id": "proj_abc123",
  "name": "My Video Project",
  "userId": "user123",
  "timelineData": { /* timeline data */ },
  "createdAt": "2024-01-01T00:00:00.000Z",
  "updatedAt": "2024-01-01T00:00:00.000Z"
}
```

### List Projects

#### GET /api/projects

Get a list of projects for a user.

**Query Parameters:**
- `userId` (required): User identifier
- `limit` (optional): Maximum number of projects to return (default: 50)
- `offset` (optional): Number of projects to skip (default: 0)
- `sortBy` (optional): Sort field - "createdAt", "updatedAt", "name" (default: "updatedAt")
- `sortOrder` (optional): Sort order - "asc", "desc" (default: "desc")

**Response:**
```json
{
  "projects": [
    {
      "id": "proj_abc123",
      "name": "My Video Project",
      "userId": "user123",
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-01T12:30:00.000Z",
      "trackCount": 3,
      "clipCount": 8,
      "duration": 120
    }
  ],
  "total": 1,
  "limit": 50,
  "offset": 0
}
```

### Get Project

#### GET /api/projects/:id

Get detailed information about a specific project.

**Response:**
```json
{
  "id": "proj_abc123",
  "name": "My Video Project",
  "userId": "user123",
  "timelineData": {
    "tracks": [
      {
        "id": "track1",
        "type": "video",
        "clips": [
          {
            "id": "clip1",
            "sourceUrl": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            "sourceType": "youtube-video",
            "startTime": 0,
            "duration": 30,
            "trimStart": 5,
            "trimEnd": 0,
            "volume": 1,
            "effects": [],
            "transforms": {
              "crop": { "x": 0, "y": 0, "width": 1920, "height": 1080 },
              "scale": { "x": 1, "y": 1 },
              "rotation": 0,
              "position": { "x": 0, "y": 0 }
            }
          }
        ],
        "volume": 1,
        "muted": false,
        "locked": false
      }
    ],
    "duration": 30,
    "settings": {
      "fps": 30,
      "resolution": "1080p",
      "sampleRate": 44100
    }
  },
  "exportSettings": {
    "resolution": "1080p",
    "framerate": 30,
    "bitrate": 5000000,
    "format": "mp4"
  },
  "createdAt": "2024-01-01T00:00:00.000Z",
  "updatedAt": "2024-01-01T12:30:00.000Z"
}
```

### Update Project

#### PUT /api/projects/:id

Update an existing project.

**Request Body:**
```json
{
  "name": "Updated Project Name",
  "timelineData": { /* updated timeline data */ },
  "exportSettings": { /* updated export settings */ }
}
```

**Response:**
```json
{
  "id": "proj_abc123",
  "name": "Updated Project Name",
  "userId": "user123",
  "timelineData": { /* updated timeline data */ },
  "exportSettings": { /* updated export settings */ },
  "createdAt": "2024-01-01T00:00:00.000Z",
  "updatedAt": "2024-01-01T13:45:00.000Z"
}
```

### Auto-Save Project

#### PATCH /api/projects/:id/autosave

Auto-save project changes with debouncing for real-time editing.

**Request Body:**
```json
{
  "timelineData": { /* current timeline state */ }
}
```

**Response:**
```json
{
  "saved": true,
  "timestamp": "2024-01-01T13:45:30.000Z"
}
```

### Delete Project

#### DELETE /api/projects/:id

Delete a project (soft delete - marks as deleted but preserves data).

**Response:**
```json
{
  "deleted": true,
  "id": "proj_abc123",
  "deletedAt": "2024-01-01T14:00:00.000Z"
}
```

### Export Project

#### POST /api/projects/:id/export

Start exporting a project to video file.

**Request Body:**
```json
{
  "settings": {
    "resolution": "1080p",
    "framerate": 30,
    "bitrate": 5000000,
    "format": "mp4"
  }
}
```

**Response:**
```json
{
  "jobId": "export_xyz789",
  "projectId": "proj_abc123",
  "status": "queued",
  "progress": 0,
  "estimatedDuration": 300,
  "createdAt": "2024-01-01T14:00:00.000Z"
}
```

### Get Export Status

#### GET /api/projects/:id/export/status

Get the status of an export job.

**Query Parameters:**
- `jobId` (optional): Specific job ID to check

**Response:**
```json
{
  "jobId": "export_xyz789",
  "projectId": "proj_abc123",
  "status": "processing",
  "progress": 45,
  "estimatedTimeRemaining": 120,
  "outputUrl": null,
  "error": null,
  "createdAt": "2024-01-01T14:00:00.000Z",
  "startedAt": "2024-01-01T14:01:00.000Z",
  "completedAt": null
}
```

### Cancel Export Job

#### DELETE /api/projects/:id/export/:jobId

Cancel an in-progress export job.

**Response:**
```json
{
  "cancelled": true,
  "jobId": "export_xyz789",
  "cancelledAt": "2024-01-01T14:05:00.000Z"
}
```

### Cleanup Notifications

#### GET /api/projects/cleanup/notifications

Get notifications about projects approaching deletion threshold.

**Query Parameters:**
- `userId` (required): User identifier

**Response:**
```json
{
  "notifications": [
    {
      "projectId": "proj_abc123",
      "projectName": "My Video Project",
      "daysUntilDeletion": 5,
      "deletionDate": "2024-01-06T00:00:00.000Z",
      "canSave": true
    }
  ]
}
```

### Export Statistics

#### GET /api/projects/export/stats

Get export queue statistics.

**Response:**
```json
{
  "queueLength": 3,
  "processing": 1,
  "completed": 45,
  "failed": 2,
  "averageProcessingTime": 180,
  "estimatedWaitTime": 540
}
```

### Export Formats

#### GET /api/projects/export/formats

Get available export formats and presets.

**Response:**
```json
{
  "formats": [
    {
      "format": "mp4",
      "name": "MP4 (H.264)",
      "description": "Most compatible format",
      "presets": [
        {
          "name": "High Quality",
          "resolution": "1080p",
          "framerate": 30,
          "bitrate": 8000000
        },
        {
          "name": "Standard Quality",
          "resolution": "720p",
          "framerate": 30,
          "bitrate": 5000000
        }
      ]
    },
    {
      "format": "webm",
      "name": "WebM (VP9)",
      "description": "Web-optimized format",
      "presets": [
        {
          "name": "High Quality",
          "resolution": "1080p",
          "framerate": 30,
          "bitrate": 6000000
        }
      ]
    }
  ]
}
```

---

## Export Endpoints

### Download Export

#### GET /api/exports/download/:jobId

Download a completed export file.

**Response:**
- Content-Type: video/mp4 or video/webm
- Content-Disposition: attachment; filename="project_name.mp4"
- Binary video file data

### Get Download Info

#### GET /api/exports/info/:jobId

Get information about a downloadable export.

**Response:**
```json
{
  "jobId": "export_xyz789",
  "filename": "My Video Project.mp4",
  "filesize": 52428800,
  "format": "mp4",
  "resolution": "1080p",
  "duration": 120,
  "downloadUrl": "/api/exports/download/export_xyz789",
  "expiresAt": "2024-01-08T00:00:00.000Z"
}
```

### Download Statistics

#### GET /api/exports/stats

Get download statistics.

**Response:**
```json
{
  "totalDownloads": 150,
  "totalSize": "2.5 GB",
  "averageFileSize": "17.5 MB",
  "popularFormats": [
    { "format": "mp4", "count": 120 },
    { "format": "webm", "count": 30 }
  ]
}
```

### Cleanup Expired Downloads

#### POST /api/exports/cleanup

Clean up expired download files (admin endpoint).

**Response:**
```json
{
  "cleaned": 25,
  "spaceSaved": "450 MB",
  "remaining": 125
}
```

---

## Performance Endpoints

### Memory Statistics

#### GET /api/performance/memory/stats

Get current memory usage statistics.

**Response:**
```json
{
  "usage": {
    "rss": 50331648,
    "heapTotal": 20971520,
    "heapUsed": 15728640,
    "external": 1048576
  },
  "limits": {
    "maxHeapSize": 1073741824,
    "maxOldSpaceSize": 536870912
  },
  "gc": {
    "lastRun": "2024-01-01T14:00:00.000Z",
    "frequency": "5 minutes"
  }
}
```

### Optimize Memory

#### POST /api/performance/memory/optimize

Trigger memory optimization and cleanup.

**Response:**
```json
{
  "optimized": true,
  "memoryFreed": "15.2 MB",
  "timestamp": "2024-01-01T14:00:00.000Z"
}
```

### Force Garbage Collection

#### POST /api/performance/memory/gc

Force garbage collection (development only).

**Response:**
```json
{
  "gcTriggered": true,
  "memoryBefore": 20971520,
  "memoryAfter": 15728640,
  "memoryFreed": 5242880
}
```

### Cache Statistics

#### GET /api/performance/cache/stats

Get cache performance statistics.

**Response:**
```json
{
  "mediaCache": {
    "entries": 150,
    "hitRate": 0.85,
    "size": "45.2 MB"
  },
  "projectCache": {
    "entries": 50,
    "hitRate": 0.92,
    "size": "12.8 MB"
  }
}
```

### Cleanup Cache

#### POST /api/performance/cache/cleanup

Clean up expired cache entries.

**Response:**
```json
{
  "cleaned": {
    "mediaCache": 12,
    "projectCache": 3
  },
  "spaceSaved": "8.5 MB"
}
```

### Cleanup Temporary Files

#### POST /api/performance/files/cleanup

Clean up temporary processing files.

**Response:**
```json
{
  "filesRemoved": 25,
  "spaceSaved": "125.6 MB",
  "oldestFile": "2024-01-01T10:00:00.000Z"
}
```

### Job Statistics

#### GET /api/performance/jobs/stats

Get background job statistics.

**Response:**
```json
{
  "active": 2,
  "waiting": 5,
  "completed": 150,
  "failed": 3,
  "types": {
    "export": { "active": 1, "waiting": 3 },
    "cleanup": { "active": 1, "waiting": 2 }
  }
}
```

### Cancel Job

#### DELETE /api/performance/jobs/:jobId

Cancel a background job.

**Response:**
```json
{
  "cancelled": true,
  "jobId": "job_123",
  "cancelledAt": "2024-01-01T14:00:00.000Z"
}
```

### System Health

#### GET /api/performance/health

Get comprehensive system health status.

**Response:**
```json
{
  "status": "healthy",
  "checks": {
    "database": { "status": "ok", "responseTime": 15 },
    "storage": { "status": "ok", "freeSpace": "50 GB" },
    "memory": { "status": "ok", "usage": "65%" },
    "ffmpeg": { "status": "ok", "version": "4.4.0" },
    "ytdlp": { "status": "ok", "version": "2023.12.30" }
  },
  "uptime": 3600,
  "timestamp": "2024-01-01T14:00:00.000Z"
}
```

---

## Data Models

### Project Model

```typescript
interface Project {
  id: string;
  name: string;
  userId: string;
  timelineData: TimelineData;
  exportSettings?: ExportSettings;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}
```

### Timeline Data Model

```typescript
interface TimelineData {
  tracks: Track[];
  duration: number;
  settings: {
    fps: number;
    resolution: string;
    sampleRate: number;
  };
}

interface Track {
  id: string;
  type: 'video' | 'audio';
  clips: Clip[];
  volume: number;
  muted: boolean;
  locked: boolean;
}

interface Clip {
  id: string;
  sourceUrl: string;
  sourceType: 'youtube-video' | 'youtube-audio';
  startTime: number;
  duration: number;
  trimStart: number;
  trimEnd: number;
  volume: number;
  effects: Effect[];
  transforms: Transform[];
}
```

### Export Settings Model

```typescript
interface ExportSettings {
  resolution: '720p' | '1080p' | '4K';
  framerate: number;
  bitrate: number;
  format: 'mp4' | 'webm';
}
```

### Export Job Model

```typescript
interface ExportJob {
  id: string;
  projectId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  outputUrl?: string;
  error?: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
}
```

---

## Usage Examples

### Basic Workflow

1. **Validate YouTube URLs**
```javascript
const response = await fetch('/api/media/validate', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
  })
});
```

2. **Extract Metadata**
```javascript
const metadata = await fetch('/api/media/metadata', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
  })
});
```

3. **Create Project**
```javascript
const project = await fetch('/api/projects', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: 'My Video Project',
    userId: 'user123',
    timelineData: {
      tracks: [],
      duration: 0,
      settings: { fps: 30, resolution: '1080p', sampleRate: 44100 }
    }
  })
});
```

4. **Export Project**
```javascript
const exportJob = await fetch(`/api/projects/${projectId}/export`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    settings: {
      resolution: '1080p',
      framerate: 30,
      bitrate: 5000000,
      format: 'mp4'
    }
  })
});
```

5. **Monitor Export Progress**
```javascript
const status = await fetch(`/api/projects/${projectId}/export/status?jobId=${jobId}`);
```

6. **Download Completed Export**
```javascript
window.location.href = `/api/exports/download/${jobId}`;
```

---

## WebSocket Events (Future Enhancement)

The API is designed to support real-time updates via WebSocket connections:

- `export:progress` - Export progress updates
- `project:autosave` - Auto-save confirmations
- `system:notification` - System notifications
- `cache:update` - Cache status updates

---

## SDK and Client Libraries

Official client libraries are planned for:
- JavaScript/TypeScript
- Python
- React hooks library

---

## Changelog

### Version 1.0.0
- Initial API release
- Core media validation and metadata extraction
- Project CRUD operations
- Export functionality
- Performance monitoring endpoints
- Comprehensive error handling

---

## Support

For API support and questions:
- Documentation: This file
- Issues: GitHub repository
- Email: support@example.com

---

*Last updated: January 1, 2024*