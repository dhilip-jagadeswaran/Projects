import { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { setGrowwEnabled } from '../services/growwService';

const AuthContext = createContext(null);

const ADMIN_EMAILS = [
    'dhilipjagadeswaran1804@gmail.com',
    'vivekananthan351@gmail.com',
];

export function useAuth() {
    return useContext(AuthContext);
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    // Restore session from localStorage on mount
    useEffect(() => {
        try {
            const saved = localStorage.getItem('simplify_user');
            if (saved) {
                const parsed = JSON.parse(saved);
                // Check if token is still valid (not expired)
                if (parsed.exp && parsed.exp * 1000 > Date.now()) {
                    setUser(parsed);
                } else {
                    localStorage.removeItem('simplify_user');
                }
            }
            // Dev mode: auto-login with mock admin user for local testing
            if (!localStorage.getItem('simplify_user') && import.meta.env.DEV) {
                const mockUser = {
                    name: 'Dev User',
                    email: 'dhilipjagadeswaran1804@gmail.com',
                    picture: '',
                    sub: 'dev-mock-user',
                    exp: Math.floor(Date.now() / 1000) + 86400 * 30, // 30 days
                    token: 'dev-mock-token',
                };
                setUser(mockUser);
                localStorage.setItem('simplify_user', JSON.stringify(mockUser));
            }
        } catch {
            localStorage.removeItem('simplify_user');
        }
        setLoading(false);
    }, []);

    const isAdmin = useMemo(() => {
        if (!user?.email) return false;
        return ADMIN_EMAILS.includes(user.email.toLowerCase());
    }, [user?.email]);

    // Enable Groww MCP service layer only for admin users
    useEffect(() => {
        setGrowwEnabled(isAdmin);
    }, [isAdmin]);

    const login = (credentialResponse) => {
        // Decode the JWT credential from Google
        const token = credentialResponse.credential;
        const payload = JSON.parse(atob(token.split('.')[1]));

        const userData = {
            name: payload.name,
            email: payload.email,
            picture: payload.picture,
            sub: payload.sub,       // Google unique user ID
            exp: payload.exp,       // token expiry
            token,                  // raw JWT for backend verification
        };

        setUser(userData);
        localStorage.setItem('simplify_user', JSON.stringify(userData));
    };

    const logout = () => {
        setUser(null);
        localStorage.removeItem('simplify_user');
    };

    return (
        <AuthContext.Provider value={{ user, loading, login, logout, isAdmin }}>
            {children}
        </AuthContext.Provider>
    );
}
