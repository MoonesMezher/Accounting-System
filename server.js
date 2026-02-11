const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());

// Serve static files (CSS, JS, images, etc.)
app.use(express.static(__dirname));

// API Routes - must be before catch-all route

// Database file path
const dbPath = path.join(__dirname, 'data.json');

// Simple JSON database
class JSONDatabase {
    constructor(filePath) {
        this.filePath = filePath;
        this.data = this.load();
    }

    load() {
        try {
            if (fs.existsSync(this.filePath)) {
                const content = fs.readFileSync(this.filePath, 'utf8');
                return JSON.parse(content);
            }
        } catch (error) {
            console.error('Error loading database:', error);
        }
        return this.getDefaultData();
    }

    save() {
        try {
            fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
        } catch (error) {
            console.error('Error saving database:', error);
        }
    }

    getDefaultData() {
        return {
            users: [{
                id: 1,
                email: 'admin@example.com',
                password: 'admin123',
                createdAt: new Date().toISOString()
            }],
            categories: [],
            products: [],
            exchange_rates: [
                { id: 1, name: 'دولار', symbol: 'USD', rate: 1, isBase: true, createdAt: new Date().toISOString() },
                { id: 2, name: 'ليرة سورية جديدة', symbol: 'NSP', rate: 4500, conversionFactor: 0.01, createdAt: new Date().toISOString() },
                { id: 3, name: 'ليرة سورية قديمة', symbol: 'OSP', rate: 450000, conversionFactor: 100, createdAt: new Date().toISOString() }
            ],
            transactions: [],
            creditors_debtors: [],
            settings: [{
                id: 1,
                baseCurrency: 'USD',
                language: 'ar',
                dateFormat: 'YYYY-MM-DD',
                createdAt: new Date().toISOString()
            }]
        };
    }

    getNextId(collection) {
        const items = this.data[collection] || [];
        if (items.length === 0) return 1;
        return Math.max(...items.map(item => item.id || 0)) + 1;
    }

    getAll(collection) {
        return this.data[collection] || [];
    }

    getById(collection, id) {
        const items = this.data[collection] || [];
        return items.find(item => item.id === parseInt(id));
    }

    add(collection, item) {
        if (!this.data[collection]) {
            this.data[collection] = [];
        }
        item.id = this.getNextId(collection);
        if (!item.createdAt) {
            item.createdAt = new Date().toISOString();
        }
        this.data[collection].push(item);
        this.save();
        return item;
    }

    update(collection, id, updates) {
        const items = this.data[collection] || [];
        const index = items.findIndex(item => item.id === parseInt(id));
        if (index !== -1) {
            items[index] = { ...items[index], ...updates };
            this.save();
            return items[index];
        }
        return null;
    }

    delete(collection, id) {
        const items = this.data[collection] || [];
        const index = items.findIndex(item => item.id === parseInt(id));
        if (index !== -1) {
            items.splice(index, 1);
            this.save();
            return true;
        }
        return false;
    }
}

const db = new JSONDatabase(dbPath);

// API Routes

// Users
app.get('/api/users', (req, res) => {
    const users = db.getAll('users').map(u => ({ id: u.id, email: u.email, createdAt: u.createdAt }));
    res.json(users);
});

app.post('/api/users/login', (req, res) => {
    const { email, password } = req.body;
    const users = db.getAll('users');
    const user = users.find(u => u.email === email && u.password === password);
    if (user) {
        res.json({ success: true, user: { id: user.id, email: user.email } });
    } else {
        res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
});

// Categories
app.get('/api/categories', (req, res) => {
    const categories = db.getAll('categories').sort((a, b) => a.id - b.id);
    res.json(categories);
});

app.post('/api/categories', (req, res) => {
    const { name } = req.body;
    const category = db.add('categories', { name, productCount: 0 });
    res.json(category);
});

app.put('/api/categories/:id', (req, res) => {
    const { name } = req.body;
    const updated = db.update('categories', req.params.id, { name });
    if (updated) {
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false, message: 'Category not found' });
    }
});

