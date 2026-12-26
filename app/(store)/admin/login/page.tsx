'use client';

import { useState } from 'react';
import { auth } from '@/lib/firebase';
import { browserSessionPersistence, setPersistence, signInWithEmailAndPassword, signOut } from 'firebase/auth';

export default function AdminLogin() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [message, setMessage] = useState('');
    const [isLoading, setIsLoading] = useState(false);


    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setMessage('');
        setIsLoading(true);
        try {
            await setPersistence(auth, browserSessionPersistence);
            const { user } = await signInWithEmailAndPassword(auth, email.trim(), password);
            const response = await fetch('/api/session', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: await user.getIdToken(true) })
            });
            const { role, code } = await response.json();
            if (!response.ok || !['admin', 'staff'].includes(role)) {
                await signOut(auth);
                const reasons: Record<string, string> = {
                    missing_role: 'Your password was accepted, but this account has no team role. Ask the project owner to assign admin or staff access.',
                    origin: 'Open the team login at www.sangeetsarathi.com and try again.',
                    reauthenticate: 'Your sign-in expired. Please sign in again.',
                    invalid_session: 'Your session could not be verified. Please sign in again.',
                };
                setMessage(reasons[code] || 'The sign-in service is unavailable. Please try again later.');
                return;
            }
            window.location.replace(role === 'admin' ? '/admin/dashboard' : '/trinityentries/entries');
        } catch (error) {
            await signOut(auth).catch(() => undefined);
            const code = error instanceof Error && 'code' in error ? error.code : '';
            if (code === 'auth/too-many-requests') {
                setMessage('Too many attempts. Please wait before trying again.');
            } else if (typeof code === 'string' && ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(code)) {
                setMessage('Check your email address and password.');
            } else {
                setMessage('Could not connect to the sign-in service. Please try again later.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <main className="container" style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div className="glass-panel" style={{ padding: '3rem', width: '100%', maxWidth: '400px', borderRadius: '8px' }}>
                <h1 style={{ marginBottom: '2rem', textAlign: 'center' }}>Team sign in</h1>
                <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Email</label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            style={{ width: '100%', padding: '0.8rem', background: '#222', border: '1px solid #333', color: '#fff', borderRadius: '4px' }}
                            placeholder="Email address"
                        />
                    </div>
                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.9rem' }}>Password</label>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            style={{ width: '100%', padding: '0.8rem', background: '#222', border: '1px solid #333', color: '#fff', borderRadius: '4px' }}
                            placeholder="Password"
                        />
                    </div>
                    {message && <p role="alert" style={{ color: '#ffb4a2' }}>{message}</p>}
                    <button type="submit" disabled={isLoading} className="btn-primary" style={{ marginTop: '1rem', opacity: isLoading ? 0.7 : 1 }}>
                        {isLoading ? 'Authenticating...' : 'Login'}
                    </button>
                </form>
            </div>
        </main>
    );
}
