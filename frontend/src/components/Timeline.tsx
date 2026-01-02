import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { Track, Clip, MediaInfo, Keyframe } from '../types/timeline'
import KeyframeTimeline from './KeyframeTimeline'
import { performanceMonitor, ClipLODManager } from '../utils/timelineOptimization'

interface TimelineProps {
  tracks: Track[]
  duration: number
  currentTime: number
  zoom: number
  selectedClip?: string
  leftSidebarCollapsed?: boolean
  onLeftSidebarToggle?: () => void
  onClipMove: (clipId: string, newPosition: number) => void
  onClipTrim: (clipId: string, startTime: number, endTime: number) => void
  onClipSelect: (clipId: string | undefined) => void
  onClipUpdate: (clipId: string, updates: Partial<Clip>) => void
  onClipDelete: (clipId: string) => void
  onClipSplit: (clipId: string, splitTime: number) => void
  onTimelineSeek: (time: number) => void
  onZoomChange: (zoom: number) => void
  onTrackAdd: (type: 'video' | 'audio') => void
  onTrackUpdate: (trackId: string, updates: Partial<Track>) => void
  onClipAdd: (trackId: string, mediaInfo: MediaInfo, position: number) => void
  onKeyframeAdd: (clipId: string, property: string, time: number, value: any) => void
  onKeyframeUpdate: (clipId: string, keyframeId: string, updates: Partial<Keyframe>) => void
  onKeyframeDelete: (clipId: string, keyframeId: string) => void
  onPropertyToggle: (clipId: string, property: string, enabled: boolean) => void
  onScrubStart?: () => void
  onScrubEnd?: () => void
}

