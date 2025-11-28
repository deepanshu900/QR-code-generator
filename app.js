// API Configuration - Use localhost for backend (optional, for history saving)
const API_BASE_URL = 'http://localhost:5000';
let backendAvailable = false;

// DOM Elements
const qrForm = document.getElementById('qr-form');
const qrTypeSelect = document.getElementById('qr-type');
const qrContainer = document.getElementById('qr-container');
const qrControls = document.getElementById('qr-controls');
const generateBtn = document.getElementById('generate-btn');
const downloadBtn = document.getElementById('download-btn');
const clearBtn = document.getElementById('clear-btn');
const errorMessage = document.getElementById('error-message');
const historyList = document.getElementById('history-list');
const refreshHistoryBtn = document.getElementById('refresh-history');

// Input groups
const textUrlGroup = document.getElementById('text-url-group');
const vcardGroup = document.getElementById('vcard-group');
const wifiGroup = document.getElementById('wifi-group');
const emailGroup = document.getElementById('email-group');

let currentQRData = null;
let currentBase64 = null;

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    if (qrForm) {
        // Check backend availability (non-blocking)
        checkBackend().then(available => {
            if (available) {
                console.log('Backend connected - history saving enabled');
            } else {
                console.log('Backend not available - using local storage');
            }
        });
        
        // Load history (from backend or local storage)
        loadHistory();
        
        qrTypeSelect.addEventListener('change', handleQRTypeChange);
        qrForm.addEventListener('submit', handleFormSubmit);
        downloadBtn.addEventListener('click', handleDownload);
        clearBtn.addEventListener('click', handleClear);
        refreshHistoryBtn.addEventListener('click', loadHistory);
    }
});

// Handle QR type change
function handleQRTypeChange() {
    const type = qrTypeSelect.value;
    
    [textUrlGroup, vcardGroup, wifiGroup, emailGroup].forEach(group => {
        group.classList.add('hidden');
    });
    
    switch(type) {
        case 'text':
        case 'url':
            textUrlGroup.classList.remove('hidden');
            break;
        case 'vcard':
            vcardGroup.classList.remove('hidden');
            break;
        case 'wifi':
            wifiGroup.classList.remove('hidden');
            break;
        case 'email':
            emailGroup.classList.remove('hidden');
            break;
    }
    
    handleClear();
}

// Format data based on QR type
function formatQRData(type) {
    switch(type) {
        case 'text':
        case 'url':
            return document.getElementById('input-text').value.trim();
        
        case 'vcard':
            const name = document.getElementById('vcard-name').value.trim();
            const phone = document.getElementById('vcard-phone').value.trim();
            const email = document.getElementById('vcard-email').value.trim();
            const org = document.getElementById('vcard-org').value.trim();
            
            if (!name && !phone && !email) {
                throw new Error('Please fill at least Name, Phone, or Email');
            }
            
            let vcard = 'BEGIN:VCARD\nVERSION:3.0\n';
            if (name) vcard += `FN:${name}\n`;
            if (phone) vcard += `TEL:${phone}\n`;
            if (email) vcard += `EMAIL:${email}\n`;
            if (org) vcard += `ORG:${org}\n`;
            vcard += 'END:VCARD';
            return vcard;
        
        case 'wifi':
            const ssid = document.getElementById('wifi-ssid').value.trim();
            const password = document.getElementById('wifi-password').value.trim();
            const security = document.getElementById('wifi-security').value;
            
            if (!ssid) {
                throw new Error('Network Name (SSID) is required');
            }
            
            return `WIFI:T:${security};S:${ssid};P:${password};;`;
        
        case 'email':
            const to = document.getElementById('email-to').value.trim();
            const subject = document.getElementById('email-subject').value.trim();
            const body = document.getElementById('email-body').value.trim();
            
            if (!to) {
                throw new Error('Email recipient is required');
            }
            
            return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        
        default:
            throw new Error('Invalid QR type');
    }
}

