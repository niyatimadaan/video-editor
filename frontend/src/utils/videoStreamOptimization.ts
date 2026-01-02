/**
 * Video Preview Streaming Optimization
 * 
 * Provides efficient video preview streaming with adaptive quality,
 * preloading, and bandwidth optimization for smooth timeline scrubbing.
 */

export interface StreamQuality {
  width: number
  height: number
  bitrate: number
  label: string
}

export interface PreloadSegment {
  startTime: number
  endTime: number
  quality: StreamQuality
  priority: number
  loaded: boolean
  loading: boolean
}

export interface StreamingConfig {
  enableAdaptiveQuality: boolean
  enablePreloading: boolean
  maxPreloadSegments: number
  segmentDuration: number
  bufferSize: number
  qualityLevels: StreamQuality[]
  bandwidthThreshold: number
}

export class VideoStreamOptimizer {
  private config: StreamingConfig
  private preloadCache: Map<string, PreloadSegment> = new Map()
  private qualityHistory: number[] = []
  private bandwidthEstimate: number = 1000000 // 1 Mbps default
  private lastQualityChange: number = 0
  private activePreloads: Set<string> = new Set()

  constructor(config: Partial<StreamingConfig> = {}) {
    this.config = {
      enableAdaptiveQuality: true,
      enablePreloading: true,
      maxPreloadSegments: 10,
      segmentDuration: 5, // 5 seconds per segment
      bufferSize: 15, // 15 seconds buffer
      qualityLevels: [
        { width: 480, height: 270, bitrate: 500000, label: '270p' },
        { width: 854, height: 480, bitrate: 1000000, label: '480p' },
        { width: 1280, height: 720, bitrate: 2500000, label: '720p' },
        { width: 1920, height: 1080, bitrate: 5000000, label: '1080p' }
      ],
      bandwidthThreshold: 0.8, // Switch quality at 80% of bandwidth
      ...config
    }
  }

  /**
   * Get optimal quality based on current conditions
   */
  getOptimalQuality(
    currentTime: number,
    isPlaying: boolean,
    networkSpeed?: number
  ): StreamQuality {
    if (!this.config.enableAdaptiveQuality) {
      return this.config.qualityLevels[this.config.qualityLevels.length - 1]
    }

    // Update bandwidth estimate if provided
    if (networkSpeed) {
      this.updateBandwidthEstimate(networkSpeed)
    }

    // For scrubbing (not playing), use lower quality for responsiveness
    if (!isPlaying) {
      return this.getQualityForScrubbing()
    }

    // For playback, use adaptive quality based on bandwidth
    return this.getAdaptiveQuality()
  }

  /**
   * Get quality optimized for scrubbing (lower latency)
   */
  private getQualityForScrubbing(): StreamQuality {
    // Use 480p or lower for scrubbing to ensure responsiveness
    const maxQualityIndex = Math.min(1, this.config.qualityLevels.length - 1)
    return this.config.qualityLevels[maxQualityIndex]
  }

  /**
   * Get adaptive quality based on bandwidth
   */
  private getAdaptiveQuality(): StreamQuality {
    const availableBandwidth = this.bandwidthEstimate * this.config.bandwidthThreshold
    
    // Find highest quality that fits within bandwidth
    for (let i = this.config.qualityLevels.length - 1; i >= 0; i--) {
      const quality = this.config.qualityLevels[i]
      if (quality.bitrate <= availableBandwidth) {
        return quality
      }
    }

    // Fallback to lowest quality
    return this.config.qualityLevels[0]
  }

  /**
   * Update bandwidth estimate based on recent measurements
   */
  private updateBandwidthEstimate(newMeasurement: number): void {
    this.qualityHistory.push(newMeasurement)
    
    // Keep only recent measurements (last 10)
    if (this.qualityHistory.length > 10) {
      this.qualityHistory = this.qualityHistory.slice(-10)
    }

    // Calculate weighted average (more weight to recent measurements)
    let weightedSum = 0
    let totalWeight = 0
    
    this.qualityHistory.forEach((measurement, index) => {
      const weight = index + 1 // More recent = higher weight
      weightedSum += measurement * weight
      totalWeight += weight
    })

    this.bandwidthEstimate = weightedSum / totalWeight
  }

