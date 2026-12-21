const DB_NAME = 'FundametrixPortfolioDB';
const DB_VERSION = 1;
const STORE_NAME = 'holdings';

function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                store.createIndex('userId', 'userId', { unique: false });
                store.createIndex('schemeCode', 'schemeCode', { unique: false });
            }
        };
    });
}

export async function getHoldings(userId) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const index = store.index('userId');
        const request = index.getAll(userId);

        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
    });
}

export async function saveHolding(holding) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        
        // Generate an ID if not present
        if (!holding.id) {
            holding.id = `${holding.userId}_${holding.schemeCode}_${Date.now()}`;
        }
        
        const request = store.put(holding);
        request.onsuccess = () => resolve(holding);
        request.onerror = () => reject(request.error);
    });
}

export async function deleteHolding(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const request = store.delete(id);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

export async function exportPortfolioJSON(userId) {
    const holdings = await getHoldings(userId);
    const dataStr = JSON.stringify(holdings, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `fundlens_portfolio_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

export async function importPortfolioJSON(userId, file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = JSON.parse(e.target.result);
                if (!Array.isArray(data)) {
                    throw new Error("Invalid JSON format. Expected an array of holdings.");
                }

                const db = await openDB();
                // Overwrite behavior: Delete old holdings for this user first
                const oldHoldings = await getHoldings(userId);
                
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                
                // Clear old
                for (const old of oldHoldings) {
                    store.delete(old.id);
                }
                
                // Insert new (ensuring they correspond to the current user to avoid data leaking)
                for (const holding of data) {
                    holding.userId = userId; // Force assign to current user
                    store.put(holding);
                }

                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            } catch (err) {
                reject(err);
            }
        };
        reader.onerror = () => reject(new Error('File reading failed'));
        reader.readAsText(file);
    });
}
