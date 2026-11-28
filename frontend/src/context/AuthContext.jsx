import { createContext, useContext, useState } from 'react';
import { login as apiLogin } from '../api/auth.js';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem('jwl_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    localStorage.removeItem('jwl_user');
    localStorage.removeItem('jwl_token');
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);

  const login = async (email, password) => {
    const { token, user: u } = await apiLogin(email, password);
    localStorage.setItem('jwl_token', token);
    localStorage.setItem('jwl_user', JSON.stringify(u));
    setUser(u);
    return u;
  };

  const logout = () => {
    localStorage.removeItem('jwl_token');
    localStorage.removeItem('jwl_user');
    setUser(null);
  };

  const can = (permissionCode) => user?.permissions?.includes(permissionCode) ?? false;

  return <AuthContext.Provider value={{ user, login, logout, can }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
