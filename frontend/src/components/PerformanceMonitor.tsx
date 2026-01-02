/**
 * Performance Monitor Component
 * 
 * Displays real-time performance metrics and optimization controls
 * for the video editor application.
 */

import React, { useState, useEffect } from 'react'
import { performanceMonitor, timelineOptimizer } from '../utils/timelineOptimization'
import { videoStreamOptimizer, bandwidthMonitor } from '../utils/videoStreamOptimization'

interface PerformanceMonitorProps {
  isVisible: boolean
  onClose: () => void
}

const PerformanceMonitor: React.FC<PerformanceMonitorProps> = ({
  isVisible,
  onClose
}) => {
  const [performanceStats, setPerformanceStats] = useState<any>(null)
  const [streamingStats, setStreamingStats] = useState<any>(null)
  const [bandwidthStats, setBandwidthStats] = useState<any>(null)
  const [cacheStats, setCacheStats] = useState<any>(null)
  const [optimizationEnabled, setOptimizationEnabled] = useState(true)

  // Update stats periodically
  useEffect(() => {
    if (!isVisible) return

    const updateStats = () => {
      setPerformanceStats(performanceMonitor.getStats())
      setStreamingStats(videoStreamOptimizer.getPreloadStats())
      setBandwidthStats(bandwidthMonitor.getStats())
      setCacheStats(timelineOptimizer.getCacheStats())
    }

    updateStats()
    const interval = setInterval(updateStats, 1000)

    return () => clearInterval(interval)
  }, [isVisible])

  const handleOptimizationToggle = (enabled: boolean) => {
    setOptimizationEnabled(enabled)
    
    timelineOptimizer.updateConfig({
      enableVirtualization: enabled,
      enableLOD: enabled
    })

    videoStreamOptimizer.updateConfig({
      enableAdaptiveQuality: enabled,
      enablePreloading: enabled
    })
  }

  const handleClearCaches = () => {
    timelineOptimizer.clearCache()
    videoStreamOptimizer.clearCache()
    performanceMonitor.clearMetrics()
  }

  if (!isVisible) return null

  return (
    <div className="fixed top-4 right-4 w-80 bg-white border border-gray-300 rounded-lg shadow-lg z-50">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-gray-200">
        <h3 className="text-sm font-semibold text-gray-800">Performance Monitor</h3>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Content */}
      <div className="p-3 space-y-4 max-h-96 overflow-y-auto">
        {/* Optimization Controls */}
        <div className="space-y-2">
          <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide">Controls</h4>
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-600">Optimizations</span>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={optimizationEnabled}
                onChange={(e) => handleOptimizationToggle(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
            </label>
          </div>
          <button
            onClick={handleClearCaches}
            className="w-full px-3 py-1.5 text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 rounded transition-colors"
          >
            Clear Caches
          </button>
        </div>

        {/* Timeline Performance */}
        {performanceStats && (
          <div className="space-y-2">
            <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide">Timeline Rendering</h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-gray-50 p-2 rounded">
                <div className="text-gray-500">Avg Render Time</div>
                <div className="font-mono text-sm">
                  {performanceStats.averageRenderTime.toFixed(1)}ms
                </div>
              </div>
              <div className="bg-gray-50 p-2 rounded">
                <div className="text-gray-500">Max Render Time</div>
                <div className="font-mono text-sm">
                  {performanceStats.maxRenderTime.toFixed(1)}ms
                </div>
              </div>
            </div>
            <div className="text-xs text-gray-600">
              Total Metrics: {performanceStats.totalMetrics}
            </div>
          </div>
        )}

        {/* Cache Statistics */}
        {cacheStats && (
          <div className="space-y-2">
            <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide">Timeline Cache</h4>
            <div className="bg-gray-50 p-2 rounded text-xs">
              <div className="flex justify-between">
                <span className="text-gray-500">Cache Size</span>
                <span className="font-mono">{cacheStats.size}/{cacheStats.maxSize}</span>
              </div>
            </div>
          </div>
        )}

        {/* Video Streaming */}
        {streamingStats && (
          <div className="space-y-2">
            <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide">Video Streaming</h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-blue-50 p-2 rounded">
                <div className="text-blue-600">Current Quality</div>
                <div className="font-mono text-sm">{streamingStats.currentQuality}</div>
              </div>
              <div className="bg-blue-50 p-2 rounded">
                <div className="text-blue-600">Bandwidth</div>
                <div className="font-mono text-sm">
                  {(streamingStats.estimatedBandwidth / 1000000).toFixed(1)} Mbps
                </div>
              </div>
            </div>
            <div className="bg-blue-50 p-2 rounded text-xs">
              <div className="flex justify-between mb-1">
                <span className="text-blue-600">Preloaded Segments</span>
                <span className="font-mono">
                  {streamingStats.loadedSegments}/{streamingStats.totalSegments}
                </span>
              </div>
              <div className="w-full bg-blue-200 rounded-full h-1.5">
                <div
                  className="bg-blue-600 h-1.5 rounded-full transition-all duration-300"
                  style={{
                    width: `${(streamingStats.loadedSegments / Math.max(streamingStats.totalSegments, 1)) * 100}%`
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Bandwidth Statistics */}
        {bandwidthStats && (
          <div className="space-y-2">
            <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide">Network</h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-green-50 p-2 rounded">
                <div className="text-green-600">Average</div>
                <div className="font-mono text-sm">
                  {(bandwidthStats.average / 1000000).toFixed(1)} Mbps
                </div>
              </div>
              <div className="bg-green-50 p-2 rounded">
                <div className="text-green-600">Latest</div>
                <div className="font-mono text-sm">
                  {(bandwidthStats.latest / 1000000).toFixed(1)} Mbps
                </div>
              </div>
            </div>
            <div className="text-xs text-gray-600">
              Measurements: {bandwidthStats.measurementCount}
            </div>
          </div>
        )}

        {/* Performance Tips */}
        <div className="space-y-2">
          <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide">Tips</h4>
          <div className="text-xs text-gray-600 space-y-1">
            {performanceStats?.averageRenderTime > 50 && (
              <div className="flex items-start space-x-1">
                <span className="text-yellow-500">⚠️</span>
                <span>Timeline rendering is slow. Consider reducing zoom level or clip count.</span>
              </div>
            )}
            {streamingStats?.estimatedBandwidth < 1000000 && (
              <div className="flex items-start space-x-1">
                <span className="text-orange-500">📶</span>
                <span>Low bandwidth detected. Video quality may be reduced automatically.</span>
              </div>
            )}
            {cacheStats?.size >= cacheStats?.maxSize && (
              <div className="flex items-start space-x-1">
                <span className="text-blue-500">💾</span>
                <span>Cache is full. Consider clearing cache for better performance.</span>
              </div>
            )}
            {!optimizationEnabled && (
              <div className="flex items-start space-x-1">
                <span className="text-red-500">🚀</span>
                <span>Optimizations are disabled. Enable them for better performance.</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default PerformanceMonitor