const Timeline: React.FC<TimelineProps> = ({
  tracks,
  duration,
  currentTime,
  zoom,
  selectedClip,
  leftSidebarCollapsed = false,
  onLeftSidebarToggle,
  onClipMove,
  onClipTrim,
  onClipSelect,
  onClipUpdate,
  onClipDelete,
  onClipSplit,
  onTimelineSeek,
  onZoomChange,
  onTrackAdd,
  onTrackUpdate,
  onClipAdd,
  onKeyframeAdd,
  onKeyframeUpdate,
  onKeyframeDelete,
  onPropertyToggle,
  onScrubStart,
  onScrubEnd
}) => {
  const timelineRef = useRef<HTMLDivElement>(null)
  
  // Sidebar width constants
  const SIDEBAR_WIDTH_EXPANDED = 192 // w-48 = 192px
  const SIDEBAR_WIDTH_COLLAPSED = 48 // w-12 = 48px
  const sidebarWidth = leftSidebarCollapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED
  const [isDragging, setIsDragging] = useState(false)
  const [draggedClip, setDraggedClip] = useState<string | null>(null)
  const [dragOffset, setDragOffset] = useState(0)
  const [dragPreviewPosition, setDragPreviewPosition] = useState<number | null>(null)
  const [isScrubbing, setIsScrubbing] = useState(false)
  const [optimizedTracks, setOptimizedTracks] = useState<Track[]>(tracks)
  const [renderStats, setRenderStats] = useState<any>(null)
  
  // Drag and drop state for media library items
  const [isDragOver, setIsDragOver] = useState(false)
  const [dragOverTrack, setDragOverTrack] = useState<string | null>(null)
  const [dropPosition, setDropPosition] = useState<number | null>(null)

  // Convert time to pixels
  const timeToPixels = useCallback((time: number) => {
    return (time * zoom * 100) // 100 pixels per second at zoom level 1
  }, [zoom])

  // Convert pixels to time
  const pixelsToTime = useCallback((pixels: number) => {
    return pixels / (zoom * 100)
  }, [zoom])

  // Optimize timeline rendering with viewport-based culling
  const viewport = useMemo(() => {
    if (!timelineRef.current) {
      return {
        startTime: 0,
        endTime: Math.max(duration, 60), // Show at least 60 seconds
        pixelsPerSecond: zoom * 100,
        viewportWidth: 800
      }
    }

    const rect = timelineRef.current.getBoundingClientRect()
    const viewportWidth = rect.width - sidebarWidth // Account for track labels
    
    // Calculate how much time fits in the viewport
    const viewportTimeSpan = viewportWidth / (zoom * 100)
    
    // For now, disable viewport culling to show all clips
    // This ensures clips are always visible regardless of scroll position
    const startTime = 0
    const endTime = Math.max(duration, viewportTimeSpan, 60) // Show entire timeline or at least 60 seconds

    return {
      startTime,
      endTime,
      pixelsPerSecond: zoom * 100,
      viewportWidth
    }
  }, [zoom, duration, currentTime])

  // Optimize tracks for rendering
  useEffect(() => {
    const startTime = performance.now()
    
    // Temporarily disable optimization to ensure clips are visible
    const optimizedTracks = tracks.map(track => ({
      ...track,
      clips: track.clips.map(clip => ({
        ...clip,
        isVisible: true,
        renderPriority: 100,
        x: (clip.startTime * zoom * 100),
        width: Math.max(clip.duration * zoom * 100, 40)
      }))
    }))
    
    const stats = {
      totalClips: tracks.reduce((sum, track) => sum + track.clips.length, 0),
      visibleClips: tracks.reduce((sum, track) => sum + track.clips.length, 0),
      culledClips: 0,
      renderTime: performance.now() - startTime
    }
    
    setOptimizedTracks(optimizedTracks)
    setRenderStats(stats)
    
    performanceMonitor.recordMetric('render', stats.renderTime, {
      totalClips: stats.totalClips,
      visibleClips: stats.visibleClips,
      culledClips: stats.culledClips
    })
  }, [tracks, viewport, zoom])

  // Handle scrubbing on timeline header
  const handleScrubStart = useCallback((e: React.MouseEvent) => {
    if (!timelineRef.current) return
    
    e.preventDefault()
    setIsScrubbing(true)
    onScrubStart?.()
    
    const rect = timelineRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left - sidebarWidth // Account for track labels width
    const time = Math.max(0, Math.min(pixelsToTime(x), duration))
    
    onTimelineSeek(time)
  }, [pixelsToTime, duration, onTimelineSeek, onScrubStart])

  // Handle scrub move with throttling to reduce glitchiness
  const handleScrubMove = useCallback((e: MouseEvent) => {
    if (!isScrubbing || !timelineRef.current) return
    
    e.preventDefault()
    
    const rect = timelineRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left - sidebarWidth // Account for track labels width
    const time = Math.max(0, Math.min(pixelsToTime(x), duration))
    
    // Throttle updates to reduce glitchiness
    requestAnimationFrame(() => {
      onTimelineSeek(time)
    })
  }, [isScrubbing, pixelsToTime, duration, onTimelineSeek])

  // Handle scrub end
  const handleScrubEnd = useCallback((e?: MouseEvent) => {
    if (!isScrubbing) return
    
    e?.preventDefault()
    setIsScrubbing(false)
    onScrubEnd?.()
  }, [isScrubbing, onScrubEnd])

  // Add scrubbing event listeners
  useEffect(() => {
    if (isScrubbing) {
      document.addEventListener('mousemove', handleScrubMove)
      document.addEventListener('mouseup', handleScrubEnd)
      
      return () => {
        document.removeEventListener('mousemove', handleScrubMove)
        document.removeEventListener('mouseup', handleScrubEnd)
      }
    }
  }, [isScrubbing, handleScrubMove, handleScrubEnd])
  // Handle clip selection
  const handleClipClick = useCallback((e: React.MouseEvent, clipId: string) => {
    e.stopPropagation()
    onClipSelect(clipId)
  }, [onClipSelect])

  // Close clip editor when clicking elsewhere
  const handleTimelineClick = useCallback((e: React.MouseEvent) => {
    if (!timelineRef.current || isDragging || isScrubbing) return
    
    e.preventDefault()
    onClipSelect(undefined)
    
    const rect = timelineRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left - sidebarWidth // Account for track labels width
    const time = Math.max(0, Math.min(pixelsToTime(x), duration))
    
    // Use requestAnimationFrame to smooth the seek operation
    requestAnimationFrame(() => {
      onTimelineSeek(time)
    })
  }, [isDragging, isScrubbing, pixelsToTime, duration, onTimelineSeek, onClipSelect])

  // Trimming state
  const [isTrimming, setIsTrimming] = useState(false)
  const [trimMode, setTrimMode] = useState<'start' | 'end' | null>(null)
  const [trimClipId, setTrimClipId] = useState<string | null>(null)
  const [originalClipData, setOriginalClipData] = useState<{ startTime: number; duration: number } | null>(null)

  // Handle clip drag start
  const handleClipDragStart = useCallback((e: React.MouseEvent, clipId: string) => {
    e.stopPropagation()
    setIsDragging(true)
    setDraggedClip(clipId)
    
    const clipElement = e.currentTarget as HTMLElement
    const rect = clipElement.getBoundingClientRect()
    setDragOffset(e.clientX - rect.left)
    
    onClipSelect(clipId)
  }, [onClipSelect])

  // Handle trim start
  const handleTrimStart = useCallback((e: React.MouseEvent, clipId: string, mode: 'start' | 'end') => {
    e.stopPropagation()
    
    // Find the clip to get its current data
    let clipData: { startTime: number; duration: number } | null = null
    for (const track of tracks) {
      const clip = track.clips.find(c => c.id === clipId)
      if (clip) {
        clipData = { startTime: clip.startTime, duration: clip.duration }
        break
      }
    }
    
    if (!clipData) return
    
    setIsTrimming(true)
    setTrimMode(mode)
    setTrimClipId(clipId)
    setOriginalClipData(clipData)
    onClipSelect(clipId)
  }, [tracks, onClipSelect])

  // Handle mouse move during drag or trim with improved performance
  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!timelineRef.current) return
    
    e.preventDefault()
    
    const rect = timelineRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left - sidebarWidth // Account for track labels
    
    // Use requestAnimationFrame to throttle updates and reduce glitchiness
    requestAnimationFrame(() => {
      if (isDragging && draggedClip) {
        // Handle clip dragging with visual feedback
        const adjustedX = x - dragOffset
        const newTime = Math.max(0, pixelsToTime(adjustedX))
        
        // Update drag preview position for visual feedback
        setDragPreviewPosition(newTime)
        
        // Throttle actual clip position updates
        onClipMove(draggedClip, newTime)
      } else if (isTrimming && trimClipId && originalClipData && trimMode) {
        // Handle clip trimming
        const currentTime = pixelsToTime(x)
        
        if (trimMode === 'start') {
          // Trimming the start of the clip
          const maxStartTime = originalClipData.startTime + originalClipData.duration - 0.1 // Minimum 0.1s duration
          const newStartTime = Math.max(0, Math.min(currentTime, maxStartTime))
          const newDuration = originalClipData.startTime + originalClipData.duration - newStartTime
          
          onClipTrim(trimClipId, newStartTime, newStartTime + newDuration)
        } else if (trimMode === 'end') {
          // Trimming the end of the clip
          const minEndTime = originalClipData.startTime + 0.1 // Minimum 0.1s duration
          const newEndTime = Math.max(minEndTime, currentTime)
          
          onClipTrim(trimClipId, originalClipData.startTime, newEndTime)
        }
      }
    })
  }, [isDragging, draggedClip, dragOffset, pixelsToTime, onClipMove, isTrimming, trimClipId, originalClipData, trimMode, onClipTrim])

  // Handle mouse up to end drag or trim
  const handleMouseUp = useCallback((e?: MouseEvent) => {
    e?.preventDefault()
    
    setIsDragging(false)
    setDraggedClip(null)
    setDragOffset(0)
    setDragPreviewPosition(null)
    
    // End trimming
    setIsTrimming(false)
    setTrimMode(null)
    setTrimClipId(null)
    setOriginalClipData(null)
  }, [])

  // Add mouse event listeners for dragging and trimming
  useEffect(() => {
    if (isDragging || isTrimming) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
      
      return () => {
        document.removeEventListener('mousemove', handleMouseMove)
        document.removeEventListener('mouseup', handleMouseUp)
      }
    }
  }, [isDragging, isTrimming, handleMouseMove, handleMouseUp])

  // Drag and drop handlers for media library items
  const handleDragOver = useCallback((e: React.DragEvent, trackId?: string) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    
    if (!timelineRef.current) return
    
    const rect = timelineRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left - sidebarWidth // Account for track labels
    const position = Math.max(0, pixelsToTime(x))
    
    setIsDragOver(true)
    setDragOverTrack(trackId || null)
    setDropPosition(position)
  }, [pixelsToTime])

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    // Only clear drag state if leaving the timeline entirely
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false)
      setDragOverTrack(null)
      setDropPosition(null)
    }
  }, [])

  const handleDrop = useCallback((e: React.DragEvent, trackId?: string) => {
    e.preventDefault()
    
    try {
      const mediaItemData = e.dataTransfer.getData('application/json')
      if (!mediaItemData) return
      
      const mediaItem = JSON.parse(mediaItemData)
      
      if (!mediaItem.mediaInfo || !trackId) return
      
      // Find the target track
      const targetTrack = tracks.find(track => track.id === trackId)
      if (!targetTrack) return
      
      // Check if media type matches track type
      const isCompatible = (
        (targetTrack.type === 'video' && mediaItem.type === 'video') ||
        (targetTrack.type === 'audio' && (mediaItem.type === 'audio' || mediaItem.type === 'video'))
      )
      
      if (!isCompatible) {
        console.warn(`Cannot add ${mediaItem.type} media to ${targetTrack.type} track`)
        return
      }
      
      if (!timelineRef.current) return
      
      const rect = timelineRef.current.getBoundingClientRect()
      const x = e.clientX - rect.left - sidebarWidth // Account for track labels
      const position = Math.max(0, pixelsToTime(x))
      
      // Add the clip to the track
      onClipAdd(trackId, mediaItem.mediaInfo, position)
      
    } catch (error) {
      console.error('Error handling drop:', error)
    } finally {
      // Clear drag state
      setIsDragOver(false)
      setDragOverTrack(null)
      setDropPosition(null)
    }
  }, [tracks, pixelsToTime, onClipAdd])

  // Handle track volume change
  const handleTrackVolumeChange = useCallback((trackId: string, volume: number) => {
    onTrackUpdate(trackId, { volume })
  }, [onTrackUpdate])

  // Handle track mute toggle
  const handleTrackMuteToggle = useCallback((trackId: string, currentMuted: boolean) => {
    onTrackUpdate(trackId, { muted: !currentMuted })
  }, [onTrackUpdate])

  // Handle track lock toggle
  const handleTrackLockToggle = useCallback((trackId: string, currentLocked: boolean) => {
    onTrackUpdate(trackId, { locked: !currentLocked })
  }, [onTrackUpdate])

  // Enhanced zoom functions
  const handleZoomIn = useCallback(() => {
    onZoomChange(Math.min(zoom * 1.2, 5))
  }, [zoom, onZoomChange])

  const handleZoomOut = useCallback(() => {
    onZoomChange(Math.max(zoom / 1.2, 0.1))
  }, [zoom, onZoomChange])

  const handleZoomFit = useCallback(() => {
    if (duration > 0) {
      // Calculate zoom to fit entire timeline in view
      const availableWidth = timelineRef.current ? timelineRef.current.clientWidth - sidebarWidth : 800
      const targetZoom = availableWidth / (duration * 100)
      onZoomChange(Math.max(0.1, Math.min(targetZoom, 5)))
    }
  }, [duration, onZoomChange])

  const handleZoomReset = useCallback(() => {
    onZoomChange(1)
  }, [onZoomChange])
  // Handle clip splitting at playhead
  const handleSplitAtPlayhead = useCallback(() => {
    // Find clip at current playhead position
    let clipToSplit: { clip: Clip; trackId: string } | null = null
    
    for (const track of tracks) {
      for (const clip of track.clips) {
        if (currentTime >= clip.startTime && currentTime <= clip.startTime + clip.duration) {
          clipToSplit = { clip, trackId: track.id }
          break
        }
      }
      if (clipToSplit) break
    }
    
    if (clipToSplit) {
      const { clip } = clipToSplit
      const splitTime = currentTime - clip.startTime // Relative to clip start
      
      // Don't split if too close to edges (minimum 0.1s on each side)
      if (splitTime < 0.1 || splitTime > clip.duration - 0.1) {
        console.warn('Cannot split clip: split point too close to clip edges')
        return
      }
      
      onClipSplit(clip.id, currentTime)
    }
  }, [tracks, currentTime, onClipSplit])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target !== document.body) return

      switch (e.key) {
        case '=':
        case '+':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            handleZoomIn()
          }
          break
        case '-':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            handleZoomOut()
          }
          break
        case '0':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            handleZoomReset()
          }
          break
        case '9':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            handleZoomFit()
          }
          break
        case ' ':
          e.preventDefault()
          // Space bar for play/pause will be handled by parent component
          break
        case 's':
        case 'S':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            handleSplitAtPlayhead()
          }
          break
        case 'Delete':
        case 'Backspace':
          if (selectedClip) {
            e.preventDefault()
            onClipDelete(selectedClip)
            onClipSelect(undefined)
          }
          break
        case 'Escape':
          e.preventDefault()
          onClipSelect(undefined)
          break
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [handleZoomIn, handleZoomOut, handleZoomReset, handleZoomFit, selectedClip, onClipDelete, onClipSelect, handleSplitAtPlayhead])

  // Get selected clip and track data
  const getSelectedClipData = () => {
    if (!selectedClip) return null
    
    for (const track of tracks) {
      const clip = track.clips.find(c => c.id === selectedClip)
      if (clip) {
        return { clip, track }
      }
    }
    return null
  }

  const selectedClipData = getSelectedClipData()
  // Calculate timeline duration and detect mismatches
  const getTimelineDurationAndMismatches = () => {
    let maxVideoDuration = 0
    let maxAudioDuration = 0
    
    tracks.forEach(track => {
      track.clips.forEach(clip => {
        const clipEnd = clip.startTime + clip.duration
        if (track.type === 'video' && clipEnd > maxVideoDuration) {
          maxVideoDuration = clipEnd
        } else if (track.type === 'audio' && clipEnd > maxAudioDuration) {
          maxAudioDuration = clipEnd
        }
      })
    })
    
    const totalDuration = Math.max(maxVideoDuration, maxAudioDuration, 60) // Minimum 60 seconds
    const hasMismatch = Math.abs(maxVideoDuration - maxAudioDuration) > 1 // 1 second tolerance
    
    return {
      totalDuration,
      videoDuration: maxVideoDuration,
      audioDuration: maxAudioDuration,
      hasMismatch,
      mismatchType: maxAudioDuration > maxVideoDuration ? 'audio_longer' : 'video_longer'
    }
  }

  const timelineInfo = getTimelineDurationAndMismatches()

  // Generate time markers
  const generateTimeMarkers = () => {
    const markers = []
    const interval = zoom >= 1 ? 1 : zoom >= 0.5 ? 5 : 10 // Adjust interval based on zoom
    
    for (let time = 0; time <= duration; time += interval) {
      const x = timeToPixels(time)
      const isMainMarker = time % (interval * 5) === 0
      
      markers.push(
        <div
          key={time}
          className={`absolute top-0 ${isMainMarker ? 'h-6 border-gray-400' : 'h-3 border-gray-300'} border-l`}
          style={{ left: x }}
        >
          {isMainMarker && (
            <span className="absolute top-6 left-1 text-xs text-gray-500 transform -translate-x-1/2">
              {Math.floor(time / 60)}:{(time % 60).toFixed(0).padStart(2, '0')}
            </span>
          )}
        </div>
      )
    }
    
    return markers
  }

  // Render a clip with LOD optimization
  const renderClip = (clip: Clip, trackType: 'video' | 'audio', track: Track) => {
    const x = timeToPixels(clip.startTime)
    const width = timeToPixels(clip.duration)
    const isSelected = selectedClip === clip.id
    const isDraggedClip = isDragging && draggedClip === clip.id
    const minWidth = Math.max(width, 40) // Minimum width for visibility
    const isTrackMuted = track.muted
    const effectiveVolume = isTrackMuted ? 0 : (clip.volume * track.volume)
    
    // Determine LOD level for this clip
    const lodLevel = ClipLODManager.getClipLOD(minWidth, zoom)
    const lodProps = ClipLODManager.getLODProperties(lodLevel)
    
    // Skip rendering if clip is not visible (virtualization)
    const clipWithVirtualization = clip as any
    if (clipWithVirtualization.isVisible === false) {
      return null
    }
    
    return (
      <div
        key={clip.id}
        className={`
          absolute h-8 rounded px-2 flex items-center text-white text-xs font-medium
          cursor-pointer transition-all duration-200 select-none border-2 relative
          ${isSelected 
            ? 'ring-2 ring-white ring-opacity-50 z-10 border-white shadow-lg transform scale-105' 
            : 'z-0 border-transparent hover:border-white hover:border-opacity-30'
          }
          ${trackType === 'video' ? 'bg-blue-500 hover:bg-blue-600' : 'bg-green-500 hover:bg-green-600'}
          ${isDraggedClip ? 'opacity-75 shadow-2xl transform scale-110 z-20' : ''}
          ${isTrimming && trimClipId === clip.id ? 'opacity-90' : ''}
          ${track.locked ? 'cursor-not-allowed opacity-60' : ''}
          ${lodProps.simplifiedBorder ? 'border-1' : 'border-2'}
        `}
        style={{ 
          left: x,
          width: minWidth,
          top: 8,
          opacity: effectiveVolume === 0 ? 0.4 : Math.max(0.6, effectiveVolume)
        }}
        onMouseDown={(e) => {
          if (track.locked) return
          
          // Check if clicking on trim handles (only show for standard+ LOD)
          if (lodProps.showTrimHandles) {
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
            const clickX = e.clientX - rect.left
            const handleWidth = 8
            
            if (isSelected && clickX <= handleWidth) {
              // Clicked on start trim handle
              handleTrimStart(e, clip.id, 'start')
            } else if (isSelected && clickX >= minWidth - handleWidth) {
              // Clicked on end trim handle
              handleTrimStart(e, clip.id, 'end')
            } else {
              // Regular drag
              handleClipDragStart(e, clip.id)
            }
          } else {
            // Regular drag for simplified clips
            handleClipDragStart(e, clip.id)
          }
        }}
        onClick={(e) => {
          if (!track.locked) {
            handleClipClick(e, clip.id)
          }
        }}
        title={`${trackType === 'video' ? '🎥' : '🎵'} ${clip.sourceUrl.split('/').pop() || 'Clip'}
Start: ${clip.startTime.toFixed(2)}s
Duration: ${clip.duration.toFixed(2)}s
Volume: ${Math.round(effectiveVolume * 100)}%${isTrackMuted ? ' (Track Muted)' : ''}
${track.locked ? 'Track is locked' : isSelected ? 'Drag to reorder, drag edges to trim, ' : ''}Double-click to edit`}
      >
        {/* Start trim handle - only show for standard+ LOD */}
        {lodProps.showTrimHandles && isSelected && !isDraggedClip && !track.locked && (
          <div
            className="absolute left-0 top-0 bottom-0 w-2 bg-white bg-opacity-30 cursor-ew-resize hover:bg-opacity-50 transition-all"
            style={{ borderRadius: '4px 0 0 4px' }}
            title="Drag to trim start"
          />
        )}
        
        {/* Clip content - show text based on LOD */}
        {lodProps.showText && (
          <span className="truncate flex-1 px-1">
            {trackType === 'video' ? '🎥' : '🎵'} {clip.sourceUrl.split('/').pop() || 'Clip'}
          </span>
        )}
        
        {/* Volume indicator for audio clips */}
        {trackType === 'audio' && (
          <span className="ml-1 text-xs opacity-75">
            {isTrackMuted ? '🔇' : effectiveVolume < 0.3 ? '🔉' : '🔊'}
          </span>
        )}
        
        {/* Effects indicator - only show for standard+ LOD */}
        {lodProps.showEffects && clip.effects.length > 0 && (
          <span className="ml-1 text-xs opacity-75">✨</span>
        )}
        
        {isSelected && !track.locked && (
          <span className="ml-1 text-xs opacity-75">
            {isDraggedClip ? '🔄' : '✏️'}
          </span>
        )}
        
        {/* End trim handle - only show for standard+ LOD */}
        {lodProps.showTrimHandles && isSelected && !isDraggedClip && !track.locked && (
          <div
            className="absolute right-0 top-0 bottom-0 w-2 bg-white bg-opacity-30 cursor-ew-resize hover:bg-opacity-50 transition-all"
            style={{ borderRadius: '0 4px 4px 0' }}
            title="Drag to trim end"
          />
        )}
        
        {/* Drag indicator */}
        {isDraggedClip && (
          <div className="absolute inset-0 border-2 border-dashed border-white rounded animate-pulse" />
        )}
        
        {/* Muted indicator overlay */}
        {isTrackMuted && (
          <div className="absolute inset-0 bg-red-500 bg-opacity-20 rounded pointer-events-none" />
        )}
        
        {/* Waveform placeholder - only show for detailed LOD */}
        {lodProps.showWaveform && trackType === 'audio' && minWidth > 100 && (
          <div className="absolute bottom-1 left-2 right-2 h-1 bg-white bg-opacity-20 rounded" />
        )}
      </div>
    )
  }

  // Render a track
  const renderTrack = (track: Track, index: number) => {
    return (
      <div key={track.id} className="flex border-b border-gray-200 overflow-x-hidden">
        {/* Track Header */}
        <div className={`${leftSidebarCollapsed ? 'w-12' : 'w-48'} flex-shrink-0 flex flex-col h-16 px-3 py-2 bg-gray-50 border-r border-gray-200 transition-all duration-300`}>
          {leftSidebarCollapsed ? (
            // Collapsed view - just show track type indicator
            <div className="flex flex-col items-center justify-center h-full">
              <div className={`
                w-4 h-4 rounded-full flex-shrink-0 mb-1
                ${track.type === 'video' ? 'bg-blue-500' : 'bg-green-500'}
              `} />
              <span className="text-xs text-gray-600 font-medium">
                {index + 1}
              </span>
            </div>
          ) : (
            // Expanded view - show full controls
            <>
              <div className="flex items-center space-x-2 min-w-0 flex-1">
                <div className={`
                  w-3 h-3 rounded-full flex-shrink-0
                  ${track.type === 'video' ? 'bg-blue-500' : 'bg-green-500'}
                `} />
                <span className="text-sm font-medium text-gray-700 truncate">
                  {track.type === 'video' ? 'Video' : 'Audio'} {index + 1}
                </span>
              </div>
              
              {/* Track Controls Row */}
              <div className="flex items-center justify-between mt-1">
            {/* Volume Control for Audio Tracks */}
            {track.type === 'audio' && (
              <div className="flex items-center space-x-1 flex-1 mr-2">
                <svg className="w-3 h-3 text-gray-500" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.617.816L4.414 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.414l3.969-3.816a1 1 0 011.617.816z" clipRule="evenodd" />
                </svg>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={track.muted ? 0 : track.volume}
                  onChange={(e) => {
                    const newVolume = parseFloat(e.target.value)
                    if (newVolume === 0 && !track.muted) {
                      handleTrackMuteToggle(track.id, track.muted)
                    } else if (newVolume > 0 && track.muted) {
                      handleTrackMuteToggle(track.id, track.muted)
                      handleTrackVolumeChange(track.id, newVolume)
                    } else {
                      handleTrackVolumeChange(track.id, newVolume)
                    }
                  }}
                  className="flex-1 h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer slider"
                  style={{
                    background: `linear-gradient(to right, #10b981 0%, #10b981 ${(track.muted ? 0 : track.volume) * 100}%, #e5e7eb ${(track.muted ? 0 : track.volume) * 100}%, #e5e7eb 100%)`
                  }}
                  title={`Volume: ${Math.round((track.muted ? 0 : track.volume) * 100)}%`}
                />
                <span className="text-xs text-gray-500 w-8 text-right">
                  {Math.round((track.muted ? 0 : track.volume) * 100)}%
                </span>
              </div>
            )}
            
            {/* Video Track Volume Indicator */}
            {track.type === 'video' && (
              <div className="flex items-center space-x-1 flex-1 mr-2">
                <svg className="w-3 h-3 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.617.816L4.414 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.414l3.969-3.816a1 1 0 011.617.816z" clipRule="evenodd" />
                </svg>
                <span className="text-xs text-gray-400 flex-1">
                  {track.muted ? 'Muted' : `${Math.round(track.volume * 100)}%`}
                </span>
              </div>
            )}
            
            {/* Control Buttons */}
            <div className="flex items-center space-x-1 flex-shrink-0">
              {/* Mute/Unmute Button */}
              <button
                onClick={() => handleTrackMuteToggle(track.id, track.muted)}
                className={`
                  p-1 rounded hover:bg-gray-200 transition-colors
                  ${track.muted ? 'text-red-500' : 'text-gray-600'}
                `}
                title={track.muted ? 'Unmute track' : 'Mute track'}
              >
                {track.muted ? (
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.617.816L4.414 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.414l3.969-3.816a1 1 0 011.617.816zM14.657 2.929a1 1 0 011.414 0A9.972 9.972 0 0119 10a9.972 9.972 0 01-2.929 7.071 1 1 0 01-1.414-1.414A7.971 7.971 0 0017 10c0-2.21-.894-4.208-2.343-5.657a1 1 0 010-1.414zm-2.829 2.828a1 1 0 011.415 0A5.983 5.983 0 0115 10a5.983 5.983 0 01-1.757 4.243 1 1 0 01-1.415-1.415A3.984 3.984 0 0013 10a3.984 3.984 0 00-1.172-2.828 1 1 0 010-1.415z" clipRule="evenodd" />
                    <path d="M3 3l14 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.617.816L4.414 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.414l3.969-3.816a1 1 0 011.617.816zM14.657 2.929a1 1 0 011.414 0A9.972 9.972 0 0119 10a9.972 9.972 0 01-2.929 7.071 1 1 0 01-1.414-1.414A7.971 7.971 0 0017 10c0-2.21-.894-4.208-2.343-5.657a1 1 0 010-1.414zm-2.829 2.828a1 1 0 011.415 0A5.983 5.983 0 0115 10a5.983 5.983 0 01-1.757 4.243 1 1 0 01-1.415-1.415A3.984 3.984 0 0013 10a3.984 3.984 0 00-1.172-2.828 1 1 0 010-1.415z" clipRule="evenodd" />
                  </svg>
                )}
              </button>
              
              {/* Lock/Unlock Button */}
              <button
                onClick={() => handleTrackLockToggle(track.id, track.locked)}
                className={`
                  p-1 rounded hover:bg-gray-200 transition-colors
                  ${track.locked ? 'text-yellow-600' : 'text-gray-400'}
                `}
                title={track.locked ? 'Unlock track' : 'Lock track'}
              >
                {track.locked ? (
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M10 2a5 5 0 00-5 5v2a2 2 0 00-2 2v5a2 2 0 002 2h10a2 2 0 002-2v-5a2 2 0 00-2-2H7V7a3 3 0 015.905-.75 1 1 0 001.937-.5A5.002 5.002 0 0010 2z" />
                  </svg>
                )}
              </button>
            </div>
          </div>
            </>
          )}
        </div>

        {/* Track Content */}
        <div 
          className={`
            relative h-16 transition-colors
            ${isDragOver && dragOverTrack === track.id 
              ? 'bg-blue-50 border-2 border-dashed border-blue-300' 
              : 'bg-white'
            }
            ${track.locked ? 'cursor-not-allowed' : 'cursor-default'}
          `}
          onDragOver={(e) => !track.locked && handleDragOver(e, track.id)}
          onDragEnter={!track.locked ? handleDragEnter : undefined}
          onDragLeave={!track.locked ? handleDragLeave : undefined}
          onDrop={(e) => !track.locked && handleDrop(e, track.id)}
          style={{ width: `${Math.max(duration * zoom * 100, 800)}px` }}
        >
          {/* Drop position indicator */}
          {isDragOver && dragOverTrack === track.id && dropPosition !== null && (
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-green-400 z-30 pointer-events-none animate-pulse"
              style={{ left: timeToPixels(dropPosition) }}
            >
              <div className="absolute -top-1 -left-1 w-2 h-2 bg-green-400 rounded-full" />
              <div className="absolute -bottom-1 -left-1 w-2 h-2 bg-green-400 rounded-full" />
            </div>
          )}
          
          {/* Drag drop indicator */}
          {isDragging && dragPreviewPosition !== null && (
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-blue-400 z-30 pointer-events-none animate-pulse"
              style={{ left: timeToPixels(dragPreviewPosition) }}
            >
              <div className="absolute -top-1 -left-1 w-2 h-2 bg-blue-400 rounded-full" />
              <div className="absolute -bottom-1 -left-1 w-2 h-2 bg-blue-400 rounded-full" />
            </div>
          )}
          
          {track.clips.map(clip => renderClip(clip, track.type, track))}
          
          {/* Drop zone hint when dragging over empty track */}
          {isDragOver && dragOverTrack === track.id && track.clips.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="bg-green-100 text-green-800 px-3 py-2 rounded-lg text-sm font-medium">
                Drop media here to add to {track.type} track
              </div>
            </div>
          )}
          
          {/* Track locked overlay */}
          {track.locked && (
            <div className="absolute inset-0 bg-yellow-100 bg-opacity-30 pointer-events-none flex items-center justify-center">
              <div className="bg-yellow-200 text-yellow-800 px-2 py-1 rounded text-xs font-medium">
                Track Locked
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col bg-white relative overflow-x-hidden min-h-[200px]">
      {/* Timeline Controls */}
      <div className="flex items-center justify-between p-3 border-b border-gray-200 bg-gray-50">
        <div className="flex items-center space-x-3">
          {/* Sidebar Toggle Button */}
          <button
            onClick={onLeftSidebarToggle}
            className="btn-ghost text-xs flex items-center"
            title={leftSidebarCollapsed ? 'Expand track controls' : 'Collapse track controls'}
          >
            {leftSidebarCollapsed ? (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7M19 19l-7-7 7-7" />
              </svg>
            )}
          </button>
          
          <div className="w-px h-4 bg-gray-300"></div>
          
          <button
            onClick={() => onTrackAdd('video')}
            className="btn-primary text-xs flex items-center"
          >
            <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            Add Video Track
          </button>
          
          <button
            onClick={() => onTrackAdd('audio')}
            className="btn-secondary text-xs flex items-center"
          >
            <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
            </svg>
            Add Audio Track
          </button>
          
          <div className="w-px h-4 bg-gray-300"></div>
          
          <button
            onClick={handleSplitAtPlayhead}
            className="btn-ghost text-xs flex items-center"
            title="Split clip at playhead (Ctrl+S)"
          >
            <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1m4 0h1m-6 4h1m4 0h1m-6-8h8a2 2 0 012 2v8a2 2 0 01-2 2H8a2 2 0 01-2-2v-8a2 2 0 012-2z" />
            </svg>
            Split
          </button>
          
          {selectedClip && (
            <div className="text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded">
              Clip selected - Double-click to edit, Del to delete
            </div>
          )}
        </div>

        <div className="flex items-center space-x-3">
          <span className="text-xs text-gray-500">
            {Math.floor(currentTime / 60)}:{(currentTime % 60).toFixed(1).padStart(4, '0')}
          </span>
          
          <div className="flex items-center space-x-1">
            <button
              onClick={handleZoomOut}
              className="p-1 rounded hover:bg-gray-200 transition-colors"
              title="Zoom out (Ctrl+-)"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM13 10H7" />
              </svg>
            </button>
            
            <span className="text-xs text-gray-500 min-w-[3rem] text-center">
              {Math.round(zoom * 100)}%
            </span>
            
            <button
              onClick={handleZoomIn}
              className="p-1 rounded hover:bg-gray-200 transition-colors"
              title="Zoom in (Ctrl++)"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
              </svg>
            </button>
            
            <div className="w-px h-4 bg-gray-300 mx-1"></div>
            
            <button
              onClick={handleZoomReset}
              className="p-1 rounded hover:bg-gray-200 transition-colors text-xs"
              title="Reset zoom (Ctrl+0)"
            >
              1:1
            </button>
            
            <button
              onClick={handleZoomFit}
              className="p-1 rounded hover:bg-gray-200 transition-colors text-xs"
              title="Fit to timeline (Ctrl+9)"
            >
              Fit
            </button>
          </div>
        </div>
      </div>

      {/* Timeline Header */}
      <div className="flex border-b border-gray-200 overflow-x-hidden">
        <div className={`${leftSidebarCollapsed ? 'w-12' : 'w-48'} flex-shrink-0 h-10 bg-gray-100 border-r border-gray-200 transition-all duration-300 flex items-center justify-center`}>
          {leftSidebarCollapsed ? (
            <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
            </svg>
          ) : (
            <span className="text-xs text-gray-600 font-medium">Tracks</span>
          )}
        </div>
        <div className="flex-1 overflow-x-hidden">
          <div 
            className={`
              relative h-10 bg-gray-100 select-none
              ${isScrubbing ? 'cursor-grabbing bg-blue-50' : 'cursor-pointer hover:bg-gray-50'}
              transition-colors duration-150
            `}
            onMouseDown={handleScrubStart}
            style={{ width: `${Math.max(duration * zoom * 100, 800)}px` }}
          >
          {generateTimeMarkers()}
          
          {/* Length Mismatch Indicators */}
          {timelineInfo.hasMismatch && (
            <>
              {/* Video duration indicator */}
              {timelineInfo.videoDuration > 0 && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-blue-400 z-10 pointer-events-none"
                  style={{ left: timeToPixels(timelineInfo.videoDuration) }}
                  title={`Video ends at ${Math.floor(timelineInfo.videoDuration / 60)}:${(timelineInfo.videoDuration % 60).toFixed(0).padStart(2, '0')}`}
                >
                  <div className="absolute -top-1 -left-2 w-4 h-4 bg-blue-400 transform rotate-45"></div>
                  <div className="absolute -bottom-8 -left-8 bg-blue-500 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
                    Video End
                  </div>
                </div>
              )}
              
              {/* Audio duration indicator */}
              {timelineInfo.audioDuration > 0 && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-green-400 z-10 pointer-events-none"
                  style={{ left: timeToPixels(timelineInfo.audioDuration) }}
                  title={`Audio ends at ${Math.floor(timelineInfo.audioDuration / 60)}:${(timelineInfo.audioDuration % 60).toFixed(0).padStart(2, '0')}`}
                >
                  <div className="absolute -top-1 -left-2 w-4 h-4 bg-green-400 transform rotate-45"></div>
                  <div className="absolute -bottom-8 -left-8 bg-green-500 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
                    Audio End
                  </div>
                </div>
              )}
            </>
          )}
          
          {/* Playhead */}
          <div
            className={`
              absolute top-0 bottom-0 w-0.5 bg-red-500 z-20 pointer-events-none
              ${isScrubbing ? 'shadow-lg' : ''}
            `}
            style={{ left: timeToPixels(currentTime) }}
          >
            <div className={`
              absolute -top-1 -left-2 w-4 h-4 bg-red-500 transform rotate-45
              ${isScrubbing ? 'scale-125' : ''}
              transition-transform duration-150
            `}></div>
          </div>
          
          {/* Scrubbing indicator */}
          {isScrubbing && (
            <div className="absolute top-0 left-0 right-0 bottom-0 bg-blue-500 bg-opacity-10 pointer-events-none" />
          )}
          </div>
        </div>
      </div>

      {/* Timeline Content */}
      <div 
        ref={timelineRef}
        className="flex-1 overflow-x-auto overflow-y-auto scrollbar-thin"
        onClick={handleTimelineClick}
        style={{ minWidth: '100%' }}
      >
        {tracks.length === 0 ? (
          <div className="flex items-center justify-center h-full min-h-[200px] text-gray-500">
            <div className="text-center p-8">
              <div className="w-20 h-20 mx-auto mb-4 bg-gradient-to-br from-primary-100 to-accent-100 rounded-2xl flex items-center justify-center">
                <svg className="w-10 h-10 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z" />
                </svg>
              </div>
              <p className="text-lg font-medium text-gray-900 mb-2">Timeline is empty</p>
              <p className="text-sm text-gray-600 mb-4">Get started by adding tracks or dragging media from the library</p>
              <div className="space-y-2">
                <div className="flex items-center justify-center space-x-2 text-sm">
                  <button
                    onClick={() => onTrackAdd('video')}
                    className="btn-secondary text-xs"
                  >
                    <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    Add Video Track
                  </button>
                  <button
                    onClick={() => onTrackAdd('audio')}
                    className="btn-secondary text-xs"
                  >
                    <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
                    </svg>
                    Add Audio Track
                  </button>
                </div>
                <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <div className="text-xs text-blue-800 space-y-2">
                    <div className="flex items-start space-x-2">
                      <svg className="w-4 h-4 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                      </svg>
                      <div className="text-left flex-1">
                        <p className="font-semibold mb-2 text-blue-900">Quick Start Guide:</p>
                        <ol className="space-y-1.5 list-decimal list-inside">
                          <li><strong>Add tracks</strong> using the buttons above</li>
                          <li><strong>Add media</strong> from the right sidebar (paste YouTube URL)</li>
                          <li><strong>Drag media</strong> onto tracks to create clips</li>
                          <li><strong>Click a clip</strong> to edit it (crop, transform, effects)</li>
                          <li><strong>Use keyframes</strong> at the bottom to animate properties</li>
                        </ol>
                        <div className="mt-2 pt-2 border-t border-blue-200">
                          <p className="text-blue-700"><strong>💾 Auto-save:</strong> All changes save automatically!</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ minWidth: `${Math.max(duration * zoom * 100 + sidebarWidth, 1000)}px` }}>
            {optimizedTracks.map((track, index) => renderTrack(track, index))}
          </div>
        )}
      </div>

      {/* Timeline Footer with Performance Stats */}
      <div className="flex items-center justify-between p-2 border-t border-gray-200 bg-gray-50 text-xs text-gray-500">
        <div className="flex items-center space-x-4">
          <span>Tracks: {tracks.length}</span>
          <span>Duration: {Math.floor(timelineInfo.totalDuration / 60)}:{(timelineInfo.totalDuration % 60).toFixed(1).padStart(4, '0')}</span>
          {renderStats && (
            <span className="text-blue-600">
              Clips: {renderStats.visibleClips}/{renderStats.totalClips} visible
              {renderStats.culledClips > 0 && ` (${renderStats.culledClips} culled)`}
            </span>
          )}
          {timelineInfo.hasMismatch && (
            <span className="text-yellow-600 font-medium">
              ⚠️ Length Mismatch: Video {Math.floor(timelineInfo.videoDuration / 60)}:{(timelineInfo.videoDuration % 60).toFixed(1).padStart(4, '0')} | 
              Audio {Math.floor(timelineInfo.audioDuration / 60)}:{(timelineInfo.audioDuration % 60).toFixed(1).padStart(4, '0')}
            </span>
          )}
          {selectedClip && <span>Selected: {selectedClip}</span>}
        </div>
        
        <div className="flex items-center space-x-2">
          <span>Shortcuts:</span>
          <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Ctrl T</kbd>
          <span>Toggle Track Controls</span>
          <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Ctrl B</kbd>
          <span>Toggle Media Library</span>
          <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Ctrl +/-</kbd>
          <span>Zoom</span>
          <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Ctrl 0</kbd>
          <span>Reset</span>
          <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Ctrl 9</kbd>
          <span>Fit</span>
          <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Space</kbd>
          <span>Play/Pause</span>
          <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Ctrl S</kbd>
          <span>Split</span>
          <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Del</kbd>
          <span>Delete</span>
          <kbd className="px-1 py-0.5 bg-gray-200 rounded text-xs">Esc</kbd>
          <span>Deselect</span>
          {selectedClip && (
            <>
              <span className="text-gray-300">|</span>
              <span className="text-blue-600">Selected clip: Drag edges to trim</span>
            </>
          )}
        </div>
      </div>

      {/* Keyframe Timeline */}
      <KeyframeTimeline
        clip={selectedClipData?.clip || null}
        currentTime={currentTime}
        zoom={zoom}
        onKeyframeAdd={onKeyframeAdd}
        onKeyframeUpdate={onKeyframeUpdate}
        onKeyframeDelete={onKeyframeDelete}
        onPropertyToggle={onPropertyToggle}
      />
    </div>
  )
}

export default Timeline