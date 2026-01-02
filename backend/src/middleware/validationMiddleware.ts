/**
 * Comprehensive Input Validation Middleware
 * 
 * Provides server-side validation for all API endpoints with immediate
 * feedback and prevention of invalid operations.
 */

import { Request, Response, NextFunction } from 'express'
import { ValidationError, YouTubeContentError, NetworkError } from '../types/validation'

export interface ValidationRule {
  field: string
  required?: boolean
  type?: 'string' | 'number' | 'boolean' | 'array' | 'object' | 'url' | 'email'
  minLength?: number
  maxLength?: number
  min?: number
  max?: number
  pattern?: RegExp
  custom?: (value: any) => string | null
  sanitize?: (value: any) => any
}

export interface ValidationSchema {
  body?: ValidationRule[]
  query?: ValidationRule[]
  params?: ValidationRule[]
}

/**
 * Creates validation middleware for request validation
 */
export function validateRequest(schema: ValidationSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    const errors: string[] = []
    const warnings: string[] = []

    // Validate body
    if (schema.body) {
      const bodyErrors = validateFields(req.body || {}, schema.body)
      errors.push(...bodyErrors.errors)
      warnings.push(...bodyErrors.warnings)
      
      // Apply sanitization
      req.body = sanitizeFields(req.body || {}, schema.body)
    }

    // Validate query parameters
    if (schema.query) {
      const queryErrors = validateFields(req.query || {}, schema.query)
      errors.push(...queryErrors.errors)
      warnings.push(...queryErrors.warnings)
      
      // Apply sanitization
      req.query = sanitizeFields(req.query || {}, schema.query)
    }

    // Validate URL parameters
    if (schema.params) {
      const paramErrors = validateFields(req.params || {}, schema.params)
      errors.push(...paramErrors.errors)
      warnings.push(...paramErrors.warnings)
      
      // Apply sanitization
      req.params = sanitizeFields(req.params || {}, schema.params)
    }

    if (errors.length > 0) {
      return res.status(400).json({
        error: 'Validation Error',
        message: 'Invalid input data',
        details: errors,
        warnings: warnings.length > 0 ? warnings : undefined
      })
    }

    // Attach warnings to response locals for optional inclusion
    if (warnings.length > 0) {
      res.locals.warnings = warnings
    }

    next()
  }
}

/**
 * Validates fields against rules
 */
function validateFields(data: any, rules: ValidationRule[]): { errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []

  for (const rule of rules) {
    const value = data[rule.field]
    const fieldName = rule.field.charAt(0).toUpperCase() + rule.field.slice(1)

    // Check required fields
    if (rule.required && (value === undefined || value === null || value === '')) {
      errors.push(`${fieldName} is required`)
      continue
    }

    // Skip validation if field is not provided and not required
    if (value === undefined || value === null) {
      continue
    }

    // Type validation
    if (rule.type) {
      const typeError = validateType(value, rule.type, fieldName)
      if (typeError) {
        errors.push(typeError)
        continue
      }
    }

    // String validations
    if (rule.type === 'string' && typeof value === 'string') {
      if (rule.minLength !== undefined && value.length < rule.minLength) {
        errors.push(`${fieldName} must be at least ${rule.minLength} characters long`)
      }
      
      if (rule.maxLength !== undefined && value.length > rule.maxLength) {
        errors.push(`${fieldName} cannot exceed ${rule.maxLength} characters`)
      }

      if (rule.pattern && !rule.pattern.test(value)) {
        errors.push(`${fieldName} format is invalid`)
      }

      // Warnings for string fields
      if (value.trim() !== value) {
        warnings.push(`${fieldName} has leading or trailing whitespace`)
      }

      if (rule.maxLength && value.length > rule.maxLength * 0.8) {
        warnings.push(`${fieldName} is approaching maximum length`)
      }
    }

    // Number validations
    if (rule.type === 'number' && typeof value === 'number') {
      if (rule.min !== undefined && value < rule.min) {
        errors.push(`${fieldName} must be at least ${rule.min}`)
      }
      
      if (rule.max !== undefined && value > rule.max) {
        errors.push(`${fieldName} cannot exceed ${rule.max}`)
      }

      // Warnings for number fields
      if (rule.max && value > rule.max * 0.9) {
        warnings.push(`${fieldName} is approaching maximum value`)
      }
    }

    // Array validations
    if (rule.type === 'array' && Array.isArray(value)) {
      if (rule.minLength !== undefined && value.length < rule.minLength) {
        errors.push(`${fieldName} must contain at least ${rule.minLength} items`)
      }
      
      if (rule.maxLength !== undefined && value.length > rule.maxLength) {
        errors.push(`${fieldName} cannot contain more than ${rule.maxLength} items`)
      }
    }

    // URL validation
    if (rule.type === 'url' && typeof value === 'string') {
      try {
        new URL(value)
      } catch {
        errors.push(`${fieldName} must be a valid URL`)
      }
    }

    // Email validation
    if (rule.type === 'email' && typeof value === 'string') {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailPattern.test(value)) {
        errors.push(`${fieldName} must be a valid email address`)
      }
    }

    // Custom validation
    if (rule.custom) {
      const customError = rule.custom(value)
      if (customError) {
        errors.push(`${fieldName}: ${customError}`)
      }
    }
  }

  return { errors, warnings }
}

