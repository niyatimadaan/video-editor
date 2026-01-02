# YouTube Video Editor

A full-stack, link-based video editor that enables users to create edited videos by combining YouTube video and audio content through a web-based timeline interface. The system streams media directly from YouTube without requiring file uploads, supports advanced editing operations, and exports final video files while maintaining user editing history.

## 🎯 Features

### Core Functionality
- **🎬 YouTube Integration**: Stream media directly from YouTube URLs without file uploads
- **⏱️ Timeline Editor**: Professional drag-and-drop timeline interface with multi-track support
- **✂️ Basic Editing**: Trim, split, reorder, and delete video clips with precision
- **🎵 Audio Mixing**: Mix multiple audio tracks with independent volume controls
- **📤 Export System**: Render final videos in multiple formats (MP4, WebM)
- **💾 Project History**: Automatic saving with intelligent 30-day cleanup policy

### Advanced Features
- **🖼️ Video Transforms**: Crop, scale, rotate, and position video clips
- **✨ Visual Effects**: Apply blur, brightness, contrast, and saturation adjustments
- **🎞️ Keyframe Animation**: Animate properties over time with smooth interpolation and easing
- **⚡ Performance Optimization**: Memory management, caching, and efficient video processing
- **🔧 Error Recovery**: Comprehensive error handling with retry logic and user-friendly messages

### Technical Highlights
- **🏗️ Property-Based Testing**: Comprehensive correctness validation using formal properties
- **📊 Real-time Monitoring**: Performance metrics and system health monitoring
- **🔄 Auto-Save**: Debounced auto-saving for seamless editing experience
- **🧹 Automatic Cleanup**: Intelligent cleanup of temporary files and old projects
- **📈 Export Queue**: Background job processing with progress tracking

## 🛠️ Tech Stack

### Frontend
- **React 18** + **TypeScript** - Modern UI framework with type safety
- **Vite** - Fast build tool and development server
- **Tailwind CSS** - Utility-first CSS framework
- **react-timeline-editor** - Professional timeline editing component

### Backend
- **Node.js** + **Express** + **TypeScript** - Robust API server
- **PostgreSQL** + **Prisma ORM** - Reliable data persistence
- **FFmpeg** - Professional video processing
- **yt-dlp** - YouTube content extraction
- **Jest** + **fast-check** - Unit and property-based testing

### Infrastructure
- **Docker** support for containerized deployment
- **GitHub Actions** for CI/CD
- **ESLint** + **Prettier** for code quality

## 🚀 Getting Started

### Prerequisites

Ensure you have the following installed:
- **Node.js 18+** 
- **PostgreSQL 14+**
- **FFmpeg** (with H.264 and VP9 support)
- **Python 3.7+** (for yt-dlp)

### Quick Start

1. **Clone and install**:
```bash
git clone <repository-url>
cd youtube-video-editor
npm install
```

2. **Configure environment**:
```bash
cp backend/.env.example backend/.env
# Edit backend/.env with your database credentials and settings
```

3. **Set up database**:
```bash
cd backend
npm run db:generate
npm run db:push
```

4. **Start development servers**:
```bash
npm run dev
```

🎉 **Ready!** Frontend: http://localhost:3000 | Backend: http://localhost:3001

### Environment Configuration

#### Backend (.env)
```bash
# Server Configuration
PORT=3001
NODE_ENV=development
FRONTEND_URL=http://localhost:3000

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/video_editor

# Video Processing
FFMPEG_PATH=/usr/bin/ffmpeg
TEMP_DIR=./temp
OUTPUT_DIR=./output

# Performance
MAX_CONCURRENT_EXPORTS=3
CACHE_TTL=3600
CLEANUP_INTERVAL=21600
```

## 📁 Project Structure

```
youtube-video-editor/
├── 📁 frontend/                 # React frontend application
│   ├── 📁 src/
│   │   ├── 📁 components/       # Reusable UI components
│   │   │   ├── Timeline.tsx     # Main timeline editor
│   │   │   ├── VideoPlayer.tsx  # Video preview player
│   │   │   └── ...
│   │   ├── 📁 pages/           # Page components
│   │   ├── 📁 services/        # API client services
│   │   ├── 📁 types/           # TypeScript definitions
│   │   └── 📁 utils/           # Utility functions
│   └── 📄 package.json
├── 📁 backend/                  # Node.js backend API
│   ├── 📁 src/
│   │   ├── 📁 controllers/     # Request handlers
│   │   ├── 📁 services/        # Business logic
│   │   │   ├── videoProcessor.ts    # FFmpeg integration
│   │   │   ├── youtubeService.ts    # yt-dlp integration
│   │   │   └── ...
│   │   ├── 📁 routes/          # API routes
│   │   ├── 📁 middleware/      # Express middleware
│   │   ├── 📁 types/           # TypeScript definitions
│   │   └── 📁 tests/           # Test suites
│   ├── 📁 prisma/              # Database schema
│   ├── 📄 API_DOCUMENTATION.md # Complete API docs
│   ├── 📄 USAGE_EXAMPLES.md    # Code examples
│   └── 📄 package.json
├── 📁 .kiro/specs/             # Feature specifications
└── 📄 README.md                # This file
```

## 🧪 Development

### Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run specific test suites
npm run test:frontend
npm run test:backend

# Run property-based tests only
npm run test:pbt
```

### Code Quality

```bash
# Lint code
npm run lint

# Format code
npm run format

# Type checking
npm run type-check
```

### Building for Production

```bash
# Build both frontend and backend
npm run build

# Build frontend only
npm run build:frontend

