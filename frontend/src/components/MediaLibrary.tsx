import React from 'react'
import { MediaInfo } from '../types'
import { MediaService } from '../services/mediaService'

interface MediaItem {
  id: string
  mediaInfo: MediaInfo
  type: 'video' | 'audio'
  addedAt: Date
}

interface MediaLibraryProps {
  mediaItems: MediaItem[]
  onRemoveMedia: (id: string) => void
  onDragStart?: (mediaItem: MediaItem) => void
  className?: string
}

const MediaLibrary: React.FC<MediaLibraryProps> = ({ 
  mediaItems, 
  onRemoveMedia, 
  onDragStart,
  className = '' 
}) => {
  const formatDuration = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const secs = Math.floor(seconds % 60)
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`
  }

  const getThumbnailUrl = (mediaInfo: MediaInfo): string => {
    if (mediaInfo.thumbnails && mediaInfo.thumbnails.length > 0) {
      return mediaInfo.thumbnails[0]
    }
    
    const videoId = MediaService.extractVideoId(mediaInfo.url)
    if (videoId) {
      return MediaService.getThumbnailUrl(videoId, 'medium')
    }
    
    return ''
  }

  const handleDragStart = (e: React.DragEvent, mediaItem: MediaItem) => {
    e.dataTransfer.setData('application/json', JSON.stringify(mediaItem))
    e.dataTransfer.effectAllowed = 'copy'
    
    if (onDragStart) {
      onDragStart(mediaItem)
    }
  }

  if (mediaItems.length === 0) {
    return (
      <div className={`text-center py-8 ${className}`}>
        <div className="w-16 h-16 mx-auto bg-gradient-to-br from-gray-100 to-gray-200 rounded-2xl flex items-center justify-center mb-4">
          <svg className="w-8 h-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
        </div>
        <h4 className="text-sm font-medium text-gray-900 mb-1">No media added</h4>
        <p className="text-xs text-gray-500">Add YouTube videos or audio above</p>
      </div>
    )
  }

  return (
    <div className={className}>
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-xs font-semibold text-gray-700">
          {mediaItems.length} {mediaItems.length === 1 ? 'item' : 'items'}
        </h4>
      </div>
      
      <div className="space-y-2">
        {mediaItems.map((item) => (
          <div
            key={item.id}
            draggable
            onDragStart={(e) => handleDragStart(e, item)}
            className="group relative flex items-center space-x-3 p-3 border-2 border-gray-200 rounded-lg hover:border-primary-300 hover:bg-primary-50/30 cursor-move transition-all hover:shadow-sm"
          >
            {/* Drag Indicator */}
            <div className="absolute left-1 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" />
              </svg>
            </div>

            {/* Type Icon */}
            <div className="flex-shrink-0 ml-2">
              {item.type === 'video' ? (
                <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                  <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                </div>
              ) : (
                <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center">
                  <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
                  </svg>
                </div>
              )}
            </div>

            {/* Thumbnail */}
            {item.type === 'video' && (
              <div className="flex-shrink-0">
                <img
                  src={getThumbnailUrl(item.mediaInfo)}
                  alt="Video thumbnail"
                  className="w-16 h-12 object-cover rounded"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement
                    target.style.display = 'none'
                  }}
                />
              </div>
            )}

            {/* Media Info */}
            <div className="flex-1 min-w-0">
              <h4 className="text-xs font-medium text-gray-900 truncate leading-tight mb-1">
                {item.mediaInfo.title}
              </h4>
              <div className="flex items-center space-x-2 text-xs text-gray-500">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{formatDuration(item.mediaInfo.duration)}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onRemoveMedia(item.id)
                }}
                className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                title="Remove media"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 text-xs text-gray-500">
        <p>💡 Tip: Drag media items to the timeline to add them to your project</p>
      </div>
    </div>
  )
}

export default MediaLibrary
export type { MediaItem }