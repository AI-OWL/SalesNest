/** DOM events for the global notification popup host (see NotificationPopupHost). */

export const NOTIFICATION_TOAST_EVENT = 'salesnest-notification-toast';

export const NOTIFICATION_POLL_EVENT = 'salesnest-notifications-poll';

/** Ask inbox + unread-count consumers to refetch from the API. */
export function requestNotificationsRefresh() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTIFICATION_POLL_EVENT));
  }
}

export const NOTIFICATION_PREFS_UPDATED_EVENT = 'salesnest-notification-prefs-updated';

export type NotificationPrefsUpdatedDetail = {
  preferences: Record<string, unknown>;
};

export type NotificationToastEventDetail = {
  id: string;
  title: string;
  body?: string;
  action_url?: string;
  action_label?: string;
  /** Preference row key under `notification_preferences` (gates in-app toast). */
  preference_key?: string;
};
