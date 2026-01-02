import { ExportSettings, ExportJob } from '../types'

const API_BASE_URL = '/api'

export class ExportService {
  /**
   * Start export for a project
   */
  static async startExport(
    projectId: string,
    exportSettings?: ExportSettings
  ): Promise<{ jobId: string; status: string; progress: number; message: string }> {
    const response = await fetch(`${API_BASE_URL}/projects/${projectId}/export`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        userId: 'default-user',
        exportSettings
      })
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.message || 'Failed to start export')
    }

    return response.json()
  }

  /**
   * Get export job status
   */
  static async getExportStatus(
    projectId: string,
    jobId?: string
  ): Promise<ExportJob> {
    const url = jobId
      ? `${API_BASE_URL}/projects/${projectId}/export/status?jobId=${jobId}`
      : `${API_BASE_URL}/projects/${projectId}/export/status`

    const response = await fetch(url)

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.message || 'Failed to get export status')
    }

    return response.json()
  }

  /**
   * Poll export status until completion
   */
  static async pollExportStatus(
    projectId: string,
    jobId: string,
    onProgress?: (progress: number, status: string) => void
  ): Promise<ExportJob> {
    return new Promise((resolve, reject) => {
      const pollInterval = setInterval(async () => {
        try {
          const status = await this.getExportStatus(projectId, jobId)
          
          if (onProgress) {
            onProgress(status.progress, status.status)
          }

          if (status.status === 'completed') {
            clearInterval(pollInterval)
            resolve(status)
          } else if (status.status === 'failed') {
            clearInterval(pollInterval)
            reject(new Error(status.error || 'Export failed'))
          }
        } catch (error) {
          clearInterval(pollInterval)
          reject(error)
        }
      }, 2000) // Poll every 2 seconds
    })
  }

  /**
   * Download completed export
   */
  static async downloadExport(jobId: string): Promise<void> {
    const url = `${API_BASE_URL}/exports/download/${jobId}`
    
    // Open in new tab to trigger download
    window.open(url, '_blank')
  }

  /**
   * Get download info without downloading
   */
  static async getDownloadInfo(jobId: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/exports/info/${jobId}`)

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.message || 'Failed to get download info')
    }

    return response.json()
  }

  /**
   * Cancel export job
   */
  static async cancelExport(projectId: string, jobId: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/projects/${projectId}/export/${jobId}`, {
      method: 'DELETE'
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.message || 'Failed to cancel export')
    }
  }
}
