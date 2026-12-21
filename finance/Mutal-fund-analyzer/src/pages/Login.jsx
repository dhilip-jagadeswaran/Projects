import { useEffect, useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BarChart3, TrendingUp, Shield, Layers, GitCompare, Calculator } from 'lucide-react';
import AIChat from '../components/ai/LazyAIChat';
import { buildLoginContext, SUGGESTIONS } from '../services/pageAI';

const features = [
    { icon: TrendingUp,  title: 'Rolling Returns',    desc: 'Compare fund performance across 1Y, 3Y, 5Y horizons' },
    { icon: Layers,      title: 'All SEBI Categories', desc: '36+ fund types from Large Cap to ELSS to Gilt' },
    { icon: GitCompare,  title: 'Side-by-Side Compare', desc: 'Deep-dive 22+ metrics across any funds you pick' },
    { icon: Calculator,  title: 'SIP & TER Calculator', desc: 'Model future corpus and true expense impact' },
    { icon: Shield,      title: 'Risk Analysis',        desc: 'Volatility, Sharpe, Sortino, max drawdown' },
];

export default function Login() {
    const { user, loading, login } = useAuth();
    const [authError, setAuthError] = useState('');
    const navigate = useNavigate();
    const aiContext = buildLoginContext(features);

    useEffect(() => {
        if (!loading && user) navigate('/', { replace: true });
    }, [user, loading, navigate]);

    const handleSuccess = (credentialResponse) => {
        try {
            setAuthError('');
            login(credentialResponse);
            navigate('/');
        } catch (err) {
            setAuthError(err?.message || 'Unable to verify Google login credential.');
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-bg-primary flex items-center justify-center">
                <div className="animate-pulse text-text-muted text-sm">Loading…</div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-bg-primary flex">
            {/* Left Panel — Branding */}
            <div className="hidden lg:flex flex-col justify-center items-center w-1/2 p-12 relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-accent-amber/15 via-bg-primary to-accent-teal/10" />
                <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-accent-amber/8 rounded-full blur-3xl" />
                <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-accent-teal/8 rounded-full blur-3xl" />

                <div className="relative z-10 max-w-md">
                    <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
                        <div className="flex items-center gap-3 mb-3">
                            <BarChart3 className="w-10 h-10 text-accent-amber" />
                            <h1 className="text-5xl font-black text-text-highlight tracking-tight">
                                Fund<span className="text-accent-amber">Lens</span>
                            </h1>
                        </div>
                        <p className="text-text-secondary text-lg mb-10">
                            Your intelligent mutual fund analysis platform
                        </p>
                    </motion.div>

                    <div className="space-y-4">
                        {features.map((f, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: 0.2 + i * 0.1 }}
                                className="flex items-center gap-4 p-3 rounded-xl bg-bg-card/40 backdrop-blur-sm border border-border/50"
                            >
                                <div className="w-10 h-10 rounded-lg bg-accent-amber/15 flex items-center justify-center flex-shrink-0">
                                    <f.icon className="w-5 h-5 text-accent-amber" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-text-highlight">{f.title}</p>
                                    <p className="text-xs text-text-muted">{f.desc}</p>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Right Panel — Login Card */}
            <div className="flex-1 flex items-center justify-center p-8">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.4 }}
                    className="w-full max-w-md"
                >
                    <div className="bg-bg-surface border border-border rounded-2xl p-8 text-center shadow-2xl">
                        {/* Mobile Logo */}
                        <div className="lg:hidden mb-6">
                            <div className="flex items-center justify-center gap-2 mb-1">
                                <BarChart3 className="w-7 h-7 text-accent-amber" />
                                <h1 className="text-3xl font-black">
                                    Fund<span className="text-accent-amber">Lens</span>
                                </h1>
                            </div>
                            <p className="text-text-muted text-sm">Mutual Fund Analysis Platform</p>
                        </div>

                        <div className="w-16 h-16 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-accent-amber/25 to-accent-teal/20 flex items-center justify-center border border-accent-amber/20">
                            <BarChart3 className="w-8 h-8 text-accent-amber" />
                        </div>

                        <h2 className="text-2xl font-bold text-text-highlight mb-2">Welcome to FundLens</h2>
                        <p className="text-text-muted text-sm mb-8">
                            Sign in with your Google account to access your personalized fund dashboard
                        </p>

                        {/* Google Sign-In Button */}
                        <div className="flex justify-center mb-4">
                            <GoogleLogin
                                onSuccess={handleSuccess}
                                onError={() => setAuthError('Google Sign-In failed or was cancelled. Please try again.')}
                                theme="filled_black"
                                size="large"
                                shape="pill"
                                text="signin_with"
                                width="300"
                            />
                        </div>
                        {authError && (
                            <p role="alert" className="text-xs text-accent-rose bg-accent-rose/10 border border-accent-rose/20 rounded-lg px-3 py-2 mb-4">
                                {authError}
                            </p>
                        )}

                        <p className="text-xs text-text-muted mt-6 leading-relaxed">
                            By signing in, you agree to our Terms of Service.
                            <br />Your data stays private and secure.
                        </p>
                    </div>

                    <p className="text-center text-xs text-text-muted mt-6">
                        🔒 Secured with Google OAuth 2.0
                    </p>
                </motion.div>
            </div>

            <AIChat
                context={aiContext}
                suggestions={SUGGESTIONS.login}
                pageName="Login"
                pageId="login"
            />
        </div>
    );
}