// Generate QR code using API fallback (when library not available)
async function generateQRCodeViaAPI(text) {
    try {
        // Try multiple free QR code APIs as fallback
        const apis = [
            `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(text)}`,
            `https://chart.googleapis.com/chart?chs=300x300&cht=qr&chl=${encodeURIComponent(text)}`
        ];
        
        for (const apiUrl of apis) {
            try {
                const response = await fetch(apiUrl, { mode: 'cors' });
                if (response.ok) {
                    const blob = await response.blob();
                    return new Promise((resolve) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(reader.result);
                        reader.readAsDataURL(blob);
                    });
                }
            } catch (e) {
                continue; // Try next API
            }
        }
        throw new Error('All API fallbacks failed');
    } catch (error) {
        throw new Error('Failed to generate QR code via API: ' + error.message);
    }
}

// Generate QR code client-side using QRCode.js or API fallback
async function generateQRCodeClientSide(text) {
    return new Promise(async (resolve, reject) => {
        // Wait a bit for library to load if it's still loading
        let attempts = 0;
        const maxAttempts = 5;
        
        const checkLibrary = () => {
            if (typeof QRCode !== 'undefined') {
                // Library loaded - use it
                const canvas = document.createElement('canvas');
                QRCode.toCanvas(canvas, text, {
                    errorCorrectionLevel: 'H',
                    width: 300,
                    margin: 2,
                    color: {
                        dark: '#000000',
                        light: '#FFFFFF'
                    }
                }, (error) => {
                    if (error) {
                        reject(error);
                        return;
                    }
                    const base64 = canvas.toDataURL('image/png');
                    resolve(base64);
                });
            } else if (attempts < maxAttempts) {
                // Wait a bit more for library to load
                attempts++;
                setTimeout(checkLibrary, 200);
            } else {
                // Library not loaded - use API fallback
                console.log('QRCode library not available, using API fallback...');
                generateQRCodeViaAPI(text)
                    .then(resolve)
                    .catch(reject);
            }
        };
        
        checkLibrary();
    });
}

// Handle form submission
async function handleFormSubmit(e) {
    e.preventDefault();
    
    try {
        hideError();
        
        const type = qrTypeSelect.value;
        const text = formatQRData(type);
        const save = document.getElementById('save-qr').checked;
        
        if (!text || text.trim() === '') {
            throw new Error('Please enter some data to generate QR code');
        }
        
        setLoading(true);
        qrForm.classList.add('form-loading');
        
        // Generate QR code client-side (works without backend)
        let base64Data;
        try {
            base64Data = await generateQRCodeClientSide(text);
        } catch (error) {
            // Provide helpful error message
            const errorMsg = error.message || 'Unknown error';
            if (errorMsg.includes('API') || errorMsg.includes('network')) {
                throw new Error('Unable to generate QR code. Please check your internet connection or try again later.');
            } else {
                throw new Error('Failed to generate QR code. ' + errorMsg);
            }
        }
        
        // Display the QR code
        displayQRCode(base64Data, { text: text, format: type });
        
        // Optionally save to backend if available and checkbox is checked
        if (save && backendAvailable) {
            try {
                await saveToBackend(text, type, base64Data);
                setTimeout(() => loadHistory(), 500);
            } catch (error) {
                console.warn('Failed to save to backend:', error);
                // Continue anyway - QR code is already displayed
            }
        } else if (save && !backendAvailable) {
            // Save to local storage as fallback
            saveToLocalStorage(text, type, base64Data);
        }
        
    } catch (error) {
        showError(error.message);
        console.error('Error:', error);
    } finally {
        setLoading(false);
        qrForm.classList.remove('form-loading');
    }
}

// Save to backend (optional)
async function saveToBackend(text, format, base64Data) {
    try {
        const response = await fetch(`${API_BASE_URL}/api/generate`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                text: text,
                format: format,
                save: true,
                error_correction: 'H',
                size: 10,
                border: 4
            })
        });
        
        if (!response.ok) {
            throw new Error('Backend save failed');
        }
    } catch (error) {
        throw error;
    }
}

