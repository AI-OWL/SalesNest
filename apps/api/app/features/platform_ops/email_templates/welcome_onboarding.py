"""Welcome onboarding email template — shared by ops templates and client invite delivery."""

from __future__ import annotations

from app.features.platform_ops.email_templates.renderer import render_template

WELCOME_ONBOARDING_SUBJECT = "Welcome to SalesNest — {{org_name}}"

WELCOME_ONBOARDING_VARIABLES = [
    "admin_name",
    "org_name",
    "username",
    "temporary_password",
    "login_url",
]

WELCOME_ONBOARDING_BODY_TEXT = """Hi {{admin_name}},

Your SalesNest workspace for {{org_name}} is ready.

Sign in with these credentials:
  Email: {{username}}
  Temporary password: {{temporary_password}}

Sign in: {{login_url}}

You will choose a new password on first login, then complete team onboarding to configure your workspace.

If you did not expect this email, contact the SalesNest team.

— The SalesNest Team
"""

WELCOME_ONBOARDING_BODY_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>Welcome to SalesNest</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f5;padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
          <tr>
            <td style="background:#111827;border-radius:12px 12px 0 0;padding:24px 32px;">
              <span style="font-size:18px;font-weight:700;color:#ffffff;letter-spacing:-0.02em;">SalesNest</span>
            </td>
          </tr>
          <tr>
            <td style="background:#ffffff;padding:40px 32px;border-left:1px solid #e5e7eb;border-right:1px solid #e5e7eb;">
              <h1 style="margin:0 0 12px;font-size:24px;font-weight:700;color:#111827;letter-spacing:-0.02em;line-height:1.3;">
                Welcome to SalesNest
              </h1>
              <p style="margin:0 0 8px;font-size:15px;color:#6b7280;line-height:1.6;">
                Hi {{admin_name}},
              </p>
              <p style="margin:0 0 28px;font-size:15px;color:#6b7280;line-height:1.6;">
                Your workspace for <strong style="color:#111827;">{{org_name}}</strong> is ready.
                Sign in below to choose a new password and complete your team onboarding setup.
              </p>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;margin:0 0 28px;">
                <tr>
                  <td style="padding:16px 20px 12px;border-bottom:1px solid #e5e7eb;">
                    <p style="margin:0;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:0.06em;">
                      Your sign-in credentials
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:8px 20px 16px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="padding:8px 0;font-size:14px;font-weight:600;color:#374151;width:148px;vertical-align:top;">Email</td>
                        <td style="padding:8px 0;font-size:14px;color:#111827;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all;">{{username}}</td>
                      </tr>
                      <tr>
                        <td style="padding:8px 0;font-size:14px;font-weight:600;color:#374151;vertical-align:top;">Temporary password</td>
                        <td style="padding:8px 0;font-size:14px;color:#111827;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:0.02em;">{{temporary_password}}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;margin:0 0 28px;">
                <tr>
                  <td style="padding:20px;">
                    <p style="margin:0 0 12px;font-size:14px;font-weight:600;color:#111827;">What happens next</p>
                    <ol style="margin:0;padding-left:20px;color:#374151;font-size:14px;line-height:1.85;">
                      <li>Sign in with the credentials above</li>
                      <li>Set a new password on first login</li>
                      <li>Complete team onboarding — upload company docs and configure your workspace</li>
                      <li>Invite your sales team and start training</li>
                    </ol>
                  </td>
                </tr>
              </table>

              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                <tr>
                  <td style="border-radius:8px;background:#2563eb;">
                    <a href="{{login_url}}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">
                      Sign in to SalesNest &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 8px;font-size:13px;color:#6b7280;line-height:1.6;word-break:break-all;">
                Or copy this link: {{login_url}}
              </p>
              <p style="margin:0;font-size:13px;color:#9ca3af;line-height:1.6;">
                This is a temporary password. You will be asked to choose a new one before continuing.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f9fafb;border:1px solid #e5e7eb;border-top:0;border-radius:0 0 12px 12px;padding:20px 32px;">
              <p style="margin:0 0 8px;font-size:12px;color:#9ca3af;line-height:1.5;">
                You received this email because a SalesNest workspace was created for {{org_name}}.
                If you did not expect it, you can safely ignore this message.
              </p>
              <p style="margin:0;font-size:12px;color:#9ca3af;line-height:1.5;">
                &copy; SalesNest &middot; Questions? Reply to this email or contact your account team.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def render_welcome_onboarding_email(
    *,
    admin_name: str,
    org_name: str,
    username: str,
    temporary_password: str,
    login_url: str,
) -> tuple[str, str]:
    variables = {
        "admin_name": admin_name or "there",
        "org_name": org_name or "your organization",
        "username": username,
        "temporary_password": temporary_password,
        "login_url": login_url,
    }
    subject = render_template(WELCOME_ONBOARDING_SUBJECT, variables)
    html = render_template(WELCOME_ONBOARDING_BODY_HTML, variables)
    return subject, html


def build_welcome_email_html(
    client_name: str,
    admin_name: str,
    username: str,
    password: str,
    login_url: str,
) -> str:
    _, html = render_welcome_onboarding_email(
        admin_name=admin_name,
        org_name=client_name,
        username=username,
        temporary_password=password,
        login_url=login_url,
    )
    return html
