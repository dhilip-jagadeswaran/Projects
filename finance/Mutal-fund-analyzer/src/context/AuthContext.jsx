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

function getInitialUser() {
    try {
        const saved = localStorage.getItem('fundlens_user');
        if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed.exp && parsed.exp * 1000 > Date.now()) {
                return parsed;
            }
            localStorage.removeItem('fundlens_user');
        }

        // Auto-login as guest in all environments
        // (Google OAuth can still override this via the login page)
        const mockUser = getMockUser();
        localStorage.setItem('fundlens_user', JSON.stringify(mockUser));
        return mockUser;
    } catch {
        localStorage.removeItem('fundlens_user');
    }

    return null;
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => getInitialUser());
    const loading = false;
    const isAdmin = !!user?.email && ADMIN_EMAILS.includes(user.email.toLowerCase());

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
        localStorage.setItem('fundlens_user', JSON.stringify(userData));
    };

    const logout = () => {
        setUser(null);
        localStorage.removeItem('fundlens_user');
    };

    return (
        <AuthContext.Provider value={{ user, loading, login, logout, isAdmin }}>
            {children}
        </AuthContext.Provider>
    );
}
