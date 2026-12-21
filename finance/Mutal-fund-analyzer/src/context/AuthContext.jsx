import { createContext, useContext, useState } from 'react';

const AuthContext = createContext(null);

const ADMIN_EMAILS = [
    'dhilipjagadeswaran1804@gmail.com',
    'yadhikalam@gmail.com',
];

export function useAuth() {
    return useContext(AuthContext);
}

function getMockUser() {
    return {
        name: 'Dev User',
        email: 'dhilipjagadeswaran1804@gmail.com',
        picture: '',
        sub: 'dev-mock-user',
        exp: Math.floor(Date.now() / 1000) + 86400 * 30,
        token: 'dev-mock-token',
    };
}

function decodeJwtPayload(token) {
    if (typeof token !== 'string') throw new Error('Missing credential token');
    const parts = token.split('.');
    if (parts.length < 2) throw new Error('Malformed JWT credential');
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
}

function getInitialUser() {
    try {
        const saved = localStorage.getItem('fundlens_user');
        if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed && parsed.sub && parsed.exp && parsed.exp * 1000 > Date.now()) {
                return parsed;
            }
            localStorage.removeItem('fundlens_user');
        }

        if (import.meta.env.DEV && import.meta.env.VITE_DEV_AUTO_LOGIN === 'true') {
            const mockUser = getMockUser();
            localStorage.setItem('fundlens_user', JSON.stringify(mockUser));
            return mockUser;
        }
    } catch {
        try { localStorage.removeItem('fundlens_user'); } catch { /* ignore storage errors */ }
    }

    return null;
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => getInitialUser());
    const loading = false;
    const isAdmin = !!user?.email && ADMIN_EMAILS.includes(user.email.toLowerCase());

    const login = (credentialResponse) => {
        const token = credentialResponse?.credential;
        const payload = decodeJwtPayload(token);
        if (!payload?.sub || !payload?.email) {
            throw new Error('Invalid Google credential payload');
        }
        if (payload.exp && payload.exp * 1000 <= Date.now()) {
            throw new Error('Google credential has expired');
        }

        const userData = {
            name: payload.name || payload.email,
            email: payload.email,
            picture: payload.picture || '',
            sub: payload.sub,
            exp: payload.exp,
            token,
        };

        setUser(userData);
        try {
            localStorage.setItem('fundlens_user', JSON.stringify(userData));
        } catch {
            /* ignore storage quota/privacy-mode errors */
        }
    };

    const logout = () => {
        setUser(null);
        try {
            localStorage.removeItem('fundlens_user');
        } catch {
            /* ignore storage errors */
        }
    };

    return (
        <AuthContext.Provider value={{ user, loading, login, logout, isAdmin }}>
            {children}
        </AuthContext.Provider>
    );
}
