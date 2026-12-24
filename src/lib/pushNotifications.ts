import { Capacitor } from '@capacitor/core';
import { PushNotifications, Token, ActionPerformed } from '@capacitor/push-notifications';
import { db, auth, initFirebase } from './firebase';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';

/**
 * 🔔 Push Notifications System (FCM)
 * 
 * Handles device registration for push notifications and token storage in Firestore.
 */

let _pushInitDone = false;
let _pushInitInProgress = false;
let _pendingFcmToken: string | null = null;
let _lastSavedTokenForUid: string | null = null;

export async function initializePushNotifications() {
  if (!Capacitor.isNativePlatform()) {
    console.log('[Push] Not a native platform, skipping FCM initialization.');
    return;
  }

  // Idempotency guard: never attach duplicate listeners if already initialized.
  // Flush any pending FCM token that arrived before login completed.
  if (_pushInitDone || _pushInitInProgress) {
    await flushPendingFcmToken();
    return;
  }

  _pushInitInProgress = true;
  try {
    // 1. Request Permission
    let permStatus = await PushNotifications.checkPermissions();

    if (permStatus.receive === 'prompt') {
      permStatus = await PushNotifications.requestPermissions();
    }

    if (permStatus.receive !== 'granted') {
      console.log('[Push] User denied permissions!');
      return;
    }

    // 2. Attach Listeners once before registering
    await PushNotifications.addListener('registration', (token: Token) => {
      console.log('[Push] Token registration successful:', token.value);
      _pendingFcmToken = token.value;
      _lastSavedTokenForUid = null;
      void flushPendingFcmToken();
    });

    await PushNotifications.addListener('registrationError', (error: any) => {
      console.error('[Push] Registration error:', error);
    });

    await PushNotifications.addListener('pushNotificationReceived', (notification) => {
      console.log('[Push] Notification received in foreground:', notification);
    });

    await PushNotifications.addListener('pushNotificationActionPerformed', (action: ActionPerformed) => {
      console.log('[Push] Notification action performed:', action);
    });

    _pushInitDone = true;

    // 3. Register with FCM
    await PushNotifications.register();
  } finally {
    _pushInitInProgress = false;
  }
}

/**
 * Flush any buffered FCM token once Firebase and user authentication are ready.
 */
export async function flushPendingFcmToken(): Promise<boolean> {
  if (!_pendingFcmToken) return false;
  await initFirebase();
  const user = auth?.currentUser;
  if (!user || !db) return false;
  if (_lastSavedTokenForUid === user.uid) return true;

  const tokenToSave = _pendingFcmToken;
  const saved = await saveTokenToFirestore(tokenToSave);
  if (saved) {
    _lastSavedTokenForUid = user.uid;
    _pendingFcmToken = null;
  }
  return saved;
}

/**
 * Save the FCM token to the user's Firestore document.
 * This allows the admin to target the user later.
 */
async function saveTokenToFirestore(token: string): Promise<boolean> {
  await initFirebase();
  const user = auth?.currentUser;
  if (!user || !db) return false;

  try {
    const userRef = doc(db, 'users', user.uid);
    await updateDoc(userRef, {
      fcmToken: token,
      lastTokenUpdate: serverTimestamp(),
      platform: Capacitor.getPlatform()
    });
    console.log('[Push] Token saved to Firestore for user:', user.uid);
    return true;
  } catch (e) {
    console.error('[Push] Failed to save token to Firestore:', e);
    return false;
  }
}

/**
 * Subscribe the user to a global topic.
 * Note: Topic subscription usually requires a native SDK or a cloud function.
 * Capacitor's default plugin doesn't support topics directly without extra setup.
 * For now, we rely on individual tokens.
 */
