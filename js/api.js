// API Manager - Handles communication with backend server
class APIManager {
    constructor() {
        // Always use relative path - works with same server
        this.baseURL = '/api';
        this.isOnline = navigator.onLine;
        this.setupOnlineListener();
    }

    setupOnlineListener() {
        window.addEventListener('online', () => {
            this.isOnline = true;
            console.log('Online - syncing data...');
            storage.syncWithServer();
        });

        window.addEventListener('offline', () => {
            this.isOnline = false;
            console.log('Offline - using local storage');
        });
    }

    async request(endpoint, options = {}) {
        if (!this.isOnline) {
            throw new Error('Offline - cannot make API request');
        }

        try {
            const response = await fetch(`${this.baseURL}${endpoint}`, {
                headers: {
                    'Content-Type': 'application/json',
                    ...options.headers
                },
                ...options
            });

            if (!response.ok) {
                throw new Error(`API error: ${response.statusText}`);
            }

            return await response.json();
        } catch (error) {
            console.error('API request failed:', error);
            throw error;
        }
    }

    async getAll(storeName) {
        try {
            const endpoint = this.getEndpoint(storeName);
            return await this.request(endpoint);
        } catch (error) {
            // Fallback to local storage if offline
            if (typeof storage !== 'undefined') {
                return await storage.getAllLocal(storeName);
            }
            throw error;
        }
    }

    async getById(storeName, id) {
        try {
            const endpoint = `${this.getEndpoint(storeName)}/${id}`;
            return await this.request(endpoint);
        } catch (error) {
            if (typeof storage !== 'undefined') {
                return await storage.getByIdLocal(storeName, id);
            }
            throw error;
        }
    }

    async add(storeName, item) {
        // Save locally first if storage is available
        let localId = null;
        if (typeof storage !== 'undefined') {
            localId = await storage.addLocal(storeName, item);
        }

        // Then sync with server if online
        if (this.isOnline) {
            try {
                const result = await this.request(this.getEndpoint(storeName), {
                    method: 'POST',
                    body: JSON.stringify(item)
                });
                // Update local ID with server ID
                if (typeof storage !== 'undefined' && result.id && result.id !== localId) {
                    await storage.updateLocalId(storeName, localId, result.id);
                }
                return result.id || localId;
            } catch (error) {
                console.warn('Failed to sync with server, saved locally:', error);
                return localId;
            }
        }

        return localId;
    }

    async update(storeName, item) {
        // Update locally first if storage is available
        if (typeof storage !== 'undefined') {
            await storage.updateLocal(storeName, item);
        }

        // Then sync with server if online
        if (this.isOnline && item.id) {
            try {
                await this.request(`${this.getEndpoint(storeName)}/${item.id}`, {
                    method: 'PUT',
                    body: JSON.stringify(item)
                });
            } catch (error) {
                console.warn('Failed to sync update with server:', error);
            }
        }
    }

    async delete(storeName, id) {
        // Delete locally first if storage is available
        if (typeof storage !== 'undefined') {
            await storage.deleteLocal(storeName, id);
        }

        // Then sync with server if online
        if (this.isOnline) {
            try {
                await this.request(`${this.getEndpoint(storeName)}/${id}`, {
                    method: 'DELETE'
                });
            } catch (error) {
                console.warn('Failed to sync delete with server:', error);
            }
        }
    }

    async syncAll() {
        if (!this.isOnline) return;

        try {
            const data = await this.request('/sync');
            if (typeof storage !== 'undefined') {
                await storage.syncFromServer(data);
            }
            return data;
        } catch (error) {
            console.error('Failed to sync all data:', error);
            throw error;
        }
    }

    getEndpoint(storeName) {
        const endpoints = {
            'users': '/users',
            'categories': '/categories',
            'products': '/products',
            'exchange_rates': '/exchange-rates',
            'transactions': '/transactions',
            'creditors_debtors': '/creditors-debtors',
            'settings': '/settings'
        };
        return endpoints[storeName] || `/${storeName}`;
    }

    async login(email, password) {
        try {
            const result = await this.request('/users/login', {
                method: 'POST',
                body: JSON.stringify({ email, password })
            });
            return result;
        } catch (error) {
            throw error;
        }
    }
}

const api = new APIManager();
