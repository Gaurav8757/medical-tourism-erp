import * as logger from "firebase-functions/logger";

/**
 * Mock Scheduler service for scheduling follow-up reminders.
 */
export const schedulerService = {
  /**
   * Schedules a follow-up reminder.
   * @param {string} patientId Patient ID.
   * @param {Date} scheduledTime Time to send the reminder.
   */
  async scheduleFollowUp(patientId: string, scheduledTime: Date): Promise<void> {
    logger.info(`[MOCK] Scheduling follow-up for patient ${patientId} at ${scheduledTime.toISOString()}`);
    // Simulate API call or Cloud Scheduler task creation
    return Promise.resolve();
  },
};