# Build backend only
npm run build:backend
```

## 📚 Documentation

### API Documentation
- **[Complete API Reference](backend/API_DOCUMENTATION.md)** - Detailed endpoint documentation
- **[Usage Examples](backend/USAGE_EXAMPLES.md)** - Practical code examples
- **[Feature Specifications](.kiro/specs/youtube-video-editor/)** - Formal requirements and design

### Key Endpoints
- `POST /api/media/validate` - Validate YouTube URLs
- `POST /api/media/metadata` - Extract video metadata
- `POST /api/projects` - Create new projects
- `PUT /api/projects/:id` - Update project timeline
- `POST /api/projects/:id/export` - Start video export
- `GET /api/exports/download/:jobId` - Download completed videos

### Architecture Overview

```mermaid
graph TB
    subgraph "Frontend (React)"
        UI[Timeline Interface]
        Player[Video Player]
        Controls[Edit Controls]
    end
    
    subgraph "Backend (Node.js)"
        API[REST API]
        Processor[Video Processor]
        Storage[File Storage]
        History[History Manager]
    end
    
    subgraph "External Services"
        YouTube[YouTube]
        YTDLP[yt-dlp]
        FFmpeg[FFmpeg]
    end
    
    UI --> API
    Player --> API
    Controls --> API
    
    API --> Processor
    API --> Storage
    API --> History
    
    Processor --> YTDLP
    Processor --> FFmpeg
    YTDLP --> YouTube
    
    Storage --> Database[(PostgreSQL)]
```

## 🔧 Configuration

### Performance Tuning

```javascript
// backend/src/config/performance.js
export const performanceConfig = {
  // Memory management
  maxHeapSize: '2GB',
  gcInterval: 300000, // 5 minutes
  
  // Video processing
  maxConcurrentExports: 3,
  ffmpegThreads: 4,
  
  // Caching
  mediaCacheTTL: 3600, // 1 hour
  projectCacheTTL: 1800, // 30 minutes
  
  // Cleanup
  cleanupInterval: 21600, // 6 hours
  tempFileMaxAge: 86400, // 24 hours
};
```

### Export Presets

```javascript
// Available export presets
const exportPresets = {
  'high-quality': {
    resolution: '1080p',
    framerate: 30,
    bitrate: 8000000,
    format: 'mp4'
  },
  'standard': {
    resolution: '720p',
    framerate: 30,
    bitrate: 5000000,
    format: 'mp4'
  },
  'web-optimized': {
    resolution: '720p',
    framerate: 30,
    bitrate: 3000000,
    format: 'webm'
  }
};
```

## 🚀 Deployment

### Docker Deployment

```bash
# Build and run with Docker Compose
docker-compose up -d

# Or build manually
docker build -t youtube-video-editor .
docker run -p 3000:3000 -p 3001:3001 youtube-video-editor
```

### Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Configure production database
- [ ] Set up SSL certificates
- [ ] Configure reverse proxy (nginx)
- [ ] Set up monitoring and logging
- [ ] Configure backup strategy
- [ ] Test export functionality with FFmpeg
- [ ] Verify yt-dlp installation and updates

## 🤝 Contributing

We welcome contributions! Please follow these steps:

1. **Fork** the repository
2. **Create** a feature branch: `git checkout -b feature/amazing-feature`
3. **Make** your changes with tests
4. **Run** the test suite: `npm test`
5. **Commit** your changes: `git commit -m 'Add amazing feature'`
6. **Push** to the branch: `git push origin feature/amazing-feature`
7. **Submit** a pull request

### Development Guidelines

- **Write tests** for new functionality (both unit and property-based tests)
- **Follow TypeScript** best practices
- **Update documentation** for API changes
- **Use conventional commits** for clear history
- **Ensure all tests pass** before submitting

### Property-Based Testing

This project uses property-based testing to ensure correctness:

```typescript
// Example property test
test('Timeline clip positioning property', () => {
  fc.assert(fc.property(
    fc.array(clipGenerator),
    (clips) => {
      const timeline = new Timeline(clips);
      // Property: All clips should maintain their relative positions
      return timeline.clips.every((clip, i) => 
        i === 0 || clip.startTime >= timeline.clips[i-1].endTime
      );
    }
  ));
});
```

## 📊 Performance & Monitoring

### System Requirements

**Minimum:**
- 2 CPU cores
- 4GB RAM
- 10GB storage
- FFmpeg 4.0+

**Recommended:**
- 4+ CPU cores
- 8GB+ RAM
- 50GB+ SSD storage
- FFmpeg 4.4+

### Monitoring Endpoints

- `GET /api/health` - System health check
- `GET /api/performance/memory/stats` - Memory usage
- `GET /api/performance/jobs/stats` - Export queue status
- `GET /api/performance/cache/stats` - Cache performance

## 🐛 Troubleshooting

### Common Issues

**Export fails with FFmpeg error:**
```bash
# Check FFmpeg installation
ffmpeg -version

# Verify codecs
ffmpeg -codecs | grep h264
```

**YouTube extraction fails:**
```bash
# Update yt-dlp
pip install --upgrade yt-dlp

# Test extraction
yt-dlp --list-formats "https://youtube.com/watch?v=VIDEO_ID"
```

**Database connection issues:**
```bash
# Check PostgreSQL status
pg_isready -h localhost -p 5432

# Test connection
psql -h localhost -U username -d video_editor
```

### Debug Mode

Enable debug logging:
```bash
DEBUG=video-editor:* npm run dev
```

## 📄 License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- **FFmpeg** team for the powerful video processing library
- **yt-dlp** contributors for YouTube extraction capabilities
- **React Timeline Editor** for the timeline component
- **Prisma** team for the excellent ORM
- **fast-check** for property-based testing framework

---

**Built with ❤️ for creators who want to edit videos efficiently using YouTube content.**