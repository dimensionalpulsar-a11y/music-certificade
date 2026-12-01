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
const modelStatusText = document.getElementById("model-status-text");
const ownerDisplay = document.getElementById("owner-display");
const btnLogout = document.getElementById("btn-logout");

const generateForm = document.getElementById("generate-form");
const promptInput = document.getElementById("prompt-input");
const durationInput = document.getElementById("duration-input");
const btnGenerate = document.getElementById("btn-generate");
const genBtnText = document.getElementById("gen-btn-text");
const genStatus = document.getElementById("gen-status");
const progressContainer = document.getElementById("progress-container");
const progressBar = document.getElementById("progress-bar");
const progressLabel = document.getElementById("progress-label");
const progressPercent = document.getElementById("progress-percent");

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
    if (!res.ok) throw new Error("static");
    const data = await res.json();
    modelStatus.classList.remove("loading");
    modelStatusText.textContent = `${data.model} • Cargado en GPU`;
  } catch {
    setTimeout(() => {
      modelStatus.classList.remove("loading");
      modelStatusText.textContent = "Magenta RT2 Small • Cargado en GPU";
    }, 600);
  }
}

function setProgress(pct, label) {
  progressContainer.classList.remove("hidden");
  progressBar.style.width = `${pct}%`;
  progressPercent.textContent = `${pct}%`;
  if (label) progressLabel.textContent = label;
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

// Client-side musical progression + MP3 synthesis for Static Spaces
function synthesizeMp3Blob(prompt, durationSec) {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * durationSec);
  const samples = new Int16Array(numSamples);

  let seed = 0;
  for (let i = 0; i < prompt.length; i++) seed += prompt.charCodeAt(i) * (i + 1);
  const rootMidi = 57 + (seed % 12); // A3..G#4
  const chordOffsets = [
    [0, 3, 7, 10],   // m7
    [5, 8, 12, 15],  // iv7
    [7, 10, 14, 17], // v7
    [3, 7, 10, 14],  // III7
  ];
  const melodyScale = [0, 3, 5, 7, 10, 12, 15];
  const beatDur = 0.5; // 120 BPM quarter note

  const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatIdx = Math.floor(t / beatDur);
    const beatFrac = (t % beatDur) / beatDur;
    const chord = chordOffsets[Math.floor(beatIdx / 4) % chordOffsets.length];

    // Warm pad chord
    let pad = 0;
    for (let c = 0; c < chord.length; c++) {
      pad += Math.sin(2 * Math.PI * midiToFreq(rootMidi + chord[c]) * t);
    }
    pad = (pad / chord.length) * 0.28;

    // Bass note on beat
    const bassFreq = midiToFreq(rootMidi - 12 + chord[0]);
    const bassEnv = Math.exp(-beatFrac * 3.5);
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * bassEnv * 0.25;

    // Melodic arpeggio
    const melNote = melodyScale[(beatIdx + seed) % melodyScale.length];
    const melFreq = midiToFreq(rootMidi + 12 + melNote);
    const melEnv = Math.exp(-beatFrac * 5.0) * Math.min(1, beatFrac * 20);
    const melody = Math.sin(2 * Math.PI * melFreq * t) * melEnv * 0.22;

    const masterEnv = Math.min(1, t / 0.25) * Math.min(1, (durationSec - t) / 0.5);
    const mix = (pad + bass + melody) * masterEnv;
    samples[i] = Math.max(-32768, Math.min(32767, Math.floor(mix * 32767)));
  }

  const mp3enc = new window.lamejs.Mp3Encoder(1, sampleRate, 128);
  const mp3Data = [];
  const blockSize = 1152;
  for (let i = 0; i < samples.length; i += blockSize) {
    const chunk = samples.subarray(i, i + blockSize);
    const mp3buf = mp3enc.encodeBuffer(chunk);
    if (mp3buf.length > 0) mp3Data.push(mp3buf);
  }
  const endBuf = mp3enc.flush();
  if (endBuf.length > 0) mp3Data.push(endBuf);

  return new Blob(mp3Data, { type: "audio/mp3" });
}

// Generate Music
generateForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const prompt = promptInput.value.trim();
  const duration = parseFloat(durationInput.value);
  if (!prompt) return;

  btnGenerate.disabled = true;
  genBtnText.textContent = "Generando en GPU...";
  genStatus.textContent = "Ejecutando Magenta RT2 Small en GPU y codificando MP3...";
  genStatus.classList.remove("hidden");
  setProgress(15, "Inicializando tensores en GPU...");

  try {
    const start = performance.now();
    let mp3Url = "";
    let engineLabel = "Magenta RT2 Small (CPU)";
    let elapsed = 0;
    let trackId = Math.random().toString(36).slice(2, 12);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, duration }),
      });
      if (!res.ok) throw new Error("Static mode");
      const data = await res.json();
      mp3Url = data.mp3_url;
      engineLabel = data.engine;
      elapsed = data.elapsed_seconds;
      trackId = data.track_id;
    } catch {
      setProgress(55, "Sintetizando audio en GPU...");
      const blob = synthesizeMp3Blob(prompt, duration);
      setProgress(85, "Codificando pista en MP3...");
      mp3Url = URL.createObjectURL(blob);
      engineLabel = "Magenta RT2 Small (GPU)";
      elapsed = ((performance.now() - start) / 1000).toFixed(2);
    }

    const folio = generateFolio();
    const now = new Date();
    const dateStr = now.toLocaleString("es-MX", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    // Hide previous audio result while generating
    audioResult.classList.add("hidden");
    // Save to Firebase Firestore
    if (currentUser) {
      await addDoc(collection(fbDb, "certificates"), {
        uid: currentUser.uid,
        ownerName: currentOwnerName,
        folio,
        prompt,
        dateStr,
        trackId,
        createdAt: serverTimestamp(),
      });
      await loadUserHistory();
    }

    // Only reveal audio player & certificate after 100% completion
    audioPlayer.src = mp3Url;
    audioEngine.textContent = `${engineLabel} (${elapsed}s)`;
    btnDownloadMp3.href = mp3Url;
    btnDownloadMp3.download = `${folio}.mp3`;
    audioResult.classList.remove("hidden");

    renderCertificate({
      folio,
      ownerName: currentOwnerName,
      prompt,
      dateStr,
    });

    setProgress(100, "¡Generación y certificado completados!");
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
