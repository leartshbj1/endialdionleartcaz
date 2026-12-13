import React, {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, googleProvider, signInWithPopup, signOut } from '../firebase';
import {
  ensureUserProfile,
  fetchRecentHistory,
  recordSettledRound,
  updateUserIdentity,
  type RoundHistoryDoc,
  type TriangleMember,
  type UserProfileDoc,
} from '../services/userProfileService';
import type { PlayerSeat, RoomState } from '../shared/types';

interface FirebaseContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfileDoc | null;
  history: RoundHistoryDoc[];
  loadingProfile: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  saveIdentity: (updates: {
    displayName: string;
    triangleMember: TriangleMember;
    city: string;
  }) => Promise<void>;
  refreshHistory: () => Promise<void>;
  syncRoundToProfile: (room: RoomState, seat: PlayerSeat) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class FirebaseErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: Error): ErrorBoundaryState {
    return { hasError: true, message: err.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#061A14] text-[#FFFDF8] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#0B241C] border border-red-400/40 p-6 space-y-3 text-center">
            <h1 className="font-display text-xl font-bold">
              Erreur de synchronisation
            </h1>
            <p className="text-xs text-[#D6E3DC]">
              Une erreur est survenue lors de l'accès à votre profil cloud.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] text-[#071D15] text-sm font-bold cursor-pointer"
            >
              Recharger l'application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const FirebaseAuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [history, setHistory] = useState<RoundHistoryDoc[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setProfile(null);
        setHistory([]);
        return;
      }

      setLoadingProfile(true);
      try {
        const [prof, hist] = await Promise.all([
          ensureUserProfile(nextUser),
          fetchRecentHistory(nextUser.uid),
        ]);
        setProfile(prof);
        setHistory(hist);
        if (typeof window !== 'undefined' && prof.displayName) {
          window.localStorage.setItem('salon21_player_name', prof.displayName);
        }
      } catch (err) {
        setAuthError(
          err instanceof Error
            ? 'Impossible de charger votre profil Firestore.'
            : 'Erreur Firestore.'
        );
      } finally {
        setLoadingProfile(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('unauthorized-domain')) {
        setAuthError(
          "Ce domaine n'est pas encore autorisé dans Firebase Auth (ajoutez ce domaine dans Firebase Console > Authentication > Authorized domains)."
        );
      } else if (msg.includes('popup-closed-by-user')) {
        setAuthError(null);
      } else {
        setAuthError('Connexion Google annulée ou bloquée par le navigateur.');
      }
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const saveIdentity = useCallback(
    async (updates: {
      displayName: string;
      triangleMember: TriangleMember;
      city: string;
    }) => {
      if (!user) return;
      const updated = await updateUserIdentity(user.uid, updates);
      setProfile(updated);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('salon21_player_name', updated.displayName);
      }
    },
    [user]
  );

  const refreshHistory = useCallback(async () => {
    if (!user) return;
    const hist = await fetchRecentHistory(user.uid);
    setHistory(hist);
  }, [user]);

  const syncRoundToProfile = useCallback(
    async (room: RoomState, seat: PlayerSeat) => {
      if (!user || !profile) return;
      const nextProf = await recordSettledRound(user.uid, profile, room, seat);
      setProfile(nextProf);
      const hist = await fetchRecentHistory(user.uid);
      setHistory(hist);
    },
    [profile, user]
  );

  return (
    <FirebaseErrorBoundary>
      <FirebaseContext.Provider
        value={{
          authReady,
          user,
          profile,
          history,
          loadingProfile,
          authError,
          clearAuthError: () => setAuthError(null),
          signInWithGoogle,
          logout,
          saveIdentity,
          refreshHistory,
          syncRoundToProfile,
        }}
      >
        {children}
      </FirebaseContext.Provider>
    </FirebaseErrorBoundary>
  );
};

export function useFirebaseAuth() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseAuthProvider');
  }
  return ctx;
}