// Save to local storage as fallback
function saveToLocalStorage(text, format, base64Data) {
    try {
        let history = JSON.parse(localStorage.getItem('qr_history') || '[]');
        history.unshift({
            id: Date.now(),
            text: text,
            qr_type: format,
            created_at: new Date().toISOString(),
            base64: base64Data
        });
        
        // Keep only last 50 items
        if (history.length > 50) {
            history = history.slice(0, 50);
        }
        
        localStorage.setItem('qr_history', JSON.stringify(history));
        loadLocalHistory();
    } catch (error) {
        console.warn('Failed to save to local storage:', error);
    }
}

// Display QR code with smooth animation
function displayQRCode(base64Data, qrData) {
    currentQRData = qrData;
    currentBase64 = base64Data;
    
    const placeholder = qrContainer.querySelector('.qr-placeholder');
    if (placeholder) {
        placeholder.style.animation = 'fadeOut 0.3s ease-out';
        setTimeout(() => placeholder.remove(), 300);
    }
    
    let oldImg = qrContainer.querySelector('img');
    if (oldImg) {
        oldImg.style.animation = 'fadeOut 0.3s ease-out';
        setTimeout(() => oldImg.remove(), 300);
    }
    
    setTimeout(() => {
        const img = document.createElement('img');
        img.src = base64Data;
        img.alt = 'Generated QR Code';
        img.className = 'qr-reveal';
        qrContainer.appendChild(img);
        
        setTimeout(() => {
            qrContainer.classList.add('has-qr', 'success');
            setTimeout(() => qrContainer.classList.remove('success'), 1000);
        }, 100);
        
        qrControls.style.opacity = '0';
        qrControls.classList.remove('hidden');
        setTimeout(() => {
            qrControls.style.transition = 'opacity 0.5s ease-out';
            qrControls.style.opacity = '1';
        }, 200);
    }, placeholder ? 300 : 0);
    
    hideError();
}

