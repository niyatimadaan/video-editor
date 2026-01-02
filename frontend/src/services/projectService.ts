import axios from 'axios'
import { Project, ExportSettings, ExportJob } from '../types'

const API_BASE_URL = '/api'

export class ProjectService {
  static async createProject(name: string): Promise<Project> {
    try {
      const response = await axios.post(`${API_BASE_URL}/projects`, { name })
      return {
        ...response.data,
        createdAt: new Date(response.data.createdAt),
        updatedAt: new Date(response.data.updatedAt)
      }
    } catch (error) {
      console.error('Error creating project:', error)
      throw new Error('Failed to create project. Please try again.')
    }
  }

  static async getProjects(): Promise<Project[]> {
    try {
      const response = await axios.get(`${API_BASE_URL}/projects`)
      
      // Handle the response structure from the backend
      const projects = response.data.projects || response.data
      
      return projects.map((project: any) => ({
        ...project,
        createdAt: new Date(project.createdAt),
        updatedAt: new Date(project.updatedAt)
      }))
    } catch (error) {
      console.error('Error fetching projects:', error)
      throw new Error('Failed to load projects. Please try again.')
    }
  }

  static async getProject(id: string): Promise<Project> {
    try {
      const response = await axios.get(`${API_BASE_URL}/projects/${id}`)
      return {
        ...response.data,
        createdAt: new Date(response.data.createdAt),
        updatedAt: new Date(response.data.updatedAt)
      }
    } catch (error) {
      console.error('Error fetching project:', error)
      throw new Error('Failed to load project. Please try again.')
    }
  }

  static async updateProject(id: string, updates: Partial<Project>): Promise<Project> {
    try {
      const response = await axios.put(`${API_BASE_URL}/projects/${id}`, updates)
      return {
        ...response.data,
        createdAt: new Date(response.data.createdAt),
        updatedAt: new Date(response.data.updatedAt)
      }
    } catch (error) {
      console.error('Error updating project:', error)
      throw new Error('Failed to save project. Please try again.')
    }
  }

  static async deleteProject(id: string): Promise<void> {
    try {
      await axios.delete(`${API_BASE_URL}/projects/${id}`)
    } catch (error) {
      console.error('Error deleting project:', error)
      throw new Error('Failed to delete project. Please try again.')
    }
  }

  static async exportProject(id: string, settings: ExportSettings): Promise<ExportJob> {
    const response = await axios.post(`${API_BASE_URL}/projects/${id}/export`, settings)
    return response.data
  }

  static async getExportStatus(jobId: string): Promise<ExportJob> {
    const response = await axios.get(`${API_BASE_URL}/export/${jobId}/status`)
    return response.data
  }
}