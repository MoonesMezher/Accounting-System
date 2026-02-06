// Storage Manager - Handles all JSON data operations
class StorageManager {
    constructor() {
        this.dbName = 'AccountingAppDB';
        this.dbVersion = 1;
        this.db = null;
        this.init();
    }

    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.dbVersion);

            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                this.db = request.result;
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

    // Generic get all
    async getAll(storeName) {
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
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.get(id);

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    // Generic add
    async add(storeName, item) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.add(item);

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    // Generic update
    async update(storeName, item) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.put(item);

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    // Generic delete
    async delete(storeName, id) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.delete(id);

            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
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