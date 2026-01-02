import React, { useState, useEffect, useCallback } from 'react'
import { validateProjectName, ValidationDebouncer } from '../utils/inputValidation'
import { useLoadingState } from '../utils/loadingStates'
import LoadingIndicator, { InlineSpinner } from './LoadingIndicator'

interface ProjectModalProps {
  isOpen: boolean
  onClose: () => void
  onCreateProject: (name: string) => void
  isLoading?: boolean
}

const ProjectModal: React.FC<ProjectModalProps> = ({ 
  isOpen, 
  onClose, 
  onCreateProject, 
  isLoading = false 
}) => {
  const [projectName, setProjectName] = useState('')
  const [nameValidation, setNameValidation] = useState<{ isValid: boolean; error?: string; warning?: string } | null>(null)
  const [debouncer] = useState(() => new ValidationDebouncer())
  
  // Loading state for project creation
  const creationLoading = useLoadingState('project-creation')

  // Cleanup debouncer on unmount
  useEffect(() => {
    return () => {
      debouncer.clear()
    }
  }, [debouncer])

  // Real-time name validation with debouncing
  const handleNameChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newName = e.target.value
    setProjectName(newName)

    if (!newName.trim()) {
      setNameValidation(null)
      return
    }

    // Debounced validation
    debouncer.validate(
      'project-name',
      newName,
      validateProjectName,
      (result) => {
        setNameValidation(result)
      },
      300
    )
  }, [debouncer])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    
    const trimmedName = projectName.trim()
    
    // Final validation before submission
    const validation = validateProjectName(trimmedName)
    if (!validation.isValid) {
      setNameValidation(validation)
      return
    }

    // Start loading state
    creationLoading.startLoading('saving-project', 'Creating project...', 3000)
    
    onCreateProject(trimmedName)
  }

  const handleClose = () => {
    setProjectName('')
    setNameValidation(null)
    debouncer.clear()
    creationLoading.cancelLoading()
    onClose()
  }

  // Update loading state when external isLoading changes
  useEffect(() => {
    if (isLoading && !creationLoading.isLoading) {
      creationLoading.startLoading('saving-project', 'Creating project...', 3000)
    } else if (!isLoading && creationLoading.isLoading) {
      creationLoading.completeLoading('Project created successfully')
    }
  }, [isLoading, creationLoading])

  // Keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        handleClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  // Determine validation state
  const hasNameError = nameValidation && !nameValidation.isValid
  const hasNameWarning = nameValidation && nameValidation.isValid && nameValidation.warning
  const canSubmit = projectName.trim() && nameValidation?.isValid && !isLoading && !creationLoading.isLoading

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">
              Create New Project
            </h2>
            
            {/* Loading indicator */}
            {(isLoading || creationLoading.isLoading) && (
              <div className="flex items-center space-x-2 text-sm text-gray-600">
                <InlineSpinner size="sm" />
                <span>Creating...</span>
              </div>
            )}
          </div>
        </div>
        
        <form onSubmit={handleSubmit} className="px-6 py-4">
          <div className="mb-4">
            <label htmlFor="projectName" className="block text-sm font-medium text-gray-700 mb-2">
              Project Name
            </label>
            <div className="relative">
              <input
                type="text"
                id="projectName"
                value={projectName}
                onChange={handleNameChange}
                placeholder="Enter project name..."
                disabled={isLoading || creationLoading.isLoading}
                className={`
                  w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2
                  ${hasNameError 
                    ? 'border-red-300 focus:border-red-500 focus:ring-red-500' 
                    : hasNameWarning
                      ? 'border-yellow-300 focus:border-yellow-500 focus:ring-yellow-500'
                      : nameValidation?.isValid
                        ? 'border-green-300 focus:border-green-500 focus:ring-green-500'
                        : 'border-gray-300 focus:border-blue-500 focus:ring-blue-500'
                  }
                  disabled:opacity-50 disabled:cursor-not-allowed
                `}
                autoFocus
                maxLength={100}
              />
              
              {/* Validation status indicator */}
              <div className="absolute inset-y-0 right-0 flex items-center pr-3">
                {nameValidation?.isValid && (
                  <svg className="w-4 h-4 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                )}
                {hasNameError && (
                  <svg className="w-4 h-4 text-red-500" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                )}
                {hasNameWarning && (
                  <svg className="w-4 h-4 text-yellow-500" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                )}
              </div>
            </div>
            
            {/* Character count */}
            <div className="flex justify-between items-center mt-1">
              <div>
                {/* Validation Messages */}
                {hasNameError && (
                  <p className="text-sm text-red-600 flex items-center">
                    <svg className="w-4 h-4 mr-1 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                    {nameValidation?.error}
                  </p>
                )}
                
                {hasNameWarning && (
                  <p className="text-sm text-yellow-600 flex items-center">
                    <svg className="w-4 h-4 mr-1 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                    {nameValidation?.warning}
                  </p>
                )}
              </div>
              
              <span className={`text-xs ${projectName.length > 80 ? 'text-yellow-600' : 'text-gray-500'}`}>
                {projectName.length}/100
              </span>
            </div>
          </div>

          {/* Loading indicator for project creation */}
          {creationLoading.isLoading && (
            <div className="mb-4">
              <LoadingIndicator
                state={creationLoading.state}
                size="small"
                showProgress={true}
                showMessage={true}
                showTimeRemaining={true}
              />
            </div>
          )}
          
          <div className="flex justify-end space-x-3">
            <button
              type="button"
              onClick={handleClose}
              disabled={isLoading || creationLoading.isLoading}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isLoading || creationLoading.isLoading ? (
                <div className="flex items-center space-x-2">
                  <InlineSpinner size="xs" />
                  <span>Creating...</span>
                </div>
              ) : (
                'Create Project'
              )}
            </button>
          </div>
        </form>

        {/* Help text */}
        <div className="px-6 pb-4 text-xs text-gray-500">
          <p>Tips for project names:</p>
          <ul className="list-disc list-inside mt-1 space-y-1">
            <li>Use descriptive names that help you identify the project later</li>
            <li>Avoid special characters like &lt; &gt; : " / \ | ? *</li>
            <li>Keep it under 100 characters for best compatibility</li>
          </ul>
          
          {/* Keyboard shortcuts */}
          <div className="mt-2 pt-2 border-t border-gray-200">
            <p className="mb-1">Keyboard shortcuts:</p>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center">
                <kbd className="px-1 py-0.5 bg-gray-100 rounded text-xs">Enter</kbd>
                <span className="ml-1">Create project</span>
              </span>
              <span className="inline-flex items-center">
                <kbd className="px-1 py-0.5 bg-gray-100 rounded text-xs">Esc</kbd>
                <span className="ml-1">Cancel</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ProjectModal