app.delete('/api/categories/:id', (req, res) => {
    const deleted = db.delete('categories', req.params.id);
    if (deleted) {
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false, message: 'Category not found' });
    }
});

// Products
app.get('/api/products', (req, res) => {
    const products = db.getAll('products').sort((a, b) => a.id - b.id);
    res.json(products.map(p => ({ ...p, prices: typeof p.prices === 'string' ? JSON.parse(p.prices || '{}') : (p.prices || {}) })));
});

app.post('/api/products', (req, res) => {
    const { name, brand, categoryId, costPrice, sellingPrice, stock, prices } = req.body;
    const product = db.add('products', {
        name,
        brand,
        categoryId: parseInt(categoryId),
        costPrice: parseFloat(costPrice),
        sellingPrice: parseFloat(sellingPrice),
        stock: parseInt(stock),
        prices: prices || {}
    });
    res.json(product);
});

app.put('/api/products/:id', (req, res) => {
    const { name, brand, categoryId, costPrice, sellingPrice, stock, prices } = req.body;
    const updated = db.update('products', req.params.id, {
        name,
        brand,
        categoryId: parseInt(categoryId),
        costPrice: parseFloat(costPrice),
        sellingPrice: parseFloat(sellingPrice),
        stock: parseInt(stock),
        prices: prices || {}
    });
    if (updated) {
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false, message: 'Product not found' });
    }
});

app.delete('/api/products/:id', (req, res) => {
    const deleted = db.delete('products', req.params.id);
    if (deleted) {
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false, message: 'Product not found' });
    }
});

// Exchange Rates
app.get('/api/exchange-rates', (req, res) => {
    const rates = db.getAll('exchange_rates').sort((a, b) => a.id - b.id);
    res.json(rates);
});

app.post('/api/exchange-rates', (req, res) => {
    const { name, symbol, rate, isBase, conversionFactor } = req.body;
    const rateData = db.add('exchange_rates', {
        name,
        symbol,
        rate: parseFloat(rate),
        isBase: !!isBase,
        conversionFactor: conversionFactor ? parseFloat(conversionFactor) : null
    });
    res.json(rateData);
});

app.put('/api/exchange-rates/:id', (req, res) => {
    const { name, symbol, rate, isBase, conversionFactor } = req.body;
    const updated = db.update('exchange_rates', req.params.id, {
        name,
        symbol,
        rate: parseFloat(rate),
        isBase: !!isBase,
        conversionFactor: conversionFactor ? parseFloat(conversionFactor) : null
    });
    
    // Auto-update related Syrian pound rates
    if (updated && symbol === 'NSP') {
        const oldSP = db.getAll('exchange_rates').find(r => r.symbol === 'OSP');
        if (oldSP) {
            db.update('exchange_rates', oldSP.id, { rate: parseFloat(rate) * 100 });
        }
    } else if (updated && symbol === 'OSP') {
        const newSP = db.getAll('exchange_rates').find(r => r.symbol === 'NSP');
        if (newSP) {
            db.update('exchange_rates', newSP.id, { rate: parseFloat(rate) / 100 });
        }
    }
    
    if (updated) {
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false, message: 'Exchange rate not found' });
    }
});

app.delete('/api/exchange-rates/:id', (req, res) => {
    const deleted = db.delete('exchange_rates', req.params.id);
    if (deleted) {
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false, message: 'Exchange rate not found' });
    }
});

// Transactions
app.get('/api/transactions', (req, res) => {
    const transactions = db.getAll('transactions').sort((a, b) => new Date(b.date) - new Date(a.date));
    res.json(transactions);
});

app.post('/api/transactions', (req, res) => {
    const { type, productId, quantity, amount, currencyId, partyId, partyName, description, date } = req.body;
    const transaction = db.add('transactions', {
        type,
        productId: productId ? parseInt(productId) : null,
        quantity: quantity ? parseInt(quantity) : null,
        amount: parseFloat(amount),
        currencyId: currencyId ? parseInt(currencyId) : null,
        partyId: partyId ? parseInt(partyId) : null,
        partyName: partyName || null,
        description: description || null,
        date: date || new Date().toISOString()
    });
    res.json(transaction);
});

