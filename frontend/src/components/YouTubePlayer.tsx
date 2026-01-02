import React, { useRef, useEffect, useState, useCallback } from 'react'
import { Track, Clip } from '../types/timeline'

interface YouTubePlayerProps {
  tracks: Track[]
  currentTime: number
  duration: number
  isPlaying: boolean
  onPlay: () => void
  onPause: () => void
  onTimeUpdate: (time: number) => void
  className?: string
}

interface ClipSequence {
  clip: Clip
  startTime: number
  endTime: number
}

const YouTubePlayer: React.FC<YouTubePlayerProps> = ({
  tracks,
  currentTime,
  duration,
  isPlaying,
  onPlay,
  onPause,
  onTimeUpdate,
  className = ''
}) => {
  const playerRef = useRef<any>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [isReady, setIsReady] = useState(false)
  const [currentClip, setCurrentClip] = useState<Clip | null>(null)
  const [clipSequence, setClipSequence] = useState<ClipSequence[]>([])
  const [error, setError] = useState<string | null>(null)

  // Extract video ID from YouTube URL
  const extractVideoId = useCallback((url: string): string | null => {
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
      /youtube\.com\/v\/([^&\n?#]+)/
    ]
    
    for (const pattern of patterns) {
      const match = url.match(pattern)
      if (match && match[1]) {
        return match[1]
      }
    }
    return null
  }, [])

  // Build sequence of video clips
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
    
    return allClips.sort((a, b) => a.startTime - b.startTime)
  }, [tracks])

  // Find current clip at playhead position
  const getCurrentVideoClip = useCallback((): Clip | null => {
    for (const clipSeq of clipSequence) {
      if (currentTime >= clipSeq.startTime && currentTime <= clipSeq.endTime) {
        return clipSeq.clip
      }
    }
    return null
  }, [clipSequence, currentTime])

  // Update clip sequence when tracks change
  useEffect(() => {
    const newSequence = buildClipSequence()
    setClipSequence(newSequence)
  }, [buildClipSequence])

  // Update current clip when time changes
  useEffect(() => {
    const newCurrentClip = getCurrentVideoClip()
    if (newCurrentClip?.id !== currentClip?.id) {
      setCurrentClip(newCurrentClip)
    }
  }, [getCurrentVideoClip, currentClip])

  // Load YouTube API
  useEffect(() => {
    if (window.YT) {
      initializePlayer()
      return
    }

    // Load YouTube API script
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    document.body.appendChild(script)

    // YouTube API ready callback
    window.onYouTubeIframeAPIReady = () => {
      initializePlayer()
    }

    return () => {
      if (script.parentNode) {
        script.parentNode.removeChild(script)
      }
    }
  }, [])

  const initializePlayer = useCallback(() => {
    if (!containerRef.current || !window.YT) return

    try {
      playerRef.current = new window.YT.Player(containerRef.current, {
        height: '100%',
        width: '100%',
        videoId: '', // Will be set when clip changes
        playerVars: {
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          rel: 0,
          showinfo: 0,
          iv_load_policy: 3,
          cc_load_policy: 0,
          autoplay: 0,
          mute: 0
        },
        events: {
          onReady: () => {
            setIsReady(true)
            setError(null)
          },
          onStateChange: (event: any) => {
            // Handle YouTube player state changes
            if (event.data === window.YT.PlayerState.PLAYING && !isPlaying) {
              onPlay()
            } else if (event.data === window.YT.PlayerState.PAUSED && isPlaying) {
              onPause()
            }
          },
          onError: (event: any) => {
            console.error('YouTube player error:', event.data)
            setError('Failed to load video. The video may be unavailable or restricted.')
          }
        }
      })
    } catch (err) {
      console.error('Failed to initialize YouTube player:', err)
      setError('Failed to initialize video player.')
    }
  }, [isPlaying, onPlay, onPause])

  // Handle clip changes
  useEffect(() => {
    if (!isReady || !playerRef.current || !currentClip) return

    const videoId = extractVideoId(currentClip.sourceUrl)
    if (!videoId) {
      setError('Invalid YouTube URL')
      return
    }

    try {
      // Load the video
      playerRef.current.loadVideoById({
        videoId: videoId,
        startSeconds: currentClip.trimStart,
        endSeconds: currentClip.trimStart + currentClip.duration
      })

      // Seek to correct position within the clip
      const clipRelativeTime = currentTime - currentClip.startTime
      const videoTime = currentClip.trimStart + clipRelativeTime
      
      setTimeout(() => {
        if (playerRef.current && playerRef.current.seekTo) {
          playerRef.current.seekTo(videoTime, true)
        }
      }, 100)

      setError(null)
    } catch (err) {
      console.error('Error loading YouTube video:', err)
      setError('Failed to load video')
    }
  }, [currentClip, isReady, extractVideoId])

  // Handle play/pause state
  useEffect(() => {
    if (!isReady || !playerRef.current) return

    try {
      if (isPlaying && currentClip) {
        playerRef.current.playVideo()
      } else {
        playerRef.current.pauseVideo()
      }
    } catch (err) {
      console.error('Error controlling playback:', err)
    }
  }, [isPlaying, currentClip, isReady])

  // Handle seeking
  useEffect(() => {
    if (!isReady || !playerRef.current || !currentClip) return

    const clipRelativeTime = currentTime - currentClip.startTime
    const videoTime = currentClip.trimStart + clipRelativeTime

    try {
      if (Math.abs(playerRef.current.getCurrentTime() - videoTime) > 0.5) {
        playerRef.current.seekTo(videoTime, true)
      }
    } catch (err) {
      console.error('Error seeking video:', err)
    }
  }, [currentTime, currentClip, isReady])

  // Time update polling
  useEffect(() => {
    if (!isReady || !playerRef.current || !currentClip || !isPlaying) return

    const interval = setInterval(() => {
      try {
        const videoTime = playerRef.current.getCurrentTime()
        const clipRelativeTime = videoTime - currentClip.trimStart
        const timelineTime = currentClip.startTime + clipRelativeTime

        // Check if we've reached the end of the current clip
        if (clipRelativeTime >= currentClip.duration) {
          onPause()
          onTimeUpdate(currentClip.startTime + currentClip.duration)
        } else if (clipRelativeTime >= 0) {
          onTimeUpdate(timelineTime)
        }
      } catch (err) {
        console.error('Error getting video time:', err)
      }
    }, 100)

    return () => clearInterval(interval)
  }, [isReady, currentClip, isPlaying, onTimeUpdate, onPause])

  return (
    <div className={`relative bg-black rounded-lg overflow-hidden transition-all duration-300 ${className}`} style={{ aspectRatio: '16/9', maxWidth: '100%' }}>
      {/* YouTube Player Container */}
      <div 
        ref={containerRef}
        className="w-full h-full"
        style={{ minHeight: '200px' }}
      />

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
      {!currentClip && !error && (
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

      {/* Loading Overlay */}
      {!isReady && !error && (
        <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50">
          <div className="flex items-center space-x-2 text-white">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>
            <span>Loading YouTube player...</span>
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

          {/* Current Clip Info */}
          {currentClip && (
            <div className="text-xs text-gray-300">
              Playing: {currentClip.sourceUrl.split('/').pop() || 'Video Clip'}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// Extend window interface for YouTube API
declare global {
  interface Window {
    YT: any
    onYouTubeIframeAPIReady: () => void
  }
}

export default YouTubePlayer