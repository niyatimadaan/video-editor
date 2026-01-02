/**
 * Loading State Management Utilities
 * 
 * Provides comprehensive loading indicators for time-consuming operations
 * with progress tracking and user feedback.
 */

export interface LoadingState {
  isLoading: boolean
  operation?: string
  progress?: number
  message?: string
  startTime?: number
  estimatedDuration?: number
}

export interface ProgressUpdate {
  progress: number
  message?: string
  estimatedTimeRemaining?: number
}

export type LoadingOperation = 
  | 'validating-url'
  | 'extracting-metadata'
  | 'loading-project'
  | 'saving-project'
  | 'auto-saving'
  | 'exporting-video'
  | 'processing-video'
  | 'uploading-media'
  | 'applying-effects'
  | 'rendering-preview'
  | 'batch-processing'
  | 'cleanup-cache'
  | 'generating-thumbnail'

export class LoadingStateManager {
  private states: Map<string, LoadingState> = new Map()
  private listeners: Map<string, Set<(state: LoadingState) => void>> = new Map()

  /**
   * Start a loading operation
   */
  startLoading(
    key: string, 
    operation: LoadingOperation, 
    message?: string,
    estimatedDuration?: number
  ): void {
    const state: LoadingState = {
      isLoading: true,
      operation,
      progress: 0,
      message: message || this.getDefaultMessage(operation),
      startTime: Date.now(),
      estimatedDuration
    }

    this.states.set(key, state)
    this.notifyListeners(key, state)
  }

  /**
   * Update loading progress
   */
  updateProgress(key: string, update: ProgressUpdate): void {
    const state = this.states.get(key)
    if (!state || !state.isLoading) return

    const updatedState: LoadingState = {
      ...state,
      progress: Math.max(0, Math.min(100, update.progress)),
      message: update.message || state.message
    }

    // Calculate estimated time remaining
    if (state.startTime && update.progress > 0) {
      const elapsed = Date.now() - state.startTime
      const estimatedTotal = (elapsed / update.progress) * 100
      const remaining = Math.max(0, estimatedTotal - elapsed)
      
      if (update.estimatedTimeRemaining === undefined) {
        updatedState.estimatedDuration = remaining
      } else {
        updatedState.estimatedDuration = update.estimatedTimeRemaining
      }
    }

    this.states.set(key, updatedState)
    this.notifyListeners(key, updatedState)
  }

  /**
   * Complete loading operation
   */
  completeLoading(key: string, finalMessage?: string): void {
    const state = this.states.get(key)
    if (!state) return

    const completedState: LoadingState = {
      ...state,
      isLoading: false,
      progress: 100,
      message: finalMessage || 'Completed'
    }

    this.states.set(key, completedState)
    this.notifyListeners(key, completedState)

    // Clean up after a short delay
    setTimeout(() => {
      this.states.delete(key)
      this.listeners.delete(key)
    }, 1000)
  }

  /**
   * Cancel loading operation
   */
  cancelLoading(key: string, reason?: string): void {
    const state = this.states.get(key)
    if (!state) return

    const cancelledState: LoadingState = {
      ...state,
      isLoading: false,
      message: reason || 'Cancelled'
    }

    this.states.set(key, cancelledState)
    this.notifyListeners(key, cancelledState)

    // Clean up immediately
    setTimeout(() => {
      this.states.delete(key)
      this.listeners.delete(key)
    }, 500)
  }

  /**
   * Get current loading state
   */
  getState(key: string): LoadingState | null {
    return this.states.get(key) || null
  }

  /**
   * Check if any operation is loading
   */
  isAnyLoading(): boolean {
    return Array.from(this.states.values()).some(state => state.isLoading)
  }

  /**
   * Get all active loading operations
   */
  getActiveOperations(): Map<string, LoadingState> {
    const active = new Map<string, LoadingState>()
    this.states.forEach((state, key) => {
      if (state.isLoading) {
        active.set(key, state)
      }
    })
    return active
  }

  /**
   * Subscribe to loading state changes
   */
  subscribe(key: string, listener: (state: LoadingState) => void): () => void {
    if (!this.listeners.has(key)) {
      this.listeners.set(key, new Set())
    }
    
    this.listeners.get(key)!.add(listener)

    // Return unsubscribe function
    return () => {
      const keyListeners = this.listeners.get(key)
      if (keyListeners) {
        keyListeners.delete(listener)
        if (keyListeners.size === 0) {
          this.listeners.delete(key)
        }
      }
    }
  }

  /**
   * Subscribe to all loading state changes
   */
  subscribeToAll(listener: (key: string, state: LoadingState) => void): () => void {
    const globalKey = '__global__'
    const wrappedListener = (state: LoadingState) => {
      // Find the key for this state
      for (const [key, storedState] of this.states.entries()) {
        if (storedState === state) {
          listener(key, state)
          break
        }
      }
    }

    return this.subscribe(globalKey, wrappedListener)
  }

