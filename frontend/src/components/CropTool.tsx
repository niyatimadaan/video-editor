import React, { useState, useCallback, useRef, useEffect } from 'react'
import { CropArea } from '../types/timeline'

interface CropToolProps {
  videoWidth: number
  videoHeight: number
  initialCrop?: CropArea
  onCropChange: (crop: CropArea) => void
  onCropComplete?: (crop: CropArea) => void
  className?: string
}

const CropTool: React.FC<CropToolProps> = ({
  videoWidth,
  videoHeight,
  initialCrop,
  onCropChange,
  onCropComplete,
  className = ''
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isResizing, setIsResizing] = useState(false)
  const [resizeHandle, setResizeHandle] = useState<string | null>(null)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [cropStart, setCropStart] = useState<CropArea>({ x: 0, y: 0, width: 0, height: 0 })

  // Initialize crop area
  const [crop, setCrop] = useState<CropArea>(
    initialCrop || {
      x: videoWidth * 0.1,
      y: videoHeight * 0.1,
      width: videoWidth * 0.8,
      height: videoHeight * 0.8
    }
  )

  // Update crop when initialCrop changes
  useEffect(() => {
    if (initialCrop) {
      setCrop(initialCrop)
    }
  }, [initialCrop])

  // Constrain crop area to video bounds
  const constrainCrop = useCallback((newCrop: CropArea): CropArea => {
    return {
      x: Math.max(0, Math.min(newCrop.x, videoWidth - newCrop.width)),
      y: Math.max(0, Math.min(newCrop.y, videoHeight - newCrop.height)),
      width: Math.max(20, Math.min(newCrop.width, videoWidth - newCrop.x)),
      height: Math.max(20, Math.min(newCrop.height, videoHeight - newCrop.y))
    }
  }, [videoWidth, videoHeight])

  // Handle crop area drag start
  const handleDragStart = useCallback((e: React.MouseEvent) => {
    if (!containerRef.current) return
    
    e.preventDefault()
    e.stopPropagation()
    
    const rect = containerRef.current.getBoundingClientRect()
    const scaleX = videoWidth / rect.width
    const scaleY = videoHeight / rect.height
    
    setIsDragging(true)
    setDragStart({
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    })
    setCropStart(crop)
  }, [crop, videoWidth, videoHeight])

  // Handle resize handle drag start
  const handleResizeStart = useCallback((e: React.MouseEvent, handle: string) => {
    if (!containerRef.current) return
    
    e.preventDefault()
    e.stopPropagation()
    
    const rect = containerRef.current.getBoundingClientRect()
    const scaleX = videoWidth / rect.width
    const scaleY = videoHeight / rect.height
    
    setIsResizing(true)
    setResizeHandle(handle)
    setDragStart({
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    })
    setCropStart(crop)
  }, [crop, videoWidth, videoHeight])

  // Handle mouse move during drag or resize
  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!containerRef.current || (!isDragging && !isResizing)) return
    
    const rect = containerRef.current.getBoundingClientRect()
    const scaleX = videoWidth / rect.width
    const scaleY = videoHeight / rect.height
    
    const currentX = (e.clientX - rect.left) * scaleX
    const currentY = (e.clientY - rect.top) * scaleY
    const deltaX = currentX - dragStart.x
    const deltaY = currentY - dragStart.y
    
    let newCrop: CropArea
    
    if (isDragging) {
      // Move the entire crop area
      newCrop = {
        x: cropStart.x + deltaX,
        y: cropStart.y + deltaY,
        width: cropStart.width,
        height: cropStart.height
      }
    } else if (isResizing && resizeHandle) {
      // Resize based on handle
      newCrop = { ...cropStart }
      
      switch (resizeHandle) {
        case 'nw':
          newCrop.x = cropStart.x + deltaX
          newCrop.y = cropStart.y + deltaY
          newCrop.width = cropStart.width - deltaX
          newCrop.height = cropStart.height - deltaY
          break
        case 'n':
          newCrop.y = cropStart.y + deltaY
          newCrop.height = cropStart.height - deltaY
          break
        case 'ne':
          newCrop.y = cropStart.y + deltaY
          newCrop.width = cropStart.width + deltaX
          newCrop.height = cropStart.height - deltaY
          break
        case 'e':
          newCrop.width = cropStart.width + deltaX
          break
        case 'se':
          newCrop.width = cropStart.width + deltaX
          newCrop.height = cropStart.height + deltaY
          break
        case 's':
          newCrop.height = cropStart.height + deltaY
          break
        case 'sw':
          newCrop.x = cropStart.x + deltaX
          newCrop.width = cropStart.width - deltaX
          newCrop.height = cropStart.height + deltaY
          break
        case 'w':
          newCrop.x = cropStart.x + deltaX
          newCrop.width = cropStart.width - deltaX
          break
      }
    } else {
      return
    }
    
    const constrainedCrop = constrainCrop(newCrop)
    setCrop(constrainedCrop)
    onCropChange(constrainedCrop)
  }, [isDragging, isResizing, resizeHandle, dragStart, cropStart, constrainCrop, onCropChange, videoWidth, videoHeight])

  // Handle mouse up
  const handleMouseUp = useCallback(() => {
    if (isDragging || isResizing) {
      onCropComplete?.(crop)
    }
    
    setIsDragging(false)
    setIsResizing(false)
    setResizeHandle(null)
  }, [isDragging, isResizing, crop, onCropComplete])

  // Add global mouse event listeners
  useEffect(() => {
    if (isDragging || isResizing) {
      document.addEventListener('mousemove', handleMouseMove)
      document.addEventListener('mouseup', handleMouseUp)
      
      return () => {
        document.removeEventListener('mousemove', handleMouseMove)
        document.removeEventListener('mouseup', handleMouseUp)
      }
    }
  }, [isDragging, isResizing, handleMouseMove, handleMouseUp])

  // Calculate crop area styles as percentages
  const cropStyle = {
    left: `${(crop.x / videoWidth) * 100}%`,
    top: `${(crop.y / videoHeight) * 100}%`,
    width: `${(crop.width / videoWidth) * 100}%`,
    height: `${(crop.height / videoHeight) * 100}%`
  }

  // Render resize handles
  const renderResizeHandles = () => {
    const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
    
    return handles.map(handle => {
      let positionClass = ''
      let cursorClass = ''
      
      switch (handle) {
        case 'nw':
          positionClass = '-top-1 -left-1'
          cursorClass = 'cursor-nw-resize'
          break
        case 'n':
          positionClass = '-top-1 left-1/2 transform -translate-x-1/2'
          cursorClass = 'cursor-n-resize'
          break
        case 'ne':
          positionClass = '-top-1 -right-1'
          cursorClass = 'cursor-ne-resize'
          break
        case 'e':
          positionClass = 'top-1/2 -right-1 transform -translate-y-1/2'
          cursorClass = 'cursor-e-resize'
          break
        case 'se':
          positionClass = '-bottom-1 -right-1'
          cursorClass = 'cursor-se-resize'
          break
        case 's':
          positionClass = '-bottom-1 left-1/2 transform -translate-x-1/2'
          cursorClass = 'cursor-s-resize'
          break
        case 'sw':
          positionClass = '-bottom-1 -left-1'
          cursorClass = 'cursor-sw-resize'
          break
        case 'w':
          positionClass = 'top-1/2 -left-1 transform -translate-y-1/2'
          cursorClass = 'cursor-w-resize'
          break
      }
      
      return (
        <div
          key={handle}
          className={`absolute w-4 h-4 bg-white border-2 border-blue-500 rounded-sm ${positionClass} ${cursorClass} hover:bg-blue-100 hover:scale-125 transition-all shadow-md z-10`}
          onMouseDown={(e) => handleResizeStart(e, handle)}
        />
      )
    })
  }

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full bg-black ${className}`}
      style={{ aspectRatio: `${videoWidth}/${videoHeight}` }}
    >
      {/* Overlay to darken non-cropped areas */}
      <div className="absolute inset-0 bg-black bg-opacity-60 pointer-events-none" />
      
      {/* Crop area */}
      <div
        className={`absolute border-2 border-blue-500 bg-transparent ${isDragging ? 'cursor-grabbing' : 'cursor-move'} shadow-xl`}
        style={cropStyle}
        onMouseDown={handleDragStart}
      >
        {/* Clear area inside crop */}
        <div className="absolute inset-0 bg-white bg-opacity-0" />
        
        {/* Crop area border highlight */}
        <div className="absolute inset-0 border-2 border-dashed border-white opacity-90 pointer-events-none" />
        
        {/* Resize handles */}
        {renderResizeHandles()}
        
        {/* Crop info overlay */}
        <div className="absolute -top-8 left-0 bg-blue-600 text-white text-xs px-3 py-1.5 rounded shadow-lg whitespace-nowrap pointer-events-none font-medium">
          {Math.round(crop.width)} × {Math.round(crop.height)}
        </div>
      </div>
      
      {/* Grid lines for better alignment */}
      <div className="absolute inset-0 pointer-events-none">
        {/* Rule of thirds grid */}
        <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-30">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="border border-white border-opacity-50" />
          ))}
        </div>
      </div>
    </div>
  )
}

export default CropTool