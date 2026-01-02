import React, { useState, useCallback, useRef, useEffect } from 'react'
import { Clip, Keyframe, AnimatedProperty } from '../types/timeline'

interface KeyframeTimelineProps {
  clip: Clip | null
  currentTime: number
  zoom: number
  onKeyframeAdd: (clipId: string, property: string, time: number, value: any) => void
  onKeyframeUpdate: (clipId: string, keyframeId: string, updates: Partial<Keyframe>) => void
  onKeyframeDelete: (clipId: string, keyframeId: string) => void
  onPropertyToggle: (clipId: string, property: string, enabled: boolean) => void
}

const KeyframeTimeline: React.FC<KeyframeTimelineProps> = ({
  clip,
  currentTime,
  zoom,
  onKeyframeAdd,
  onKeyframeUpdate,
  onKeyframeDelete,
  onPropertyToggle
}) => {
  const timelineRef = useRef<HTMLDivElement>(null)
  const [selectedKeyframe, setSelectedKeyframe] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [dragOffset, setDragOffset] = useState(0)

  // Convert time to pixels
  const timeToPixels = useCallback((time: number) => {
    return (time * zoom * 100) // 100 pixels per second at zoom level 1
  }, [zoom])

  // Convert pixels to time
  const pixelsToTime = useCallback((pixels: number) => {
    return pixels / (zoom * 100)
  }, [zoom])

  // Handle keyframe drag start
  const handleKeyframeDragStart = useCallback((e: React.MouseEvent, keyframeId: string) => {
    e.stopPropagation()
    setIsDragging(true)
    setSelectedKeyframe(keyframeId)
    
    const keyframeElement = e.currentTarget as HTMLElement
    const rect = keyframeElement.getBoundingClientRect()
    setDragOffset(e.clientX - rect.left)
  }, [])

  // Handle mouse move during drag
  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging || !selectedKeyframe || !clip || !timelineRef.current) return
    
    const rect = timelineRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left - dragOffset
    const newTime = Math.max(0, Math.min(pixelsToTime(x), clip.duration))
    
    // Update keyframe time
    onKeyframeUpdate(clip.id, selectedKeyframe, { time: newTime })
  }, [isDragging, selectedKeyframe, clip, dragOffset, pixelsToTime, onKeyframeUpdate])

  // Handle mouse up to end drag
  const handleMouseUp = useCallback(() => {
    setIsDragging(false)
    setSelectedKeyframe(null)
    setDragOffset(0)
  }, [])

  // Add mouse event listeners for dragging
  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
      
      return () => {
        document.removeEventListener('mousemove', handleMouseMove)
        document.removeEventListener('mouseup', handleMouseUp)
      }
    }
  }, [isDragging, handleMouseMove, handleMouseUp])

  // Handle adding keyframe at current time
  const handleAddKeyframe = useCallback((property: string, isEnabled: boolean) => {
    if (!clip) return
    
    // If animation is not enabled, enable it first
    if (!isEnabled) {
      onPropertyToggle(clip.id, property, true)
    }
    
    // Get current value for the property
    const currentValue = getCurrentPropertyValue(property, clip)
    onKeyframeAdd(clip.id, property, currentTime - clip.startTime, currentValue)
  }, [clip, currentTime, onKeyframeAdd, onPropertyToggle])

  // Get current value for a property
  const getCurrentPropertyValue = (property: string, clip: Clip) => {
    const transform = clip.transforms[0] || {
      crop: { x: 0, y: 0, width: 1, height: 1 },
      scale: { x: 1, y: 1 },
      rotation: 0,
      position: { x: 0, y: 0 }
    }

    switch (property) {
      case 'crop':
        return transform.crop
      case 'scale':
        return transform.scale
      case 'position':
        return transform.position
      case 'rotation':
        return transform.rotation
      default:
        return null
    }
  }

  // Handle timeline click to add keyframe
  const handleTimelineClick = useCallback((e: React.MouseEvent, property: string) => {
    if (!clip || !timelineRef.current) return
    
    const rect = timelineRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const time = pixelsToTime(x)
    
    if (time >= 0 && time <= clip.duration) {
      const currentValue = getCurrentPropertyValue(property, clip)
      onKeyframeAdd(clip.id, property, time, currentValue)
    }
  }, [clip, pixelsToTime, onKeyframeAdd])

  // Render keyframes for a property
  const renderKeyframes = (animatedProperty: AnimatedProperty) => {
    return animatedProperty.keyframes.map(keyframe => {
      const x = timeToPixels(keyframe.time)
      const isSelected = selectedKeyframe === keyframe.id
      
      return (
        <div
          key={keyframe.id}
          className={`
            absolute w-3 h-3 rounded-full cursor-pointer transform -translate-x-1/2 -translate-y-1/2
            ${isSelected ? 'bg-blue-600 ring-2 ring-white scale-125' : 'bg-blue-500 hover:bg-blue-600'}
            transition-all duration-150 z-10
          `}
          style={{ 
            left: x,
            top: '50%'
          }}
          onMouseDown={(e) => handleKeyframeDragStart(e, keyframe.id)}
          onDoubleClick={() => onKeyframeDelete(clip!.id, keyframe.id)}
          title={`${animatedProperty.property} keyframe at ${keyframe.time.toFixed(2)}s
Easing: ${keyframe.easing}
Double-click to delete`}
        >
          {/* Easing indicator */}
          <div className={`
            absolute -top-1 -right-1 w-2 h-2 rounded-full text-xs
            ${keyframe.easing === 'linear' ? 'bg-gray-400' : 
              keyframe.easing === 'ease-in' ? 'bg-green-400' :
              keyframe.easing === 'ease-out' ? 'bg-yellow-400' : 'bg-purple-400'}
          `} />
          
          {/* Keyframe context menu on right-click */}
          {isSelected && (
            <div className="absolute top-4 left-0 bg-white border border-gray-200 rounded shadow-lg z-50 min-w-[120px]">
              <div className="p-2">
                <div className="text-xs font-medium text-gray-700 mb-2">Easing</div>
                {['linear', 'ease-in', 'ease-out', 'ease-in-out'].map(easing => (
                  <button
                    key={easing}
                    onClick={() => onKeyframeUpdate(clip!.id, keyframe.id, { easing: easing as any })}
                    className={`
                      block w-full text-left px-2 py-1 text-xs rounded hover:bg-gray-100
                      ${keyframe.easing === easing ? 'bg-blue-100 text-blue-700' : 'text-gray-600'}
                    `}
                  >
                    {easing}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )
    })
  }

  // Render property track
  const renderPropertyTrack = (property: string, label: string, color: string) => {
    if (!clip) return null
    
    const animatedProperty = clip.animatedProperties?.find(ap => ap.property === property)
    const isEnabled = animatedProperty?.enabled || false
    
    return (
      <div key={property} className="flex border-b border-gray-100">
        {/* Property Header */}
        <div className="w-48 flex-shrink-0 flex items-center justify-between h-8 px-3 bg-gray-50 border-r border-gray-200">
          <div className="flex items-center space-x-2">
            <div className={`w-2 h-2 rounded-full ${color}`} />
            <span className="text-xs font-medium text-gray-700">{label}</span>
          </div>
          
          <div className="flex items-center space-x-1">
            {/* Toggle animation */}
            <button
              onClick={() => onPropertyToggle(clip.id, property, !isEnabled)}
              className={`
                p-1 rounded text-xs transition-colors
                ${isEnabled ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-400 hover:bg-gray-200'}
              `}
              title={isEnabled ? 'Disable animation' : 'Enable animation'}
            >
              {isEnabled ? '🎬' : '⏸️'}
            </button>
            
            {/* Add keyframe */}
            <button
              onClick={() => handleAddKeyframe(property, isEnabled)}
              className={`p-1 rounded text-xs transition-colors ${
                isEnabled 
                  ? 'bg-blue-100 text-blue-600 hover:bg-blue-200' 
                  : 'bg-green-100 text-green-600 hover:bg-green-200'
              }`}
              title={isEnabled ? "Add keyframe at current time" : "Enable animation and add keyframe"}
            >
              ➕
            </button>
          </div>
        </div>

        {/* Property Timeline */}
        <div 
          ref={timelineRef}
          className={`
            flex-1 relative h-8 bg-white cursor-crosshair
            ${!isEnabled ? 'opacity-50' : ''}
          `}
          onClick={(e) => isEnabled && handleTimelineClick(e, property)}
        >
          {/* Property timeline background */}
          <div className="absolute inset-0 bg-gradient-to-r from-gray-50 to-white" />
          
          {/* Keyframes */}
          {isEnabled && animatedProperty && renderKeyframes(animatedProperty)}
          
          {/* Current time indicator */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-red-400 z-20 pointer-events-none"
            style={{ left: timeToPixels(currentTime - clip.startTime) }}
          >
            <div className="absolute -top-1 -left-1 w-2 h-2 bg-red-400 rounded-full" />
          </div>
          
          {/* Animation curve preview (simplified) */}
          {isEnabled && animatedProperty && animatedProperty.keyframes.length > 1 && (
            <svg className="absolute inset-0 w-full h-full pointer-events-none">
              {animatedProperty.keyframes.slice(0, -1).map((keyframe, index) => {
                const nextKeyframe = animatedProperty.keyframes[index + 1]
                const x1 = timeToPixels(keyframe.time)
                const x2 = timeToPixels(nextKeyframe.time)
                const y = 16 // Middle of track
                
                return (
                  <line
                    key={`${keyframe.id}-${nextKeyframe.id}`}
                    x1={x1}
                    y1={y}
                    x2={x2}
                    y2={y}
                    stroke={color.replace('bg-', '').replace('-500', '')}
                    strokeWidth="2"
                    strokeDasharray={keyframe.easing === 'linear' ? '0' : '4,2'}
                    opacity="0.6"
                  />
                )
              })}
            </svg>
          )}
        </div>
      </div>
    )
  }

  if (!clip) {
    return (
      <div className="h-32 flex items-center justify-center text-gray-500 bg-gray-50 border-t border-gray-200">
        <div className="text-center">
          <p className="text-sm">No clip selected</p>
          <p className="text-xs mt-1">Select a clip to edit keyframes</p>
        </div>
      </div>
    )
  }

  return (
    <div className="border-t border-gray-200 bg-white">
      {/* Keyframe Timeline Header */}
      <div className="flex items-center justify-between p-2 bg-gray-50 border-b border-gray-200">
        <div className="flex items-center space-x-2">
          <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span className="text-sm font-medium text-gray-700">Keyframe Animation</span>
          <span className="text-xs text-gray-500">
            {clip.sourceUrl.split('/').pop() || 'Selected Clip'}
          </span>
        </div>
        
        <div className="flex items-center space-x-2 text-xs text-gray-500">
          <span>Click timeline to add keyframes</span>
          <span>•</span>
          <span>Drag keyframes to move</span>
          <span>•</span>
          <span>Double-click to delete</span>
        </div>
      </div>

      {/* Property Tracks */}
      <div className="max-h-32 overflow-y-auto">
        {renderPropertyTrack('crop', 'Crop', 'bg-blue-500')}
        {renderPropertyTrack('scale', 'Scale', 'bg-green-500')}
        {renderPropertyTrack('position', 'Position', 'bg-yellow-500')}
        {renderPropertyTrack('rotation', 'Rotation', 'bg-purple-500')}
      </div>
    </div>
  )
}

export default KeyframeTimeline