  private notifyListeners(key: string, state: LoadingState): void {
    const keyListeners = this.listeners.get(key)
    if (keyListeners) {
      keyListeners.forEach(listener => listener(state))
    }

    // Notify global listeners
    const globalListeners = this.listeners.get('__global__')
    if (globalListeners) {
      globalListeners.forEach(listener => listener(state))
    }
  }

  private getDefaultMessage(operation: LoadingOperation): string {
    const messages: Record<LoadingOperation, string> = {
      'validating-url': 'Validating YouTube URL...',
      'extracting-metadata': 'Extracting video metadata...',
      'loading-project': 'Loading project...',
      'saving-project': 'Saving project...',
      'auto-saving': 'Auto-saving changes...',
      'exporting-video': 'Exporting video...',
      'processing-video': 'Processing video...',
      'uploading-media': 'Uploading media...',
      'applying-effects': 'Applying effects...',
      'rendering-preview': 'Rendering preview...',
      'batch-processing': 'Processing multiple items...',
      'cleanup-cache': 'Cleaning up cache...',
      'generating-thumbnail': 'Generating thumbnail...'
    }

    return messages[operation] || 'Processing...'
  }
}

// Global loading state manager instance
export const loadingManager = new LoadingStateManager()

/**
 * React hook for using loading states
 */
export function useLoadingState(key: string) {
  const [state, setState] = React.useState<LoadingState | null>(
    loadingManager.getState(key)
  )

  React.useEffect(() => {
    const unsubscribe = loadingManager.subscribe(key, setState)
    return unsubscribe
  }, [key])

  const startLoading = React.useCallback((
    operation: LoadingOperation,
    message?: string,
    estimatedDuration?: number
  ) => {
    loadingManager.startLoading(key, operation, message, estimatedDuration)
  }, [key])

  const updateProgress = React.useCallback((update: ProgressUpdate) => {
    loadingManager.updateProgress(key, update)
  }, [key])

  const completeLoading = React.useCallback((finalMessage?: string) => {
    loadingManager.completeLoading(key, finalMessage)
  }, [key])

  const cancelLoading = React.useCallback((reason?: string) => {
    loadingManager.cancelLoading(key, reason)
  }, [key])

  return {
    state,
    isLoading: state?.isLoading || false,
    progress: state?.progress || 0,
    message: state?.message || '',
    startLoading,
    updateProgress,
    completeLoading,
    cancelLoading
  }
}

/**
 * Loading indicator component props
 */
export interface LoadingIndicatorProps {
  state: LoadingState | null
  size?: 'small' | 'medium' | 'large'
  showProgress?: boolean
  showMessage?: boolean
  showTimeRemaining?: boolean
  className?: string
}

/**
 * Format time remaining for display
 */
export function formatTimeRemaining(milliseconds: number): string {
  if (milliseconds < 1000) {
    return 'Less than a second'
  }

  const seconds = Math.ceil(milliseconds / 1000)
  
  if (seconds < 60) {
    return `${seconds} second${seconds === 1 ? '' : 's'}`
  }

  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60

  if (minutes < 60) {
    if (remainingSeconds === 0) {
      return `${minutes} minute${minutes === 1 ? '' : 's'}`
    }
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
  }

  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60

  return `${hours}:${remainingMinutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`
}

/**
 * Batch operation helper
 */
export class BatchOperationManager {
  private loadingManager: LoadingStateManager
  private batchKey: string
  private totalItems: number
  private completedItems: number = 0
  private operation: LoadingOperation

  constructor(
    loadingManager: LoadingStateManager,
    batchKey: string,
    totalItems: number,
    operation: LoadingOperation
  ) {
    this.loadingManager = loadingManager
    this.batchKey = batchKey
    this.totalItems = totalItems
    this.operation = operation
  }

  start(message?: string): void {
    this.completedItems = 0
    this.loadingManager.startLoading(
      this.batchKey,
      this.operation,
      message || `Processing 0 of ${this.totalItems} items...`
    )
  }

  updateItem(itemMessage?: string): void {
    this.completedItems++
    const progress = (this.completedItems / this.totalItems) * 100
    
    this.loadingManager.updateProgress(this.batchKey, {
      progress,
      message: itemMessage || `Processing ${this.completedItems} of ${this.totalItems} items...`
    })
  }

  complete(finalMessage?: string): void {
    this.loadingManager.completeLoading(
      this.batchKey,
      finalMessage || `Completed processing ${this.totalItems} items`
    )
  }

  cancel(reason?: string): void {
    this.loadingManager.cancelLoading(this.batchKey, reason)
  }
}

// Add React import for the hook
import React from 'react'