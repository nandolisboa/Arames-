import type { Session, User } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MESSAGES, isOperatorName } from '../constants';
import { formatAppError } from '../lib/errors';
import { supabase } from '../lib/supabase';
import type { AppProfile } from '../types';

interface UseAuthSessionOptions {
  onSessionReady: (user: User, profile: AppProfile) => Promise<void>;
  onSessionCleared: () => void;
}

export function useAuthSession({
  onSessionReady,
  onSessionCleared,
}: UseAuthSessionOptions) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [checkingSession, setCheckingSession] = useState(true);

  const userRef = useRef<User | null>(null);
  const onSessionReadyRef = useRef(onSessionReady);
  const onSessionClearedRef = useRef(onSessionCleared);

  useEffect(() => {
    userRef.current = user;
    onSessionReadyRef.current = onSessionReady;
    onSessionClearedRef.current = onSessionCleared;
  }, [user, onSessionReady, onSessionCleared]);

  const clearAuthState = useCallback(() => {
    userRef.current = null;
    setUser(null);
    setProfile(null);
    onSessionClearedRef.current();
  }, []);

  const enterSession = useCallback(async (session: Session) => {
    const sessionUser = session.user;
    const { data, error } = await supabase
      .from('app_profiles')
      .select('display_name,role')
      .eq('user_id', sessionUser.id)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      await supabase.auth.signOut();
      throw new Error(MESSAGES.profileMissing);
    }

    const displayName = String(data.display_name || '').trim();
    const role = String(data.role || '').trim();
    const isAdministrationProfile =
      role === 'administration' && displayName === 'Administração';

    if (
      (!isOperatorName(displayName) && !isAdministrationProfile) ||
      !role ||
      role.length > 40
    ) {
      await supabase.auth.signOut();
      throw new Error(MESSAGES.profileInvalid);
    }

    const resolvedProfile: AppProfile = {
      display_name: displayName,
      role,
    };

    try {
      if (sessionUser.email && localStorage.getItem('arames_remember_user') !== '0') {
        localStorage.setItem('arames_remembered_email', sessionUser.email);
      }
    } catch {
      // ignore storage errors
    }

    userRef.current = sessionUser;
    setUser(sessionUser);
    setProfile(resolvedProfile);

    await onSessionReadyRef.current(sessionUser, resolvedProfile);
  }, []);

  useEffect(() => {
    let active = true;

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && userRef.current) {
        setTimeout(() => {
          if (!userRef.current || !active) return;
          clearAuthState();
        }, 0);
      }
    });

    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (error) throw error;
        if (data.session && active) {
          try {
            await enterSession(data.session);
          } catch (e) {
            if (!active) return;
            clearAuthState();
            setLoginError(formatAppError(e, 'Não foi possível carregar o perfil.'));
          }
        }
        if (active) setCheckingSession(false);
      })
      .catch((e) => {
        if (!active) return;
        clearAuthState();
        setLoginError(formatAppError(e, 'Erro de conexão'));
        setCheckingSession(false);
      });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [clearAuthState, enterSession]);

  const handleLogin = useCallback(
    async (emailRaw: string, password: string, rememberUser: boolean) => {
      setLoginError('');
      const email = emailRaw.trim();
      if (!email || !password) {
        setLoginError('Informe o e-mail e a senha.');
        return;
      }

      setLoginBusy(true);
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        if (!data.session) {
          throw new Error('Sessão não retornada.');
        }
        await enterSession(data.session);
        try {
          localStorage.setItem('arames_remember_user', rememberUser ? '1' : '0');
          if (rememberUser) {
            localStorage.setItem('arames_remembered_email', email);
          } else {
            localStorage.removeItem('arames_remembered_email');
          }
        } catch {
          // ignore storage errors
        }
      } catch (e) {
        clearAuthState();
        setLoginError(
          formatAppError(e, 'Não foi possível entrar. Confira o e-mail e a senha.')
        );
      } finally {
        setLoginBusy(false);
      }
    },
    [clearAuthState, enterSession]
  );

  const handleLogout = useCallback(async () => {
    await supabase.auth.signOut();
    clearAuthState();
    setLoginError('');
  }, [clearAuthState]);

  return {
    user,
    profile,
    checkingSession,
    loginBusy,
    loginError,
    handleLogin,
    handleLogout,
  };
}
