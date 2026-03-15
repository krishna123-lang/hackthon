import { createContext, useContext, useState, useEffect } from 'react';
import api from '../utils/api';

const safeGetItem = (key) => {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
};

const safeSetItem = (key, value) => {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Storage might be unavailable (private mode, disabled, etc.)
    }
};

const safeRemoveItem = (key) => {
    try {
        localStorage.removeItem(key);
    } catch {
        // Storage might be unavailable (private mode, disabled, etc.)
    }
};

const safeParse = (value) => {
    if (!value) return null;
    try {
        return JSON.parse(value);
    } catch {
        return null;
    }
};

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const refreshUser = async (token, fallback) => {
        try {
            const res = await api.get('/auth/me');
            const refreshed = { ...fallback, ...res.data, token };
            safeSetItem('user', JSON.stringify(refreshed));
            setUser(refreshed);
            return refreshed;
        } catch {
            return fallback;
        }
    };

    useEffect(() => {
        const token = safeGetItem('token');
        const savedUser = safeGetItem('user');
        const parsedUser = safeParse(savedUser);

        if (token && parsedUser) {
            setUser(parsedUser);
            api.get('/auth/me')
                .then((res) => {
                    const refreshed = { ...parsedUser, ...res.data, token };
                    safeSetItem('user', JSON.stringify(refreshed));
                    setUser(refreshed);
                })
                .catch(() => {
                    // keep cached user if refresh fails
                })
                .finally(() => setLoading(false));
            return;
        }

        if (token && !parsedUser) {
            api.get('/auth/me')
                .then((res) => {
                    const refreshed = { ...res.data, token };
                    safeSetItem('user', JSON.stringify(refreshed));
                    setUser(refreshed);
                })
                .catch(() => {
                    // invalid token or offline
                })
                .finally(() => setLoading(false));
            return;
        }

        setLoading(false);
    }, []);

    const login = async (email, password) => {
        const res = await api.post('/auth/login', { email, password });
        const data = res.data;
        safeSetItem('token', data.token);
        const refreshed = await refreshUser(data.token, data);
        if (!refreshed?.token) {
            safeSetItem('user', JSON.stringify(data));
            setUser(data);
            return data;
        }
        return refreshed;
    };

    const register = async (userData) => {
        const res = await api.post('/auth/register', userData);
        const data = res.data;
        safeSetItem('token', data.token);
        const refreshed = await refreshUser(data.token, data);
        if (!refreshed?.token) {
            safeSetItem('user', JSON.stringify(data));
            setUser(data);
            return data;
        }
        return refreshed;
    };

    const updateUser = (data) => {
        if (!data) return;
        if (data.token) {
            safeSetItem('token', data.token);
        }
        safeSetItem('user', JSON.stringify(data));
        setUser(data);
    };

    const logout = () => {
        safeRemoveItem('token');
        safeRemoveItem('user');
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ user, login, register, logout, updateUser, loading }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);
