import axios from 'axios'
import { MediaInfo } from '../types'

const API_BASE_URL = '/api'

export interface MediaValidationResult {
  isValid: boolean
  mediaInfo?: MediaInfo
  error?: string
}

export class MediaService {
  static async validateYouTubeUrl(url: string): Promise<MediaValidationResult> {
    try {
      // First validate the URL format
      const validateResponse = await axios.post(`${API_BASE_URL}/media/validate`, { url })
      
      if (!validateResponse.data.valid || !validateResponse.data.accessible) {
        return {
          isValid: false,
          error: validateResponse.data.accessibilityError || 'URL is not accessible'
        }
      }

      // Then extract metadata
      const metadataResponse = await axios.post(`${API_BASE_URL}/media/metadata`, { url })
      
      if (metadataResponse.data.success && metadataResponse.data.metadata) {
        return {
          isValid: true,
          mediaInfo: metadataResponse.data.metadata
        }
      } else {
        return {
          isValid: false,
          error: 'Failed to extract video metadata'
        }
      }
    } catch (error: any) {
      console.error('MediaService validation error:', error)
      return {
        isValid: false,
        error: error.response?.data?.error || error.response?.data?.message || 'Failed to validate YouTube URL'
      }
    }
  }

  static async validateMultipleUrls(urls: string[]): Promise<MediaValidationResult[]> {
    try {
      const response = await axios.post(`${API_BASE_URL}/media/batch`, { urls })
      
      if (response.data.success && response.data.results) {
        return response.data.results.map((result: any) => {
          if (result.success && result.metadata) {
            return {
              isValid: true,
              mediaInfo: result.metadata
            }
          } else {
            return {
              isValid: false,
              error: result.error || 'Failed to validate URL'
            }
          }
        })
      } else {
        return urls.map(() => ({
          isValid: false,
          error: 'Batch validation failed'
        }))
      }
    } catch (error: any) {
      console.error('MediaService batch validation error:', error)
      return urls.map(() => ({
        isValid: false,
        error: error.response?.data?.error || error.response?.data?.message || 'Failed to validate URLs'
      }))
    }
  }

  static isYouTubeUrl(url: string): boolean {
    const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]+/
    return youtubeRegex.test(url)
  }

  static extractVideoId(url: string): string | null {
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
      /youtube\.com\/v\/([^&\n?#]+)/
    ]
    
    for (const pattern of patterns) {
      const match = url.match(pattern)
      if (match) {
        return match[1]
      }
    }
    
    return null
  }

  static getThumbnailUrl(videoId: string, quality: 'default' | 'medium' | 'high' | 'maxres' = 'medium'): string {
    return `https://img.youtube.com/vi/${videoId}/${quality}default.jpg`
  }
}