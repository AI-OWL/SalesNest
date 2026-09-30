"""Onboarding gap follow-up email template."""

from __future__ import annotations

from html import escape
from typing import Dict, List

from app.features.platform_ops.email_templates.renderer import render_template

ONBOARDING_GAP_SUBJECT = (
    "Action needed — finish {{org_name}} onboarding ({{progress_pct}}% complete)"
)

ONBOARDING_GAP_VARIABLES = [
    "admin_name",
    "org_name",
    "progress_pct",
    "dna_score",
    "checklist_pct",
    "gap_items_html",
    "missing_items_html",
    "resume_url",
]

ONBOARDING_GAP_BODY_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>Finish your SalesNest onboarding</title>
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
                We still need a few details
              </h1>
              <p style="margin:0 0 8px;font-size:15px;color:#6b7280;line-height:1.6;">
                Hi {{admin_name}},
              </p>
              <p style="margin:0 0 20px;font-size:15px;color:#6b7280;line-height:1.6;">
                Thanks for starting onboarding for <strong style="color:#111827;">{{org_name}}</strong>.
                Your workspace is <strong style="color:#111827;">{{progress_pct}}%</strong> complete
                (Company Information {{dna_score}}%, checklist {{checklist_pct}}%).
                To finish building your Company Information and training setup, we still need the following:
              </p>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fef3c7;border:1px solid #fcd34d;border-radius:10px;margin:0 0 28px;">
                <tr>
                  <td style="padding:20px;">
                    <p style="margin:0 0 16px;font-size:12px;font-weight:600;color:#92400e;text-transform:uppercase;letter-spacing:0.06em;">
                      What we need from you
                    </p>
                    {{gap_items_html}}
                  </td>
                </tr>
              </table>

              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                <tr>
                  <td style="border-radius:8px;background:#2563eb;">
                    <a href="{{resume_url}}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">
                      Continue onboarding &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0;font-size:13px;color:#6b7280;line-height:1.6;word-break:break-all;">
                Or open: {{resume_url}}
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f9fafb;border:1px solid #e5e7eb;border-top:0;border-radius:0 0 12px 12px;padding:20px 32px;">
              <p style="margin:0;font-size:12px;color:#9ca3af;line-height:1.5;">
                Reply to this email if you have questions — our team is here to help you finish setup.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def gap_items_html(gap_items: List[dict[str, str]]) -> str:
    if not gap_items:
        return (
            '<p style="margin:0;font-size:14px;color:#92400e;line-height:1.6;">'
            "Additional onboarding details are still required."
            "</p>"
        )

    blocks: List[str] = []
    for index, item in enumerate(gap_items):
        question = escape(str(item.get("question") or "Missing information"))
        reason = escape(str(item.get("reason") or "This helps us finish your workspace setup."))
        border = (
            "border-bottom:1px solid #fde68a;padding-bottom:16px;margin-bottom:16px;"
            if index < len(gap_items) - 1
            else ""
        )
        blocks.append(
            f'<div style="{border}">'
            f'<p style="margin:0 0 6px;font-size:14px;font-weight:600;color:#92400e;line-height:1.5;">{question}</p>'
            f'<p style="margin:0;font-size:13px;color:#78350f;line-height:1.6;"><strong style="font-weight:600;">Why:</strong> {reason}</p>'
            "</div>"
        )
    return "".join(blocks)


def missing_items_html(missing_items: List[str]) -> str:
    if not missing_items:
        return (
            '<p style="margin:0;font-size:14px;color:#92400e;">'
            "Additional onboarding details are still required."
            "</p>"
        )
    items = "".join(
        f'<li style="margin-bottom:6px;">{escape(label)}</li>' for label in missing_items
    )
    return (
        f'<ul style="margin:0;padding-left:20px;color:#78350f;font-size:14px;line-height:1.7;">'
        f"{items}</ul>"
    )


def build_gap_variables(
    *,
    admin_name: str,
    org_name: str,
    progress_pct: int,
    dna_score: int,
    checklist_pct: int,
    gap_items: List[dict[str, str]],
    resume_url: str,
) -> Dict[str, str]:
    serialized_items = [
        {
            "question": item.get("question", ""),
            "reason": item.get("reason", ""),
            "category": item.get("category", "setup"),
        }
        for item in gap_items
    ]
    return {
        "admin_name": admin_name or "there",
        "org_name": org_name or "your organization",
        "progress_pct": str(progress_pct),
        "dna_score": str(dna_score),
        "checklist_pct": str(checklist_pct),
        "gap_items_html": gap_items_html(serialized_items),
        "missing_items_html": missing_items_html(
            [item["question"] for item in serialized_items if item["question"]]
        ),
        "resume_url": resume_url,
    }


def render_onboarding_gap_email_from_template(
    *,
    subject_template: str,
    body_template: str,
    variables: Dict[str, str],
) -> tuple[str, str]:
    subject = render_template(subject_template, variables)
    html = render_template(body_template, variables)
    return subject, html


def render_onboarding_gap_email(
    *,
    admin_name: str,
    org_name: str,
    progress_pct: int,
    dna_score: int,
    checklist_pct: int,
    gap_items: List[dict[str, str]],
    resume_url: str,
) -> tuple[str, str]:
    variables = build_gap_variables(
        admin_name=admin_name,
        org_name=org_name,
        progress_pct=progress_pct,
        dna_score=dna_score,
        checklist_pct=checklist_pct,
        gap_items=gap_items,
        resume_url=resume_url,
    )
    return render_onboarding_gap_email_from_template(
        subject_template=ONBOARDING_GAP_SUBJECT,
        body_template=ONBOARDING_GAP_BODY_HTML,
        variables=variables,
    )
