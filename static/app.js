import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  query,
  where,
  getDocs,
  doc,
  setDoc,
  getDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyB5N5GQrtMMpCbjLf5tcLfjtDQa1mRp7KI",
  authDomain: "cripto-3ccab.firebaseapp.com",
  projectId: "cripto-3ccab",
  storageBucket: "cripto-3ccab.firebasestorage.app",
  messagingSenderId: "1003754478185",
  appId: "1:1003754478185:web:b18f8f0c7ab925eb6fe0f8",
  measurementId: "G-CM8QG603FB",
};

const fbApp = initializeApp(firebaseConfig);
const fbAuth = getAuth(fbApp);
const fbDb = getFirestore(fbApp);

// DOM Elements
const authScreen = document.getElementById("auth-screen");
const dashboardScreen = document.getElementById("dashboard-screen");
const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");
const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const authError = document.getElementById("auth-error");

const modelStatus = document.getElementById("model-status");
const ownerDisplay = document.getElementById("owner-display");
const btnLogout = document.getElementById("btn-logout");

const generateForm = document.getElementById("generate-form");
const promptInput = document.getElementById("prompt-input");
const durationInput = document.getElementById("duration-input");
const btnGenerate = document.getElementById("btn-generate");
const genBtnText = document.getElementById("gen-btn-text");
const genStatus = document.getElementById("gen-status");

const audioResult = document.getElementById("audio-result");
const audioPlayer = document.getElementById("audio-player");
const audioEngine = document.getElementById("audio-engine");
const btnDownloadMp3 = document.getElementById("btn-download-mp3");
const btnPrintCert = document.getElementById("btn-print-cert");

const historyList = document.getElementById("history-list");
const certEmpty = document.getElementById("certificate-empty");
const certDoc = document.getElementById("certificate-doc");
const certFolio = document.getElementById("cert-folio");
const certOwner = document.getElementById("cert-owner");
const certPrompt = document.getElementById("cert-prompt");
const certDate = document.getElementById("cert-date");

let currentUser = null;
let currentOwnerName = "Propietario";

function normalizeEmail(userOrEmail) {
  const trimmed = userOrEmail.trim();
  if (trimmed.includes("@")) return trimmed.toLowerCase();
  return `${trimmed.toLowerCase()}@musiccertificade.app`;
}

function showAuthError(msg) {
  authError.textContent = msg;
  authError.classList.remove("hidden");
}

function clearAuthError() {
  authError.classList.add("hidden");
  authError.textContent = "";
}

// Tabs
tabLogin.addEventListener("click", () => {
  tabLogin.classList.add("active");
  tabRegister.classList.remove("active");
  loginForm.classList.remove("hidden");
  registerForm.classList.add("hidden");
  clearAuthError();
});

tabRegister.addEventListener("click", () => {
  tabRegister.classList.add("active");
  tabLogin.classList.remove("active");
  registerForm.classList.remove("hidden");
  loginForm.classList.add("hidden");
  clearAuthError();
});

// Login
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearAuthError();
  const rawUser = document.getElementById("login-user").value;
  const password = document.getElementById("login-pass").value;
  const email = normalizeEmail(rawUser);

  try {
    await signInWithEmailAndPassword(fbAuth, email, password);
  } catch (err) {
    // Auto-provision the default demo account on first login
    if (
      rawUser.trim() === "Music387" &&
      password === "Cert642$" &&
      (err.code === "auth/user-not-found" || err.code === "auth/invalid-credential")
    ) {
      try {
        const cred = await createUserWithEmailAndPassword(fbAuth, email, password);
        await updateProfile(cred.user, { displayName: "Music387 (Cuenta Demo)" });
        await setDoc(doc(fbDb, "users", cred.user.uid), {
          ownerName: "Music387 (Cuenta Demo)",
          email,
          createdAt: serverTimestamp(),
        });
        return;
      } catch (createErr) {
        showAuthError("Error al inicializar cuenta demo: " + createErr.message);
        return;
      }
    }
    showAuthError("Credenciales inválidas o error de conexión: " + err.message);
  }
});

// Register
registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearAuthError();
  const ownerName = document.getElementById("reg-name").value.trim();
  const rawUser = document.getElementById("reg-user").value;
  const password = document.getElementById("reg-pass").value;
  const email = normalizeEmail(rawUser);

  try {
    const cred = await createUserWithEmailAndPassword(fbAuth, email, password);
    await updateProfile(cred.user, { displayName: ownerName });
    await setDoc(doc(fbDb, "users", cred.user.uid), {
      ownerName,
      email,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    showAuthError("No se pudo registrar: " + err.message);
  }
});

