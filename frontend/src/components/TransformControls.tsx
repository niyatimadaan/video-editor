import React, { useState, useCallback } from 'react'
import { Transform } from '../types/timeline'

interface TransformControlsProps {
  transform: Transform
  onTransformChange: (transform: Transform) => void
  className?: string
}

const TransformControls: React.FC<TransformControlsProps> = ({
  transform,
  onTransformChange,
  className = ''
}) => {
  const [activeControl, setActiveControl] = useState<'scale' | 'position' | 'rotation' | null>(null)

  // Handle scale changes
  const handleScaleChange = useCallback((axis: 'x' | 'y' | 'uniform', value: number) => {
    const newTransform = { ...transform }
    
    if (axis === 'uniform') {
      newTransform.scale = { x: value, y: value }
    } else {
      newTransform.scale = { ...transform.scale, [axis]: value }
    }
    
    onTransformChange(newTransform)
  }, [transform, onTransformChange])

  // Handle position changes
  const handlePositionChange = useCallback((axis: 'x' | 'y', value: number) => {
    const newTransform = {
      ...transform,
      position: { ...transform.position, [axis]: value }
    }
    onTransformChange(newTransform)
  }, [transform, onTransformChange])

  // Handle rotation changes
  const handleRotationChange = useCallback((value: number) => {
    const newTransform = {
      ...transform,
      rotation: value
    }
    onTransformChange(newTransform)
  }, [transform, onTransformChange])

  // Reset transform to defaults
  const handleReset = useCallback(() => {
    const resetTransform: Transform = {
      ...transform,
      scale: { x: 1, y: 1 },
      position: { x: 0, y: 0 },
      rotation: 0
    }
    onTransformChange(resetTransform)
  }, [transform, onTransformChange])

  // Preset scale values
  const scalePresets = [
    { label: '25%', value: 0.25 },
    { label: '50%', value: 0.5 },
    { label: '75%', value: 0.75 },
    { label: '100%', value: 1 },
    { label: '125%', value: 1.25 },
    { label: '150%', value: 1.5 },
    { label: '200%', value: 2 }
  ]

  // Preset rotation values
  const rotationPresets = [
    { label: '0°', value: 0 },
    { label: '90°', value: 90 },
    { label: '180°', value: 180 },
    { label: '270°', value: 270 }
  ]

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Scale Controls */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-medium text-gray-700">Scale</h4>
          <button
            onClick={() => setActiveControl(activeControl === 'scale' ? null : 'scale')}
            className="text-xs text-blue-600 hover:text-blue-800"
          >
            {activeControl === 'scale' ? 'Hide' : 'Show'} Advanced
          </button>
        </div>
        
        {/* Uniform Scale */}
        <div>
          <label className="block text-xs text-gray-600 mb-1">
            Uniform Scale: {Math.round(transform.scale.x * 100)}%
          </label>
          <input
            type="range"
            min="0.1"
            max="3"
            step="0.05"
            value={transform.scale.x}
            onChange={(e) => handleScaleChange('uniform', parseFloat(e.target.value))}
            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
          />
        </div>

        {/* Scale Presets */}
        <div className="flex flex-wrap gap-1">
          {scalePresets.map(preset => (
            <button
              key={preset.label}
              onClick={() => handleScaleChange('uniform', preset.value)}
              className={`px-2 py-1 text-xs rounded transition-colors ${
                Math.abs(transform.scale.x - preset.value) < 0.01
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Advanced Scale Controls */}
        {activeControl === 'scale' && (
          <div className="space-y-2 p-3 bg-gray-50 rounded-lg">
            <div>
              <label className="block text-xs text-gray-600 mb-1">
                Scale X: {Math.round(transform.scale.x * 100)}%
              </label>
              <input
                type="range"
                min="0.1"
                max="3"
                step="0.05"
                value={transform.scale.x}
                onChange={(e) => handleScaleChange('x', parseFloat(e.target.value))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-600 mb-1">
                Scale Y: {Math.round(transform.scale.y * 100)}%
              </label>
              <input
                type="range"
                min="0.1"
                max="3"
                step="0.05"
                value={transform.scale.y}
                onChange={(e) => handleScaleChange('y', parseFloat(e.target.value))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
            </div>
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="lockAspectRatio"
                checked={Math.abs(transform.scale.x - transform.scale.y) < 0.01}
                onChange={(e) => {
                  if (e.target.checked) {
                    handleScaleChange('uniform', transform.scale.x)
                  }
                }}
                className="rounded"
              />
              <label htmlFor="lockAspectRatio" className="text-xs text-gray-600">
                Lock aspect ratio
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Position Controls */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-medium text-gray-700">Position</h4>
          <button
            onClick={() => setActiveControl(activeControl === 'position' ? null : 'position')}
            className="text-xs text-blue-600 hover:text-blue-800"
          >
            {activeControl === 'position' ? 'Hide' : 'Show'} Advanced
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs text-gray-600 mb-1">
              X Position: {transform.position.x}px
            </label>
            <input
              type="range"
              min="-500"
              max="500"
              step="1"
              value={transform.position.x}
              onChange={(e) => handlePositionChange('x', parseInt(e.target.value))}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-600 mb-1">
              Y Position: {transform.position.y}px
            </label>
            <input
              type="range"
              min="-300"
              max="300"
              step="1"
              value={transform.position.y}
              onChange={(e) => handlePositionChange('y', parseInt(e.target.value))}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            />
          </div>
        </div>

        {/* Position Presets */}
        <div className="grid grid-cols-3 gap-1">
          {[
            { label: 'Top Left', x: -200, y: -150 },
            { label: 'Top Center', x: 0, y: -150 },
            { label: 'Top Right', x: 200, y: -150 },
            { label: 'Center Left', x: -200, y: 0 },
            { label: 'Center', x: 0, y: 0 },
            { label: 'Center Right', x: 200, y: 0 },
            { label: 'Bottom Left', x: -200, y: 150 },
            { label: 'Bottom Center', x: 0, y: 150 },
            { label: 'Bottom Right', x: 200, y: 150 }
          ].map(preset => (
            <button
              key={preset.label}
              onClick={() => {
                const newTransform = {
                  ...transform,
                  position: { x: preset.x, y: preset.y }
                }
                onTransformChange(newTransform)
              }}
              className={`px-2 py-1 text-xs rounded transition-colors ${
                transform.position.x === preset.x && transform.position.y === preset.y
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Advanced Position Controls */}
        {activeControl === 'position' && (
          <div className="space-y-2 p-3 bg-gray-50 rounded-lg">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-gray-600 mb-1">X (pixels)</label>
                <input
                  type="number"
                  value={transform.position.x}
                  onChange={(e) => handlePositionChange('x', parseInt(e.target.value) || 0)}
                  className="w-full px-2 py-1 text-xs border border-gray-300 rounded"
                  min="-1000"
                  max="1000"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-600 mb-1">Y (pixels)</label>
                <input
                  type="number"
                  value={transform.position.y}
                  onChange={(e) => handlePositionChange('y', parseInt(e.target.value) || 0)}
                  className="w-full px-2 py-1 text-xs border border-gray-300 rounded"
                  min="-1000"
                  max="1000"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Rotation Controls */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-medium text-gray-700">Rotation</h4>
          <button
            onClick={() => setActiveControl(activeControl === 'rotation' ? null : 'rotation')}
            className="text-xs text-blue-600 hover:text-blue-800"
          >
            {activeControl === 'rotation' ? 'Hide' : 'Show'} Advanced
          </button>
        </div>

        <div>
          <label className="block text-xs text-gray-600 mb-1">
            Rotation: {transform.rotation}°
          </label>
          <input
            type="range"
            min="0"
            max="360"
            step="1"
            value={transform.rotation}
            onChange={(e) => handleRotationChange(parseInt(e.target.value))}
            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
          />
        </div>

        {/* Rotation Presets */}
        <div className="flex flex-wrap gap-1">
          {rotationPresets.map(preset => (
            <button
              key={preset.label}
              onClick={() => handleRotationChange(preset.value)}
              className={`px-2 py-1 text-xs rounded transition-colors ${
                transform.rotation === preset.value
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Advanced Rotation Controls */}
        {activeControl === 'rotation' && (
          <div className="space-y-2 p-3 bg-gray-50 rounded-lg">
            <div>
              <label className="block text-xs text-gray-600 mb-1">Rotation (degrees)</label>
              <input
                type="number"
                value={transform.rotation}
                onChange={(e) => handleRotationChange(parseInt(e.target.value) || 0)}
                className="w-full px-2 py-1 text-xs border border-gray-300 rounded"
                min="0"
                max="360"
              />
            </div>
            <div className="flex space-x-2">
              <button
                onClick={() => handleRotationChange((transform.rotation - 15) % 360)}
                className="px-2 py-1 text-xs bg-gray-200 hover:bg-gray-300 rounded"
              >
                -15°
              </button>
              <button
                onClick={() => handleRotationChange((transform.rotation + 15) % 360)}
                className="px-2 py-1 text-xs bg-gray-200 hover:bg-gray-300 rounded"
              >
                +15°
              </button>
              <button
                onClick={() => handleRotationChange((transform.rotation - 45) % 360)}
                className="px-2 py-1 text-xs bg-gray-200 hover:bg-gray-300 rounded"
              >
                -45°
              </button>
              <button
                onClick={() => handleRotationChange((transform.rotation + 45) % 360)}
                className="px-2 py-1 text-xs bg-gray-200 hover:bg-gray-300 rounded"
              >
                +45°
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Reset and Actions */}
      <div className="flex items-center justify-between pt-3 border-t border-gray-200">
        <button
          onClick={handleReset}
          className="px-3 py-1.5 text-xs text-gray-600 bg-gray-100 hover:bg-gray-200 rounded transition-colors"
        >
          Reset All
        </button>
        
        <div className="text-xs text-gray-500">
          <div>Scale: {Math.round(transform.scale.x * 100)}% × {Math.round(transform.scale.y * 100)}%</div>
          <div>Position: {transform.position.x}, {transform.position.y}</div>
          <div>Rotation: {transform.rotation}°</div>
        </div>
      </div>

      {/* Help Text */}
      <div className="text-xs text-gray-500 bg-blue-50 rounded p-2">
        <p className="mb-1">💡 <strong>Transform Tips:</strong></p>
        <ul className="space-y-1 ml-4">
          <li>• Scale values above 100% will enlarge the video</li>
          <li>• Position values move the video within the frame</li>
          <li>• Rotation is applied around the video center</li>
          <li>• Use presets for common transformations</li>
        </ul>
      </div>
    </div>
  )
}

export default TransformControls