/**
 * Validates value type
 */
function validateType(value: any, expectedType: string, fieldName: string): string | null {
  switch (expectedType) {
    case 'string':
      if (typeof value !== 'string') {
        return `${fieldName} must be a string`
      }
      break
    
    case 'number':
      if (typeof value !== 'number' || isNaN(value)) {
        return `${fieldName} must be a valid number`
      }
      break
    
    case 'boolean':
      if (typeof value !== 'boolean') {
        return `${fieldName} must be a boolean`
      }
      break
    
    case 'array':
      if (!Array.isArray(value)) {
        return `${fieldName} must be an array`
      }
      break
    
    case 'object':
      if (typeof value !== 'object' || Array.isArray(value) || value === null) {
        return `${fieldName} must be an object`
      }
      break
    
    case 'url':
      if (typeof value !== 'string') {
        return `${fieldName} must be a string URL`
      }
      break
    
    case 'email':
      if (typeof value !== 'string') {
        return `${fieldName} must be a string email`
      }
      break
  }

  return null
}

/**
 * Sanitizes fields according to rules
 */
function sanitizeFields(data: any, rules: ValidationRule[]): any {
  const sanitized = { ...data }

  for (const rule of rules) {
    const value = sanitized[rule.field]
    
    if (value === undefined || value === null) {
      continue
    }

    if (rule.sanitize) {
      sanitized[rule.field] = rule.sanitize(value)
    } else {
      // Default sanitization
      if (rule.type === 'string' && typeof value === 'string') {
        sanitized[rule.field] = value.trim()
      }
    }
  }

  return sanitized
}

/**
 * YouTube URL validation schema
 */
export const youtubeUrlSchema: ValidationSchema = {
  body: [
    {
      field: 'url',
      required: true,
      type: 'string',
      minLength: 10,
      maxLength: 500,
      pattern: /^https?:\/\/(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]+/,
      custom: (url: string) => {
        // Additional YouTube URL validation
        if (!url.includes('youtube.com') && !url.includes('youtu.be')) {
          return 'URL must be from YouTube'
        }
        
        // Check for suspicious patterns
        if (url.includes('javascript:') || url.includes('data:')) {
          return 'URL contains potentially dangerous content'
        }
        
        return null
      },
      sanitize: (url: string) => url.trim().toLowerCase()
    }
  ]
}

/**
 * Project validation schema
 */
