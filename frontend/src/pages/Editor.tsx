import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Project, MediaInfo, Track, Clip, Keyframe, AnimatedProperty } from '../types'
import { ProjectService } from '../services/projectService'
import { ExportService } from '../services/exportService'
import MediaInput from '../components/MediaInput'
import MediaLibrary, { MediaItem } from '../components/MediaLibrary'
import Timeline from '../components/Timeline'
import YouTubePlayer from '../components/YouTubePlayer'
import AudioLengthMismatchHandler from '../components/AudioLengthMismatchHandler'
import ClipEditor from '../components/ClipEditor'

const Editor: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>()
  const navigate = useNavigate()
  const [project, setProject] = useState<Project | null>(null)
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastSaved, setLastSaved] = useState<Date | null>(null)
  
  // Timeline state
  const [currentTime, setCurrentTime] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [selectedClip, setSelectedClip] = useState<string | undefined>(undefined)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isScrubbing, setIsScrubbing] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [leftSidebarCollapsed, setLeftSidebarCollapsed] = useState(false)
  
  // Export state
  const [isExporting, setIsExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)
  const [exportJobId, setExportJobId] = useState<string | null>(null)
  
  // Auto-save debounce ref
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  useEffect(() => {
    if (projectId) {
      loadProject(projectId)
    } else {
      // Create a new project if no ID is provided
      createNewProject()
    }
  }, [projectId])

  const loadProject = async (id: string) => {
    try {
      setIsLoading(true)
      setError(null)
      const loadedProject = await ProjectService.getProject(id)
      setProject(loadedProject)
      setLastSaved(loadedProject.updatedAt)
    } catch (err) {
      setError('Failed to load project. Please try again.')
      console.error('Error loading project:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const createNewProject = async () => {
    try {
      setIsLoading(true)
      const newProject = await ProjectService.createProject('Untitled Project')
      setProject(newProject)
      setLastSaved(newProject.updatedAt)
      // Update URL to include the new project ID
      navigate(`/editor/${newProject.id}`, { replace: true })
    } catch (err) {
      setError('Failed to create new project. Please try again.')
      console.error('Error creating project:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const saveProjectImmediate = useCallback(async () => {
    if (!project) return

    try {
      setIsSaving(true)
      setError(null)
      // Send data in the format backend expects (with timelineData)
      const response = await fetch(`/api/projects/${project.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: project.name,
          timelineData: { tracks: project.tracks },
          exportSettings: project.exportSettings
        })
      })

      if (!response.ok) {
        throw new Error('Failed to save project')
      }

      const updatedProject = await response.json()
      setLastSaved(new Date(updatedProject.updatedAt))
    } catch (err) {
      setError('Failed to save project. Please try again.')
      console.error('Error saving project:', err)
    } finally {
      setIsSaving(false)
    }
  }, [project])

  // Debounced auto-save - saves 1 second after last change
  const saveProject = useCallback(() => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current)
    }
    
    saveTimeoutRef.current = setTimeout(() => {
      saveProjectImmediate()
    }, 1000) // Wait 1 second after last change
  }, [saveProjectImmediate])

  // Auto-save when project changes
  useEffect(() => {
    if (project && lastSaved) {
      // Only auto-save if project was loaded (lastSaved is set)
      saveProject()
    }
    
    // Cleanup timeout on unmount
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current)
        // Save immediately on unmount if there are pending changes
        if (project) {
          saveProjectImmediate()
        }
      }
    }
  }, [project]) // Triggers whenever project state changes

  const handleProjectNameChange = (newName: string) => {
    if (project) {
      setProject({ ...project, name: newName })
    }
  }

  const handleMediaAdded = (mediaInfo: MediaInfo, type: 'video' | 'audio') => {
    const newMediaItem: MediaItem = {
      id: `media-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
      mediaInfo,
      type,
      addedAt: new Date()
    }
    
    setMediaItems(prev => [...prev, newMediaItem])
  }

  const handleRemoveMedia = (mediaId: string) => {
    setMediaItems(prev => prev.filter(item => item.id !== mediaId))
  }

  const handleMediaDragStart = (mediaItem: MediaItem) => {
    // This will be used when implementing the timeline
    console.log('Dragging media item:', mediaItem)
  }

  // Timeline event handlers
  const handleClipMove = (clipId: string, newPosition: number) => {
    if (!project) return
    
    const updatedTracks = project.tracks.map(track => ({
      ...track,
      clips: track.clips.map(clip => 
        clip.id === clipId 
          ? { ...clip, startTime: Math.max(0, newPosition) }
          : clip
      ).sort((a, b) => a.startTime - b.startTime) // Sort clips by start time to maintain order
    }))
    
    setProject({ ...project, tracks: updatedTracks })
  }

  const handleClipTrim = (clipId: string, startTime: number, endTime: number) => {
    if (!project) return
    
    const updatedTracks = project.tracks.map(track => ({
      ...track,
      clips: track.clips.map(clip => {
        if (clip.id === clipId) {
          // Calculate new duration and trim values
          const newDuration = endTime - startTime
          const startTimeDiff = startTime - clip.startTime
          const endTimeDiff = (clip.startTime + clip.duration) - endTime
          
          // Validate trim operation to prevent invalid states
          if (newDuration < 0.1) {
            console.warn('Trim operation would result in clip duration less than 0.1s, ignoring')
            return clip
          }
          
          if (startTime < 0) {
            console.warn('Trim operation would result in negative start time, ignoring')
            return clip
          }
          
          return { 
            ...clip, 
            startTime,
            duration: newDuration,
            trimStart: Math.max(0, clip.trimStart + startTimeDiff),
            trimEnd: Math.max(0, clip.trimEnd + endTimeDiff)
          }
        }
        return clip
      })
    }))
    
    setProject({ ...project, tracks: updatedTracks })
  }

  const handleClipSelect = (clipId: string | undefined) => {
    setSelectedClip(clipId)
  }

  const handleTimelineSeek = (time: number) => {
    setCurrentTime(time)
  }

  const handlePlay = () => {
    setIsPlaying(true)
  }

  const handlePause = () => {
    setIsPlaying(false)
  }

  const handleVideoTimeUpdate = (time: number) => {
    setCurrentTime(time)
  }

  // Timeline scrubbing handlers
  const handleScrubStart = () => {
    setIsScrubbing(true)
  }

  const handleScrubEnd = () => {
    setIsScrubbing(false)
  }

  const handleLeftSidebarToggle = () => {
    setLeftSidebarCollapsed(!leftSidebarCollapsed)
  }

  const handleZoomChange = (newZoom: number) => {
    setZoom(newZoom)
  }

  const handleTrackAdd = (type: 'video' | 'audio') => {
    if (!project) return
    
    const newTrack: Track = {
      id: `track-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      type,
      clips: [],
      volume: 1,
      muted: false,
      locked: false
    }
    
    setProject({ 
      ...project, 
      tracks: [...project.tracks, newTrack] 
    })
  }

  const handleTrackUpdate = (trackId: string, updates: Partial<Track>) => {
    if (!project) return
    
    const updatedTracks = project.tracks.map(track => 
      track.id === trackId 
        ? { ...track, ...updates }
        : track
    )
    
    setProject({ ...project, tracks: updatedTracks })
  }

  const handleClipAdd = (trackId: string, mediaInfo: MediaInfo, position: number) => {
    if (!project) return
    
    // Determine source type based on track type and media info
    const track = project.tracks.find(t => t.id === trackId)
    if (!track) return
    
    const sourceType = track.type === 'video' ? 'youtube-video' : 'youtube-audio'
    
    const newClip: Clip = {
      id: `clip-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      sourceUrl: mediaInfo.url,
      sourceType,
      startTime: position,
      duration: Math.min(mediaInfo.duration, 30), // Default to 30 seconds or full duration
      trimStart: 0,
      trimEnd: 0,
      volume: 1,
      effects: [],
      transforms: [],
      animatedProperties: [] // Initialize empty animated properties
    }
    
    const updatedTracks = project.tracks.map(track => 
      track.id === trackId 
        ? { ...track, clips: [...track.clips, newClip] }
        : track
    )
    
    setProject({ ...project, tracks: updatedTracks })
  }

  const handleClipUpdate = (clipId: string, updates: Partial<Clip>) => {
    if (!project) return
    
    const updatedTracks = project.tracks.map(track => ({
      ...track,
      clips: track.clips.map(clip => 
        clip.id === clipId 
          ? { ...clip, ...updates }
          : clip
      )
    }))
    
    setProject({ ...project, tracks: updatedTracks })
  }

  const handleClipSplit = (clipId: string, splitTime: number) => {
    if (!project) return
    
    // Pause playback during split to prevent glitches
    const wasPlaying = isPlaying
    if (wasPlaying) {
      setIsPlaying(false)
    }
    
    const updatedTracks = project.tracks.map(track => {
      const clipIndex = track.clips.findIndex(clip => clip.id === clipId)
      if (clipIndex === -1) return track
      
      const originalClip = track.clips[clipIndex]
      const splitPoint = splitTime - originalClip.startTime // Relative to clip start
      
      // Validate split point
      if (splitPoint < 0.1 || splitPoint > originalClip.duration - 0.1) {
        console.warn('Invalid split point')
        return track
      }
      
      // Generate unique IDs for the new clips
      const timestamp = Date.now()
      const randomSuffix = Math.random().toString(36).substring(2, 9)
      
      // Create two new clips with proper animated properties handling
      const firstClip: Clip = {
        ...originalClip,
        id: `clip-${timestamp}-${randomSuffix}-1`,
        duration: splitPoint,
        trimEnd: originalClip.trimEnd + (originalClip.duration - splitPoint),
        // Copy animated properties and adjust keyframe times for first clip
        animatedProperties: originalClip.animatedProperties?.map(prop => ({
          ...prop,
          keyframes: prop.keyframes
            .filter(kf => kf.time <= splitPoint)
            .map(kf => ({ ...kf, id: `keyframe-${timestamp}-${Math.random().toString(36).substring(2, 9)}` }))
        })).filter(prop => prop.keyframes.length > 0) || []
      }
      
      const secondClip: Clip = {
        ...originalClip,
        id: `clip-${timestamp}-${randomSuffix}-2`,
        startTime: splitTime,
        duration: originalClip.duration - splitPoint,
        trimStart: originalClip.trimStart + splitPoint,
        // Copy animated properties and adjust keyframe times for second clip
        animatedProperties: originalClip.animatedProperties?.map(prop => ({
          ...prop,
          keyframes: prop.keyframes
            .filter(kf => kf.time > splitPoint)
            .map(kf => ({ 
              ...kf, 
              id: `keyframe-${timestamp}-${Math.random().toString(36).substring(2, 9)}`,
              time: kf.time - splitPoint // Adjust time relative to new clip start
            }))
        })).filter(prop => prop.keyframes.length > 0) || []
      }
      
      // Replace the original clip with the two new clips
      const newClips = [...track.clips]
      newClips.splice(clipIndex, 1, firstClip, secondClip)
      
      return {
        ...track,
        clips: newClips.sort((a, b) => a.startTime - b.startTime)
      }
    })
    
    setProject({ ...project, tracks: updatedTracks })
    
    // Clear selection since the original clip no longer exists
    setSelectedClip(undefined)
    
    // Resume playback if it was playing before
    setTimeout(() => {
      if (wasPlaying) {
        setIsPlaying(true)
      }
    }, 100)
  }

  const handleClipDelete = (clipId: string) => {
    if (!project) return
    
    const updatedTracks = project.tracks.map(track => ({
      ...track,
      clips: track.clips.filter(clip => clip.id !== clipId)
    }))
    
    setProject({ ...project, tracks: updatedTracks })
  }

  // Keyframe handlers
  const handleKeyframeAdd = (clipId: string, property: string, time: number, value: any) => {
    if (!project) return
    
    const updatedTracks = project.tracks.map(track => ({
      ...track,
      clips: track.clips.map(clip => {
        if (clip.id === clipId) {
          const newKeyframe: Keyframe = {
            id: `keyframe-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
            time,
            property: property as 'crop' | 'scale' | 'position' | 'rotation',
            value,
            easing: 'linear'
          }
          
          // Find or create animated property
          const animatedProperties = clip.animatedProperties || []
          const existingPropertyIndex = animatedProperties.findIndex(ap => ap.property === property)
          
          if (existingPropertyIndex >= 0) {
            // Add keyframe to existing property
            const updatedProperty = {
              ...animatedProperties[existingPropertyIndex],
              keyframes: [...animatedProperties[existingPropertyIndex].keyframes, newKeyframe]
                .sort((a, b) => a.time - b.time) // Keep keyframes sorted by time
            }
            
            const updatedAnimatedProperties = [...animatedProperties]
            updatedAnimatedProperties[existingPropertyIndex] = updatedProperty
            
            return {
              ...clip,
              animatedProperties: updatedAnimatedProperties
            }
          } else {
            // Create new animated property
            const newAnimatedProperty: AnimatedProperty = {
              property: property as 'crop' | 'scale' | 'position' | 'rotation',
              keyframes: [newKeyframe],
              enabled: true
            }
            
            return {
              ...clip,
              animatedProperties: [...animatedProperties, newAnimatedProperty]
            }
          }
        }
        return clip
      })
    }))
    
    setProject({ ...project, tracks: updatedTracks })
  }

  const handleKeyframeUpdate = (clipId: string, keyframeId: string, updates: Partial<Keyframe>) => {
    if (!project) return
    
    const updatedTracks = project.tracks.map(track => ({
      ...track,
      clips: track.clips.map(clip => {
        if (clip.id === clipId && clip.animatedProperties) {
          const updatedAnimatedProperties = clip.animatedProperties.map(animatedProperty => ({
            ...animatedProperty,
            keyframes: animatedProperty.keyframes.map(keyframe =>
              keyframe.id === keyframeId
                ? { ...keyframe, ...updates }
                : keyframe
            ).sort((a, b) => a.time - b.time) // Keep keyframes sorted by time
          }))
          
          return {
            ...clip,
            animatedProperties: updatedAnimatedProperties
          }
        }
        return clip
      })
    }))
    
    setProject({ ...project, tracks: updatedTracks })
  }

  const handleKeyframeDelete = (clipId: string, keyframeId: string) => {
    if (!project) return
    
    const updatedTracks = project.tracks.map(track => ({
      ...track,
      clips: track.clips.map(clip => {
        if (clip.id === clipId && clip.animatedProperties) {
          const updatedAnimatedProperties = clip.animatedProperties.map(animatedProperty => ({
            ...animatedProperty,
            keyframes: animatedProperty.keyframes.filter(keyframe => keyframe.id !== keyframeId)
          })).filter(animatedProperty => animatedProperty.keyframes.length > 0) // Remove empty properties
          
          return {
            ...clip,
            animatedProperties: updatedAnimatedProperties
          }
        }
        return clip
      })
    }))
    
    setProject({ ...project, tracks: updatedTracks })
  }

  const handlePropertyToggle = (clipId: string, property: string, enabled: boolean) => {
    if (!project) return
    
    const updatedTracks = project.tracks.map(track => ({
      ...track,
      clips: track.clips.map(clip => {
        if (clip.id === clipId) {
          const animatedProperties = clip.animatedProperties || []
          const existingPropertyIndex = animatedProperties.findIndex(ap => ap.property === property)
          
          if (existingPropertyIndex >= 0) {
            // Update existing property
            const updatedAnimatedProperties = [...animatedProperties]
            updatedAnimatedProperties[existingPropertyIndex] = {
              ...updatedAnimatedProperties[existingPropertyIndex],
              enabled
            }
            
            return {
              ...clip,
              animatedProperties: updatedAnimatedProperties
            }
          } else if (enabled) {
            // Create new property if enabling
            const newAnimatedProperty: AnimatedProperty = {
              property: property as 'crop' | 'scale' | 'position' | 'rotation',
              keyframes: [],
              enabled: true
            }
            
            return {
              ...clip,
              animatedProperties: [...animatedProperties, newAnimatedProperty]
            }
          }
        }
        return clip
      })
    }))
    
    setProject({ ...project, tracks: updatedTracks })
  }

  // Calculate total timeline duration
  const getTimelineDuration = () => {
    if (!project || project.tracks.length === 0) return 0
    
    let maxDuration = 0
    project.tracks.forEach(track => {
      track.clips.forEach(clip => {
        const clipEnd = clip.startTime + clip.duration
        if (clipEnd > maxDuration) {
          maxDuration = clipEnd
        }
      })
    })
    
    return Math.max(maxDuration, 60) // Minimum 60 seconds
  }

  // Export handlers
  const handleExport = async () => {
    if (!project) return
    
    try {
      setIsExporting(true)
      setExportProgress(0)
      
      const response = await ExportService.startExport(project.id, project.exportSettings)
      setExportJobId(response.jobId)
      
      // Poll for progress
      await ExportService.pollExportStatus(
        project.id,
        response.jobId,
        (progress, status) => {
          setExportProgress(progress)
          if (status === 'completed') {
            setIsExporting(false)
            // Auto-download when complete
            ExportService.downloadExport(response.jobId)
          } else if (status === 'failed') {
            setIsExporting(false)
            setError('Export failed. Please try again.')
          }
        }
      )
    } catch (err: any) {
      setIsExporting(false)
      setError(err.message || 'Failed to start export')
    }
  }

  const handleCancelExport = async () => {
    if (!project || !exportJobId) return
    
    try {
      await ExportService.cancelExport(project.id, exportJobId)
      setIsExporting(false)
      setExportProgress(0)
      setExportJobId(null)
    } catch (err: any) {
      setError(err.message || 'Failed to cancel export')
    }
  }

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target !== document.body) return

      switch (e.key) {
        case 'b':
        case 'B':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            setSidebarCollapsed(!sidebarCollapsed)
          }
          break
        case 't':
        case 'T':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            setLeftSidebarCollapsed(!leftSidebarCollapsed)
          }
          break
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [sidebarCollapsed, leftSidebarCollapsed])

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="spinner h-12 w-12 mx-auto mb-4"></div>
          <span className="text-gray-600 font-medium">Loading project...</span>
        </div>
      </div>
    )
  }

  if (!project) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="card p-12 text-center max-w-md animate-scale-in">
          <div className="w-16 h-16 mx-auto bg-red-100 rounded-full flex items-center justify-center mb-4">
            <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-3">
            Project not found
          </h2>
          <p className="text-gray-600 mb-6">
            The project you're looking for doesn't exist or has been deleted.
          </p>
          <button
            onClick={() => navigate('/')}
            className="btn-primary"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Projects
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col bg-dark-50">
      {/* Project Header */}
      <div className="glass border-b border-gray-200/80 px-6 py-3 shadow-soft">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => navigate('/')}
              className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-all"
              title="Back to projects"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
            </button>
            <div className="h-8 w-px bg-gray-200"></div>
            <input
              type="text"
              value={project.name}
              onChange={(e) => handleProjectNameChange(e.target.value)}
              className="text-lg font-semibold text-gray-900 bg-transparent border-none focus:outline-none focus:ring-2 focus:ring-primary-500 rounded-lg px-3 py-1.5 hover:bg-gray-50 transition-colors"
              onBlur={saveProjectImmediate}
              placeholder="Project name"
            />
            {lastSaved && (
              <div className="flex items-center space-x-2 text-sm">
                {isSaving ? (
                  <>
                    <div className="animate-spin h-4 w-4 border-2 border-blue-500 border-t-transparent rounded-full"></div>
                    <span className="text-blue-600 font-medium">Saving...</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span className="text-gray-600">
                      Saved {new Intl.DateTimeFormat('en-US', {
                        hour: '2-digit',
                        minute: '2-digit'
                      }).format(lastSaved)}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={saveProjectImmediate}
              disabled={isSaving}
              className="btn-secondary"
            >
              {isSaving ? (
                <>
                  <div className="spinner h-4 w-4 mr-2"></div>
                  Saving...
                </>
              ) : (
                <>
                  <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                  Save
                </>
              )}
            </button>
          </div>
        </div>
        
        {error && (
          <div className="mt-3 bg-red-50 border border-red-200 rounded-xl p-3 shadow-soft animate-slide-down">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <svg className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="ml-3 flex-1">
                <p className="text-sm font-medium text-red-800">{error}</p>
              </div>
              <button
                onClick={() => setError(null)}
                className="ml-3 flex-shrink-0 text-red-400 hover:text-red-600 transition-colors"
              >
                <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Editor Content */}
      <div className="flex-1 p-4 overflow-x-hidden">
        <div className="flex gap-4 ">
          {/* Video Preview and Timeline Panel */}
          <div className="flex-1 flex flex-col space-y-4 min-w-0 overflow-hidden">
            {/* Audio Length Mismatch Handler */}
            <AudioLengthMismatchHandler
              tracks={project.tracks}
              onClipUpdate={handleClipUpdate}
            />

            {/* YouTube Player */}
            <div className="card p-4 shadow-medium">
              <div className="w-full max-w-5xl mx-auto">
                <YouTubePlayer
                  tracks={project.tracks}
                  currentTime={currentTime}
                  duration={getTimelineDuration()}
                  isPlaying={isPlaying && !isScrubbing}
                  onPlay={handlePlay}
                  onPause={handlePause}
                  onTimeUpdate={handleVideoTimeUpdate}
                  className="w-full aspect-video rounded-lg overflow-hidden shadow-soft"
                />
              </div>
            </div>

            {/* Timeline */}
            <div className="card flex-1 overflow-x-hidden shadow-medium">
              <div className="h-full">
                <Timeline
                  tracks={project.tracks}
                  duration={getTimelineDuration()}
                  currentTime={currentTime}
                  zoom={zoom}
                  selectedClip={selectedClip}
                  leftSidebarCollapsed={leftSidebarCollapsed}
                  onLeftSidebarToggle={handleLeftSidebarToggle}
                  onClipMove={handleClipMove}
                  onClipTrim={handleClipTrim}
                  onClipSelect={handleClipSelect}
                  onClipUpdate={handleClipUpdate}
                  onClipDelete={handleClipDelete}
                  onClipSplit={handleClipSplit}
                  onTimelineSeek={handleTimelineSeek}
                  onZoomChange={handleZoomChange}
                  onTrackAdd={handleTrackAdd}
                  onTrackUpdate={handleTrackUpdate}
                  onClipAdd={handleClipAdd}
                  onKeyframeAdd={handleKeyframeAdd}
                  onKeyframeUpdate={handleKeyframeUpdate}
                  onKeyframeDelete={handleKeyframeDelete}
                  onPropertyToggle={handlePropertyToggle}
                  onScrubStart={handleScrubStart}
                  onScrubEnd={handleScrubEnd}
                />
              </div>
            </div>
          </div>

          {/* Right Collapsible Sidebar */}
          <div className={`${sidebarCollapsed ? 'w-14' : 'w-80'} flex-shrink-0 transition-all duration-300 ease-in-out`}>
            <div className="h-full flex flex-col">
              {/* Sidebar Toggle Button */}
              <button
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="mb-3 p-2.5 rounded-xl bg-white hover:bg-gray-50 shadow-soft hover:shadow-medium transition-all border border-gray-100 group"
                title={sidebarCollapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'}
              >
                {sidebarCollapsed ? (
                  <svg className="w-5 h-5 text-gray-600 group-hover:text-primary-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                ) : (
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-gray-900">
                      {selectedClip ? 'Clip Editor' : 'Media Library'}
                    </h3>
                    <svg className="w-5 h-5 text-gray-400 group-hover:text-gray-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                )}
              </button>
              
              {/* Sidebar Content */}
              <div className={`${sidebarCollapsed ? 'hidden' : 'flex'} flex-col space-y-4 flex-1 overflow-hidden`}>
                {selectedClip ? (
                  /* Clip Editor */
                  (() => {
                    const clipData = project.tracks
                      .flatMap(track => track.clips.map(clip => ({ clip, track })))
                      .find(({ clip }) => clip.id === selectedClip)
                    
                    return clipData ? (
                      <div className="flex-1 overflow-y-auto scrollbar-thin">
                        <ClipEditor
                          clip={clipData.clip}
                          track={clipData.track}
                          onClipUpdate={handleClipUpdate}
                          onClipDelete={handleClipDelete}
                          onClose={() => setSelectedClip(undefined)}
                        />
                      </div>
                    ) : null
                  })()
                ) : (
                  /* Media Library & Export */
                  <>
                    {/* Export Section */}
                    <div className="card p-4 shadow-soft">
                      <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center">
                        <svg className="w-4 h-4 mr-2 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
                        </svg>
                        Export Project
                      </h4>
                      
                      <div className="space-y-3">
                        {/* Resolution */}
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Resolution</label>
                          <select 
                            value={project.exportSettings?.resolution || '1080p'}
                            onChange={(e) => setProject({ 
                              ...project, 
                              exportSettings: { 
                                ...project.exportSettings, 
                                resolution: e.target.value as '720p' | '1080p' | '4K'
                              } 
                            })}
                            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                          >
                            <option value="720p">720p (HD)</option>
                            <option value="1080p">1080p (Full HD)</option>
                            <option value="4K">4K (Ultra HD)</option>
                          </select>
                        </div>

                        {/* Format */}
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Format</label>
                          <select 
                            value={project.exportSettings?.format || 'mp4'}
                            onChange={(e) => setProject({ 
                              ...project, 
                              exportSettings: { 
                                ...project.exportSettings, 
                                format: e.target.value as 'mp4' | 'webm'
                              } 
                            })}
                            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                          >
                            <option value="mp4">MP4 (H.264)</option>
                            <option value="webm">WebM (VP9)</option>
                          </select>
                        </div>

                        {/* Export Button */}
                        {isExporting ? (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-gray-700 font-medium">Exporting...</span>
                              <span className="text-gray-600">{Math.round(exportProgress)}%</span>
                            </div>
                            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-gradient-to-r from-primary to-accent transition-all duration-300"
                                style={{ width: `${exportProgress}%` }}
                              />
                            </div>
                            <button 
                              onClick={handleCancelExport}
                              className="btn-secondary w-full text-sm"
                            >
                              Cancel Export
                            </button>
                          </div>
                        ) : (
                          <button 
                            onClick={handleExport}
                            disabled={project.tracks.length === 0 || !project.tracks.some(t => t.clips.length > 0)}
                            className="btn-primary w-full flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                            </svg>
                            Start Export
                          </button>
                        )}

                        {project.tracks.length === 0 || !project.tracks.some(t => t.clips.length > 0) ? (
                          <p className="text-xs text-gray-500 text-center">Add clips to your timeline to enable export</p>
                        ) : null}
                      </div>
                    </div>

                    {/* Media Input */}
                    <div className="card p-4 shadow-soft">
                      <MediaInput onMediaAdded={handleMediaAdded} />
                    </div>

                    {/* Media Library */}
                    <div className="card flex-1 overflow-hidden shadow-soft">
                      <div className="h-full overflow-y-auto scrollbar-thin p-4">
                        <MediaLibrary 
                          mediaItems={mediaItems}
                          onRemoveMedia={handleRemoveMedia}
                          onDragStart={handleMediaDragStart}
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
              
              {/* Collapsed Sidebar Icons */}
              {sidebarCollapsed && (
                <div className="flex flex-col items-center space-y-3">
                  <div className="card p-3 shadow-soft" title={selectedClip ? 'Clip Editor' : 'Media Library'}>
                    <div className="relative">
                      {selectedClip ? (
                        <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      ) : (
                        <>
                          <svg className="w-6 h-6 text-primary-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                          </svg>
                          {mediaItems.length > 0 && (
                            <span className="absolute -top-2 -right-2 w-5 h-5 bg-primary-600 text-white text-xs rounded-full flex items-center justify-center font-semibold">
                              {mediaItems.length}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Editor