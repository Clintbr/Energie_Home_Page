export interface SendResetEmailResult {
  delivered: boolean;
  provider: 'resend' | 'emailjs' | 'console' | 'none';
}

export async function sendPasswordResetEmail(
  recipientEmail: string,
  resetUrl: string
): Promise<SendResetEmailResult> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const resendFrom = process.env.RESEND_FROM_EMAIL?.trim() || 'PROENERGIE360 <onboarding@resend.dev>';

  if (resendKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: resendFrom,
        to: [recipientEmail],
        subject: 'PROENERGIE360 Admin: Passwort zurücksetzen',
        html: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #100F24;">
            <h2>Passwort zurücksetzen</h2>
            <p>Für Ihren PROENERGIE360 Admin-Zugang wurde ein Link zum Zurücksetzen des Passworts angefordert.</p>
            <p>
              <a href="${resetUrl}" style="display:inline-block;padding:12px 20px;background:#7656F6;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">
                Neues Passwort festlegen
              </a>
            </p>
            <p>Der Link ist 30 Minuten gültig. Falls Sie diese Anfrage nicht gestellt haben, können Sie diese E-Mail ignorieren.</p>
          </div>
        `,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Resend API Fehler (${res.status}): ${errText}`);
    }

    return { delivered: true, provider: 'resend' };
  }

  const emailJsService = process.env.VITE_EMAILJS_SERVICE_ID?.trim();
  const emailJsTemplate = process.env.EMAILJS_RESET_TEMPLATE_ID?.trim();
  const emailJsPublicKey = process.env.VITE_EMAILJS_PUBLIC_KEY?.trim();
  const emailJsPrivateKey = process.env.EMAILJS_PRIVATE_KEY?.trim();

  if (emailJsService && emailJsTemplate && emailJsPublicKey) {
    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: emailJsService,
        template_id: emailJsTemplate,
        user_id: emailJsPublicKey,
        accessToken: emailJsPrivateKey || undefined,
        template_params: {
          to_email: recipientEmail,
          reset_url: resetUrl,
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`EmailJS API Fehler (${res.status}): ${errText}`);
    }

    return { delivered: true, provider: 'emailjs' };
  }

  if (process.env.NODE_ENV !== 'production' || process.env.NETLIFY_DEV === 'true') {
    console.info(`[DEV Password Reset] Link für ${recipientEmail}: ${resetUrl}`);
    return { delivered: false, provider: 'console' };
  }

  console.warn(
    '[Password Reset] Kein E-Mail-Provider (RESEND_API_KEY oder EMAILJS_RESET_TEMPLATE_ID) konfiguriert.'
  );
  return { delivered: false, provider: 'none' };
}
