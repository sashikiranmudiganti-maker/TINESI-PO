import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, type User } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { Language, UserPreferences, SavedRestaurantRecord, ChatMessageRecord } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export { onAuthStateChanged, type User };

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

const VALID_ID_RE = /^[a-zA-Z0-9_\-]+$/;
function sanitizePlaceIdForDoc(placeId: string): string {
  return placeId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 200);
}

export async function loadUserPreferences(uid: string): Promise<UserPreferences | null> {
  const path = `users/${uid}/profile/main`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'profile', 'main'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      preferredLanguage: data.preferredLanguage === 'te' ? 'te' : 'en',
      defaultRadiusKm: typeof data.defaultRadiusKm === 'number' ? data.defaultRadiusKm : 5,
      defaultDietary: typeof data.defaultDietary === 'string' ? data.defaultDietary : 'all',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPreferences(
  uid: string,
  prefs: UserPreferences,
  exists: boolean
): Promise<void> {
  const path = `users/${uid}/profile/main`;
  const payload = {
    uid,
    preferredLanguage: (prefs.preferredLanguage === 'te' ? 'te' : 'en') as Language,
    defaultRadiusKm: Math.min(15, Math.max(1, Number(prefs.defaultRadiusKm) || 5)),
    defaultDietary: String(prefs.defaultDietary || 'all').slice(0, 40),
    updatedAt: serverTimestamp(),
  };
  try {
    if (exists) {
      await setDoc(doc(db, 'users', uid, 'profile', 'main'), payload, { merge: true });
    } else {
      await setDoc(doc(db, 'users', uid, 'profile', 'main'), payload);
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function loadSavedRestaurants(uid: string): Promise<SavedRestaurantRecord[]> {
  const path = `users/${uid}/savedRestaurants`;
  try {
    const q = query(
      collection(db, 'users', uid, 'savedRestaurants'),
      where('uid', '==', uid),
      orderBy('savedAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        placeId: String(data.placeId),
        note: typeof data.note === 'string' ? data.note : '',
        savedAt: data.savedAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveRestaurantId(uid: string, placeId: string, note = ''): Promise<void> {
  const safeId = sanitizePlaceIdForDoc(placeId);
  if (!VALID_ID_RE.test(safeId)) return;
  const path = `users/${uid}/savedRestaurants/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'savedRestaurants', safeId), {
      uid,
      placeId: safeId,
      note: note.slice(0, 300),
      savedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeSavedRestaurantId(uid: string, placeId: string): Promise<void> {
  const safeId = sanitizePlaceIdForDoc(placeId);
  if (!VALID_ID_RE.test(safeId)) return;
  const path = `users/${uid}/savedRestaurants/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedRestaurants', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadChatMessages(uid: string): Promise<ChatMessageRecord[]> {
  const path = `users/${uid}/chatMessages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'chatMessages'),
      where('uid', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        role: data.role === 'assistant' ? 'assistant' : 'user',
        text: String(data.text || ''),
        placeId: typeof data.placeId === 'string' ? data.placeId : undefined,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveChatMessage(
  uid: string,
  role: 'user' | 'assistant',
  text: string,
  placeId?: string
): Promise<void> {
  const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/chatMessages/${msgId}`;
  const trimmed = text.trim().slice(0, 4000);
  if (!trimmed) return;
  const payload: Record<string, unknown> = {
    uid,
    role,
    text: trimmed,
    createdAt: serverTimestamp(),
  };
  if (placeId) {
    payload.placeId = sanitizePlaceIdForDoc(placeId);
  }
  try {
    await setDoc(doc(db, 'users', uid, 'chatMessages', msgId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
