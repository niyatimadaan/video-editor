import React, { useState, useEffect, useRef } from 'react'
import { Clip, Track, CropArea, Transform, Effect } from '../types/timeline'
import CropTool from './CropTool'
import TransformControls from './TransformControls'
import VisualEffectsPanel from './VisualEffectsPanel'

interface ClipEditorProps {
  clip: Clip
  track: Track
  onClipUpdate: (clipId: string, updates: Partial<Clip>) => void
  onClipDelete: (clipId: string) => void
  onClose: () => void
}

const ClipEditor: React.FC<ClipEditorProps> = ({
  clip,
  track,
  onClipUpdate,
  onClipDelete,
  onClose
}) => {
  const [activeTab, setActiveTab] = useState<'basic' | 'crop' | 'transform' | 'effects'>('basic')
  const [videoDimensions, setVideoDimensions] = useState({ width: 1920, height: 1080 })
  const videoRef = useRef<HTMLVideoElement>(null)

  // Get actual video dimensions when clip changes
  useEffect(() => {
    if (!videoRef.current) return
    
    const video = videoRef.current
    video.src = clip.sourceUrl
    
    const handleLoadedMetadata = () => {
      if (video.videoWidth && video.videoHeight) {
        setVideoDimensions({
          width: video.videoWidth,
          height: video.videoHeight
        })
      }
    }
    
    video.addEventListener('loadedmetadata', handleLoadedMetadata)
    video.load()
    
    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata)
    }
  }, [clip.sourceUrl])

  const handleVolumeChange = (volume: number) => {
    onClipUpdate(clip.id, { volume })
  }

  const handleTrimStartChange = (trimStart: number) => {
    onClipUpdate(clip.id, { trimStart })
  }

  const handleTrimEndChange = (trimEnd: number) => {
    onClipUpdate(clip.id, { trimEnd })
  }

  const handleCropChange = (cropArea: CropArea) => {
    const currentTransform = clip.transforms[0] || {
      crop: { x: 0, y: 0, width: videoDimensions.width, height: videoDimensions.height },
      scale: { x: 1, y: 1 },
      rotation: 0,
      position: { x: 0, y: 0 }
    }
    
    const updatedTransform: Transform = {
      ...currentTransform,
      crop: cropArea
    }
    
    const updatedTransforms = clip.transforms.length > 0 
      ? [updatedTransform, ...clip.transforms.slice(1)]
      : [updatedTransform]
    
    onClipUpdate(clip.id, { transforms: updatedTransforms })
  }

  const handleTransformChange = (transform: Transform) => {
    const updatedTransforms = clip.transforms.length > 0 
      ? [transform, ...clip.transforms.slice(1)]
      : [transform]
    
    onClipUpdate(clip.id, { transforms: updatedTransforms })
  }

  const handleEffectsChange = (effects: Effect[]) => {
    onClipUpdate(clip.id, { effects })
  }

  const handleDelete = () => {
    if (window.confirm('Are you sure you want to delete this clip?')) {
      onClipDelete(clip.id)
      onClose()
    }
  }

  // Get current crop area or default
  const getCurrentCrop = (): CropArea => {
    if (clip.transforms.length > 0 && clip.transforms[0].crop) {
      return clip.transforms[0].crop
    }
    // Default crop area (full frame using detected dimensions)
    return { x: 0, y: 0, width: videoDimensions.width, height: videoDimensions.height }
  }

  // Get current transform or default
  const getCurrentTransform = (): Transform => {
    if (clip.transforms.length > 0) {
      return clip.transforms[0]
    }
    // Default transform using detected dimensions
    return {
      crop: { x: 0, y: 0, width: videoDimensions.width, height: videoDimensions.height },
      scale: { x: 1, y: 1 },
      rotation: 0,
      position: { x: 0, y: 0 }
    }
  }

  return (
    <div className="bg-white rounded-lg p-4 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center space-x-2 mb-4 pb-3 border-b border-gray-200">
        <div className={`
          w-3 h-3 rounded-full flex-shrink-0
          ${track.type === 'video' ? 'bg-blue-500' : 'bg-green-500'}
        `} />
        <h3 className="text-sm font-medium text-gray-900 flex-1">
          {track.type === 'video' ? '🎥' : '🎵'} Editing Clip
        </h3>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 transition-colors p-1"
          title="Close editor (click elsewhere)"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Content - scrollable */}
      <div className="flex-1 overflow-y-auto scrollbar-thin -mx-4 px-4">

      {/* Tab Navigation */}
      <div className="flex border-b border-gray-200 mb-4 sticky top-0 bg-white z-10 -mx-4 px-4">
        <button
          onClick={() => setActiveTab('basic')}
          className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'basic'
              ? 'border-blue-500 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Basic
        </button>
        {track.type === 'video' && (
          <>
            <button
              onClick={() => setActiveTab('crop')}
              className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'crop'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Crop
            </button>
            <button
              onClick={() => setActiveTab('transform')}
              className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'transform'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Transform
            </button>
            <button
              onClick={() => setActiveTab('effects')}
              className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'effects'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              Effects
            </button>
          </>
        )}
      </div>

      {/* Tab Content */}
      {activeTab === 'basic' && (
        <div>
          {/* Clip Info */}
          <div className="mb-4 p-3 bg-gray-50 rounded-lg">
            <div className="text-xs text-gray-600 space-y-1">
              <div className="flex justify-between">
                <span>Source:</span>
                <span className="font-mono text-right max-w-48 truncate">
                  {clip.sourceUrl.split('/').pop() || 'Unknown'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Start Time:</span>
                <span className="font-mono">{clip.startTime.toFixed(2)}s</span>
              </div>
              <div className="flex justify-between">
                <span>Duration:</span>
                <span className="font-mono">{clip.duration.toFixed(2)}s</span>
              </div>
              <div className="flex justify-between">
                <span>End Time:</span>
                <span className="font-mono">{(clip.startTime + clip.duration).toFixed(2)}s</span>
              </div>
            </div>
          </div>

          {/* Volume Control */}
          <div className="mb-4">
            <label className="block text-xs font-medium text-gray-700 mb-2">
              Volume: {Math.round(clip.volume * 100)}%
            </label>
            <div className="flex items-center space-x-2">
              <svg className="w-4 h-4 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.617.816L4.414 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.414l3.969-3.816a1 1 0 011.617.816z" clipRule="evenodd" />
              </svg>
              <input
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={clip.volume}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <svg className="w-4 h-4 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.617.816L4.414 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.414l3.969-3.816a1 1 0 011.617.816zM14.657 2.929a1 1 0 011.414 0A9.972 9.972 0 0119 10a9.972 9.972 0 01-2.929 7.071 1 1 0 01-1.414-1.414A7.971 7.971 0 0017 10c0-2.21-.894-4.208-2.343-5.657a1 1 0 010-1.414zm-2.829 2.828a1 1 0 011.415 0A5.983 5.983 0 0115 10a5.983 5.983 0 01-1.757 4.243 1 1 0 01-1.415-1.415A3.984 3.984 0 0013 10a3.984 3.984 0 00-1.172-2.828 1 1 0 010-1.415z" clipRule="evenodd" />
              </svg>
            </div>
          </div>

          {/* Trim Controls */}
          <div className="mb-4">
            <label className="block text-xs font-medium text-gray-700 mb-2">
              Trim Start: {clip.trimStart.toFixed(2)}s
            </label>
            <input
              type="range"
              min="0"
              max={Math.max(clip.duration - 0.1, 0)}
              step="0.1"
              value={clip.trimStart}
              onChange={(e) => handleTrimStartChange(parseFloat(e.target.value))}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            />
          </div>

          <div className="mb-4">
            <label className="block text-xs font-medium text-gray-700 mb-2">
              Trim End: {clip.trimEnd.toFixed(2)}s
            </label>
            <input
              type="range"
              min="0"
              max={Math.max(clip.duration - 0.1, 0)}
              step="0.1"
              value={clip.trimEnd}
              onChange={(e) => handleTrimEndChange(parseFloat(e.target.value))}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            />
          </div>

          {/* Effects Info */}
          {clip.effects.length > 0 && (
            <div className="mb-4">
              <label className="block text-xs font-medium text-gray-700 mb-2">
                Effects ({clip.effects.length})
              </label>
              <div className="space-y-1">
                {clip.effects.map((effect, index) => (
                  <div key={effect.id} className="text-xs text-gray-600 bg-gray-50 rounded px-2 py-1">
                    {index + 1}. {effect.type}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'crop' && track.type === 'video' && (
        <div>
          <div className="mb-3">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-medium text-gray-700">
                Crop Area
              </label>
              <button
                onClick={() => handleCropChange({ x: 0, y: 0, width: videoDimensions.width, height: videoDimensions.height })}
                className="text-xs text-blue-600 hover:text-blue-700 font-medium"
              >
                Reset to Full Frame
              </button>
            </div>
            <div className="bg-gray-900 rounded-lg p-3 shadow-inner">
              <CropTool
                videoWidth={videoDimensions.width}
                videoHeight={videoDimensions.height}
                initialCrop={getCurrentCrop()}
                onCropChange={handleCropChange}
                onCropComplete={handleCropChange}
                className="h-64"
              />
            </div>
          </div>
          
          <div className="space-y-2 mb-3">
            <div className="text-xs text-gray-700 bg-gray-100 rounded p-2">
              <div className="font-medium mb-1">Current Crop:</div>
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div>Size: {Math.round(getCurrentCrop().width)} × {Math.round(getCurrentCrop().height)}</div>
                <div>Pos: ({Math.round(getCurrentCrop().x)}, {Math.round(getCurrentCrop().y)})</div>
              </div>
            </div>
          </div>
          
          <div className="text-xs text-gray-600 bg-blue-50 border border-blue-200 rounded p-3">
            <p className="font-semibold mb-2 text-blue-800">🎬 How to Crop Your Video:</p>
            <ul className="space-y-1.5 ml-1">
              <li className="flex items-start">
                <span className="text-blue-600 mr-2">1.</span>
                <span><strong>Move:</strong> Click and drag inside the blue box to reposition</span>
              </li>
              <li className="flex items-start">
                <span className="text-blue-600 mr-2">2.</span>
                <span><strong>Resize:</strong> Drag the white corner/edge handles to adjust size</span>
              </li>
              <li className="flex items-start">
                <span className="text-blue-600 mr-2">3.</span>
                <span><strong>Animate:</strong> Use the Keyframe Animation panel below to animate the crop over time</span>
              </li>
              <li className="flex items-start">
                <span className="text-blue-600 mr-2">4.</span>
                <span><strong>Preview:</strong> Watch the video player to see your crop in real-time</span>
              </li>
            </ul>
            <div className="mt-2 pt-2 border-t border-blue-200">
              <p className="text-blue-700 text-xs">💡 <strong>Tip:</strong> Think of this like cropping a photo - you're selecting which part of the video to show!</p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'transform' && track.type === 'video' && (
        <div>
          <TransformControls
            transform={getCurrentTransform()}
            onTransformChange={handleTransformChange}
          />
        </div>
      )}

      {activeTab === 'effects' && track.type === 'video' && (
        <div>
          <VisualEffectsPanel
            effects={clip.effects}
            onEffectsChange={handleEffectsChange}
          />
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center justify-between pt-4 border-t border-gray-200 sticky bottom-0 bg-white -mx-4 px-4 pb-0">
        <button
          onClick={handleDelete}
          className="btn-ghost text-red-600 hover:bg-red-50 text-xs flex items-center"
        >
          <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
          Delete
        </button>
      </div>
      
      {/* Hidden video element for detecting dimensions */}
      <video ref={videoRef} className="hidden" />
      </div>
    </div>
  )
}

export default ClipEditor