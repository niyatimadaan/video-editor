import React, { useState, useCallback } from 'react'
import { Effect } from '../types/timeline'

interface VisualEffectsPanelProps {
  effects: Effect[]
  onEffectsChange: (effects: Effect[]) => void
  className?: string
}

interface EffectTemplate {
  type: Effect['type']
  name: string
  icon: string
  description: string
  defaultParameters: Record<string, number>
  parameterRanges: Record<string, { min: number; max: number; step: number; unit?: string }>
}

const VisualEffectsPanel: React.FC<VisualEffectsPanelProps> = ({
  effects,
  onEffectsChange,
  className = ''
}) => {
  const [activeEffect, setActiveEffect] = useState<string | null>(null)

  // Available effect templates
  const effectTemplates: EffectTemplate[] = [
    {
      type: 'blur',
      name: 'Blur',
      icon: '🌫️',
      description: 'Apply gaussian blur to the video',
      defaultParameters: { intensity: 5 },
      parameterRanges: {
        intensity: { min: 0, max: 20, step: 0.5, unit: 'px' }
      }
    },
    {
      type: 'brightness',
      name: 'Brightness',
      icon: '☀️',
      description: 'Adjust video brightness',
      defaultParameters: { level: 1 },
      parameterRanges: {
        level: { min: 0, max: 2, step: 0.05, unit: '' }
      }
    },
    {
      type: 'contrast',
      name: 'Contrast',
      icon: '🔳',
      description: 'Adjust video contrast',
      defaultParameters: { level: 1 },
      parameterRanges: {
        level: { min: 0, max: 2, step: 0.05, unit: '' }
      }
    },
    {
      type: 'saturation',
      name: 'Saturation',
      icon: '🎨',
      description: 'Adjust color saturation',
      defaultParameters: { level: 1 },
      parameterRanges: {
        level: { min: 0, max: 2, step: 0.05, unit: '' }
      }
    },
    {
      type: 'fade-in',
      name: 'Fade In',
      icon: '📈',
      description: 'Fade in from transparent',
      defaultParameters: { duration: 1 },
      parameterRanges: {
        duration: { min: 0.1, max: 5, step: 0.1, unit: 's' }
      }
    },
    {
      type: 'fade-out',
      name: 'Fade Out',
      icon: '📉',
      description: 'Fade out to transparent',
      defaultParameters: { duration: 1 },
      parameterRanges: {
        duration: { min: 0.1, max: 5, step: 0.1, unit: 's' }
      }
    }
  ]

  // Generate unique ID for new effects
  const generateEffectId = useCallback(() => {
    return `effect_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }, [])

  // Add a new effect
  const handleAddEffect = useCallback((template: EffectTemplate) => {
    const newEffect: Effect = {
      id: generateEffectId(),
      type: template.type,
      parameters: { ...template.defaultParameters },
      startTime: 0,
      duration: template.type.includes('fade') ? template.defaultParameters.duration || 1 : 0
    }
    
    const updatedEffects = [...effects, newEffect]
    onEffectsChange(updatedEffects)
    setActiveEffect(newEffect.id)
  }, [effects, onEffectsChange, generateEffectId])

  // Remove an effect
  const handleRemoveEffect = useCallback((effectId: string) => {
    const updatedEffects = effects.filter(effect => effect.id !== effectId)
    onEffectsChange(updatedEffects)
    
    if (activeEffect === effectId) {
      setActiveEffect(null)
    }
  }, [effects, onEffectsChange, activeEffect])

  // Update effect parameters
  const handleEffectParameterChange = useCallback((effectId: string, parameter: string, value: number) => {
    const updatedEffects = effects.map(effect => {
      if (effect.id === effectId) {
        return {
          ...effect,
          parameters: { ...effect.parameters, [parameter]: value }
        }
      }
      return effect
    })
    onEffectsChange(updatedEffects)
  }, [effects, onEffectsChange])

  // Update effect timing
  const handleEffectTimingChange = useCallback((effectId: string, field: 'startTime' | 'duration', value: number) => {
    const updatedEffects = effects.map(effect => {
      if (effect.id === effectId) {
        return { ...effect, [field]: value }
      }
      return effect
    })
    onEffectsChange(updatedEffects)
  }, [effects, onEffectsChange])

  // Get effect template by type
  const getEffectTemplate = useCallback((type: Effect['type']): EffectTemplate | undefined => {
    return effectTemplates.find(template => template.type === type)
  }, [effectTemplates])

  // Format parameter value for display
  const formatParameterValue = useCallback((value: number, template: EffectTemplate, parameter: string): string => {
    const range = template.parameterRanges[parameter]
    if (!range) return value.toString()
    
    if (range.unit === '') {
      return (value * 100).toFixed(0) + '%'
    }
    
    return value.toFixed(range.step < 1 ? 2 : 0) + (range.unit || '')
  }, [])

  // Clear all effects
  const handleClearAllEffects = useCallback(() => {
    if (effects.length > 0 && window.confirm('Remove all effects? This cannot be undone.')) {
      onEffectsChange([])
      setActiveEffect(null)
    }
  }, [effects, onEffectsChange])

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Effect Library */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-medium text-gray-700">Add Effects</h4>
          {effects.length > 0 && (
            <button
              onClick={handleClearAllEffects}
              className="text-xs text-red-600 hover:text-red-800"
            >
              Clear All
            </button>
          )}
        </div>
        
        <div className="grid grid-cols-2 gap-2">
          {effectTemplates.map(template => (
            <button
              key={template.type}
              onClick={() => handleAddEffect(template)}
              className="p-3 text-left bg-gray-50 hover:bg-gray-100 rounded-lg transition-colors border border-gray-200 hover:border-gray-300"
              title={template.description}
            >
              <div className="flex items-center space-x-2">
                <span className="text-lg">{template.icon}</span>
                <div>
                  <div className="text-sm font-medium text-gray-900">{template.name}</div>
                  <div className="text-xs text-gray-500 truncate">{template.description}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Applied Effects */}
      {effects.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-gray-700 mb-3">
            Applied Effects ({effects.length})
          </h4>
          
          <div className="space-y-2">
            {effects.map((effect, index) => {
              const template = getEffectTemplate(effect.type)
              if (!template) return null
              
              const isActive = activeEffect === effect.id
              
              return (
                <div
                  key={effect.id}
                  className={`border rounded-lg transition-all ${
                    isActive ? 'border-blue-500 bg-blue-50' : 'border-gray-200 bg-white'
                  }`}
                >
                  {/* Effect Header */}
                  <div
                    className="flex items-center justify-between p-3 cursor-pointer"
                    onClick={() => setActiveEffect(isActive ? null : effect.id)}
                  >
                    <div className="flex items-center space-x-2">
                      <span className="text-sm">{template.icon}</span>
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {index + 1}. {template.name}
                        </div>
                        <div className="text-xs text-gray-500">
                          {Object.entries(effect.parameters).map(([param, value]) => 
                            `${param}: ${formatParameterValue(value, template, param)}`
                          ).join(', ')}
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center space-x-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          handleRemoveEffect(effect.id)
                        }}
                        className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded"
                        title="Remove effect"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                      
                      <svg
                        className={`w-4 h-4 text-gray-400 transition-transform ${
                          isActive ? 'transform rotate-180' : ''
                        }`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                  
                  {/* Effect Controls */}
                  {isActive && (
                    <div className="px-3 pb-3 space-y-3 border-t border-gray-200">
                      {/* Parameter Controls */}
                      {Object.entries(template.parameterRanges).map(([parameter, range]) => (
                        <div key={parameter}>
                          <label className="block text-xs font-medium text-gray-700 mb-1">
                            {parameter.charAt(0).toUpperCase() + parameter.slice(1)}: {' '}
                            {formatParameterValue(effect.parameters[parameter] || 0, template, parameter)}
                          </label>
                          <input
                            type="range"
                            min={range.min}
                            max={range.max}
                            step={range.step}
                            value={effect.parameters[parameter] || 0}
                            onChange={(e) => handleEffectParameterChange(effect.id, parameter, parseFloat(e.target.value))}
                            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                          />
                        </div>
                      ))}
                      
                      {/* Timing Controls for fade effects */}
                      {(effect.type === 'fade-in' || effect.type === 'fade-out') && (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">
                              Start Time: {effect.startTime.toFixed(1)}s
                            </label>
                            <input
                              type="range"
                              min="0"
                              max="10"
                              step="0.1"
                              value={effect.startTime}
                              onChange={(e) => handleEffectTimingChange(effect.id, 'startTime', parseFloat(e.target.value))}
                              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-gray-700 mb-1">
                              Duration: {effect.duration.toFixed(1)}s
                            </label>
                            <input
                              type="range"
                              min="0.1"
                              max="5"
                              step="0.1"
                              value={effect.duration}
                              onChange={(e) => handleEffectTimingChange(effect.id, 'duration', parseFloat(e.target.value))}
                              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                            />
                          </div>
                        </div>
                      )}
                      
                      {/* Effect Presets */}
                      <div className="flex flex-wrap gap-1">
                        {effect.type === 'brightness' && [
                          { label: 'Dark', value: 0.5 },
                          { label: 'Normal', value: 1 },
                          { label: 'Bright', value: 1.5 }
                        ].map(preset => (
                          <button
                            key={preset.label}
                            onClick={() => handleEffectParameterChange(effect.id, 'level', preset.value)}
                            className={`px-2 py-1 text-xs rounded transition-colors ${
                              Math.abs((effect.parameters.level || 1) - preset.value) < 0.01
                                ? 'bg-blue-500 text-white'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                        
                        {effect.type === 'contrast' && [
                          { label: 'Low', value: 0.5 },
                          { label: 'Normal', value: 1 },
                          { label: 'High', value: 1.5 }
                        ].map(preset => (
                          <button
                            key={preset.label}
                            onClick={() => handleEffectParameterChange(effect.id, 'level', preset.value)}
                            className={`px-2 py-1 text-xs rounded transition-colors ${
                              Math.abs((effect.parameters.level || 1) - preset.value) < 0.01
                                ? 'bg-blue-500 text-white'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                        
                        {effect.type === 'saturation' && [
                          { label: 'Grayscale', value: 0 },
                          { label: 'Muted', value: 0.5 },
                          { label: 'Normal', value: 1 },
                          { label: 'Vibrant', value: 1.5 }
                        ].map(preset => (
                          <button
                            key={preset.label}
                            onClick={() => handleEffectParameterChange(effect.id, 'level', preset.value)}
                            className={`px-2 py-1 text-xs rounded transition-colors ${
                              Math.abs((effect.parameters.level || 1) - preset.value) < 0.01
                                ? 'bg-blue-500 text-white'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                        
                        {effect.type === 'blur' && [
                          { label: 'Subtle', value: 2 },
                          { label: 'Medium', value: 5 },
                          { label: 'Strong', value: 10 }
                        ].map(preset => (
                          <button
                            key={preset.label}
                            onClick={() => handleEffectParameterChange(effect.id, 'intensity', preset.value)}
                            className={`px-2 py-1 text-xs rounded transition-colors ${
                              Math.abs((effect.parameters.intensity || 5) - preset.value) < 0.1
                                ? 'bg-blue-500 text-white'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Help Text */}
      <div className="text-xs text-gray-500 bg-purple-50 rounded p-2">
        <p className="mb-1">✨ <strong>Visual Effects:</strong></p>
        <ul className="space-y-1 ml-4">
          <li>• Effects are applied in the order they appear</li>
          <li>• Fade effects control timing within the clip</li>
          <li>• Color effects (brightness, contrast, saturation) are instant</li>
          <li>• Blur effect intensity is measured in pixels</li>
          <li>• Click effect headers to expand/collapse controls</li>
        </ul>
      </div>
    </div>
  )
}

export default VisualEffectsPanel