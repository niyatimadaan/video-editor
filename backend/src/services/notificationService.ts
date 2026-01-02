/**
 * Notification Service
 * 
 * Handles user notifications for project deletion thresholds and other events.
 * 
 * Requirements: 7.5
 */

import { Project } from '../types';

interface NotificationPreferences {
  email?: string;
  enableEmailNotifications: boolean;
  enableInAppNotifications: boolean;
  notificationDays: number; // Days before deletion to notify
}

interface NotificationData {
  userId: string;
  projects: Project[];
  daysUntilDeletion: number[];
}

export class NotificationService {
  private readonly DEFAULT_NOTIFICATION_DAYS = 25;

  /**
   * Send deletion threshold notifications to users
   * Requirements: 7.5
   */
  async sendDeletionThresholdNotifications(
    userId: string,
    projects: Project[],
    preferences?: NotificationPreferences
  ): Promise<void> {
    if (!projects.length) {
      return;
    }

    const notificationData = this.prepareNotificationData(userId, projects);

    // Send in-app notification (always enabled)
    await this.sendInAppNotification(notificationData);

    // Send email notification if enabled and email provided
    if (preferences?.enableEmailNotifications && preferences.email) {
      await this.sendEmailNotification(notificationData, preferences.email);
    }

    console.log(`Sent deletion threshold notifications to user ${userId} for ${projects.length} projects`);
  }

  /**
   * Prepare notification data with calculated days until deletion
   */
  private prepareNotificationData(userId: string, projects: Project[]): NotificationData {
    const daysUntilDeletion = projects.map(project => {
      const daysSinceUpdate = Math.floor((Date.now() - project.updatedAt.getTime()) / (1000 * 60 * 60 * 24));
      return Math.max(0, 30 - daysSinceUpdate);
    });

    return {
      userId,
      projects,
      daysUntilDeletion
    };
  }

  /**
   * Send in-app notification (stored in database for user to see)
   */
  private async sendInAppNotification(data: NotificationData): Promise<void> {
    // In a real application, you would store this in a notifications table
    // For now, we'll just log it
    const message = this.generateNotificationMessage(data);
    
    console.log(`In-app notification for user ${data.userId}: ${message}`);
    
    // TODO: Store in database notifications table
    // await prisma.notification.create({
    //   data: {
    //     userId: data.userId,
    //     type: 'deletion_threshold',
    //     message,
    //     createdAt: new Date(),
    //     read: false
    //   }
    // });
  }

  /**
   * Send email notification (mock implementation)
   */
  private async sendEmailNotification(data: NotificationData, email: string): Promise<void> {
    const subject = 'Projects Approaching Deletion - YouTube Video Editor';
    const message = this.generateEmailMessage(data);

    // Mock email sending - in production, use a service like SendGrid, AWS SES, etc.
    console.log(`Email notification sent to ${email}:`);
    console.log(`Subject: ${subject}`);
    console.log(`Message: ${message}`);

    // TODO: Implement actual email sending
    // await emailService.send({
    //   to: email,
    //   subject,
    //   html: this.generateEmailHTML(data)
    // });
  }

  /**
   * Generate notification message text
   */
  private generateNotificationMessage(data: NotificationData): string {
    const projectCount = data.projects.length;
    const minDays = Math.min(...data.daysUntilDeletion);

    if (projectCount === 1) {
      return `Your project "${data.projects[0].name}" will be automatically deleted in ${minDays} days. Save it with a custom name to preserve it.`;
    } else {
      return `You have ${projectCount} projects that will be automatically deleted in ${minDays}-${Math.max(...data.daysUntilDeletion)} days. Save them with custom names to preserve them.`;
    }
  }

  /**
   * Generate email message content
   */
  private generateEmailMessage(data: NotificationData): string {
    let message = `Hello,\n\nThis is a reminder that you have projects in your YouTube Video Editor account that are approaching automatic deletion:\n\n`;

    data.projects.forEach((project, index) => {
      const days = data.daysUntilDeletion[index];
      message += `• "${project.name}" - will be deleted in ${days} days\n`;
    });

    message += `\nTo preserve these projects, please log in and save them with custom names. Projects with custom names are never automatically deleted.\n\n`;
    message += `Best regards,\nYouTube Video Editor Team`;

    return message;
  }

  /**
   * Generate HTML email content
   */
  private generateEmailHTML(data: NotificationData): string {
    let html = `
      <html>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
          <h2 style="color: #e74c3c;">Projects Approaching Deletion</h2>
          <p>Hello,</p>
          <p>This is a reminder that you have projects in your YouTube Video Editor account that are approaching automatic deletion:</p>
          <ul style="background-color: #f8f9fa; padding: 15px; border-left: 4px solid #e74c3c;">
    `;

    data.projects.forEach((project, index) => {
      const days = data.daysUntilDeletion[index];
      html += `<li><strong>"${project.name}"</strong> - will be deleted in <strong>${days} days</strong></li>`;
    });

    html += `
          </ul>
          <p><strong>To preserve these projects:</strong></p>
          <ol>
            <li>Log in to your YouTube Video Editor account</li>
            <li>Open each project and save it with a custom name</li>
            <li>Projects with custom names are never automatically deleted</li>
          </ol>
          <p style="margin-top: 30px;">
            <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}" 
               style="background-color: #3498db; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">
              Open YouTube Video Editor
            </a>
          </p>
          <p style="margin-top: 30px; font-size: 12px; color: #666;">
            Best regards,<br>
            YouTube Video Editor Team
          </p>
        </body>
      </html>
    `;

    return html;
  }

  /**
   * Check and send notifications for all users (called by scheduler)
   */
  async checkAndSendAllNotifications(): Promise<void> {
    try {
      console.log('Starting notification check for all users...');
      
      // In a real application, you would:
      // 1. Get all users who have projects approaching deletion
      // 2. Get their notification preferences
      // 3. Send appropriate notifications
      
      // For now, this is a placeholder
      console.log('Notification check completed');
    } catch (error) {
      console.error('Error during notification check:', error);
    }
  }

  /**
   * Get notification preferences for a user
   */
  async getUserNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    // In a real application, this would come from the database
    // For now, return default preferences
    return {
      enableEmailNotifications: false, // Default to false until user sets up email
      enableInAppNotifications: true,
      notificationDays: this.DEFAULT_NOTIFICATION_DAYS
    };
  }

  /**
   * Update notification preferences for a user
   */
  async updateUserNotificationPreferences(
    userId: string,
    preferences: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    // In a real application, this would update the database
    // For now, just return the updated preferences
    const current = await this.getUserNotificationPreferences(userId);
    const updated = { ...current, ...preferences };
    
    console.log(`Updated notification preferences for user ${userId}:`, updated);
    return updated;
  }
}

// Export singleton instance
export const notificationService = new NotificationService();