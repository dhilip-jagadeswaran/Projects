import { useEffect } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion'; // eslint-disable-line no-unused-vars
import { TrendingUp, BarChart3, Shield, Zap, Activity } from 'lucide-react';

export default function Login() {
    const { user, loading, login } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        if (!loading && user) navigate('/', { replace: true });
    }, [user, loading, navigate]);

    const handleSuccess = (credentialResponse) => {
        login(credentialResponse);
        navigate('/');
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-bg-primary flex items-center justify-center">
                <div className="animate-pulse text-text-muted text-sm">Loading…</div>
            </div>
        );
    }

    const features = [
        { icon: TrendingUp, title: 'Smart Stock Analysis', desc: 'AI-powered fundamental & technical scoring' },
        { icon: BarChart3, title: 'Real-Time Data', desc: 'Live prices, iNAV, and market movers' },
        { icon: Shield, title: 'Risk Assessment', desc: 'Safety scores and debt analysis' },
        { icon: Zap, title: 'Instant Screener', desc: 'Natural language stock screening' },
        { icon: Activity, title: 'Technical Indicators', desc: 'RSI, MACD, Bollinger Bands & more' },
    ];

    return (
        <div className="min-h-screen bg-bg-primary flex">
            {/* Left Panel — Branding */}
            <div className="hidden lg:flex flex-col justify-center items-center w-1/2 p-12 relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-accent-purple/20 via-bg-primary to-accent-cyan/10" />
                <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-accent-purple/10 rounded-full blur-3xl" />
                <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-accent-cyan/10 rounded-full blur-3xl" />

                <div className="relative z-10 max-w-md">
                    <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
                        <h1 className="text-5xl font-black text-text-highlight mb-2 tracking-tight">
                            <span className="bg-gradient-to-r from-accent-green via-accent-cyan to-accent-purple bg-clip-text text-transparent">
                                Simplify
                            </span>
                        </h1>
                        <p className="text-text-secondary text-lg mb-10">
                            The Almighty Stock Analysis Platform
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
                                <div className="w-10 h-10 rounded-lg bg-accent-purple/20 flex items-center justify-center flex-shrink-0">
                                    <f.icon className="w-5 h-5 text-accent-purple" />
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
                    <div className="glass-card p-8 text-center">
                        {/* Mobile Logo */}
                        <div className="lg:hidden mb-6">
                            <h1 className="text-3xl font-black">
                                <span className="bg-gradient-to-r from-accent-green via-accent-cyan to-accent-purple bg-clip-text text-transparent">
                                    Simplify
                                </span>
                            </h1>
                            <p className="text-text-muted text-sm mt-1">Stock Analysis Platform</p>
                        </div>

                        <div className="w-16 h-16 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-accent-purple/30 to-accent-cyan/30 flex items-center justify-center">
                            <Shield className="w-8 h-8 text-accent-purple" />
                        </div>

                        <h2 className="text-2xl font-bold text-text-highlight mb-2">Welcome</h2>
                        <p className="text-text-muted text-sm mb-8">
                            Sign in with your Google account to access your personalized dashboard
                        </p>

                        {/* Google Sign-In Button */}
                        <div className="flex justify-center mb-6">
                            <GoogleLogin
                                onSuccess={handleSuccess}
                                onError={() => console.error('Google Login Failed')}
                                theme="filled_black"
                                size="large"
                                shape="pill"
                                text="signin_with"
                                width="300"
                            />
                        </div>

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
        </div>
    );
}
