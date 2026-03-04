import * as logger from "firebase-functions/logger";

/**
 * Mock Gmail service for sending emails.
 */
export const emailService = {
  /**
   * Sends a welcome email to the patient.
   * @param {string} email Patient's email.
   * @param {string} name Patient's name.
   */
  async sendWelcomeEmail(email: string, name: string): Promise<void> {
    logger.info(`[MOCK] Sending welcome email to ${name} (${email})`);
    // Simulate API call
    return Promise.resolve();
  },
};
