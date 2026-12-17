import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { readSheetValues } from '@/lib/sheets-read';
import {
  createMitra2027AppsScriptBridge,
  createSensusKbliAppsScriptBridge,
} from '@/lib/apps-script-bridge';
import { SENSUS_KBLI_APPS_SCRIPT_URL } from '@/lib/sensus-kbli-apps-script';
import {
  invokeSitatanAppsScript,
  isSitatanAppsScriptSessionToken,
} from '@/lib/sitatan-apps-script';
import { invokeKarierkuAppsScript, isKarierkuAppsScriptSessionToken } from '@/lib/karierku-apps-script';

interface User {
  username: string;
  role: string;
  satker: string;
  spkFunction?: string;
  sitatanToken?: string;
  sitatanSessionError?: string;
  karierkuToken?: string;
  bankDokumenSessionToken?: string;
  bankDokumenSessionError?: string;
  mitra2027SessionToken?: string;
  sensusKbliSessionToken?: string;
}

interface AuthContextType {
  user: User | null;
  login: (username: string, password: string) => Promise<boolean>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<"updated" | "invalid-current-password">;
  logout: () => void;
  isAuthenticated: boolean;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const USERS_SPREADSHEET_ID = "1kVxQHL3TPfDKJ1ZnZ_fxJECGctc1UBjU_8E--9UK938";
const IDLE_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 hours in milliseconds

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const stored = localStorage.getItem('simaja_user');
    if (!stored) return null;
    const restoredUser = JSON.parse(stored) as User;
    if (restoredUser.sitatanToken && !isSitatanAppsScriptSessionToken(restoredUser.sitatanToken)) {
      restoredUser.sitatanToken = undefined;
      restoredUser.sitatanSessionError = 'Sesi Sitatan lama tidak dapat digunakan. Keluar lalu masuk kembali.';
    }
    if (restoredUser.karierkuToken && !isKarierkuAppsScriptSessionToken(restoredUser.karierkuToken)) {
      restoredUser.karierkuToken = undefined;
    }
    return restoredUser;
  });
  const [isLoading, setIsLoading] = useState(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  // Logout function
  const logout = useCallback(() => {
    const bankDokumenSessionToken = user?.bankDokumenSessionToken;
    if (bankDokumenSessionToken) {
      void supabase.functions.invoke('bank-dokumen', {
        body: { action: 'logout', sessionToken: bankDokumenSessionToken },
      }).then(({ error }) => {
        if (error) console.warn('[AuthContext.logout] Sesi Bank Dokumen tidak dapat dicabut:', error);
      }).catch((error: unknown) => {
        console.error('[AuthContext.logout] Gagal mencabut sesi Bank Dokumen:', error);
      });
    }
    setUser(null);
    localStorage.removeItem('simaja_user');
    localStorage.removeItem('simaja_last_activity');
  }, [user]);

  // Reset idle timer on user activity
  const resetIdleTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    localStorage.setItem('simaja_last_activity', lastActivityRef.current.toString());
    
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
    }
    
    if (user) {
      idleTimerRef.current = setTimeout(() => {
        console.log('User idle for 24 hours, logging out...');
        logout();
      }, IDLE_TIMEOUT_MS);
    }
  }, [user, logout]);

  // Check if user was idle for too long on app load
  useEffect(() => {
    const lastActivity = localStorage.getItem('simaja_last_activity');
    if (lastActivity && user) {
      const timeSinceLastActivity = Date.now() - parseInt(lastActivity, 10);
      if (timeSinceLastActivity >= IDLE_TIMEOUT_MS) {
        console.log('User was idle for more than 24 hours, logging out...');
        logout();
        return;
      }
    }
  }, [logout, user]);

  // Set up activity listeners
  useEffect(() => {
    if (!user) {
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
      }
      return;
    }

    // Activity events to track
    const activityEvents = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
    
    // Throttle activity updates to prevent excessive writes
    let lastUpdate = 0;
    const throttledReset = () => {
      const now = Date.now();
      if (now - lastUpdate > 60000) { // Update at most once per minute
        lastUpdate = now;
        resetIdleTimer();
      }
    };

    // Add event listeners
    activityEvents.forEach(event => {
      document.addEventListener(event, throttledReset, { passive: true });
    });

    // Initialize timer
    resetIdleTimer();

    // Cleanup
    return () => {
      activityEvents.forEach(event => {
        document.removeEventListener(event, throttledReset);
      });
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
      }
    };
  }, [user, resetIdleTimer]);

  useEffect(() => {
    if (user) {
      localStorage.setItem('simaja_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('simaja_user');
    }
  }, [user]);

  const login = async (username: string, password: string): Promise<boolean> => {
    setIsLoading(true);
    try {
      let userRows: string[][] = [];


      // Login membaca daftar pengguna LANGSUNG dari Google Sheets (tanpa Supabase).
      try {
        const { values } = await readSheetValues({
          spreadsheetId: USERS_SPREADSHEET_ID,
          range: 'user!A:G',
        });
        userRows = values || [];
      } catch (readError) {
        console.error('[AuthContext.login] Gagal membaca sheet user:', readError);
        setIsLoading(false);
        return false;
      }

      if (userRows.length <= 1) {
        setIsLoading(false);
        return false;
      }

      const users = userRows.slice(1).map((row: string[], index: number) => ({
        rowIndex: index + 2,
        username: row[0]?.trim() || "",
        password: row[1]?.trim() || "",
        role: row[2]?.trim() || "",
        satker: row[5]?.trim() || "",
        spkFunction: row[6]?.trim() || ""
      }));

      const foundUser = users.find(
        (u: { username: string; password: string; role: string; satker: string }) =>
          u.username.toLowerCase() === username.toLowerCase() &&
          u.password === password
      );

      if (foundUser) {
        let sitatanToken: string | undefined;
        let sitatanSessionError: string | undefined;
        let karierkuToken: string | undefined;
        let bankDokumenSessionToken: string | undefined;
        let bankDokumenSessionError: string | undefined;
        let mitra2027SessionToken: string | undefined;
        let sensusKbliSessionToken: string | undefined;
        if (foundUser.satker) {
          try {
            const data = await invokeSitatanAppsScript<{ sessionToken?: string }>({
              operation: 'sitatan-authenticate',
              username: foundUser.username,
              password,
              satker: foundUser.satker,
            });
            if (typeof data.sessionToken !== 'string' || !isSitatanAppsScriptSessionToken(data.sessionToken)) {
              throw new Error('Apps Script tidak memberikan sesi Sitatan yang valid.');
            }
            sitatanToken = data.sessionToken;
          } catch (sessionError) {
            console.warn('[AuthContext.login] Tidak dapat membuat sesi Sitatan:', sessionError);
            sitatanSessionError = sessionError instanceof Error
              ? sessionError.message
              : 'Sesi Sitatan belum tersedia. Coba masuk kembali setelah integrasi dikonfigurasi.';
          }

          try {
            const data = await invokeKarierkuAppsScript<{ sessionToken?: string }>({
              operation: 'karierku-authenticate',
              username: foundUser.username,
              password,
              satker: foundUser.satker,
            });
            if (typeof data.sessionToken !== 'string' || !isKarierkuAppsScriptSessionToken(data.sessionToken)) {
              throw new Error('Apps Script tidak memberikan sesi KarierKu yang valid.');
            }
            karierkuToken = data.sessionToken;
          } catch (sessionError) {
            console.warn('[AuthContext.login] Tidak dapat membuat sesi KarierKu:', sessionError);
          }
        }

        try {
          const { data, error } = await supabase.functions.invoke('bank-dokumen', {
            body: {
              action: 'login',
              username: foundUser.username,
              password,
            },
          });
          if (error) throw error;
          if (typeof data?.sessionToken !== 'string') {
            throw new Error('Layanan tidak mengembalikan sesi.');
          }
          bankDokumenSessionToken = data.sessionToken;
        } catch (sessionError) {
          console.error('[AuthContext.login] Tidak dapat membuat sesi Bank Dokumen:', sessionError);
          const response = sessionError instanceof Error
            ? (sessionError as Error & { context?: unknown }).context
            : null;
          const responseError = response instanceof Response
            ? await response.clone().json().catch(() => null) as { error?: string } | null
            : null;
          bankDokumenSessionError = responseError?.error
            || (sessionError instanceof Error ? sessionError.message : '')
            || 'Sesi Bank Dokumen belum tersedia. Coba masuk kembali setelah layanan dikonfigurasi.';
        }

        const appsScriptUrl = String(import.meta.env.VITE_MITRA_2027_APPS_SCRIPT_URL || '').trim();
        if (foundUser.satker === '3210' && appsScriptUrl) {
          let bridge: ReturnType<typeof createMitra2027AppsScriptBridge> | null = null;
          try {
            bridge = createMitra2027AppsScriptBridge(appsScriptUrl);
            await bridge.ready;
            const result = await bridge.invoke<unknown>('authenticate', {
              username: foundUser.username,
              password,
            });
            if (
              typeof result !== 'object'
              || result === null
              || !('sessionToken' in result)
              || typeof result.sessionToken !== 'string'
              || !result.sessionToken
            ) {
              throw new Error('Apps Script tidak memberikan sesi Mitra yang valid.');
            }
            mitra2027SessionToken = result.sessionToken;
          } catch (sessionError) {
            console.warn('[AuthContext.login] Tidak dapat membuat sesi Mitra 2027:', sessionError);
          } finally {
            bridge?.dispose();
          }
        }

        if (foundUser.satker === '3210' && SENSUS_KBLI_APPS_SCRIPT_URL) {
          let bridge: ReturnType<typeof createSensusKbliAppsScriptBridge> | null = null;
          try {
            bridge = createSensusKbliAppsScriptBridge(SENSUS_KBLI_APPS_SCRIPT_URL);
            await bridge.ready;
            const result = await bridge.invoke<unknown>('authenticate', {
              username: foundUser.username,
              password,
            });
            if (
              typeof result !== 'object'
              || result === null
              || !('sessionToken' in result)
              || typeof result.sessionToken !== 'string'
              || !result.sessionToken
            ) {
              throw new Error('Apps Script tidak memberikan sesi Kalkulator KBLI yang valid.');
            }
            sensusKbliSessionToken = result.sessionToken;
          } catch (sessionError) {
            console.warn('[AuthContext.login] Tidak dapat membuat sesi Kalkulator KBLI:', sessionError);
          } finally {
            bridge?.dispose();
          }
        }

        console.log('[AuthContext.login] User found:', {
          username: foundUser.username,
          role: foundUser.role,
          satker: foundUser.satker
        });

        setUser({
          username: foundUser.username,
          role: foundUser.role,
          satker: foundUser.satker,
          spkFunction: foundUser.spkFunction,
          sitatanToken,
          sitatanSessionError,
          karierkuToken,
          bankDokumenSessionToken,
          bankDokumenSessionError,
          mitra2027SessionToken,
          sensusKbliSessionToken,
        });

        const loginTimestamp = new Date().toISOString();
        try {
          {
            await supabase.functions.invoke("google-sheets", {
              body: {
                spreadsheetId: USERS_SPREADSHEET_ID,
                operation: "update",
                range: `user!D${foundUser.rowIndex}`,
                values: [[loginTimestamp]]
              }
            });
          }
        } catch (updateErr) {
          console.error("Error updating login timestamp:", updateErr);
        }

        setIsLoading(false);
        return true;
      }

      setIsLoading(false);
      return false;
    } catch (err) {
      console.error("Login error:", err);
      setIsLoading(false);
      return false;
    }
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string,
  ): Promise<"updated" | "invalid-current-password"> => {
    if (!user) throw new Error("Sesi pengguna tidak ditemukan");

    const { values } = await readSheetValues({
      spreadsheetId: USERS_SPREADSHEET_ID,
      range: "user!A:F",
    });
    const currentUserRow = (values || [])
      .slice(1)
      .map((row, index) => ({
        rowIndex: index + 2,
        username: row[0]?.trim() || "",
        password: row[1]?.trim() || "",
      }))
      .find(
        (row) =>
          row.username.toLowerCase() === user.username.toLowerCase() &&
          row.password === currentPassword,
      );

    if (!currentUserRow) return "invalid-current-password";

    const { error } = await supabase.functions.invoke("google-sheets", {
      body: {
        spreadsheetId: USERS_SPREADSHEET_ID,
        operation: "update",
        range: `user!B${currentUserRow.rowIndex}`,
        values: [[newPassword]],
      },
    });
    if (error) throw error;

    return "updated";
  };

  // logout is now defined above with useCallback

  return (
    <AuthContext.Provider value={{ user, login, changePassword, logout, isAuthenticated: !!user, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
