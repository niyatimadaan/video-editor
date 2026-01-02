import express, { Request, Response, NextFunction } from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import mediaRoutes from './routes/mediaRoutes'
import projectRoutes from './routes/projectRoutes'
import exportRoutes from './routes/exportRoutes'
import performanceRoutes from './routes/performance'
import { errorHandler, notFoundHandler, timeoutHandler } from './middleware/errorHandler'
import { errorLoggingService } from './services/errorLoggingService'
const historyManager = require('./services/historyManager').default

dotenv.config()

const app = express()
const PORT = process.env.PORT || 3001

// Middleware
app.use(cors({
  origin: [
    'http://localhost:3000',
    'http://localhost:3001'
  ],
  credentials: true
}))
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))

// Request logging middleware with error context
app.use((req: Request, res: Response, next: NextFunction) => {
  const timestamp = new Date().toISOString()
  const requestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`
  
  // Add request ID to headers for tracking
  req.headers['x-request-id'] = requestId
  
  console.log(`${timestamp} - ${req.method} ${req.path} [${requestId}]`)
  
  // Log request context for debugging
  errorLoggingService.logInfo(
    `Request: ${req.method} ${req.path}`,
    {
      requestId,
      userAgent: req.headers['user-agent'],
      ip: req.ip || req.connection.remoteAddress,
      operation: `${req.method} ${req.path}`
    },
    'REQUEST_LOG'
  )
  
  next()
})

// Health check endpoint with enhanced error handling
app.get('/api/health', (req, res) => {
  try {
    // Basic health check with system status
    const healthStatus = {
      status: 'ok',
      message: 'YouTube Video Editor API is running',
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      uptime: process.uptime(),
      memory: process.memoryUsage()
    }
    
    errorLoggingService.logInfo(
      'Health check successful',
      {
        operation: 'health_check',
        additionalData: healthStatus
      },
      'HEALTH_CHECK_SUCCESS'
    )
    
    res.json(healthStatus)
  } catch (error) {
    const userFriendlyError = errorLoggingService.logError(
      error instanceof Error ? error : new Error('Health check failed'),
      { operation: 'health_check' },
      'HEALTH_CHECK_ERROR',
      'system'
    )
    
    res.status(500).json({
      status: 'error',
      message: userFriendlyError.message,
      code: userFriendlyError.code,
      timestamp: new Date().toISOString()
    })
  }
})

// API Routes
app.use('/api/media', mediaRoutes)
app.use('/api/projects', projectRoutes)
app.use('/api/exports', exportRoutes)
app.use('/api/performance', performanceRoutes)

// Enhanced 404 handler
app.use('*', notFoundHandler)

// Enhanced global error handler
app.use(errorHandler)

// Initialize history manager cleanup scheduler
// Note: Cleanup scheduler is now initialized when the module is loaded

// Graceful shutdown handler with enhanced logging
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, flushing pending saves...')
  errorLoggingService.logInfo(
    'Server shutdown initiated (SIGTERM)',
    { operation: 'server_shutdown' },
    'SERVER_SHUTDOWN'
  )
  
  try {
    await historyManager.flushPendingSaves()
    errorLoggingService.logInfo(
      'Pending saves flushed successfully',
      { operation: 'server_shutdown' },
      'SHUTDOWN_SUCCESS'
    )
  } catch (error) {
    errorLoggingService.logError(
      error instanceof Error ? error : new Error('Shutdown error'),
      { operation: 'server_shutdown' },
      'SHUTDOWN_ERROR',
      'system'
    )
  }
  
  process.exit(0)
})

process.on('SIGINT', async () => {
  console.log('SIGINT received, flushing pending saves...')
  errorLoggingService.logInfo(
    'Server shutdown initiated (SIGINT)',
    { operation: 'server_shutdown' },
    'SERVER_SHUTDOWN'
  )
  
  try {
    await historyManager.flushPendingSaves()
    errorLoggingService.logInfo(
      'Pending saves flushed successfully',
      { operation: 'server_shutdown' },
      'SHUTDOWN_SUCCESS'
    )
  } catch (error) {
    errorLoggingService.logError(
      error instanceof Error ? error : new Error('Shutdown error'),
      { operation: 'server_shutdown' },
      'SHUTDOWN_ERROR',
      'system'
    )
  }
  
  process.exit(0)
})

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  errorLoggingService.logError(
    error,
    { operation: 'uncaught_exception' },
    'UNCAUGHT_EXCEPTION',
    'system'
  )
  
  console.error('Uncaught Exception:', error)
  process.exit(1)
})

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  const error = reason instanceof Error ? reason : new Error(String(reason))
  errorLoggingService.logError(
    error,
    { 
      operation: 'unhandled_rejection',
      additionalData: { promise: promise.toString() }
    },
    'UNHANDLED_REJECTION',
    'system'
  )
  
  console.error('Unhandled Rejection at:', promise, 'reason:', reason)
  process.exit(1)
})

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`)
  console.log('History manager cleanup scheduler initialized')
  
  errorLoggingService.logInfo(
    `Server started successfully on port ${PORT}`,
    {
      operation: 'server_start',
      additionalData: {
        port: PORT,
        environment: process.env.NODE_ENV || 'development',
        nodeVersion: process.version,
        platform: process.platform
      }
    },
    'SERVER_START'
  )
})

export default app