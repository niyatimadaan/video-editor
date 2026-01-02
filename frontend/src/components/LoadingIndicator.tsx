/**
 * Loading Indicator Component
 * 
 * Provides visual feedback for time-consuming operations with progress tracking,
 * estimated time remaining, and operation-specific messaging.
 */

import React from 'react'
import { LoadingState, LoadingIndicatorProps, formatTimeRemaining } from '../utils/loadingStates'

const LoadingIndicator: React.FC<LoadingIndicatorProps> = ({
  state,
  size = 'medium',
  showProgress = true,
  showMessage = true,
  showTimeRemaining = true,
  className = ''
}) => {
  if (!state || !state.isLoading) {
    return null
  }

  const sizeClasses = {
    small: 'w-4 h-4',
    medium: 'w-6 h-6',
    large: 'w-8 h-8'
  }

  const containerClasses = {
    small: 'text-xs',
    medium: 'text-sm',
    large: 'text-base'
  }

  const progressBarHeight = {
    small: 'h-1',
    medium: 'h-2',
    large: 'h-3'
  }

  const getOperationIcon = (operation?: string) => {
    switch (operation) {
      case 'validating-url':
      case 'extracting-metadata':
        return (
          <svg className={sizeClasses[size]} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        )
      
      case 'loading-project':
      case 'saving-project':
      case 'auto-saving':
        return (
          <svg className={sizeClasses[size]} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10" />
          </svg>
        )
      
      case 'exporting-video':
      case 'processing-video':
      case 'rendering-preview':
        return (
          <svg className={sizeClasses[size]} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        )
      
      case 'applying-effects':
        return (
          <svg className={sizeClasses[size]} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>
        )
      
      case 'batch-processing':
        return (
          <svg className={sizeClasses[size]} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
        )
      
      case 'cleanup-cache':
        return (
          <svg className={sizeClasses[size]} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
        )
      
      default:
        return (
          <svg className={`${sizeClasses[size]} animate-spin`} fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        )
    }
  }

  const getOperationColor = (operation?: string) => {
    switch (operation) {
      case 'validating-url':
      case 'extracting-metadata':
        return 'text-blue-600'
      
      case 'loading-project':
      case 'saving-project':
        return 'text-green-600'
      
      case 'auto-saving':
        return 'text-yellow-600'
      
      case 'exporting-video':
      case 'processing-video':
        return 'text-purple-600'
      
      case 'rendering-preview':
        return 'text-indigo-600'
      
      case 'applying-effects':
        return 'text-pink-600'
      
      case 'batch-processing':
        return 'text-orange-600'
      
      case 'cleanup-cache':
        return 'text-red-600'
      
      default:
        return 'text-gray-600'
    }
  }

  const progress = state.progress || 0
  const hasProgress = showProgress && progress > 0
  const timeRemaining = state.estimatedDuration && showTimeRemaining ? formatTimeRemaining(state.estimatedDuration) : null

  return (
    <div className={`flex items-center space-x-3 ${containerClasses[size]} ${className}`}>
      {/* Loading Icon */}
      <div className={`flex-shrink-0 ${getOperationColor(state.operation)}`}>
        {getOperationIcon(state.operation)}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        {/* Message */}
        {showMessage && state.message && (
          <div className="text-gray-700 font-medium truncate">
            {state.message}
          </div>
        )}

        {/* Progress Bar */}
        {hasProgress && (
          <div className="mt-1">
            <div className={`w-full bg-gray-200 rounded-full ${progressBarHeight[size]} overflow-hidden`}>
              <div
                className={`${progressBarHeight[size]} bg-gradient-to-r from-blue-500 to-blue-600 rounded-full transition-all duration-300 ease-out`}
                style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
              />
            </div>
            
            {/* Progress Text and Time Remaining */}
            <div className="flex justify-between items-center mt-1 text-xs text-gray-500">
              <span>{Math.round(progress)}%</span>
              {timeRemaining && (
                <span>{timeRemaining} remaining</span>
              )}
            </div>
          </div>
        )}

        {/* Time Remaining (without progress bar) */}
        {!hasProgress && timeRemaining && showTimeRemaining && (
          <div className="text-xs text-gray-500 mt-1">
            {timeRemaining} remaining
          </div>
        )}
      </div>
    </div>
  )
}

export default LoadingIndicator

/**
 * Inline Loading Spinner Component
 * For small inline loading states
 */
export const InlineSpinner: React.FC<{
  size?: 'xs' | 'sm' | 'md'
  className?: string
}> = ({ size = 'sm', className = '' }) => {
  const sizeClasses = {
    xs: 'w-3 h-3',
    sm: 'w-4 h-4',
    md: 'w-5 h-5'
  }

  return (
    <svg
      className={`animate-spin ${sizeClasses[size]} ${className}`}
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  )
}

/**
 * Full Screen Loading Overlay
 * For blocking operations
 */
export const LoadingOverlay: React.FC<{
  state: LoadingState | null
  showProgress?: boolean
  showMessage?: boolean
  showTimeRemaining?: boolean
  allowCancel?: boolean
  onCancel?: () => void
}> = ({
  state,
  showProgress = true,
  showMessage = true,
  showTimeRemaining = true,
  allowCancel = false,
  onCancel
}) => {
  if (!state || !state.isLoading) {
    return null
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
        <LoadingIndicator
          state={state}
          size="large"
          showProgress={showProgress}
          showMessage={showMessage}
          showTimeRemaining={showTimeRemaining}
          className="mb-4"
        />
        
        {allowCancel && onCancel && (
          <div className="flex justify-end">
            <button
              onClick={onCancel}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Progress Bar Component
 * Standalone progress bar for custom layouts
 */
export const ProgressBar: React.FC<{
  progress: number
  size?: 'sm' | 'md' | 'lg'
  color?: 'blue' | 'green' | 'yellow' | 'red' | 'purple' | 'indigo'
  showPercentage?: boolean
  className?: string
}> = ({
  progress,
  size = 'md',
  color = 'blue',
  showPercentage = false,
  className = ''
}) => {
  const sizeClasses = {
    sm: 'h-1',
    md: 'h-2',
    lg: 'h-3'
  }

  const colorClasses = {
    blue: 'from-blue-500 to-blue-600',
    green: 'from-green-500 to-green-600',
    yellow: 'from-yellow-500 to-yellow-600',
    red: 'from-red-500 to-red-600',
    purple: 'from-purple-500 to-purple-600',
    indigo: 'from-indigo-500 to-indigo-600'
  }

  const normalizedProgress = Math.min(100, Math.max(0, progress))

  return (
    <div className={className}>
      <div className={`w-full bg-gray-200 rounded-full ${sizeClasses[size]} overflow-hidden`}>
        <div
          className={`${sizeClasses[size]} bg-gradient-to-r ${colorClasses[color]} rounded-full transition-all duration-300 ease-out`}
          style={{ width: `${normalizedProgress}%` }}
        />
      </div>
      
      {showPercentage && (
        <div className="text-xs text-gray-500 mt-1 text-center">
          {Math.round(normalizedProgress)}%
        </div>
      )}
    </div>
  )
}