  /**
   * Generate preload segments for efficient scrubbing
   */
  generatePreloadSegments(
    currentTime: number,
    duration: number,
    priority: 'current' | 'nearby' | 'future' = 'current'
  ): PreloadSegment[] {
    if (!this.config.enablePreloading) {
      return []
    }

    const segments: PreloadSegment[] = []
    const segmentDuration = this.config.segmentDuration
    
    // Calculate segments around current time
    const currentSegment = Math.floor(currentTime / segmentDuration)
    const totalSegments = Math.ceil(duration / segmentDuration)

    let segmentsToGenerate: number[] = []

    switch (priority) {
      case 'current':
        // Current segment only
        segmentsToGenerate = [currentSegment]
        break
        
      case 'nearby':
        // Current segment ± 2 segments
        for (let i = -2; i <= 2; i++) {
          const segmentIndex = currentSegment + i
          if (segmentIndex >= 0 && segmentIndex < totalSegments) {
            segmentsToGenerate.push(segmentIndex)
          }
        }
        break
        
      case 'future':
        // Next 5 segments
        for (let i = 1; i <= 5; i++) {
          const segmentIndex = currentSegment + i
          if (segmentIndex < totalSegments) {
            segmentsToGenerate.push(segmentIndex)
          }
        }
        break
    }

    // Generate segment objects
    segmentsToGenerate.forEach((segmentIndex, arrayIndex) => {
      const startTime = segmentIndex * segmentDuration
      const endTime = Math.min((segmentIndex + 1) * segmentDuration, duration)
      
      // Higher priority for segments closer to current time
      const distanceFromCurrent = Math.abs(segmentIndex - currentSegment)
      const segmentPriority = Math.max(0, 100 - distanceFromCurrent * 10)

      segments.push({
        startTime,
        endTime,
        quality: this.getOptimalQuality(startTime, false),
        priority: segmentPriority,
        loaded: false,
        loading: false
      })
    })

    return segments.sort((a, b) => b.priority - a.priority)
  }

  /**
   * Manage preload cache
   */
  managePreloadCache(currentTime: number, duration: number): void {
    // Generate new segments to preload
    const nearbySegments = this.generatePreloadSegments(currentTime, duration, 'nearby')
    const futureSegments = this.generatePreloadSegments(currentTime, duration, 'future')
    
    const allSegments = [...nearbySegments, ...futureSegments]
      .slice(0, this.config.maxPreloadSegments)

    // Add new segments to cache
    allSegments.forEach(segment => {
      const key = this.getSegmentKey(segment)
      if (!this.preloadCache.has(key)) {
        this.preloadCache.set(key, segment)
      }
    })

    // Remove old segments that are far from current time
    const segmentsToRemove: string[] = []
    this.preloadCache.forEach((segment, key) => {
      const distance = Math.abs(segment.startTime - currentTime)
      if (distance > this.config.bufferSize) {
        segmentsToRemove.push(key)
      }
    })

    segmentsToRemove.forEach(key => {
      this.preloadCache.delete(key)
      this.activePreloads.delete(key)
    })
  }

  /**
   * Get segment key for caching
   */
  private getSegmentKey(segment: PreloadSegment): string {
    return `${segment.startTime}-${segment.endTime}-${segment.quality.label}`
  }

  /**
   * Check if segment is preloaded
   */
  isSegmentPreloaded(startTime: number, endTime: number, quality: StreamQuality): boolean {
    const key = this.getSegmentKey({ startTime, endTime, quality, priority: 0, loaded: false, loading: false })
    const segment = this.preloadCache.get(key)
    return segment?.loaded || false
  }

  /**
   * Mark segment as loaded
   */
  markSegmentLoaded(startTime: number, endTime: number, quality: StreamQuality): void {
    const key = this.getSegmentKey({ startTime, endTime, quality, priority: 0, loaded: false, loading: false })
    const segment = this.preloadCache.get(key)
    if (segment) {
      segment.loaded = true
      segment.loading = false
      this.activePreloads.delete(key)
    }
  }

  /**
   * Mark segment as loading
   */
  markSegmentLoading(startTime: number, endTime: number, quality: StreamQuality): void {
    const key = this.getSegmentKey({ startTime, endTime, quality, priority: 0, loaded: false, loading: false })
    const segment = this.preloadCache.get(key)
    if (segment) {
      segment.loading = true
      this.activePreloads.add(key)
    }
  }

