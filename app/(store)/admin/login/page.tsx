'use client';

import { useState } from 'react';
import { auth } from '@/lib/firebase';
import { browserSessionPersistence, setPersistence, signInWithEmailAndPassword, signOut } from 'firebase/auth';

export default function AdminLogin() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);


    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        try {
            await setPersistence(auth, browserSessionPersistence);
            const { user } = await signInWithEmailAndPassword(auth, email, password);
            const response = await fetch('/api/session', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: await user.getIdToken(true) })
            });
            if (!response.ok) throw new Error();
            const { role } = await response.json();
            window.location.replace(role === 'admin' ? '/admin/dashboard' : '/trinityentries/entries');
        } catch {
            await signOut(auth);
            alert('Invalid credentials or authentication failed');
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
                    <button type="submit" disabled={isLoading} className="btn-primary" style={{ marginTop: '1rem', opacity: isLoading ? 0.7 : 1 }}>
                        {isLoading ? 'Authenticating...' : 'Login'}
                    </button>
                </form>
            </div>
        </main>
    );
}
