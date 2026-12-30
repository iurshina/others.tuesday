import nodemailer from 'nodemailer';

/**
 * Emails the owner that something is waiting. The message never contains diary text,
 * names or references. A mail failure never affects the participant.
 */
export function createNotifier(config, transport) {
  const { smtpUrl, to, from } = config.mail;
  const mailer = transport || (smtpUrl && to ? nodemailer.createTransport(smtpUrl) : null);
  const messages = {
    submission: ['A new Tuesday is waiting for review', '/admin?status=pending'],
    removal: ['Someone has asked for a removal', '/admin'],
  };
  return (event) => {
    if (!mailer) return;
    const [subject, path] = messages[event];
    mailer.sendMail({ from, to, subject, text: `${subject}.\n\n${config.baseUrl}${path}\n` })
      .catch((error) => console.error(`Notification email failed: ${error.message}`));
  };
}