// Handle download
function handleDownload() {
    if (!currentBase64) return;
    
    const byteCharacters = atob(currentBase64.split(',')[1]);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: 'image/png' });
    
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `qrcode_${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// Handle clear
function handleClear() {
    currentQRData = null;
    currentBase64 = null;
    
    const img = qrContainer.querySelector('img');
    if (img) {
        img.remove();
    }
    
    if (!qrContainer.querySelector('.qr-placeholder')) {
        const placeholder = document.createElement('div');
        placeholder.className = 'qr-placeholder';
        placeholder.innerHTML = '<p>Your QR code will appear here</p>';
        qrContainer.appendChild(placeholder);
    }
    
    qrContainer.classList.remove('has-qr');
    qrControls.classList.add('hidden');
    hideError();
}

// Check if backend is available
async function checkBackend() {
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2000);
        
        const response = await fetch(`${API_BASE_URL}/api/history?limit=1`, { 
            method: 'GET',
            signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        backendAvailable = response.ok;
        return backendAvailable;
    } catch (error) {
        backendAvailable = false;
        return false;
    }
}

// Load history from backend or local storage
async function loadHistory() {
    // First try backend
    if (await checkBackend()) {
        try {
            const response = await fetch(`${API_BASE_URL}/api/history?limit=20`);
            if (response.ok) {
                const data = await response.json();
                if (data.success && data.history) {
                    displayHistory(data.history);
                    return;
                }
            }
        } catch (error) {
            console.warn('Backend history not available:', error);
        }
    }
    
    // Fallback to local storage
    loadLocalHistory();
}

// Load history from local storage
function loadLocalHistory() {
    try {
        const history = JSON.parse(localStorage.getItem('qr_history') || '[]');
        if (history.length === 0) {
            if (historyList) {
                historyList.innerHTML = '<p class="empty-state">No history yet. Generate your first QR code!</p>';
            }
        } else {
            displayHistory(history);
        }
    } catch (error) {
        console.error('Error loading local history:', error);
        if (historyList) {
            historyList.innerHTML = '<p class="empty-state">Error loading history.</p>';
        }
    }
}

// Display history
function displayHistory(history) {
    if (!history || history.length === 0) {
        if (historyList) {
            historyList.innerHTML = '<p class="empty-state">No history yet. Generate your first QR code!</p>';
        }
        return;
    }
    
    if (!historyList) return;
    
    historyList.innerHTML = history.map(item => `
        <div class="history-item">
            <div class="history-item-info">
                <div class="history-item-text">${escapeHtml(item.text || 'QR Code')}</div>
                <div class="history-item-meta">
                    ${item.qr_type || 'text'} • ${formatDate(item.created_at || new Date().toISOString())}
                </div>
            </div>
            <div class="history-item-actions">
                ${(item.filename || item.base64) ? `
                    <button class="btn-icon" onclick="viewHistoryQR('${item.filename || item.id}')" title="View">
                        👁️
                    </button>
                ` : ''}
                <button class="btn-icon" onclick="deleteHistoryItem(${item.id})" title="Delete">
                    🗑️
                </button>
            </div>
        </div>
    `).join('');
}

// View history QR
async function viewHistoryQR(filename) {
    try {
        // Try backend first
        if (backendAvailable) {
            try {
                const response = await fetch(`${API_BASE_URL}/api/qr/${filename}`);
                if (response.ok) {
                    const blob = await response.blob();
                    const reader = new FileReader();
                    reader.onload = () => {
                        displayQRCode(reader.result, { filename });
                    };
                    reader.readAsDataURL(blob);
                    return;
                }
            } catch (error) {
                console.warn('Backend view failed, trying local:', error);
            }
        }
        
        // Fallback: search in local storage
        const history = JSON.parse(localStorage.getItem('qr_history') || '[]');
        const item = history.find(h => h.base64);
        if (item && item.base64) {
            displayQRCode(item.base64, { text: item.text, format: item.qr_type });
        } else {
            throw new Error('QR code not found');
        }
    } catch (error) {
        showError('Failed to load QR code from history');
    }
}

// Delete history item
async function deleteHistoryItem(id) {
    if (!confirm('Are you sure you want to delete this QR code?')) {
        return;
    }
    
    // Try backend first
    if (backendAvailable) {
        try {
            const response = await fetch(`${API_BASE_URL}/api/delete/${id}`, {
                method: 'DELETE'
            });
            
            if (response.ok) {
                const data = await response.json();
                if (data.success) {
                    loadHistory();
                    return;
                }
            }
        } catch (error) {
            console.warn('Backend delete failed, using local:', error);
        }
    }
    
    // Fallback: delete from local storage
    try {
        let history = JSON.parse(localStorage.getItem('qr_history') || '[]');
        history = history.filter(item => item.id !== id);
        localStorage.setItem('qr_history', JSON.stringify(history));
        loadLocalHistory();
    } catch (error) {
        showError('Failed to delete QR code');
    }
}

// Utility functions
function setLoading(loading) {
    const btnText = generateBtn.querySelector('.btn-text');
    const btnLoading = generateBtn.querySelector('.btn-loading');
    
    generateBtn.disabled = loading;
    if (loading) {
        btnText.classList.add('hidden');
        btnLoading.classList.remove('hidden');
    } else {
        btnText.classList.remove('hidden');
        btnLoading.classList.add('hidden');
    }
}

function showError(message) {
    if (errorMessage) {
        errorMessage.textContent = message;
        errorMessage.classList.remove('hidden');
    }
}

function hideError() {
    if (errorMessage) {
        errorMessage.classList.add('hidden');
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Make functions globally available for onclick handlers
window.viewHistoryQR = viewHistoryQR;
window.deleteHistoryItem = deleteHistoryItem;
