import type { LegalDocument } from './types'

export const PRIVACY_POLICY: LegalDocument = {
  id: 'privacy',
  title: 'Privacy Policy',
  summary: 'What we collect, why we collect it, and what control you have.',
  highlights: [
    'We use your data to run SalesNest and improve your training experience.',
    'We only read data from connected Google workspace tools. We never send, edit, or delete anything in your Google account.',
    'We do not sell your personal information or use it for advertising.',
    'We do not train general AI models on your company uploads.',
    'You can contact us to ask about your data anytime.',
  ],
  lastUpdated: 'November 5, 2026',
  contactEmail: 'info@salesnest.org',
  sections: [
    {
      title: 'Who we are',
      bullets: [
        'Legal name: SalesNest LLC',
        'Privacy contact: info@salesnest.org',
        'SalesNest LLC provides the SalesNest platform at salesnest.org.',
        'This policy covers our website, app, and related services.',
      ],
    },
    {
      title: 'Who this applies to',
      bullets: [
        'SalesNest is built for business teams and their authorized users.',
        'If you use SalesNest through an employer or customer organization, that organization controls workspace settings and connected tools.',
      ],
    },
    {
      title: 'Information we collect',
      lead: 'Only what we need to run the product.',
      bullets: [
        'Account details: name, work email, organization, role, and profile settings.',
        'Usage data: features you use, device/browser type, IP address, and cookies.',
        'Training data: practice sessions, scores, progress, uploads, and team workspace content.',
        'Connected workspace tools: metadata and short text snippets pulled from tools you connect (see below).',
        'Support messages: when you email us or send feedback.',
        'Payment details: processed by our payment partner; we do not store full card numbers.',
      ],
    },
    {
      title: 'Data we access from Google',
      lead: 'When you connect Google workspace tools, SalesNest uses read-only OAuth scopes. We never send, edit, or delete anything in your Google account.',
      bullets: [
        'Google Calendar (coaching / workspace sync): reads primary calendar events including title, time, status, organizer, attendee emails, and event links. Used for rep activity context and coaching signals. We do not read unrelated personal calendars beyond what Google returns for the authorized calendar, and we do not create or modify events.',
        'Gmail (coaching / workspace sync): reads message metadata (From, Subject, Date) and Google’s short snippet preview (up to about 500 characters). Used for coaching context and pattern detection. We do not download or store full email bodies, attachments, or send mail on your behalf.',
        'Google Drive (coaching / workspace sync): reads file metadata only including file name, MIME type, modified time, owner email, and view link. Used for coaching context and optional MCP search/list tools that return the same metadata fields. We do not download or store file contents in the coaching sync pipeline.',
        'Google Chat (coaching / workspace sync): reads spaces you can access and message text truncated to about 500 characters per message, plus sender display name and space name. Used for team coaching signals. We do not post or edit Chat messages.',
      ],
    },
    {
      title: 'Other connected workspace tools',
      lead: 'If your organization connects Slack or Microsoft 365, we apply the same coaching purpose and read-only posture.',
      bullets: [
        'Slack: reads public and private channels the authorized app has joined; message text is truncated to about 500 characters, plus channel name and user id. Requires channel membership; we do not post to Slack.',
        'Microsoft Outlook: reads mail metadata and body preview text (not full message bodies in our sync pipeline), plus subject and links.',
        'Microsoft Teams: reads chat and channel messages you can access; HTML is stripped and text is truncated to about 500 characters, plus team/channel names.',
        'OAuth access tokens for workspace tools are encrypted at rest (Fernet) and cleared from our database when you disconnect.',
      ],
    },
    {
      title: 'How we use it',
      bullets: [
        'Sign you in, run training, show progress, and power AI coaching.',
        'Sync connected workspace tools to detect coaching patterns and surface alerts inside your organization.',
        'Manage team workspaces and admin tools.',
        'Keep the platform secure and fix problems.',
        'Send account related emails (not spam).',
        'Improve reliability using aggregated, non identifying usage trends.',
      ],
    },
    {
      title: 'What we never do',
      bullets: [
        'Sell your personal information.',
        'Use your data for third party advertising or ad profiling.',
        'Use your confidential company uploads to train unrelated general AI products.',
        'Modify, send, or delete content in your Google account through the Google APIs we use.',
        'Provide legal, financial, tax, or medical advice.',
      ],
    },
    {
      title: 'Who may see your data',
      bullets: [
        'Your teammates: based on role and workspace permissions inside your organization.',
        'Organization admins: can review workspace coaching alerts generated from connected tools (pending approval workflows).',
        'Trusted vendors: hosting, login, email, analytics, support, payments, and subprocessors listed below (under contract).',
        'Authorities: only when required by law or to protect safety and security.',
        'Business transfers: if SalesNest is acquired, with notice where required.',
      ],
    },
    {
      title: 'Subprocessors',
      lead: 'We use the following service providers to operate SalesNest. They process data only to provide services to us.',
      bullets: [
        'OpenAI: AI coaching, voice practice, course generation, and automated classification of workspace message snippets for coaching signals (when enabled).',
        'Supabase: cloud database and authentication infrastructure that hosts application data.',
        'We do not sell personal information. We do not use Google user data for advertising.',
      ],
      paragraphs: [
        'Workspace snippets derived from Google or other connected tools may be sent to OpenAI to detect coaching patterns. We do not use Google user data to train SalesNest’s own models. OpenAI’s handling of API inputs is governed by OpenAI’s terms and data policies; our application does not configure a separate “no training” flag in code today.',
      ],
    },
    {
      title: 'How long we keep it',
      bullets: [
        'While your account is active and as needed to provide the Service.',
        'Some organization settings (such as whether practice transcripts are stored) can change retention for your company.',
        'Workspace sync events and coaching artifacts may remain after you disconnect a tool until you request deletion. Disconnect stops new syncs and removes stored OAuth tokens.',
        'Rolling organization coaching context (pattern summaries) is retained for about 30 days in our coaching memory store.',
        'We delete or anonymize data when it is no longer needed for the purposes above.',
      ],
    },
    {
      title: 'Disconnecting and deleting data',
      bullets: [
        'Disconnect a workspace tool in SalesNest under Settings → Integrations → Workspace tools (or your admin may disconnect org level tools).',
        'Revoke SalesNest’s Google access anytime at https://myaccount.google.com/permissions (sign in with the same Google account you connected).',
        'Email info@salesnest.org to request access, correction, export, or deletion of personal data. We will verify your request and respond as required by law.',
      ],
    },
    {
      title: 'How we protect it',
      bullets: [
        'Encryption in transit, access controls, and monitoring.',
        'OAuth tokens and integration credentials encrypted at rest before storage.',
        'No online service is 100% secure. Please use a strong password and report suspicious access.',
      ],
    },
    {
      title: 'Your choices',
      bullets: [
        'Update profile details in settings where available.',
        'Ask us to access, correct, export, or delete your data. Email info@salesnest.org.',
        'Opt out of marketing emails with the unsubscribe link.',
        'Limit cookies in your browser (some features may not work without them).',
      ],
    },
    {
      title: 'Cookies',
      bullets: [
        'We use cookies to keep you signed in, remember preferences, and understand usage.',
        'Essential cookies are required for core features.',
      ],
    },
    {
      title: 'International use',
      bullets: [
        'SalesNest is operated from the United States.',
        'Your data may be processed in the U.S. and where our vendors operate.',
      ],
    },
    {
      title: 'Children',
      paragraphs: [
        'SalesNest is built for business use, not children under 16. Contact us if you believe a child submitted information and we will delete it.',
      ],
    },
    {
      title: 'Google API Services User Data Policy',
      linkedParagraph: {
        before: "SalesNest's use and transfer to any other app of information received from Google APIs will adhere to the ",
        linkText: 'Google API Services User Data Policy',
        href: 'https://developers.google.com/terms/api-services-user-data-policy',
        after: ', including the Limited Use requirements.',
      },
    },
    {
      title: 'Changes and contact',
      bullets: [
        'We will update this page and the “Last updated” date when the policy changes.',
        'Privacy questions: info@salesnest.org',
      ],
    },
  ],
}
