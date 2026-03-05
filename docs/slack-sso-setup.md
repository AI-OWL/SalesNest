# Slack SSO (OIDC) setup

Use Slack to let users sign in or sign up with their Slack account. Supabase uses **Slack (OIDC)**; the callback URL you see in the Supabase panel is what you register in Slack.

---

## 1. Get your callback URL from Supabase

1. In [Supabase Dashboard](https://supabase.com/dashboard) → your project → **Authentication** → **Sign In / Providers**.
2. Open the **Supabase Auth** tab and click **Slack (OIDC)** to expand it.
3. Copy the **Callback URL (for OAuth)**. It looks like:
   ```text
   https://rbopamhbarwpppsftppe.supabase.co/auth/v1/callback
   ```
   (If the UI shows a truncated URL like `.../auth/v1/ca`, the full path is `/auth/v1/callback`.)

You’ll add this exact URL in Slack in the next step.

---

## 2. Create and configure a Slack app

1. Go to [api.slack.com/apps](https://api.slack.com/apps) and sign in.
2. **Create New App** → **From scratch**.
3. Pick a name (e.g. “SalesNest”) and choose your **Slack Workspace** → **Create App**.

### App credentials

4. In the app, open **Basic Information** in the sidebar.
5. Under **App Credentials**, copy and save:
   - **Client ID**
   - **Client Secret** (show and copy it; you won’t see it again unless you regenerate.)

### Redirect URL

6. In the sidebar, open **OAuth & Permissions**.
7. Under **Redirect URLs**, click **Add New Redirect URL**.
8. Paste the **Callback URL** you copied from Supabase (e.g. `https://rbopamhbarwpppsftppe.supabase.co/auth/v1/callback`).
9. Click **Add**, then **Save URLs**.

### Scopes (required for Sign in with Slack)

10. On the same **OAuth & Permissions** page, under **Scopes** find **User Token Scopes**.
11. Add exactly these scopes (Slack OIDC only supports these for sign-in):
    - **openid**
    - **email**
    - **profile**
12. Save changes.

---

## 3. Enable Slack in Supabase

1. Back in Supabase: **Authentication** → **Sign In / Providers** → **Supabase Auth** tab.
2. Click **Slack (OIDC)** to expand.
3. Turn **Slack enabled** **On**.
4. Paste **Client ID** and **Client Secret** from your Slack app.
5. **Allow users without an email**: turn **On** if you want to allow Slack users who don’t have an email (optional).
6. Click **Save**.

---

## 4. Redirect URLs in Supabase (same as Google)

So Slack can send users back to your app after login:

1. **Authentication** → **URL Configuration**.
2. **Redirect URLs** must include your app’s callback path, e.g.:
   - `http://localhost:3000/auth/callback`
   - `http://localhost:3000/**`
   - For production: `https://yourdomain.com/auth/callback`, `https://yourdomain.com/**`

(You can use the same list you use for Google or other providers.)

---

## 5. Test

1. Run your app and open the login page.
2. Click **Continue with Slack**.
3. Authorize the Slack app in the Slack consent screen.
4. You should be redirected back to your app and be signed in.

---

## Quick reference

| Where    | What           | Value |
|----------|----------------|--------|
| **Slack** | Redirect URL   | `https://rbopamhbarwpppsftppe.supabase.co/auth/v1/callback` |
| **Slack** | User Token Scopes | `openid`, `email`, `profile` |
| **Supabase** | Slack (OIDC)   | Enable, paste Client ID + Client Secret |

The **Callback URL** in the Supabase Slack (OIDC) panel is read-only; you don’t change it. You only register that URL in Slack’s **Redirect URLs**.
