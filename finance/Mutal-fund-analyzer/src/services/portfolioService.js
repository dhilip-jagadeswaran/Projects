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
        request.onerror = () => reject(request.error);
        tx.oncomplete = () => resolve(holding);
        tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
        tx.onerror = () => reject(tx.error);
    });
}

export async function deleteHolding(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
        tx.onerror = () => reject(tx.error);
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

                // Validate all records before deleting existing holdings
                const normalized = data.map((item, idx) => {
                    if (!item || typeof item !== 'object') {
                        throw new Error(`Invalid holding at index ${idx}`);
                    }
                    const schemeCode = item.schemeCode ?? item.code;
                    if (!schemeCode) {
                        throw new Error(`Holding at index ${idx} is missing schemeCode`);
                    }
                    return {
                        ...item,
                        id: `${userId}_${schemeCode}_${Date.now()}_${idx}`,
                        userId,
                    };
                });

                const db = await openDB();
                const oldHoldings = await getHoldings(userId);
                
                const tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                
                for (const old of oldHoldings) {
                    store.delete(old.id);
                }
                
                for (const holding of normalized) {
                    store.put(holding);
                }

                tx.oncomplete = () => resolve();
                tx.onabort = () => reject(tx.error || new Error('Import aborted'));
                tx.onerror = () => reject(tx.error);
            } catch (err) {
                reject(err);
            }
        };
        reader.onerror = () => reject(new Error('File reading failed'));
        reader.readAsText(file);
    });
}
