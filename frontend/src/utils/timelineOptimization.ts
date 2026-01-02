/**
 * Timeline Rendering Optimization Utilities
 * 
 * Provides performance optimizations for timeline rendering with large projects,
 * including virtualization, debouncing, and efficient clip rendering.
 */

import { Track, Clip } from '../types/timeline'

export interface ViewportInfo {
  startTime: number
  endTime: number
  pixelsPerSecond: number
  viewportWidth: number
}

export interface VirtualizedClip extends Clip {
  isVisible: boolean
  renderPriority: number
  x: number
  width: number
}

export interface TimelineOptimizationConfig {
  maxVisibleClips: number
  renderBuffer: number // Extra time to render outside viewport
  debounceMs: number
  enableVirtualization: boolean
  enableLOD: boolean // Level of Detail rendering
}

export class TimelineOptimizer {
  private config: TimelineOptimizationConfig
  private renderCache: Map<string, any> = new Map()
  private lastViewport: ViewportInfo | null = null
  private debounceTimer: NodeJS.Timeout | null = null

  constructor(config: Partial<TimelineOptimizationConfig> = {}) {
    this.config = {
      maxVisibleClips: 100,
      renderBuffer: 5, // 5 seconds buffer
      debounceMs: 16, // ~60fps
      enableVirtualization: true,
      enableLOD: true,
      ...config
    }
  }

  /**
   * Optimize clips for rendering based on viewport
   */
  optimizeClipsForViewport(
    tracks: Track[],
    viewport: ViewportInfo,
    forceUpdate: boolean = false
  ): { tracks: Track[]; stats: RenderStats } {
    // Check if viewport changed significantly
    if (!forceUpdate && this.isViewportSimilar(viewport, this.lastViewport)) {
      const cached = this.renderCache.get(this.getViewportKey(viewport))
      if (cached) {
        return cached
      }
    }

    const stats: RenderStats = {
      totalClips: 0,
      visibleClips: 0,
      culledClips: 0,
      renderTime: performance.now()
    }

    const optimizedTracks = tracks.map(track => {
      const optimizedClips = this.optimizeTrackClips(track, viewport, stats)
      return {
        ...track,
        clips: optimizedClips
      }
    })

    stats.renderTime = performance.now() - stats.renderTime
    this.lastViewport = viewport

    const result = { tracks: optimizedTracks, stats }
    this.renderCache.set(this.getViewportKey(viewport), result)

    return result
  }

  /**
   * Optimize clips within a single track
   */
  private optimizeTrackClips(
    track: Track,
    viewport: ViewportInfo,
    stats: RenderStats
  ): VirtualizedClip[] {
    const { startTime, endTime, pixelsPerSecond } = viewport
    const bufferTime = this.config.renderBuffer

    // Expand viewport with buffer
    const bufferedStart = startTime - bufferTime
    const bufferedEnd = endTime + bufferTime

    const virtualizedClips: VirtualizedClip[] = track.clips.map(clip => {
      stats.totalClips++

      // Calculate clip bounds
      const clipStart = clip.startTime
      const clipEnd = clip.startTime + clip.duration
      
      // Check if clip is in viewport (with buffer)
      const isVisible = this.config.enableVirtualization
        ? clipEnd >= bufferedStart && clipStart <= bufferedEnd
        : true

      if (!isVisible) {
        stats.culledClips++
      } else {
        stats.visibleClips++
      }

      // Calculate render position and size
      const x = (clipStart - startTime) * pixelsPerSecond
      const width = clip.duration * pixelsPerSecond

      // Determine render priority (closer to center = higher priority)
      const clipCenter = clipStart + clip.duration / 2
      const viewportCenter = startTime + (endTime - startTime) / 2
      const distanceFromCenter = Math.abs(clipCenter - viewportCenter)
      const renderPriority = isVisible ? Math.max(0, 100 - distanceFromCenter) : 0

      return {
        ...clip,
        isVisible,
        renderPriority,
        x,
        width: Math.max(width, 20) // Minimum width for visibility
      }
    })

    // Sort by render priority and limit visible clips if needed
    if (this.config.enableVirtualization && stats.visibleClips > this.config.maxVisibleClips) {
      const visibleClips = virtualizedClips
        .filter(clip => clip.isVisible)
        .sort((a, b) => b.renderPriority - a.renderPriority)
        .slice(0, this.config.maxVisibleClips)

      // Mark excess clips as not visible
      const visibleIds = new Set(visibleClips.map(clip => clip.id))
      virtualizedClips.forEach(clip => {
        if (clip.isVisible && !visibleIds.has(clip.id)) {
          clip.isVisible = false
          stats.visibleClips--
          stats.culledClips++
        }
      })
    }

    return virtualizedClips
  }

