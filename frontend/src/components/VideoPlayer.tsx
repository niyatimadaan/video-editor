import React, { useRef, useEffect, useState, useCallback } from 'react'
import { Track, Clip, Transform } from '../types/timeline'
import { getInterpolatedTransform } from '../utils/keyframeInterpolation'
import { videoStreamOptimizer, bandwidthMonitor } from '../utils/videoStreamOptimization'

interface VideoPlayerProps {
  tracks: Track[]
  currentTime: number
  duration: number
  isPlaying: boolean
  onPlay: () => void
  onPause: () => void
  onSeek: (time: number) => void
  onTimeUpdate: (time: number) => void
  className?: string
  forceUpdate?: number // Add this to trigger re-renders when keyframes change
}

interface ClipSequence {
  clip: Clip
  startTime: number
  endTime: number
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({
  tracks,
  currentTime,
  duration,
  isPlaying,
  onPlay,
  onPause,
  onSeek,
  onTimeUpdate,
  className = '',
  forceUpdate = 0
}) => {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [currentClip, setCurrentClip] = useState<Clip | null>(null)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [clipSequence, setClipSequence] = useState<ClipSequence[]>([])
  const [isScrubbing, setIsScrubbing] = useState(false)
  const [lastScrubTime, setLastScrubTime] = useState(0)
  const [streamQuality, setStreamQuality] = useState<any>(null)
  const [preloadStats, setPreloadStats] = useState<any>(null)
  const [videoDimensions, setVideoDimensions] = useState({ width: 1920, height: 1080 })

  // Build sequence of video clips in timeline order
  const buildClipSequence = useCallback((): ClipSequence[] => {
    const videoTracks = tracks.filter(track => track.type === 'video')
    const allClips: ClipSequence[] = []
    
    videoTracks.forEach(track => {
      track.clips.forEach(clip => {
        allClips.push({
          clip,
          startTime: clip.startTime,
          endTime: clip.startTime + clip.duration
        })
      })
    })
    
    // Sort clips by start time for sequential playback
    return allClips.sort((a, b) => a.startTime - b.startTime)
  }, [tracks])

  // Update clip sequence when tracks change
  useEffect(() => {
    const newSequence = buildClipSequence()
    setClipSequence(newSequence)
  }, [buildClipSequence])

  // Find the current video clip at the playhead position
  const getCurrentVideoClip = useCallback((): Clip | null => {
    for (const clipSeq of clipSequence) {
      if (currentTime >= clipSeq.startTime && currentTime <= clipSeq.endTime) {
        return clipSeq.clip
      }
    }
    return null
  }, [clipSequence, currentTime])

  // Find the next clip in sequence for automatic transitions
  const getNextClip = useCallback((currentClipId: string): ClipSequence | null => {
    const currentIndex = clipSequence.findIndex(seq => seq.clip.id === currentClipId)
    if (currentIndex >= 0 && currentIndex < clipSequence.length - 1) {
      return clipSequence[currentIndex + 1]
    }
    return null
  }, [clipSequence])

  // Force re-calculation of transforms when keyframes change
  useEffect(() => {
    // This effect will trigger when forceUpdate changes, causing transform recalculation
    if (forceUpdate > 0) {
      // Force a re-render of the transform overlay
      setCurrentClip(prev => prev ? { ...prev } : null)
    }
  }, [forceUpdate])

  // Update current clip when time changes with streaming optimization
  useEffect(() => {
    const newCurrentClip = getCurrentVideoClip()
    if (newCurrentClip?.id !== currentClip?.id) {
      setCurrentClip(newCurrentClip)
      
      // Update streaming optimization
      if (newCurrentClip) {
        const quality = videoStreamOptimizer.getOptimalQuality(currentTime, isPlaying)
        setStreamQuality(quality)
        
        // Manage preload cache
        videoStreamOptimizer.managePreloadCache(currentTime, duration)
        setPreloadStats(videoStreamOptimizer.getPreloadStats())
      }
    }
  }, [getCurrentVideoClip, currentClip, currentTime, isPlaying, duration])

  // Handle video element time updates with sequential playback logic
  const handleTimeUpdate = useCallback(() => {
    if (videoRef.current && !videoRef.current.seeking && currentClip && !isScrubbing) {
      const videoTime = videoRef.current.currentTime
      
      // Calculate timeline position based on clip position and video time
      const clipRelativeTime = videoTime - currentClip.trimStart
      const timelineTime = currentClip.startTime + clipRelativeTime
      
      // Check if we've reached the end of the current clip
      if (clipRelativeTime >= currentClip.duration) {
        // Find next clip in sequence
        const nextClip = getNextClip(currentClip.id)
        
        if (nextClip && isPlaying) {
          // Automatically transition to next clip
          onTimeUpdate(nextClip.startTime)
          onSeek(nextClip.startTime)
        } else {
          // No more clips, pause playback
          onPause()
          onTimeUpdate(currentClip.startTime + currentClip.duration)
        }
      } else if (clipRelativeTime >= 0 && clipRelativeTime <= currentClip.duration) {
        // Normal playback within clip bounds
        onTimeUpdate(timelineTime)
      }
    }
  }, [currentClip, isPlaying, getNextClip, onTimeUpdate, onSeek, onPause, isScrubbing])

  // Handle video loading
  const handleLoadStart = useCallback(() => {
    setIsLoading(true)
    setError(null)
  }, [])

  const handleLoadedData = useCallback(() => {
    setIsLoading(false)
    
    // Get actual video dimensions
    if (videoRef.current) {
      const video = videoRef.current
      if (video.videoWidth && video.videoHeight) {
        setVideoDimensions({
          width: video.videoWidth,
          height: video.videoHeight
        })
      }
    }
  }, [])

  const handleError = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
    setIsLoading(false)
    setError('Failed to load video. The video may be unavailable or restricted.')
    console.error('Video loading error:', e)
  }, [])

  // Sync video playback with timeline and handle scrubbing with streaming optimization
  useEffect(() => {
    const video = videoRef.current
    if (!video || !currentClip) return

    // Calculate the video time based on timeline position
    const clipRelativeTime = currentTime - currentClip.startTime
    const videoTime = currentClip.trimStart + clipRelativeTime

    // Handle scrubbing with immediate updates and quality optimization
    if (isScrubbing || Math.abs(video.currentTime - videoTime) > 0.1) {
      video.currentTime = Math.max(0, videoTime)
      
      // For scrubbing, use optimized quality for responsiveness
      if (isScrubbing) {
        const scrubQuality = videoStreamOptimizer.getOptimalQuality(currentTime, false)
        setStreamQuality(scrubQuality)
        setLastScrubTime(currentTime)
      }
    }

    // Update video source if clip changed with quality consideration
    const optimalQuality = videoStreamOptimizer.getOptimalQuality(currentTime, isPlaying)
    const qualityUrl = this.getQualityUrl(currentClip.sourceUrl, optimalQuality)
    
    if (video.src !== qualityUrl) {
      setIsLoading(true)
      video.src = qualityUrl
      video.load()
      
      // Measure bandwidth for adaptive streaming
      this.measureLoadingPerformance(video, qualityUrl)
    }
  }, [currentClip, currentTime, isScrubbing, isPlaying])

  // Handle scrubbing state changes from timeline
  useEffect(() => {
    // Detect scrubbing by checking if currentTime changed significantly without playing
    const timeDiff = Math.abs(currentTime - lastScrubTime)
    const wasScrubbing = isScrubbing
    
    if (!isPlaying && timeDiff > 0.5) {
      if (!wasScrubbing) {
        setIsScrubbing(true)
      }
      
      // Debounce scrubbing end detection
      const timeoutId = setTimeout(() => {
        setIsScrubbing(false)
      }, 150)
      
      return () => clearTimeout(timeoutId)
    } else if (isPlaying && wasScrubbing) {
      setIsScrubbing(false)
    }
  }, [currentTime, isPlaying, lastScrubTime, isScrubbing])

  // Handle play/pause state
  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    if (isPlaying && video.paused && currentClip) {
      video.play().catch(err => {
        console.error('Failed to play video:', err)
        setError('Failed to play video. Please try again.')
      })
    } else if (!isPlaying && !video.paused) {
      video.pause()
    }
  }, [isPlaying, currentClip])

  // Handle playback rate changes
  useEffect(() => {
    const video = videoRef.current
    if (video) {
      video.playbackRate = playbackRate
    }
  }, [playbackRate])

  // Handle video ended - transition to next clip or stop
  const handleEnded = useCallback(() => {
    if (currentClip) {
      const nextClip = getNextClip(currentClip.id)
      if (nextClip) {
        // Transition to next clip
        onSeek(nextClip.startTime)
      } else {
        // No more clips, pause playback
        onPause()
      }
    } else {
      onPause()
    }
  }, [currentClip, getNextClip, onSeek, onPause])

  // Handle seeking with immediate preview updates
  const handleSeek = useCallback((e: React.MouseEvent<HTMLVideoElement>) => {
    const video = e.currentTarget
    const rect = video.getBoundingClientRect()
    const clickX = e.clientX - rect.left
    const clickRatio = clickX / rect.width
    const seekTime = clickRatio * duration
    
    // Set scrubbing state for immediate preview
    setIsScrubbing(true)
    onSeek(Math.max(0, Math.min(seekTime, duration)))
    
    // End scrubbing after a short delay
    setTimeout(() => {
      setIsScrubbing(false)
    }, 100)
  }, [duration, onSeek])

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target !== document.body) return

      switch (e.key) {
        case ' ':
          e.preventDefault()
          if (isPlaying) {
            onPause()
          } else {
            onPlay()
          }
          break
        case 'ArrowLeft':
          e.preventDefault()
          setIsScrubbing(true)
          onSeek(Math.max(0, currentTime - (e.shiftKey ? 10 : 1)))
          setTimeout(() => setIsScrubbing(false), 100)
          break
        case 'ArrowRight':
          e.preventDefault()
          setIsScrubbing(true)
          onSeek(Math.min(duration, currentTime + (e.shiftKey ? 10 : 1)))
          setTimeout(() => setIsScrubbing(false), 100)
          break
        case 'Home':
          e.preventDefault()
          setIsScrubbing(true)
          onSeek(0)
          setTimeout(() => setIsScrubbing(false), 100)
          break
        case 'End':
          e.preventDefault()
          setIsScrubbing(true)
          onSeek(duration)
          setTimeout(() => setIsScrubbing(false), 100)
          break
        case 'j':
        case 'J':
          e.preventDefault()
          setIsScrubbing(true)
          onSeek(Math.max(0, currentTime - 10))
          setTimeout(() => setIsScrubbing(false), 100)
          break
        case 'k':
        case 'K':
          e.preventDefault()
          if (isPlaying) {
            onPause()
          } else {
            onPlay()
          }
          break
        case 'l':
        case 'L':
          e.preventDefault()
          setIsScrubbing(true)
          onSeek(Math.min(duration, currentTime + 10))
          setTimeout(() => setIsScrubbing(false), 100)
          break
        case ',':
          e.preventDefault()
          setIsScrubbing(true)
          onSeek(Math.max(0, currentTime - 1/30)) // Frame backward (assuming 30fps)
          setTimeout(() => setIsScrubbing(false), 50)
          break
        case '.':
          e.preventDefault()
          setIsScrubbing(true)
          onSeek(Math.min(duration, currentTime + 1/30)) // Frame forward (assuming 30fps)
          setTimeout(() => setIsScrubbing(false), 50)
          break
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isPlaying, currentTime, duration, onPlay, onPause, onSeek])

  // Helper method to get quality-specific URL
  const getQualityUrl = useCallback((baseUrl: string, quality: any): string => {
    // In a real implementation, this would append quality parameters
    // For now, return the base URL
    return baseUrl
  }, [])

  // Measure loading performance for adaptive streaming
  const measureLoadingPerformance = useCallback(async (video: HTMLVideoElement, url: string) => {
    const startTime = performance.now()
    
    const handleLoadedData = () => {
      const loadTime = performance.now() - startTime
      const estimatedBandwidth = 1000000 / (loadTime / 1000) // Rough estimate
      
      // Update bandwidth monitor
      bandwidthMonitor.measureBandwidth(url, 1024 * 100).catch(console.warn)
      
      video.removeEventListener('loadeddata', handleLoadedData)
    }
    
    video.addEventListener('loadeddata', handleLoadedData)
  }, [])

  // Get current clip's transform data and effects for preview with keyframe interpolation
  const getCurrentTransform = useCallback((): Transform | null => {
    if (!currentClip) return null
    
    // Base transform (default or first transform)
    const baseTransform: Transform = currentClip.transforms.length > 0 
      ? currentClip.transforms[0]
      : {
          crop: { x: 0, y: 0, width: videoDimensions.width, height: videoDimensions.height },
          scale: { x: 1, y: 1 },
          rotation: 0,
          position: { x: 0, y: 0 }
        }
    
    // If no animated properties, return base transform
    if (!currentClip.animatedProperties || currentClip.animatedProperties.length === 0) {
      return baseTransform
    }
    
    // Calculate relative time within the clip
    const clipRelativeTime = currentTime - currentClip.startTime
    
    // Get interpolated transform based on keyframes
    return getInterpolatedTransform(
      currentClip.animatedProperties,
      clipRelativeTime,
      baseTransform
    )
  }, [currentClip, currentTime])

  // Generate CSS filter string from effects
  const generateEffectFilters = useCallback((): string => {
    if (!currentClip || !currentClip.effects.length) return ''
    
    const filters: string[] = []
    
    currentClip.effects.forEach(effect => {
      switch (effect.type) {
        case 'blur':
          filters.push(`blur(${effect.parameters.intensity || 0}px)`)
          break
        case 'brightness':
          filters.push(`brightness(${effect.parameters.level || 1})`)
          break
        case 'contrast':
          filters.push(`contrast(${effect.parameters.level || 1})`)
          break
        case 'saturation':
          filters.push(`saturate(${effect.parameters.level || 1})`)
          break
        // Note: fade effects would be handled by opacity/animation, not CSS filters
      }
    })
    
    return filters.join(' ')
  }, [currentClip])

  const currentTransform = getCurrentTransform()
  const effectFilters = generateEffectFilters()

  return (
    <div className={`relative bg-black rounded-lg overflow-hidden ${className}`}>
      {/* Video Element */}
      <video
        ref={videoRef}
        className="w-full h-full object-contain cursor-pointer"
        style={{
          filter: effectFilters,
          transition: 'filter 0.2s ease-in-out'
        }}
        onTimeUpdate={handleTimeUpdate}
        onLoadStart={handleLoadStart}
        onLoadedData={handleLoadedData}
        onError={handleError}
        onEnded={handleEnded}
        onClick={handleSeek}
        playsInline
        preload="metadata"
      />

      {/* Crop and Transform Preview Overlay */}
      {currentClip && currentTransform && (
        <div className="absolute inset-0 pointer-events-none">
          {/* Transform preview container */}
          <div
            className="absolute border-2 border-blue-400 border-dashed transition-all duration-200"
            style={{
              left: '50%',
              top: '50%',
              width: `${(currentTransform.crop.width / videoDimensions.width) * 100}%`,
              height: `${(currentTransform.crop.height / videoDimensions.height) * 100}%`,
              transform: `
                translate(-50%, -50%)
                translate(${currentTransform.position.x}px, ${currentTransform.position.y}px)
                scale(${currentTransform.scale.x}, ${currentTransform.scale.y})
                rotate(${currentTransform.rotation}deg)
              `,
              transformOrigin: 'center center'
            }}
          >
            {/* Transform info badge */}
            <div className="absolute -top-8 left-0 bg-blue-500 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
              {currentTransform.crop.width !== videoDimensions.width || currentTransform.crop.height !== videoDimensions.height 
                ? `Crop: ${Math.round(currentTransform.crop.width)} × ${Math.round(currentTransform.crop.height)} | `
                : ''
              }
              Scale: {Math.round(currentTransform.scale.x * 100)}%
              {currentTransform.position.x !== 0 || currentTransform.position.y !== 0 
                ? ` | Pos: ${currentTransform.position.x}, ${currentTransform.position.y}`
                : ''
              }
              {currentTransform.rotation !== 0 
                ? ` | Rot: ${currentTransform.rotation}°`
                : ''
              }
              {currentClip.effects.length > 0 
                ? ` | Effects: ${currentClip.effects.length}`
                : ''
              }
            </div>
            
            {/* Corner indicators for transform visualization */}
            <div className="absolute -top-1 -left-1 w-2 h-2 bg-blue-400 rounded-full"></div>
            <div className="absolute -top-1 -right-1 w-2 h-2 bg-blue-400 rounded-full"></div>
            <div className="absolute -bottom-1 -left-1 w-2 h-2 bg-blue-400 rounded-full"></div>
            <div className="absolute -bottom-1 -right-1 w-2 h-2 bg-blue-400 rounded-full"></div>
            
            {/* Center point indicator */}
            <div className="absolute top-1/2 left-1/2 w-1 h-1 bg-red-400 rounded-full transform -translate-x-1/2 -translate-y-1/2"></div>
          </div>
          
          {/* Original crop area visualization (if different from transform) */}
          {(currentTransform.crop.width !== videoDimensions.width || currentTransform.crop.height !== videoDimensions.height) && (
            <div
              className="absolute border border-gray-400 border-dotted opacity-50"
              style={{
                left: `${(currentTransform.crop.x / videoDimensions.width) * 100}%`,
                top: `${(currentTransform.crop.y / videoDimensions.height) * 100}%`,
                width: `${(currentTransform.crop.width / videoDimensions.width) * 100}%`,
                height: `${(currentTransform.crop.height / videoDimensions.height) * 100}%`
              }}
            >
              <div className="absolute -top-5 left-0 bg-gray-500 text-white text-xs px-1 py-0.5 rounded text-opacity-75">
                Original Crop
              </div>
            </div>
          )}
        </div>
      )}

      {/* Canvas for future composite rendering */}
      <canvas
        ref={canvasRef}
        className="hidden"
        width="1920"
        height="1080"
      />

      {/* Loading Overlay */}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50">
          <div className="flex items-center space-x-2 text-white">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>
            <span>Loading video...</span>
          </div>
        </div>
      )}

      {/* Error Overlay */}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-75">
          <div className="text-center text-white p-4">
            <svg className="w-12 h-12 mx-auto mb-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
            <p className="text-sm">{error}</p>
            <button
              onClick={() => setError(null)}
              className="mt-2 px-3 py-1 bg-red-600 hover:bg-red-700 rounded text-sm transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* No Video Overlay */}
      {!currentClip && !isLoading && !error && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
          <div className="text-center text-gray-400">
            <svg className="w-16 h-16 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            <p className="text-lg font-medium mb-2">No video at current position</p>
            <p className="text-sm">Add video clips to the timeline to see preview</p>
          </div>
        </div>
      )}

      {/* Player Controls Overlay */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black to-transparent p-4">
        <div className="flex items-center justify-between text-white">
          {/* Play/Pause Button */}
          <button
            onClick={isPlaying ? onPause : onPlay}
            className="flex items-center justify-center w-10 h-10 bg-white bg-opacity-20 hover:bg-opacity-30 rounded-full transition-all"
            disabled={!currentClip}
          >
            {isPlaying ? (
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
            ) : (
              <svg className="w-5 h-5 ml-0.5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
              </svg>
            )}
          </button>

          {/* Time Display */}
          <div className="flex items-center space-x-2 text-sm">
            <span>
              {Math.floor(currentTime / 60)}:{(currentTime % 60).toFixed(1).padStart(4, '0')}
            </span>
            <span>/</span>
            <span>
              {Math.floor(duration / 60)}:{(duration % 60).toFixed(1).padStart(4, '0')}
            </span>
          </div>

          {/* Playback Rate Control */}
          <div className="flex items-center space-x-1">
            <button
              onClick={() => setPlaybackRate(Math.max(0.25, playbackRate - 0.25))}
              className="px-2 py-1 bg-white bg-opacity-20 hover:bg-opacity-30 rounded text-xs transition-all"
              disabled={playbackRate <= 0.25}
            >
              -
            </button>
            <span className="text-xs min-w-[3rem] text-center">
              {playbackRate}x
            </span>
            <button
              onClick={() => setPlaybackRate(Math.min(2, playbackRate + 0.25))}
              className="px-2 py-1 bg-white bg-opacity-20 hover:bg-opacity-30 rounded text-xs transition-all"
              disabled={playbackRate >= 2}
            >
              +
            </button>
          </div>
        </div>

        {/* Current Clip Info and Sequence Status with Streaming Info */}
        {currentClip && (
          <div className="mt-2 text-xs text-gray-300">
            <div className="flex items-center justify-between">
              <span>Playing: {currentClip.sourceUrl.split('/').pop() || 'Video Clip'}</span>
              <div className="flex items-center space-x-2">
                {clipSequence.length > 1 && (
                  <span>
                    Clip {clipSequence.findIndex(seq => seq.clip.id === currentClip.id) + 1} of {clipSequence.length}
                  </span>
                )}
                {streamQuality && (
                  <span className="bg-blue-600 px-1 py-0.5 rounded text-xs">
                    {streamQuality.label}
                  </span>
                )}
              </div>
            </div>
            {currentClip.effects.length > 0 && (
              <span className="block mt-1">
                • {currentClip.effects.length} effect(s): {currentClip.effects.map(e => e.type).join(', ')}
              </span>
            )}
            {preloadStats && (
              <span className="block mt-1 text-blue-300">
                • Preloaded: {preloadStats.loadedSegments}/{preloadStats.totalSegments} segments
                • Quality: {preloadStats.currentQuality}
                • Bandwidth: {Math.round(preloadStats.estimatedBandwidth / 1000000 * 10) / 10} Mbps
              </span>
            )}
          </div>
        )}
      </div>

      {/* Keyboard Shortcuts Help */}
      <div className="absolute top-2 right-2 opacity-0 hover:opacity-100 transition-opacity">
        <div className="bg-black bg-opacity-75 text-white text-xs p-2 rounded">
          <div className="space-y-1">
            <div><kbd className="bg-gray-700 px-1 rounded">Space</kbd> Play/Pause</div>
            <div><kbd className="bg-gray-700 px-1 rounded">←/→</kbd> Seek ±1s</div>
            <div><kbd className="bg-gray-700 px-1 rounded">Shift+←/→</kbd> Seek ±10s</div>
            <div><kbd className="bg-gray-700 px-1 rounded">J/K/L</kbd> -10s/Play-Pause/+10s</div>
            <div><kbd className="bg-gray-700 px-1 rounded">,/.</kbd> Frame by frame</div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default VideoPlayer