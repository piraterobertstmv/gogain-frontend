import { PageHeader } from '../components/ui';
import { initials } from './patients/shared';
import { useState } from 'react';

export function Settings({ user } : { user: any }) {
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [isLoading, setIsLoading] = useState(false)
    const [message, setMessage] = useState<{text: string, type: 'success' | 'error'} | null>(null)

    const handleChangePassword = async (e: any) => {
        e.preventDefault();
        setIsLoading(true);
        setMessage(null);

        if (password.length < 8) {
            setMessage({text: 'Password must have at least 8 characters', type: 'error'});
            setIsLoading(false);
            return;
        }

        try {
            // Use environment variable for API URL instead of hardcoded localhost
            const apiUrl = import.meta.env.VITE_API_URL || 'https://gogain-backend.onrender.com/';
            
            // Get authentication token
            const token = localStorage.getItem('authToken');
            if (!token) {
                throw new Error('Authentication token not found');
            }
            
            const response = await fetch(`${apiUrl}users/${user._id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ password }),
            });
    
            
            if (!response.ok) {
                const errorData = await response.json()
                throw new Error(errorData.message || 'Password change failed')
            }

            setMessage({text: 'Password successfully changed', type: 'success'});
            setPassword(''); // Clear the password field after successful change

        } catch (error: any) {
            console.error('Password change error:', error);
            setMessage({text: `Password change failed: ${error.message || 'Unknown error'}`, type: 'error'});
        } finally {
            setIsLoading(false);
        }
    };
    
    const name = `${user?.firstName || ''} ${user?.lastName || ''}`.trim();

    return (
        <div className="pt pt-page">
            <PageHeader title="Settings" subtitle="Your account" />

            <div className="pt-card">
                <div className="pt-hero">
                    <span className="pt-avatar pt-avatar-lg">{initials(user)}</span>
                    <div className="pt-hero-main">
                        <div className="pt-hero-name">{name || 'My account'}</div>
                        <div className="pt-hero-contact">
                            {user?.email && <span>✉️ {user.email}</span>}
                            <span className={`pt-badge ${user?.isAdmin ? 'pt-badge-orange' : ''}`}>{user?.isAdmin ? 'Administrator' : 'Regular user'}</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="pt-card">
                <h2>Change password</h2>
                <form onSubmit={handleChangePassword} style={{ maxWidth: 460 }}>
                    <div className="pt-field">
                        <label htmlFor="new-password">New password</label>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <input
                                id="new-password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="new-password"
                                placeholder="At least 8 characters"
                                onChange={(e) => setPassword(e.target.value)}
                                value={password}
                                style={{ flex: 1 }}
                            />
                            <button type="button" className="pt-btn pt-btn-ghost" onClick={() => setShowPassword(!showPassword)}>
                                {showPassword ? "Hide" : "Show"}
                            </button>
                        </div>
                    </div>
                    {message && (
                        <div className={`pt-alert ${message.type === 'success' ? '' : 'pt-alert-red'}`} style={message.type === 'success' ? { background: '#E9F7EF', color: '#1F7A45', border: '1px solid #C9EBD6', marginTop: 14, marginBottom: 0 } : { marginTop: 14, marginBottom: 0 }}>
                            {message.text}
                        </div>
                    )}
                    <button type="submit" className="pt-btn pt-btn-primary" style={{ marginTop: 16 }} disabled={isLoading || password.length === 0}>
                        {isLoading ? 'Changing password…' : 'Change password'}
                    </button>
                </form>
            </div>
        </div>
    )
}