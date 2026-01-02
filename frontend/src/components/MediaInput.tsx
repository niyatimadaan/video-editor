import React, { useState, useEffect, useCallback } from 'react'
import { MediaInfo } from '../types'
import { MediaService, MediaValidationResult } from '../services/mediaService'
import { validateYouTubeUrl, ValidationDebouncer } from '../utils/inputValidation'
import { useLoadingState } from '../utils/loadingStates'
import LoadingIndicator, { InlineSpinner } from './LoadingIndicator'

interface MediaInputProps {
  onMediaAdded: (mediaInfo: MediaInfo, type: 'video' | 'audio') => void
  className?: string
  disabled?: boolean
}

const MediaInput: React.FC<MediaInputProps> = ({ onMediaAdded, className = '', disabled = false }) => {
  const [url, setUrl] = useState('')
  const [mediaType, setMediaType] = useState<'video' | 'audio'>('video')
  const [validationResult, setValidationResult] = useState<MediaValidationResult | null>(null)
  const [urlValidation, setUrlValidation] = useState<{ isValid: boolean; error?: string; warning?: string } | null>(null)
  const [debouncer] = useState(() => new ValidationDebouncer())
  
  // Loading states
  const urlValidationLoading = useLoadingState('url-validation')
  const metadataLoading = useLoadingState('metadata-extraction')

  // Cleanup debouncer on unmount
  useEffect(() => {
    return () => {
      debouncer.clear()
    }
  }, [debouncer])

  // Real-time URL validation with debouncing
  const handleUrlChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newUrl = e.target.value
    setUrl(newUrl)
    setValidationResult(null)
    setUrlValidation(null)

    if (!newUrl.trim()) {
      setUrlValidation(null)
      return
    }

    // Start loading state for validation
    urlValidationLoading.startLoading('validating-url', 'Validating URL format...')

    // Debounced validation
    debouncer.validate(
      'url-format',
      newUrl.trim(),
      validateYouTubeUrl,
      (result) => {
        setUrlValidation(result)
        urlValidationLoading.completeLoading(
          result.isValid ? 'URL format is valid' : 'URL format validation failed'
        )
      },
      300
    )
  }, [debouncer, urlValidationLoading])

  const handleValidate = async () => {
    const trimmedUrl = url.trim()
    
    if (!trimmedUrl) {
      setUrlValidation({ isValid: false, error: 'Please enter a YouTube URL' })
      return
    }

    // First check format validation
    const formatValidation = validateYouTubeUrl(trimmedUrl)
    if (!formatValidation.isValid) {
      setUrlValidation(formatValidation)
      return
    }

    try {
      metadataLoading.startLoading('extracting-metadata', 'Extracting video metadata...', 5000)
      
      const result = await MediaService.validateYouTubeUrl(trimmedUrl)
      setValidationResult(result)
      
      if (result.isValid) {
        metadataLoading.completeLoading('Metadata extracted successfully')
      } else {
        metadataLoading.cancelLoading(result.error || 'Failed to validate URL')
        setUrlValidation({ 
          isValid: false, 
          error: result.error || 'Failed to validate URL' 
        })
      }
    } catch (err) {
      console.error('Validation error:', err)
      metadataLoading.cancelLoading('Network error occurred')
      setUrlValidation({ 
        isValid: false, 
        error: 'Network error. Please check your connection and try again.' 
      })
    }
  }

  const handleAddMedia = () => {
    if (validationResult?.isValid && validationResult.mediaInfo) {
      onMediaAdded(validationResult.mediaInfo, mediaType)
      
      // Reset form
      setUrl('')
      setValidationResult(null)
      setUrlValidation(null)
    }
  }

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target !== document.body) return

      // Enter to validate when URL input is focused
      if (e.key === 'Enter' && document.activeElement?.id === 'youtube-url') {
        e.preventDefault()
        if (canValidate) {
          handleValidate()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [url, urlValidation])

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

  // Determine validation state
  const isValidating = urlValidationLoading.isLoading || metadataLoading.isLoading
  const hasUrlError = urlValidation && !urlValidation.isValid
  const hasUrlWarning = urlValidation && urlValidation.isValid && urlValidation.warning
  const canValidate = url.trim() && urlValidation?.isValid && !isValidating
  const canAddMedia = validationResult?.isValid && validationResult.mediaInfo && !disabled

  return (
    <div className={`${className} ${disabled ? 'opacity-60 pointer-events-none' : ''}`}>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-gray-900">Add Media</h3>
        
        {/* Loading indicator for ongoing operations */}
        {isValidating && (
          <div className="flex items-center space-x-2 text-xs text-gray-600">
            <InlineSpinner size="sm" />
            <span>
              {urlValidationLoading.isLoading ? 'Validating...' : 'Extracting...'}
            </span>
          </div>
        )}
      </div>
      
      {/* Media Type Selection */}
      <div className="mb-4">
        <label className="block text-xs font-medium text-gray-700 mb-2">
          Media Type
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className={`flex items-center justify-center px-3 py-2 border-2 rounded-lg cursor-pointer transition-all ${
            mediaType === 'video'
              ? 'border-primary-500 bg-primary-50 text-primary-700'
              : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
          }`}>
            <input
              type="radio"
              value="video"
              checked={mediaType === 'video'}
              onChange={(e) => setMediaType(e.target.value as 'video' | 'audio')}
              disabled={disabled || isValidating}
              className="sr-only"
            />
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            <span className="text-xs font-medium">Video</span>
          </label>
          <label className={`flex items-center justify-center px-3 py-2 border-2 rounded-lg cursor-pointer transition-all ${
            mediaType === 'audio'
              ? 'border-primary-500 bg-primary-50 text-primary-700'
              : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
          }`}>
            <input
              type="radio"
              value="audio"
              checked={mediaType === 'audio'}
              onChange={(e) => setMediaType(e.target.value as 'video' | 'audio')}
              disabled={disabled || isValidating}
              className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 disabled:opacity-50"
            />
            <span className="ml-2 text-sm text-gray-700">Audio Only</span>
          </label>
        </div>
      </div>

      {/* URL Input */}
      <div className="mb-4">
        <label htmlFor="youtube-url" className="block text-sm font-medium text-gray-700 mb-2">
          YouTube URL
        </label>
        <div className="flex space-x-2">
          <div className="flex-1 relative">
            <input
              type="url"
              id="youtube-url"
              value={url}
              onChange={handleUrlChange}
              placeholder="https://www.youtube.com/watch?v=..."
              disabled={disabled || metadataLoading.isLoading}
              className={`
                w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500
                ${hasUrlError 
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-500' 
                  : hasUrlWarning
                    ? 'border-yellow-300 focus:border-yellow-500 focus:ring-yellow-500'
                    : urlValidation?.isValid
                      ? 'border-green-300 focus:border-green-500 focus:ring-green-500'
                      : 'border-gray-300 focus:border-blue-500'
                }
                disabled:opacity-50 disabled:cursor-not-allowed
              `}
            />
            
            {/* Validation status indicator */}
            <div className="absolute inset-y-0 right-0 flex items-center pr-3">
              {urlValidationLoading.isLoading && (
                <InlineSpinner size="xs" className="text-gray-400" />
              )}
              {!urlValidationLoading.isLoading && urlValidation?.isValid && (
                <svg className="w-4 h-4 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
              )}
              {!urlValidationLoading.isLoading && hasUrlError && (
                <svg className="w-4 h-4 text-red-500" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              )}
              {!urlValidationLoading.isLoading && hasUrlWarning && (
                <svg className="w-4 h-4 text-yellow-500" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              )}
            </div>
          </div>
          
          <button
            onClick={handleValidate}
            disabled={!canValidate}
            className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {metadataLoading.isLoading ? (
              <div className="flex items-center space-x-2">
                <InlineSpinner size="xs" />
                <span>Validating...</span>
              </div>
            ) : (
              'Validate'
            )}
          </button>
        </div>
        
        {/* Validation Messages */}
        {hasUrlError && (
          <p className="mt-2 text-sm text-red-600 flex items-center">
            <svg className="w-4 h-4 mr-1 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            {urlValidation?.error}
          </p>
        )}
        
        {hasUrlWarning && (
          <p className="mt-2 text-sm text-yellow-600 flex items-center">
            <svg className="w-4 h-4 mr-1 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            {urlValidation?.warning}
          </p>
        )}

        {/* Loading indicator for metadata extraction */}
        {metadataLoading.isLoading && (
          <div className="mt-2">
            <LoadingIndicator
              state={metadataLoading.state}
              size="small"
              showProgress={true}
              showMessage={true}
              showTimeRemaining={true}
            />
          </div>
        )}
      </div>

      {/* Validation Result */}
      {validationResult?.isValid && validationResult.mediaInfo && (
        <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-md">
          <div className="flex items-start space-x-4">
            {/* Thumbnail */}
            <div className="flex-shrink-0">
              <img
                src={getThumbnailUrl(validationResult.mediaInfo)}
                alt="Video thumbnail"
                className="w-20 h-15 object-cover rounded"
                onError={(e) => {
                  const target = e.target as HTMLImageElement
                  target.style.display = 'none'
                }}
              />
            </div>
            
            {/* Metadata */}
            <div className="flex-1 min-w-0">
              <h4 className="text-sm font-medium text-gray-900 truncate">
                {validationResult.mediaInfo.title}
              </h4>
              <p className="text-sm text-gray-500 mt-1">
                Duration: {formatDuration(validationResult.mediaInfo.duration)}
              </p>
              {validationResult.mediaInfo.formats && validationResult.mediaInfo.formats.length > 0 && (
                <p className="text-sm text-gray-500">
                  Available formats: {validationResult.mediaInfo.formats.length}
                </p>
              )}
            </div>
            
            {/* Add Button */}
            <div className="flex-shrink-0">
              <button
                onClick={handleAddMedia}
                disabled={!canAddMedia}
                className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Add {mediaType === 'video' ? 'Video' : 'Audio'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Help Text */}
      <div className="text-sm text-gray-500">
        <p className="mb-2">Supported YouTube URL formats:</p>
        <ul className="list-disc list-inside space-y-1 text-xs">
          <li>https://www.youtube.com/watch?v=VIDEO_ID</li>
          <li>https://youtu.be/VIDEO_ID</li>
          <li>https://www.youtube.com/embed/VIDEO_ID</li>
        </ul>
        
        {/* Keyboard shortcuts */}
        <div className="mt-3 pt-3 border-t border-gray-200">
          <p className="text-xs text-gray-400 mb-1">Keyboard shortcuts:</p>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="inline-flex items-center">
              <kbd className="px-1 py-0.5 bg-gray-100 rounded text-xs">Enter</kbd>
              <span className="ml-1">Validate URL</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default MediaInput