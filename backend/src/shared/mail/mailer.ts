import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { config } from '../../config/env';

export interface OutboxItem {
  to: string;
  kind: 'verify' | 'reset' | 'txn-reset' | 'otp' | 'changed' | 'withdrawal';
  link?: string;
  otp?: string;
  /** What the email says. Only filled in by the test mailbox. */
  subject?: string;
  html?: string;
  text?: string;
}

/** Test-only mailbox: lets integration tests read verification links without a mail server. */
export const outbox: OutboxItem[] = [];

const maskEmail = (email: string): string => {
  const [user, domain] = email.split('@');
  return domain ? `${user.slice(0, 2)}***@${domain}` : '[no-email]';
};

let transporter: Transporter | null = null;
const getTransporter = () =>
  (transporter ??= nodemailer.createTransport({
    service: 'gmail',
    auth: { user: config.email.user, pass: config.email.pass }
  }));

async function deliver(
  item: OutboxItem,
  mail: { subject: string; html: string; text?: string }
): Promise<void> {
  if (config.nodeEnv === 'test') {
    outbox.push({ ...item, subject: mail.subject, html: mail.html, text: mail.text });
    return;
  }

  if (config.brevoApiKey) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': config.brevoApiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: config.email.fromName, email: config.email.user },
        to: [{ email: item.to }],
        subject: mail.subject,
        htmlContent: mail.html,
        textContent: mail.text
      })
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      throw new Error(data.message ?? `Brevo API error: ${res.statusText}`);
    }
    return;
  }

  if (config.email.user && config.email.pass) {
    await getTransporter().sendMail({
      from: `"${config.email.fromName}" <${config.email.user}>`,
      to: item.to,
      subject: mail.subject,
      html: mail.html,
      text: mail.text
    });
    return;
  }

  if (!config.isProduction) {
    // No mail provider configured: print so local development still works.
    console.log(`\n[MAIL:dev] ${item.kind.toUpperCase()} for ${maskEmail(item.to)} -> ${item.link ?? ''} ${item.otp ? `code ${item.otp}` : ''}\n`);
    return;
  }

  throw new Error('Email provider is not configured');
}

const BRAND = 'Rising Wealth Community';

/** One look for every email: table layout and inline styles, because mail apps ignore real CSS. */
const layout = (heading: string, preheader: string, body: string) => `<!doctype html>
<html><body style="margin:0;padding:0;background:#f5f4f5;font-family:Arial,Helvetica,sans-serif;color:#0b100c">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f4f5;padding:28px 12px">
<tr><td align="center">
  <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e8e4d8">
    <tr><td style="background:#0b0803;padding:22px 28px;color:#f0c850;font-size:15px;font-weight:700;letter-spacing:.06em;text-transform:uppercase">${BRAND}</td></tr>
    <tr><td style="padding:30px 28px 8px"><h1 style="margin:0 0 14px;font-size:22px;line-height:1.25">${heading}</h1>${body}</td></tr>
    <tr><td style="padding:8px 28px 28px;color:#7a7a72;font-size:12px;line-height:1.6;border-top:1px solid #f0ece0">
      Never share your codes or links with anyone. ${BRAND} will never ask you for them.
    </td></tr>
  </table>
</td></tr></table></body></html>`;

