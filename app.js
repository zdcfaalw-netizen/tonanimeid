// ==========================================
// NANIMEX - Firebase Config & Initialization
// ==========================================

// Firebase config dari environment variable (Vercel)
// Untuk local development, ganti dengan config lu
const firebaseConfig = {
    apiKey: window.ENV?.FIREBASE_API_KEY || "YOUR_API_KEY",
    authDomain: window.ENV?.FIREBASE_AUTH_DOMAIN || "YOUR_AUTH_DOMAIN",
    projectId: window.ENV?.FIREBASE_PROJECT_ID || "YOUR_PROJECT_ID",
    storageBucket: window.ENV?.FIREBASE_STORAGE_BUCKET || "YOUR_STORAGE_BUCKET",
    messagingSenderId: window.ENV?.FIREBASE_MESSAGING_SENDER_ID || "YOUR_SENDER_ID",
    appId: window.ENV?.FIREBASE_APP_ID || "YOUR_APP_ID"
};

// Inisialisasi Firebase
let app, auth, db, storage;

try {
    app = firebase.initializeApp(firebaseConfig);
    auth = firebase.auth();
    db = firebase.firestore();
    storage = firebase.storage();
    console.log("Firebase initialized successfully");
} catch (error) {
    console.error("Firebase init error:", error);
    showToast("Error initializing app");
}

// ==========================================
// STATE MANAGEMENT
// ==========================================

const state = {
    currentUser: null,
    userData: null,
    isOwner: false,
    currentView: 'home',
    animeList: [],
    usersList: []
};

// Owner emails (ganti dengan email lu)
const OWNER_EMAILS = ['owner@nanimex.com', 'admin@nanimex.com'];

// ==========================================
// DOM ELEMENTS
// ==========================================

const elements = {
    splash: document.getElementById('splash-screen'),
    authScreen: document.getElementById('auth-screen'),
    mainApp: document.getElementById('main-app'),
    authError: document.getElementById('auth-error'),
    googleBtn: document.getElementById('google-login-btn'),
    emailLoginBtn: document.getElementById('email-login-btn'),
    registerBtn: document.getElementById('email-register-btn'),
    emailInput: document.getElementById('email-input'),
    passwordInput: document.getElementById('password-input'),
    logoutBtn: document.getElementById('logout-btn'),
    tabBar: document.getElementById('tab-bar'),
    toast: document.getElementById('toast'),
    loading: document.getElementById('loading-overlay')
};

// ==========================================
// AUTHENTICATION
// ==========================================

// Google Login
elements.googleBtn?.addEventListener('click', async () => {
    showLoading(true);
    try {
        const provider = new firebase.auth.GoogleAuthProvider();
        provider.addScope('email');
        provider.addScope('profile');
        
        const result = await auth.signInWithPopup(provider);
        console.log("Google login success:", result.user.email);
        
        await handleUserLogin(result.user);
    } catch (error) {
        console.error("Google login error:", error);
        showAuthError(getAuthErrorMessage(error));
    } finally {
        showLoading(false);
    }
});

// Email Login
elements.emailLoginBtn?.addEventListener('click', async () => {
    const email = elements.emailInput.value.trim();
    const password = elements.passwordInput.value;
    
    if (!email || !password) {
        showAuthError("Email dan password wajib diisi");
        return;
    }
    
    showLoading(true);
    try {
        const result = await auth.signInWithEmailAndPassword(email, password);
        await handleUserLogin(result.user);
    } catch (error) {
        showAuthError(getAuthErrorMessage(error));
    } finally {
        showLoading(false);
    }
});

// Register
elements.registerBtn?.addEventListener('click', async () => {
    const email = elements.emailInput.value.trim();
    const password = elements.passwordInput.value;
    
    if (!email || !password) {
        showAuthError("Email dan password wajib diisi");
        return;
    }
    
    if (password.length < 6) {
        showAuthError("Password minimal 6 karakter");
        return;
    }
    
    showLoading(true);
    try {
        const result = await auth.createUserWithEmailAndPassword(email, password);
        await createUserDocument(result.user);
        await handleUserLogin(result.user);
    } catch (error) {
        showAuthError(getAuthErrorMessage(error));
    } finally {
        showLoading(false);
    }
});

// Logout
elements.logoutBtn?.addEventListener('click', async () => {
    showLoading(true);
    try {
        await auth.signOut();
        state.currentUser = null;
        state.userData = null;
        showAuthScreen();
        showToast("Berhasil keluar");
    } catch (error) {
        showToast("Error: " + error.message);
    } finally {
        showLoading(false);
    }
});

// Auth State Listener
auth?.onAuthStateChanged(async (user) => {
    if (user) {
        console.log("User already logged in:", user.email);
        await handleUserLogin(user);
    } else {
        showAuthScreen();
        hideSplash();
    }
});