// Logout
btnLogout.addEventListener("click", () => signOut(fbAuth));

// Auth State
onAuthStateChanged(fbAuth, async (user) => {
  currentUser = user;
  if (user) {
    authScreen.classList.add("hidden");
    dashboardScreen.classList.remove("hidden");

    currentOwnerName = user.displayName || user.email.split("@")[0];
    try {
      const userSnap = await getDoc(doc(fbDb, "users", user.uid));
      if (userSnap.exists() && userSnap.data().ownerName) {
        currentOwnerName = userSnap.data().ownerName;
      }
    } catch (_) {}

    ownerDisplay.textContent = currentOwnerName;
    checkModelHealth();
    loadUserHistory();
  } else {
    dashboardScreen.classList.add("hidden");
    authScreen.classList.remove("hidden");
  }
});

async function checkModelHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    modelStatus.textContent = `${data.model} • ${data.device}`;
  } catch {
    modelStatus.textContent = "Magenta RT2 Small • CPU";
  }
}

function generateFolio() {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `MC-${year}-${rand}`;
}

function renderCertificate({ folio, ownerName, prompt, dateStr }) {
  certEmpty.classList.add("hidden");
  certDoc.classList.remove("hidden");

  certFolio.textContent = folio;
  certOwner.textContent = ownerName;
  certPrompt.textContent = `"${prompt}"`;
  certDate.textContent = dateStr;

  if (window.JsBarcode) {
    JsBarcode("#cert-barcode", folio, {
      format: "CODE128",
      lineColor: "#1a2744",
      width: 1.8,
      height: 46,
      displayValue: true,
      fontSize: 12,
      margin: 4,
    });
  }
}

btnPrintCert.addEventListener("click", () => {
  window.print();
});

// Generate Music
generateForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const prompt = promptInput.value.trim();
  const duration = parseFloat(durationInput.value);
  if (!prompt) return;

  btnGenerate.disabled = true;
  genBtnText.textContent = "Generando en CPU...";
  genStatus.textContent = "Ejecutando Magenta RT2 Small en CPU y codificando MP3...";
  genStatus.classList.remove("hidden");

  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, duration }),
    });
    if (!res.ok) throw new Error("Error en el servidor de generación");
    const data = await res.json();

    const folio = generateFolio();
    const now = new Date();
    const dateStr = now.toLocaleString("es-MX", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    // Show audio player & MP3 download
    audioPlayer.src = data.mp3_url;
    audioEngine.textContent = `${data.engine} (${data.elapsed_seconds}s)`;
    btnDownloadMp3.href = data.mp3_url;
    btnDownloadMp3.download = `${folio}.mp3`;
    audioResult.classList.remove("hidden");

    // Render printable certificate
    renderCertificate({
      folio,
      ownerName: currentOwnerName,
      prompt,
      dateStr,
    });

    // Save to Firebase Firestore
    if (currentUser) {
      await addDoc(collection(fbDb, "certificates"), {
        uid: currentUser.uid,
        ownerName: currentOwnerName,
        folio,
        prompt,
        dateStr,
        trackId: data.track_id,
        createdAt: serverTimestamp(),
      });
      await loadUserHistory();
    }

    genStatus.textContent = `¡Listo! Certificado ${folio} emitido y guardado en Firebase.`;
  } catch (err) {
    genStatus.textContent = "Error al generar: " + err.message;
  } finally {
    btnGenerate.disabled = false;
    genBtnText.textContent = "Generar Música y Certificar";
  }
});

async function loadUserHistory() {
  if (!currentUser) return;
  try {
    const q = query(
      collection(fbDb, "certificates"),
      where("uid", "==", currentUser.uid)
    );
    const snap = await getDocs(q);
    const items = [];
    snap.forEach((d) => items.push(d.data()));
    items.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));

    historyList.innerHTML = "";
    if (items.length === 0) {
      historyList.innerHTML = '<li class="empty-history">Aún no hay certificados registrados.</li>';
      return;
    }

    items.forEach((item) => {
      const li = document.createElement("li");
      li.className = "history-item";
      li.innerHTML = `
        <div class="history-folio">${item.folio} • ${item.dateStr || ""}</div>
        <div class="history-prompt">${item.prompt}</div>
      `;
      li.addEventListener("click", () => {
        renderCertificate({
          folio: item.folio,
          ownerName: item.ownerName || currentOwnerName,
          prompt: item.prompt,
          dateStr: item.dateStr || "—",
        });
      });
      historyList.appendChild(li);
    });
  } catch (err) {
    console.warn("Error cargando historial:", err);
  }
}