  /**
   * Debounced viewport update
   */
  debouncedOptimize(
    tracks: Track[],
    viewport: ViewportInfo,
    callback: (result: { tracks: Track[]; stats: RenderStats }) => void
  ): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer)
    }

    this.debounceTimer = setTimeout(() => {
      const result = this.optimizeClipsForViewport(tracks, viewport)
      callback(result)
    }, this.config.debounceMs)
  }

  /**
   * Check if viewport is similar enough to skip optimization
   */
  private isViewportSimilar(
    current: ViewportInfo,
    previous: ViewportInfo | null
  ): boolean {
    if (!previous) return false

    const timeDiff = Math.abs(current.startTime - previous.startTime)
    const zoomDiff = Math.abs(current.pixelsPerSecond - previous.pixelsPerSecond)
    const widthDiff = Math.abs(current.viewportWidth - previous.viewportWidth)

    // Consider similar if changes are small
    return timeDiff < 0.1 && zoomDiff < 1 && widthDiff < 10
  }

  /**
   * Generate cache key for viewport
   */
  private getViewportKey(viewport: ViewportInfo): string {
    return `${Math.round(viewport.startTime * 10)}_${Math.round(viewport.endTime * 10)}_${Math.round(viewport.pixelsPerSecond)}`
  }

  /**
   * Clear render cache
   */
  clearCache(): void {
    this.renderCache.clear()
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; maxSize: number } {
    return {
      size: this.renderCache.size,
      maxSize: 50 // Limit cache size
    }
  }

  /**
   * Cleanup old cache entries
   */
  cleanupCache(): void {
    if (this.renderCache.size > 50) {
      // Keep only the 25 most recent entries
      const entries = Array.from(this.renderCache.entries())
      const toKeep = entries.slice(-25)
      
      this.renderCache.clear()
      toKeep.forEach(([key, value]) => {
        this.renderCache.set(key, value)
      })
    }
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<TimelineOptimizationConfig>): void {
    this.config = { ...this.config, ...newConfig }
    this.clearCache() // Clear cache when config changes
  }
}

export interface RenderStats {
  totalClips: number
  visibleClips: number
  culledClips: number
  renderTime: number
}

/**
 * Level of Detail (LOD) utilities for clip rendering
 */
export class ClipLODManager {
  /**
   * Determine appropriate level of detail based on clip size and zoom
   */
  static getClipLOD(clipWidth: number, zoom: number): ClipLOD {
    if (clipWidth < 20) {
      return 'minimal'
    } else if (clipWidth < 50) {
      return 'basic'
    } else if (clipWidth < 100) {
      return 'standard'
    } else {
      return 'detailed'
    }
  }

  /**
   * Get render properties for LOD level
   */
  static getLODProperties(lod: ClipLOD): ClipRenderProperties {
    switch (lod) {
      case 'minimal':
        return {
          showText: false,
          showEffects: false,
          showTrimHandles: false,
          showWaveform: false,
          simplifiedBorder: true
        }
      case 'basic':
        return {
          showText: true,
          showEffects: false,
          showTrimHandles: false,
          showWaveform: false,
          simplifiedBorder: true
        }
      case 'standard':
        return {
          showText: true,
          showEffects: true,
          showTrimHandles: true,
          showWaveform: false,
          simplifiedBorder: false
        }
      case 'detailed':
        return {
          showText: true,
          showEffects: true,
          showTrimHandles: true,
          showWaveform: true,
          simplifiedBorder: false
        }
    }
  }
}

export type ClipLOD = 'minimal' | 'basic' | 'standard' | 'detailed'

export interface ClipRenderProperties {
  showText: boolean
  showEffects: boolean
  showTrimHandles: boolean
  showWaveform: boolean
  simplifiedBorder: boolean
}

/**
 * Performance monitoring utilities
 */
export class TimelinePerformanceMonitor {
  private metrics: PerformanceMetric[] = []
  private maxMetrics = 100

  /**
   * Record a performance metric
   */
  recordMetric(name: string, duration: number, metadata?: any): void {
    this.metrics.push({
      name,
      duration,
      timestamp: Date.now(),
      metadata
    })

    // Keep only recent metrics
    if (this.metrics.length > this.maxMetrics) {
      this.metrics = this.metrics.slice(-this.maxMetrics)
    }
  }

  /**
   * Get performance statistics
   */
  getStats(): PerformanceStats {
    if (this.metrics.length === 0) {
      return {
        averageRenderTime: 0,
        maxRenderTime: 0,
        minRenderTime: 0,
        totalMetrics: 0,
        recentMetrics: []
      }
    }

    const renderMetrics = this.metrics.filter(m => m.name === 'render')
    const durations = renderMetrics.map(m => m.duration)

    return {
      averageRenderTime: durations.reduce((a, b) => a + b, 0) / durations.length,
      maxRenderTime: Math.max(...durations),
      minRenderTime: Math.min(...durations),
      totalMetrics: this.metrics.length,
      recentMetrics: this.metrics.slice(-10)
    }
  }

  /**
   * Clear all metrics
   */
  clearMetrics(): void {
    this.metrics = []
  }
}

export interface PerformanceMetric {
  name: string
  duration: number
  timestamp: number
  metadata?: any
}

export interface PerformanceStats {
  averageRenderTime: number
  maxRenderTime: number
  minRenderTime: number
  totalMetrics: number
  recentMetrics: PerformanceMetric[]
}

// Export singleton instances
export const timelineOptimizer = new TimelineOptimizer()
export const performanceMonitor = new TimelinePerformanceMonitor()