  /**
   * Get preload statistics
   */
  getPreloadStats(): PreloadStats {
    const segments = Array.from(this.preloadCache.values())
    
    return {
      totalSegments: segments.length,
      loadedSegments: segments.filter(s => s.loaded).length,
      loadingSegments: segments.filter(s => s.loading).length,
      cacheSize: this.preloadCache.size,
      activePreloads: this.activePreloads.size,
      estimatedBandwidth: this.bandwidthEstimate,
      currentQuality: this.getAdaptiveQuality().label
    }
  }

  /**
   * Clear preload cache
   */
  clearCache(): void {
    this.preloadCache.clear()
    this.activePreloads.clear()
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<StreamingConfig>): void {
    this.config = { ...this.config, ...newConfig }
  }

  /**
   * Estimate loading time for a segment
   */
  estimateLoadTime(segment: PreloadSegment): number {
    const dataSize = (segment.endTime - segment.startTime) * segment.quality.bitrate / 8 // bytes
    const loadTime = dataSize / this.bandwidthEstimate * 1000 // milliseconds
    return Math.max(loadTime, 100) // Minimum 100ms
  }

  /**
   * Get recommended buffer size based on current conditions
   */
  getRecommendedBufferSize(): number {
    const baseBuffer = this.config.bufferSize
    
    // Increase buffer for lower bandwidth
    if (this.bandwidthEstimate < 1000000) { // < 1 Mbps
      return baseBuffer * 2
    } else if (this.bandwidthEstimate < 2500000) { // < 2.5 Mbps
      return baseBuffer * 1.5
    }
    
    return baseBuffer
  }
}

export interface PreloadStats {
  totalSegments: number
  loadedSegments: number
  loadingSegments: number
  cacheSize: number
  activePreloads: number
  estimatedBandwidth: number
  currentQuality: string
}

/**
 * Bandwidth monitoring utility
 */
export class BandwidthMonitor {
  private measurements: BandwidthMeasurement[] = []
  private maxMeasurements = 20

  /**
   * Measure download speed for a resource
   */
  async measureBandwidth(url: string, sampleSize: number = 1024 * 100): Promise<number> {
    const startTime = performance.now()
    
    try {
      const response = await fetch(url, {
        headers: {
          'Range': `bytes=0-${sampleSize - 1}`
        }
      })
      
      if (!response.ok) {
        throw new Error('Failed to fetch sample')
      }
      
      await response.blob()
      const endTime = performance.now()
      
      const duration = (endTime - startTime) / 1000 // seconds
      const bandwidth = (sampleSize * 8) / duration // bits per second
      
      this.recordMeasurement(bandwidth, sampleSize, duration)
      
      return bandwidth
    } catch (error) {
      console.warn('Bandwidth measurement failed:', error)
      return 1000000 // Default 1 Mbps
    }
  }

  /**
   * Record a bandwidth measurement
   */
  private recordMeasurement(bandwidth: number, size: number, duration: number): void {
    this.measurements.push({
      bandwidth,
      size,
      duration,
      timestamp: Date.now()
    })

    // Keep only recent measurements
    if (this.measurements.length > this.maxMeasurements) {
      this.measurements = this.measurements.slice(-this.maxMeasurements)
    }
  }

  /**
   * Get average bandwidth from recent measurements
   */
  getAverageBandwidth(): number {
    if (this.measurements.length === 0) {
      return 1000000 // Default 1 Mbps
    }

    const recentMeasurements = this.measurements.slice(-5) // Last 5 measurements
    const totalBandwidth = recentMeasurements.reduce((sum, m) => sum + m.bandwidth, 0)
    
    return totalBandwidth / recentMeasurements.length
  }

  /**
   * Get bandwidth statistics
   */
  getStats(): BandwidthStats {
    if (this.measurements.length === 0) {
      return {
        average: 1000000,
        min: 1000000,
        max: 1000000,
        latest: 1000000,
        measurementCount: 0
      }
    }

    const bandwidths = this.measurements.map(m => m.bandwidth)
    
    return {
      average: this.getAverageBandwidth(),
      min: Math.min(...bandwidths),
      max: Math.max(...bandwidths),
      latest: bandwidths[bandwidths.length - 1],
      measurementCount: this.measurements.length
    }
  }
}

export interface BandwidthMeasurement {
  bandwidth: number
  size: number
  duration: number
  timestamp: number
}

export interface BandwidthStats {
  average: number
  min: number
  max: number
  latest: number
  measurementCount: number
}

// Export singleton instances
export const videoStreamOptimizer = new VideoStreamOptimizer()
export const bandwidthMonitor = new BandwidthMonitor()