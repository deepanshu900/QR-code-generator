// Handle auth form submissions
document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');
    const forgotForm = document.getElementById('forgot-form');
    
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }
    
    if (signupForm) {
        signupForm.addEventListener('submit', handleSignup);
    }
    
    if (forgotForm) {
        forgotForm.addEventListener('submit', handleForgot);
    }
});

async function handleLogin(e) {
    e.preventDefault();
    const form = e.target;
    const formData = new FormData(form);
    
    showMessage('Logging in...', 'success');
    
    try {
        const response = await fetch(form.action, {
            method: 'POST',
            body: formData
        });
        
        const text = await response.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(text, 'text/html');
        
        if (response.ok && response.url.includes('/qr-generator')) {
            window.location.href = response.url;
        } else {
            const errorMsg = doc.querySelector('.flash-error')?.textContent || 'Login failed';
            showMessage(errorMsg, 'error');
        }
    } catch (error) {
        showMessage('Failed to connect to server. Make sure the backend is running.', 'error');
    }
}

async function handleSignup(e) {
    e.preventDefault();
    const form = e.target;
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirm_password').value;
    
    if (password !== confirmPassword) {
        showMessage('Passwords do not match!', 'error');
        return;
    }
    
    const formData = new FormData(form);
    showMessage('Creating account...', 'success');
    
    try {
        const response = await fetch(form.action, {
            method: 'POST',
            body: formData
        });
        
        const text = await response.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(text, 'text/html');
        
        if (response.ok && response.url.includes('/login')) {
            showMessage('Account created! Redirecting to login...', 'success');
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 1500);
        } else {
            const errorMsg = doc.querySelector('.flash-error')?.textContent || 'Signup failed';
            showMessage(errorMsg, 'error');
        }
    } catch (error) {
        showMessage('Failed to connect to server. Make sure the backend is running.', 'error');
    }
}

async function handleForgot(e) {
    e.preventDefault();
    const form = e.target;
    const formData = new FormData(form);
    
    showMessage('Processing request...', 'success');
    
    try {
        const response = await fetch(form.action, {
            method: 'POST',
            body: formData
        });
        
        const text = await response.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(text, 'text/html');
        
        const successMsg = doc.querySelector('.flash-success')?.textContent || 'Password reset instructions sent!';
        const errorMsg = doc.querySelector('.flash-error')?.textContent;
        
        if (errorMsg) {
            showMessage(errorMsg, 'error');
        } else {
            showMessage(successMsg, 'success');
        }
    } catch (error) {
        showMessage('Failed to connect to server. Make sure the backend is running.', 'error');
    }
}

function showMessage(message, type) {
    const flashContainer = document.getElementById('flash-messages');
    if (!flashContainer) return;
    
    const flashDiv = document.createElement('div');
    flashDiv.className = `flash-message flash-${type}`;
    flashDiv.textContent = message;
    
    flashContainer.innerHTML = '';
    flashContainer.appendChild(flashDiv);
    
    setTimeout(() => {
        flashDiv.style.opacity = '0';
        setTimeout(() => flashDiv.remove(), 300);
    }, 5000);
}

