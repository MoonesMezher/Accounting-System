// Storage Manager - Handles all JSON data operations with API sync
class StorageManager {
    constructor() {
        this.dbName = 'AccountingAppDB';
        this.dbVersion = 1;
        this.db = null;
        this.syncInProgress = false;
        this.init();
    }

    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.dbVersion);

            request.onerror = () => reject(request.error);
            request.onsuccess = async () => {
                this.db = request.result;
                // Initialize default data
                await this.initializeDefaultData();
                // Try to sync with server if online
                if (typeof api !== 'undefined' && api.isOnline) {
                    setTimeout(() => this.syncWithServer(), 1000);
                }
                resolve();
            };

            request.onupgradeneeded = (event) => {
                const db = event.target.result;

                // Create object stores for each JSON file
                const stores = [
                    'users', 'categories', 'products', 'exchange_rates',
                    'transactions', 'creditors_debtors', 'settings'
                ];

                stores.forEach(storeName => {
                    if (!db.objectStoreNames.contains(storeName)) {
                        db.createObjectStore(storeName, { keyPath: 'id', autoIncrement: true });
                    }
                });
            };
        });
    }

    // Generic get all - tries API first, falls back to local
    async getAll(storeName) {
        // Try API first if online and api is available
        if (typeof api !== 'undefined' && api.isOnline) {
            try {
                const data = await api.getAll(storeName);
                // Update local cache
                await this.syncStoreFromServer(storeName, data);
                return data;
            } catch (error) {
                console.warn('API getAll failed, using local:', error);
            }
        }
        // Fallback to local
        return await this.getAllLocal(storeName);
    }

    // Local get all
    async getAllLocal(storeName) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.getAll();

            request.onsuccess = () => resolve(request.result || []);
            request.onerror = () => reject(request.error);
        });
    }

    // Generic get by ID
    async getById(storeName, id) {
        if (typeof api !== 'undefined' && api.isOnline) {
            try {
                return await api.getById(storeName, id);
            } catch (error) {
                console.warn('API getById failed, using local:', error);
            }
        }
        return await this.getByIdLocal(storeName, id);
    }

    // Local get by ID
    async getByIdLocal(storeName, id) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.get(id);

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    // Generic add - saves locally and syncs with API
    async add(storeName, item) {
        // Save locally first
        const localId = await this.addLocal(storeName, item);
        
        // Then sync with API if online
        if (typeof api !== 'undefined' && api.isOnline) {
            try {
                const serverId = await api.add(storeName, item);
                // Update local item with server ID if different
                if (serverId && serverId !== localId) {
                    await this.updateLocalId(storeName, localId, serverId);
                }
                return serverId || localId;
            } catch (error) {
                console.warn('Failed to sync add with server:', error);
                return localId;
            }
        }
        return localId;
    }

    // Local add
    async addLocal(storeName, item) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.add(item);

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    // Generic update - updates locally and syncs with API
    async update(storeName, item) {
        // Update locally first
        await this.updateLocal(storeName, item);
        
        // Then sync with API if online
        if (typeof api !== 'undefined' && api.isOnline) {
            try {
                await api.update(storeName, item);
            } catch (error) {
                console.warn('Failed to sync update with server:', error);
            }
        }
    }

    // Local update
    async updateLocal(storeName, item) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.put(item);

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    // Generic delete - deletes locally and syncs with API
    async delete(storeName, id) {
        // Delete locally first
        await this.deleteLocal(storeName, id);
        
        // Then sync with API if online
        if (typeof api !== 'undefined' && api.isOnline) {
            try {
                await api.delete(storeName, id);
            } catch (error) {
                console.warn('Failed to sync delete with server:', error);
            }
        }
    }

    // Local delete
    async deleteLocal(storeName, id) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.delete(id);

            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    // Update local ID when syncing with server
    async updateLocalId(storeName, oldId, newId) {
        const item = await this.getByIdLocal(storeName, oldId);
        if (item) {
            await this.deleteLocal(storeName, oldId);
            item.id = newId;
            await this.updateLocal(storeName, item);
        }
    }

    // Sync store from server data
    async syncStoreFromServer(storeName, serverData) {
        const localData = await this.getAllLocal(storeName);
        const serverIds = new Set(serverData.map(item => item.id));
        
        // Remove items that don't exist on server
        for (const localItem of localData) {
            if (!serverIds.has(localItem.id)) {
                await this.deleteLocal(storeName, localItem.id);
            }
        }
        
        // Add or update items from server
        for (const serverItem of serverData) {
            await this.updateLocal(storeName, serverItem);
        }
    }

    // Sync all data from server
    async syncWithServer() {
        if (typeof api === 'undefined' || !api.isOnline || this.syncInProgress) return;
        
        this.syncInProgress = true;
        try {
            await api.syncAll();
            if (typeof UIHelper !== 'undefined') {
                UIHelper.showToast('تم مزامنة البيانات مع الخادم', 'success');
            }
        } catch (error) {
            console.error('Sync failed:', error);
        } finally {
            this.syncInProgress = false;
        }
    }

    // Sync from server data object
    async syncFromServer(data) {
        const stores = ['categories', 'products', 'exchange_rates', 'transactions', 'creditors_debtors', 'settings'];
        for (const storeName of stores) {
            if (data[storeName]) {
                await this.syncStoreFromServer(storeName, data[storeName]);
            }
        }
    }

    // Export all data as JSON
    async exportData() {
        const data = {
            users: await this.getAll('users'),
            categories: await this.getAll('categories'),
            products: await this.getAll('products'),
            exchange_rates: await this.getAll('exchange_rates'),
            transactions: await this.getAll('transactions'),
            creditors_debtors: await this.getAll('creditors_debtors'),
            settings: await this.getAll('settings'),
            exportDate: new Date().toISOString()
        };
        return JSON.stringify(data, null, 2);
    }

    // Import data from JSON
    async importData(jsonString, replace = false) {
        try {
            const data = JSON.parse(jsonString);

            if (replace) {
                // Clear all stores
                const stores = ['users', 'categories', 'products', 'exchange_rates',
                    'transactions', 'creditors_debtors', 'settings'
                ];

                for (const storeName of stores) {
                    const transaction = this.db.transaction([storeName], 'readwrite');
                    const store = transaction.objectStore(storeName);
                    await new Promise((resolve, reject) => {
                        const request = store.clear();
                        request.onsuccess = () => resolve();
                        request.onerror = () => reject(request.error);
                    });
                }
            }

            // Import data
            for (const storeName in data) {
                if (storeName === 'exportDate') continue;
                if (Array.isArray(data[storeName])) {
                    for (const item of data[storeName]) {
                        await this.add(storeName, item);
                    }
                }
            }

            return true;
        } catch (error) {
            throw new Error('فشل استيراد البيانات: ' + error.message);
        }
    }

    // Initialize default data
    async initializeDefaultData() {
        // Check if user exists
        const users = await this.getAll('users');
        if (users.length === 0) {
            await this.add('users', {
                email: 'admin@example.com',
                password: 'admin123', // In production, hash this
                createdAt: new Date().toISOString()
            });
        }

        // Initialize exchange rates if empty
        const rates = await this.getAll('exchange_rates');
        if (rates.length === 0) {
            // العملة الأساسية: الدولار
            await this.add('exchange_rates', {
                name: 'دولار',
                symbol: 'USD',
                rate: 1,
                isBase: true
            });
            // سعر صرف الليرة السورية الجديدة بالدولار
            // يمكن تعديل هذا السعر من الإعدادات (مثال: 4500 ليرة جديدة = 1 دولار)
            await this.add('exchange_rates', {
                name: 'ليرة سورية جديدة',
                symbol: 'NSP',
                rate: 4500, // 4500 ليرة جديدة = 1 دولار
                conversionFactor: 0.01 // للتحويل من القديمة: 1000 قديمة = 10 جديدة
            });
            // الليرة القديمة: يتم حسابها تلقائياً بناءً على العلاقة
            // إذا كانت 4500 جديدة = 1 دولار، فإن 450000 قديمة = 1 دولار
            // (لأن 1000 قديمة = 10 جديدة، لذا 4500 جديدة = 450000 قديمة)
            await this.add('exchange_rates', {
                name: 'ليرة سورية قديمة',
                symbol: 'OSP',
                rate: 450000, // 450000 ليرة قديمة = 1 دولار (4500 * 100)
                conversionFactor: 100 // للتحويل للجديدة: 1000 قديمة = 10 جديدة
            });
        } else {
            // تحديث سعر الليرة القديمة تلقائياً عند تغيير سعر الجديدة
            const newSP = rates.find(r => r.symbol === 'NSP');
            const oldSP = rates.find(r => r.symbol === 'OSP');
            if (newSP && oldSP && !oldSP.autoUpdated) {
                // تحديث تلقائي: 1000 قديمة = 10 جديدة
                oldSP.rate = newSP.rate * 100;
                oldSP.autoUpdated = true;
                await this.update('exchange_rates', oldSP);
            }
        }

        // Initialize settings if empty
        const settings = await this.getAll('settings');
        if (settings.length === 0) {
            await this.add('settings', {
                baseCurrency: 'USD',
                language: 'ar',
                dateFormat: 'YYYY-MM-DD'
            });
        }
    }
}

// Create global instance
const storage = new StorageManager();