// ==========================================
// USER MANAGEMENT
// ==========================================

async function handleUserLogin(user) {
    try {
        // Check if user exists in Firestore
        const userDoc = await db.collection('users').doc(user.uid).get();
        
        if (!userDoc.exists) {
            await createUserDocument(user);
        }
        
        state.currentUser = user;
        state.userData = userDoc.data() || {};
        
        // Check if owner
        state.isOwner = OWNER_EMAILS.includes(user.email) || state.userData.role === 'owner';
        
        // Update UI
        updateProfileUI();
        showMainApp();
        loadAnimeData();
        
        if (state.isOwner) {
            showOwnerTab();
            loadOwnerStats();
        }
        
        hideSplash();
        showToast("Selamat datang, " + (user.displayName || user.email));
        
    } catch (error) {
        console.error("Handle login error:", error);
        showAuthError("Error loading user data");
        hideSplash();
    }
}

async function createUserDocument(user) {
    const userData = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || user.email.split('@')[0],
        photoURL: user.photoURL || null,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        level: 1,
        xp: 0,
        balance: 0,
        role: 'user',
        watchHistory: [],
        favorites: []
    };
    
    await db.collection('users').doc(user.uid).set(userData);
    state.userData = userData;
}

// ==========================================
// UI FUNCTIONS
// ==========================================

function showSplash() {
    elements.splash.style.visibility = 'visible';
    elements.splash.style.opacity = '1';
}

function hideSplash() {
    setTimeout(() => {
        elements.splash.style.opacity = '0';
        elements.splash.style.visibility = 'hidden';
    }, 2000);
}

function showAuthScreen() {
    elements.authScreen.classList.remove('hidden');
    elements.mainApp.classList.add('hidden');
}

function showMainApp() {
    elements.authScreen.classList.add('hidden');
    elements.mainApp.classList.remove('hidden');
}

function showAuthError(message) {
    elements.authError.textContent = message;
    setTimeout(() => {
        elements.authError.textContent = '';
    }, 5000);
}

function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.remove('hidden');
    elements.toast.classList.add('show');
    
    setTimeout(() => {
        elements.toast.classList.remove('show');
        setTimeout(() => {
            elements.toast.classList.add('hidden');
        }, 300);
    }, 3000);
}

function showLoading(show) {
    if (show) {
        elements.loading.classList.remove('hidden');
    } else {
        elements.loading.classList.add('hidden');
    }
}

function updateProfileUI() {
    if (!state.currentUser) return;
    
    // Header avatar
    const headerAvatar = document.getElementById('header-avatar');
    if (headerAvatar && state.currentUser.photoURL) {
        headerAvatar.style.backgroundImage = `url(${state.currentUser.photoURL})`;
    }
    
    // Profile page
    const profileAvatar = document.getElementById('profile-avatar');
    const profileName = document.getElementById('profile-name');
    const profileEmail = document.getElementById('profile-email');
    const userLevel = document.getElementById('user-level');
    const xpFill = document.getElementById('xp-fill');
    const userBalance = document.getElementById('user-balance');
    
    if (profileAvatar && state.currentUser.photoURL) {
        profileAvatar.style.backgroundImage = `url(${state.currentUser.photoURL})`;
    }
    
    if (profileName) profileName.textContent = state.currentUser.displayName || state.userData?.displayName || 'User';
    if (profileEmail) profileEmail.textContent = state.currentUser.email;
    
    if (state.userData) {
        if (userLevel) userLevel.textContent = `Lv. ${state.userData.level || 1}`;
        if (xpFill) xpFill.style.width = `${(state.userData.xp % 100)}%`;
        if (userBalance) userBalance.textContent = `Rp ${(state.userData.balance || 0).toLocaleString()}`;
    }
}

function showOwnerTab() {
    const ownerTab = document.querySelector('.owner-tab');
    if (ownerTab) ownerTab.classList.remove('hidden');
}

// ==========================================
// NAVIGATION
// ==========================================

document.querySelectorAll('.tab-item').forEach(tab => {
    tab.addEventListener('click', () => {
        const view = tab.dataset.view;
        switchView(view);
        
        // Update active tab
        document.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
    });
});

function switchView(viewName) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const targetView = document.getElementById(viewName + '-view');
    if (targetView) targetView.classList.add('active');
    state.currentView = viewName;
}

// ==========================================
// DATA LOADING
// ==========================================

