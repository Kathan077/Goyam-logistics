import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [activeCompany, setActiveCompanyState] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize from LocalStorage
  useEffect(() => {
    const savedToken = localStorage.getItem('goyam_token');
    const savedUser = localStorage.getItem('goyam_user');
    const savedCompany = localStorage.getItem('goyam_active_company');

    if (savedToken && savedUser) {
      try {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
        if (savedCompany) {
          setActiveCompanyState(JSON.parse(savedCompany));
        }
      } catch (e) {
        localStorage.removeItem('goyam_token');
        localStorage.removeItem('goyam_user');
        localStorage.removeItem('goyam_active_company');
      }
    }
    setIsLoading(false);
  }, []);

  const login = async (email, password) => {
    // api.js interceptor returns response.data (the raw HTTP response body)
    // Server sends: { success: true, data: { user, token }, message: '...' }
    // So the returned value from api.post() is: { success, data: { user, token }, message }
    const body = await api.post('/auth/login', { email, password });

    const loggedInUser = body?.data?.user;
    const authToken = body?.data?.token;

    if (!authToken || !loggedInUser) {
      throw new Error('Login failed: server did not return a valid user or token.');
    }

    localStorage.setItem('goyam_token', authToken);
    localStorage.setItem('goyam_user', JSON.stringify(loggedInUser));

    setToken(authToken);
    setUser(loggedInUser);

    return loggedInUser;
  };

  const setActiveCompany = (company) => {
    if (company) {
      localStorage.setItem('goyam_active_company', JSON.stringify(company));
      setActiveCompanyState(company);
    } else {
      localStorage.removeItem('goyam_active_company');
      setActiveCompanyState(null);
    }
  };

  const logout = () => {
    localStorage.removeItem('goyam_token');
    localStorage.removeItem('goyam_user');
    localStorage.removeItem('goyam_active_company');
    setToken(null);
    setUser(null);
    setActiveCompanyState(null);
  };

  const hasRole = (...roles) => {
    if (!user || !user.role) return false;
    return roles.includes(user.role);
  };

  const value = {
    user,
    token,
    activeCompany,
    setActiveCompany,
    isCompanySelected: !!activeCompany,
    isAuthenticated: !!token && !!user,
    isLoading,
    login,
    logout,
    hasRole,
    isAdmin: user?.role === 'ADMIN',
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