app.delete('/api/transactions/:id', (req, res) => {
    const deleted = db.delete('transactions', req.params.id);
    if (deleted) {
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false, message: 'Transaction not found' });
    }
});

// Creditors/Debtors
app.get('/api/creditors-debtors', (req, res) => {
    const parties = db.getAll('creditors_debtors').sort((a, b) => a.id - b.id);
    res.json(parties);
});

app.post('/api/creditors-debtors', (req, res) => {
    const { name, type, phone, address, balance } = req.body;
    const party = db.add('creditors_debtors', {
        name,
        type,
        phone: phone || null,
        address: address || null,
        balance: balance ? parseFloat(balance) : 0
    });
    res.json(party);
});

app.put('/api/creditors-debtors/:id', (req, res) => {
    const { name, type, phone, address, balance } = req.body;
    const updated = db.update('creditors_debtors', req.params.id, {
        name,
        type,
        phone: phone || null,
        address: address || null,
        balance: balance ? parseFloat(balance) : 0
    });
    if (updated) {
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false, message: 'Party not found' });
    }
});

app.delete('/api/creditors-debtors/:id', (req, res) => {
    const deleted = db.delete('creditors_debtors', req.params.id);
    if (deleted) {
        res.json({ success: true });
    } else {
        res.status(404).json({ success: false, message: 'Party not found' });
    }
});

// Settings
app.get('/api/settings', (req, res) => {
    const settings = db.getAll('settings');
    res.json(settings.length > 0 ? settings[0] : { baseCurrency: 'USD', language: 'ar', dateFormat: 'YYYY-MM-DD' });
});

app.put('/api/settings', (req, res) => {
    const { baseCurrency, language, dateFormat } = req.body;
    const existing = db.getAll('settings');
    if (existing.length > 0) {
        db.update('settings', existing[0].id, { baseCurrency, language, dateFormat });
    } else {
        db.add('settings', { baseCurrency, language, dateFormat });
    }
    res.json({ success: true });
});

// Sync endpoint - get all data at once
app.get('/api/sync', (req, res) => {
    const data = {
        categories: db.getAll('categories'),
        products: db.getAll('products').map(p => ({ ...p, prices: typeof p.prices === 'string' ? JSON.parse(p.prices || '{}') : (p.prices || {}) })),
        exchange_rates: db.getAll('exchange_rates'),
        transactions: db.getAll('transactions'),
        creditors_debtors: db.getAll('creditors_debtors'),
        settings: db.getAll('settings').length > 0 ? db.getAll('settings')[0] : { baseCurrency: 'USD', language: 'ar', dateFormat: 'YYYY-MM-DD' }
    };
    res.json(data);
});

// Serve index.html for all non-API routes (SPA routing)
app.get('*', (req, res) => {
    // Don't serve index.html for API routes
    if (req.path.startsWith('/api')) {
        return res.status(404).json({ error: 'API endpoint not found' });
    }
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Start server with error handling
const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Database file: ${dbPath}`);
    console.log(`Frontend served from: ${__dirname}`);
    console.log(`Open http://localhost:${PORT} in your browser`);
});

// Handle port already in use error
server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
        console.error(`\n❌ Error: Port ${PORT} is already in use!`);
        console.log(`\n💡 Solutions:`);
        console.log(`   1. Stop the process using port ${PORT}:`);
        console.log(`      Windows: netstat -ano | findstr :${PORT}`);
        console.log(`      Then: taskkill /PID <PID> /F`);
        console.log(`\n   2. Use a different port:`);
        console.log(`      PORT=3001 npm start`);
        console.log(`\n   3. Find and kill the process:`);
        console.log(`      Windows PowerShell: Get-Process -Id (Get-NetTCPConnection -LocalPort ${PORT}).OwningProcess | Stop-Process`);
        process.exit(1);
    } else {
        console.error('Server error:', error);
        process.exit(1);
    }
});
