// Authentication Module
class AuthManager {
    constructor() {
        this.currentUser = null;
        this.init();
    }

    async init() {
        // Hide loading indicator
        const loadingEl = document.getElementById('app-loading');
        if (loadingEl) {
            loadingEl.style.display = 'none';
        }
        
        // Wait for storage to be initialized
        try {
            await storage.init();
            await storage.initializeDefaultData();
        } catch (e) {
            console.error('Storage initialization failed:', e);
        }
        
        // Check if user is logged in
        const sessionData = localStorage.getItem('userSession');
        if (sessionData) {
            try {
                const session = JSON.parse(sessionData);
                // Check if session is still valid (not expired)
                if (session.expiresAt && new Date(session.expiresAt) > new Date()) {
                    this.currentUser = { email: session.email, id: session.id };
                    // Verify user still exists
                    const users = await storage.getAll('users');
                    const user = users.find(u => u.email === this.currentUser.email);
                    if (user) {
                        // Show dashboard immediately without showing login first
                        UIHelper.showScreen('dashboard');
                        return;
                    }
                } else {
                    // Session expired
                    localStorage.removeItem('userSession');
                    this.currentUser = null;
                }
            } catch (e) {
                localStorage.removeItem('userSession');
                this.currentUser = null;
            }
        }
        // Only show login if not authenticated
        UIHelper.showScreen('login');
    }

    async login(email, password) {
        try {
            await storage.init();
            await storage.initializeDefaultData();

            // Try API login first if online
            if (typeof api !== 'undefined' && api.isOnline) {
                try {
                    const result = await api.login(email, password);
                    if (result.success) {
                        this.currentUser = { email: result.user.email, id: result.user.id };
                        // Create session with expiration (30 days)
                        const sessionData = {
                            email: result.user.email,
                            id: result.user.id,
                            expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
                        };
                        localStorage.setItem('userSession', JSON.stringify(sessionData));
                        // Sync data from server
                        await storage.syncWithServer();
                        UIHelper.showScreen('dashboard');
                        UIHelper.showToast('تم تسجيل الدخول بنجاح', 'success');
                        return true;
                    }
                } catch (apiError) {
                    console.warn('API login failed, trying local:', apiError);
                }
            }

            // Fallback to local login
            const users = await storage.getAllLocal('users');
            const user = users.find(u => u.email === email && u.password === password);

            if (user) {
                this.currentUser = { email: user.email, id: user.id };
                // Create session with expiration (30 days)
                const sessionData = {
                    email: user.email,
                    id: user.id,
                    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
                };
                localStorage.setItem('userSession', JSON.stringify(sessionData));
                UIHelper.showScreen('dashboard');
                UIHelper.showToast('تم تسجيل الدخول بنجاح', 'success');
                return true;
            } else {
                UIHelper.showToast('البريد الإلكتروني أو كلمة المرور غير صحيحة', 'error');
                return false;
            }
        } catch (error) {
            UIHelper.showToast('حدث خطأ أثناء تسجيل الدخول', 'error');
            return false;
        }
    }

    logout() {
        this.currentUser = null;
        localStorage.removeItem('userSession');
        UIHelper.showScreen('login');
        UIHelper.showToast('تم تسجيل الخروج', 'info');
    }

    isAuthenticated() {
        return this.currentUser !== null;
    }
}

const auth = new AuthManager();