async function loadAnimeData() {
    try {
        const snapshot = await db.collection('anime').orderBy('createdAt', 'desc').limit(10).get();
        state.animeList = [];
        
        const latestContainer = document.getElementById('latest-anime');
        const popularContainer = document.getElementById('popular-anime');
        
        if (latestContainer) latestContainer.innerHTML = '';
        if (popularContainer) popularContainer.innerHTML = '';
        
        snapshot.forEach(doc => {
            const anime = { id: doc.id, ...doc.data() };
            state.animeList.push(anime);
            
            const card = createAnimeCard(anime);
            if (latestContainer) latestContainer.appendChild(card.cloneNode(true));
            if (popularContainer && anime.rating > 8) popularContainer.appendChild(card);
        });
        
    } catch (error) {
        console.error("Error loading anime:", error);
        // Load dummy data if Firestore empty
        loadDummyAnime();
    }
}

function createAnimeCard(anime) {
    const div = document.createElement('div');
    div.className = 'anime-card';
    div.innerHTML = `
        <div class="anime-poster" style="background-image: url(${anime.poster || 'https://via.placeholder.com/300x400'});">
            ${anime.episode ? `<span class="anime-badge">EP ${anime.episode}</span>` : ''}
        </div>
        <div class="anime-info">
            <div class="anime-title">${anime.title}</div>
            <div class="anime-meta">${anime.genre || 'Anime'} • ${anime.rating || 'N/A'}⭐</div>
        </div>
    `;
    div.addEventListener('click', () => openAnimeDetail(anime));
    return div;
}

function loadDummyAnime() {
    const dummyAnime = [
        { title: 'Attack on Titan', genre: 'Action', rating: 9.2, episode: 'S4 E28', poster: 'https://cdn.myanimelist.net/images/anime/10/47347.jpg' },
        { title: 'Demon Slayer', genre: 'Action', rating: 8.7, episode: 'S3 E11', poster: 'https://cdn.myanimelist.net/images/anime/1286/99889.jpg' },
        { title: 'Jujutsu Kaisen', genre: 'Supernatural', rating: 8.8, episode: 'S2 E23', poster: 'https://cdn.myanimelist.net/images/anime/1171/109222.jpg' },
        { title: 'One Piece', genre: 'Adventure', rating: 9.0, episode: 'E1071', poster: 'https://cdn.myanimelist.net/images/anime/6/73245.jpg' }
    ];
    
    const latestContainer = document.getElementById('latest-anime');
    const popularContainer = document.getElementById('popular-anime');
    
    dummyAnime.forEach(anime => {
        const card = createAnimeCard(anime);
        if (latestContainer) latestContainer.appendChild(card.cloneNode(true));
        if (popularContainer) popularContainer.appendChild(card.cloneNode(true));
    });
}

async function loadOwnerStats() {
    if (!state.isOwner) return;
    
    try {
        const usersSnapshot = await db.collection('users').get();
        const animeSnapshot = await db.collection('anime').get();
        
        const totalUsers = document.getElementById('total-users');
        const totalAnime = document.getElementById('total-anime');
        
        if (totalUsers) totalUsers.textContent = usersSnapshot.size;
        if (totalAnime) totalAnime.textContent = animeSnapshot.size;
        
    } catch (error) {
        console.error("Error loading stats:", error);
    }
}

// ==========================================
// UTILITY FUNCTIONS
// ==========================================

function getAuthErrorMessage(error) {
    const codes = {
        'auth/popup-closed-by-user': 'Login dibatalkan',
        'auth/cancelled-popup-request': 'Login dibatalkan',
        'auth/popup-blocked': 'Popup diblokir browser',
        'auth/account-exists-with-different-credential': 'Email sudah terdaftar dengan metode lain',
        'auth/invalid-email': 'Email tidak valid',
        'auth/user-disabled': 'Akun dinonaktifkan',
        'auth/user-not-found': 'User tidak ditemukan',
        'auth/wrong-password': 'Password salah',
        'auth/email-already-in-use': 'Email sudah terdaftar',
        'auth/weak-password': 'Password terlalu lemah',
        'auth/network-request-failed': 'Koneksi internet bermasalah',
        'auth/invalid-credential': 'Kredensial tidak valid',
        'auth/operation-not-allowed': 'Operasi tidak diizinkan'
    };
    return codes[error.code] || error.message || 'Terjadi kesalahan';
}

function openAnimeDetail(anime) {
    showToast(`Membuka ${anime.title}...`);
    // Implement detail view navigation
}

// ==========================================
// SEARCH
// ==========================================

const searchInput = document.getElementById('search-input');
searchInput?.addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase();
    const results = state.animeList.filter(a => a.title.toLowerCase().includes(query));
    
    const container = document.getElementById('search-results');
    if (container) {
        container.innerHTML = '';
        results.forEach(anime => {
            container.appendChild(createAnimeCard(anime));
        });
    }
});

// ==========================================
// INITIALIZATION
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    console.log("NanimeX initialized");
    showSplash();
    
    // Check if Firebase loaded
    if (typeof firebase === 'undefined') {
        showAuthError("Firebase tidak terload. Cek koneksi internet.");
    }
});