export const projectSchema: ValidationSchema = {
  body: [
    {
      field: 'name',
      required: true,
      type: 'string',
      minLength: 2,
      maxLength: 100,
      pattern: /^[^<>:"/\\|?*\x00-\x1f]+$/,
      custom: (name: string) => {
        const reservedNames = ['CON', 'PRN', 'AUX', 'NUL', 'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9', 'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9']
        if (reservedNames.includes(name.toUpperCase())) {
          return 'cannot be a reserved system name'
        }
        return null
      },
      sanitize: (name: string) => name.trim().replace(/\s+/g, ' ')
    },
    {
      field: 'timelineData',
      required: false,
      type: 'object'
    },
    {
      field: 'exportSettings',
      required: false,
      type: 'object'
    }
  ]
}

/**
 * Export settings validation schema
 */
export const exportSettingsSchema: ValidationSchema = {
  body: [
    {
      field: 'resolution',
      required: false,
      type: 'string',
      custom: (resolution: string) => {
        const validResolutions = ['720p', '1080p', '4K']
        if (!validResolutions.includes(resolution)) {
          return `must be one of: ${validResolutions.join(', ')}`
        }
        return null
      }
    },
    {
      field: 'framerate',
      required: false,
      type: 'number',
      min: 1,
      max: 120
    },
    {
      field: 'bitrate',
      required: false,
      type: 'number',
      min: 100000, // 100 Kbps
      max: 50000000 // 50 Mbps
    },
    {
      field: 'format',
      required: false,
      type: 'string',
      custom: (format: string) => {
        const validFormats = ['mp4', 'webm']
        if (!validFormats.includes(format)) {
          return `must be one of: ${validFormats.join(', ')}`
        }
        return null
      }
    }
  ]
}

/**
 * Pagination validation schema
 */
export const paginationSchema: ValidationSchema = {
  query: [
    {
      field: 'limit',
      required: false,
      type: 'string',
      custom: (limit: string) => {
        const num = parseInt(limit)
        if (isNaN(num) || num < 1 || num > 100) {
          return 'must be a number between 1 and 100'
        }
        return null
      },
      sanitize: (limit: string) => Math.min(parseInt(limit) || 10, 100).toString()
    },
    {
      field: 'offset',
      required: false,
      type: 'string',
      custom: (offset: string) => {
        const num = parseInt(offset)
        if (isNaN(num) || num < 0) {
          return 'must be a non-negative number'
        }
        return null
      },
      sanitize: (offset: string) => Math.max(parseInt(offset) || 0, 0).toString()
    }
  ]
}

/**
 * ID parameter validation schema
 */
export const idParamSchema: ValidationSchema = {
  params: [
    {
      field: 'id',
      required: true,
      type: 'string',
      pattern: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      custom: (id: string) => {
        if (id.length !== 36) {
          return 'must be a valid UUID'
        }
        return null
      }
    }
  ]
}

/**
 * Error handling middleware for validation errors
 */
export function handleValidationError(
  error: Error,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (error instanceof ValidationError) {
    res.status(400).json({
      error: 'Validation Error',
      message: error.message,
      code: error.code,
      retryable: error.retryable
    })
    return
  }

  if (error instanceof YouTubeContentError) {
    res.status(400).json({
      error: 'YouTube Content Error',
      message: error.message,
      code: error.code,
      retryable: error.retryable
    })
    return
  }

  if (error instanceof NetworkError) {
    res.status(503).json({
      error: 'Network Error',
      message: error.message,
      code: error.code,
      retryable: error.retryable
    })
    return
  }

  // Pass other errors to default error handler
  next(error)
}

/**
 * Rate limiting validation
 */
export function validateRateLimit(maxRequests: number, windowMs: number) {
  const requests = new Map<string, { count: number; resetTime: number }>()

  return (req: Request, res: Response, next: NextFunction) => {
    const clientId = req.ip || 'unknown'
    const now = Date.now()
    
    const clientData = requests.get(clientId)
    
    if (!clientData || now > clientData.resetTime) {
      // Reset or initialize
      requests.set(clientId, {
        count: 1,
        resetTime: now + windowMs
      })
      next()
      return
    }

    if (clientData.count >= maxRequests) {
      res.status(429).json({
        error: 'Rate Limit Exceeded',
        message: `Too many requests. Maximum ${maxRequests} requests per ${windowMs / 1000} seconds.`,
        retryAfter: Math.ceil((clientData.resetTime - now) / 1000)
      })
      return
    }

    clientData.count++
    next()
  }
}

/**
 * Content-Type validation middleware
 */
export function validateContentType(expectedTypes: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const contentType = req.get('Content-Type')
    
    if (!contentType) {
      res.status(400).json({
        error: 'Missing Content-Type',
        message: 'Content-Type header is required'
      })
      return
    }

    const isValidType = expectedTypes.some(type => 
      contentType.toLowerCase().includes(type.toLowerCase())
    )

    if (!isValidType) {
      res.status(415).json({
        error: 'Unsupported Media Type',
        message: `Content-Type must be one of: ${expectedTypes.join(', ')}`
      })
      return
    }

    next()
  }
}

/**
 * Request size validation middleware
 */
export function validateRequestSize(maxSizeBytes: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const contentLength = req.get('Content-Length')
    
    if (contentLength && parseInt(contentLength) > maxSizeBytes) {
      res.status(413).json({
        error: 'Request Too Large',
        message: `Request size cannot exceed ${Math.round(maxSizeBytes / 1024 / 1024)}MB`
      })
      return
    }

    next()
  }
}