const para = (text: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#33382f">${text}</p>`;
const button = (href: string, label: string) =>
  `<p style="margin:22px 0"><a href="${href}" style="display:inline-block;padding:14px 30px;border-radius:999px;background:#e3aa2c;color:#1a1200;font-size:14px;font-weight:700;text-decoration:none">${label}</a></p>`;
const codeBox = (code: string) =>
  `<div style="margin:6px 0 18px;padding:16px 0;text-align:center;border:1px dashed #e3aa2c;border-radius:12px;background:#faf6e9;color:#1a1200;font:700 32px/1 'Courier New',monospace;letter-spacing:9px">${code}</div>`;
const linkFallback = (href: string) =>
  `<p style="margin:0 0 16px;font-size:12px;line-height:1.6;color:#7a7a72">Button not working? Copy this address into your browser:<br><span style="word-break:break-all;color:#555">${href}</span></p>`;
const small = (text: string) => `<p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#6b6f66">${text}</p>`;

export const sendVerificationEmail = (to: string, link: string, code: string) =>
  deliver(
    { to, kind: 'verify', link, otp: code },
    {
      subject: `Verify your ${BRAND} account`,
      html: layout(
        'Verify your email',
        `Your code is ${code}`,
        para('Welcome! Confirm your email address to activate your account.') +
          button(link, 'Verify my email') +
          para('Prefer typing it? Enter this 6-digit code on the verification page:') +
          codeBox(code) +
          small('The code works for 10 minutes and the link for 24 hours. If you did not create this account, you can ignore this email.') +
          linkFallback(link)
      ),
      text: `Verify your ${BRAND} account\n\nOpen this link (valid 24 hours):\n${link}\n\nOr enter this code (valid 10 minutes): ${code}\n\nIf you did not create this account, ignore this email.`
    }
  );

export const sendResetPasswordEmail = (to: string, link: string, code: string) =>
  deliver(
    { to, kind: 'reset', link, otp: code },
    {
      subject: `Reset your ${BRAND} password`,
      html: layout(
        'Reset your password',
        `Your code is ${code}`,
        para('We got a request to reset the password of your account.') +
          button(link, 'Choose a new password') +
          para('Or enter this 6-digit code on the reset page:') +
          codeBox(code) +
          small('The code works for 10 minutes and the link for 15 minutes, and only once. If you did not ask for this, nothing has changed: you can ignore this email.') +
          linkFallback(link)
      ),
      text: `Reset your ${BRAND} password\n\nOpen this link (valid 15 minutes):\n${link}\n\nOr enter this code (valid 10 minutes): ${code}\n\nIf you did not ask for this, ignore this email. Nothing has changed.`
    }
  );

export const sendTxnResetEmail = (to: string, link: string) =>
  deliver(
    { to, kind: 'txn-reset', link },
    {
      subject: `Reset your ${BRAND} transaction password`,
      html: layout(
        'Reset your transaction password',
        'Choose a new transaction password',
        para('We got a request to reset the transaction password of your account. It is the password you use for transfers, activations, withdrawals and bank details.') +
          button(link, 'Choose a new transaction password') +
          small('The link works for 15 minutes and only once. After you set a new one, withdrawals and bank changes stay paused for 24 hours for your safety. If you did not ask for this, nothing has changed: you can ignore this email, and you may want to change your login password.') +
          linkFallback(link)
      ),
      text: `Reset your ${BRAND} transaction password

Open this link (valid 15 minutes, once):
${link}

If you did not ask for this, ignore this email. Nothing has changed.`
    }
  );

export const sendPasswordChangedEmail = (to: string) =>
  deliver(
    { to, kind: 'changed' },
    {
      subject: `Your ${BRAND} password was changed`,
      html: layout(
        'Your password was changed',
        'Security alert',
        para('The password of your account was just changed, and every device was signed out.') +
          para('If this was you, there is nothing more to do.') +
          small('If it was not you, reset your password right away and contact support.')
      ),
      text: `Your ${BRAND} password was changed and every device was signed out.\n\nIf this was not you, reset your password right away and contact support.`
    }
  );

export const sendAdminLoginOtpEmail = (to: string, otp: string) =>
  deliver(
    { to, kind: 'otp', otp },
    {
      subject: `Your ${BRAND} admin login code`,
      html: layout(
        'Admin login code',
        `Your code is ${otp}`,
        para('Enter this 6-digit code to finish logging in:') +
          codeBox(otp) +
          small('It expires in 10 minutes. If you did not just log in, change your password.')
      ),
      text: `Your ${BRAND} admin login code: ${otp}\n\nIt expires in 10 minutes. If you did not just log in, change your password.`
    }
  );

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The email a member gets the moment a withdrawal is paid: amount, transaction ID, where it went, and when. */
export const sendWithdrawalSuccessEmail = (
  to: string,
  d: { name: string; amount: number; reference: string; account: string; paidAt: Date }
) => {
  const amount = d.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const when = d.paidAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
  const logo = `${config.frontendUrl}/logo.png`;
  const row = (label: string, value: string) =>
    `<tr><td style="padding:11px 0;border-bottom:1px solid #e6dfc9;color:#7a7360;font-size:13px">${label}</td><td align="right" style="padding:11px 0;border-bottom:1px solid #e6dfc9;color:#1a1200;font-size:14px;font-weight:700">${value}</td></tr>`;
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#0b0803;font-family:Arial,Helvetica,sans-serif;color:#f4efe0">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">Your withdrawal of Rs ${amount} has been credited to your bank account.</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0803;padding:28px 12px">
<tr><td align="center">
  <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#12100a;border:1px solid #2b2410;border-radius:18px;overflow:hidden">
    <tr><td align="center" style="padding:30px 28px 6px"><img src="${logo}" width="76" height="76" alt="${BRAND}" style="display:block;border-radius:16px;border:0"></td></tr>
    <tr><td align="center" style="padding:6px 28px 2px;color:#e3aa2c;font-size:20px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">Rising Wealth</td></tr>
    <tr><td align="center" style="padding:0 28px 18px;color:#8d8668;font-size:11px;letter-spacing:.3em;text-transform:uppercase">Community</td></tr>
    <tr><td align="center" style="padding:0 28px"><span style="display:inline-block;padding:6px 16px;border-radius:999px;background:#10331f;color:#4fe08a;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">Withdrawal successful</span></td></tr>
    <tr><td align="center" style="padding:18px 28px 4px;color:#ffffff;font-size:34px;font-weight:800">&#8377; ${amount}</td></tr>
    <tr><td align="center" style="padding:0 28px 22px;color:#8d8668;font-size:11px;letter-spacing:.14em;text-transform:uppercase">Successfully credited to your bank account</td></tr>
    <tr><td style="padding:0 28px">
      ${para(`Dear ${esc(d.name)},`).replace('#33382f', '#f4efe0')}
      ${para('We are pleased to inform you that your withdrawal request has been successfully processed.').replace('#33382f', '#d9d2bb')}
      ${para('The amount has been credited to your registered bank account.').replace('#33382f', '#d9d2bb')}
    </td></tr>
    <tr><td style="padding:4px 28px 22px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf6e9;border-radius:14px;padding:6px 20px">
        <tr><td colspan="2" style="padding:14px 0 6px;color:#b07d10;font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase">Transaction details</td></tr>
        ${row('Withdrawal amount', `&#8377; ${amount}`)}
        ${row('Transaction ID', esc(d.reference))}
        ${row('Bank account', esc(d.account))}
        ${row('Payment date', esc(when))}
        <tr><td style="padding:11px 0 14px;color:#7a7360;font-size:13px">Payment status</td><td align="right" style="padding:11px 0 14px"><span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#d9f2e2;color:#12663a;font-size:12px;font-weight:700">Credited</span></td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:0 28px">
      <p style="margin:0 0 6px;font-size:15px;font-weight:700;color:#ffffff">Thank you for being part of our community!</p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#d9d2bb">Your trust and association mean a lot to us. We appreciate having you as a valued member of Rising Wealth Community. For any assistance, please contact our official support team.</p>
    </td></tr>
    <tr><td align="center" style="padding:18px 28px 26px;border-top:1px solid #2b2410;color:#8d8668;font-size:11px;line-height:1.7">
      <span style="color:#e3aa2c;font-weight:700;letter-spacing:.08em">RISING WEALTH COMMUNITY</span><br>Building connections. Creating opportunities.<br>Official communication | ${BRAND}
    </td></tr>
  </table>
</td></tr></table></body></html>`;
  return deliver(
    { to, kind: 'withdrawal' },
    {
      subject: `Withdrawal successful: Rs ${amount} | ${BRAND}`,
      html,
      text: `Dear ${d.name},

Your withdrawal request has been successfully processed. The amount has been credited to your registered bank account.

Withdrawal amount: Rs ${amount}
Transaction ID: ${d.reference}
Bank account: ${d.account}
Payment date: ${when}
Payment status: Credited

Thank you for being part of our community!
${BRAND}`
    }
  );
};
