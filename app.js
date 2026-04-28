// ============================================================
//  FIREBASE CONFIG
// ============================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp, doc, updateDoc, arrayUnion }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const firebaseConfig = {
  apiKey:            "AIzaSyBHzYDQZImBT4mOyFYMs55icfhoLH3V2AQ",
  authDomain:        "your-talking-stage-bored-me.firebaseapp.com",
  databaseURL:       "https://your-talking-stage-bored-me-default-rtdb.firebaseio.com",
  projectId:         "your-talking-stage-bored-me",
  storageBucket:     "your-talking-stage-bored-me.firebasestorage.app",
  messagingSenderId: "310414816488",
  appId:             "1:310414816488:web:bf8b84f57847a586fa455d",
};

// ============================================================
//  INIT
// ============================================================
const app = initializeApp(firebaseConfig);
const db  = getFirestore(app);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

let currentUser = null;
let unsubscribeSnapshot = null;

// ============================================================
//  AUTH LOGIC
// ============================================================
const loginOverlay = document.getElementById("login-overlay");
const btnLogin = document.getElementById("btn-login");
const btnLogout = document.getElementById("btn-logout");
const userProfileContainer = document.getElementById("user-profile-container");
const userAvatar = document.getElementById("user-avatar");

btnLogin.addEventListener("click", () => {
  signInWithPopup(auth, provider).catch(err => {
    console.error("Login failed", err);
    alert("Login failed: " + err.message);
  });
});

btnLogout.addEventListener("click", () => {
  signOut(auth);
});

onAuthStateChanged(auth, (user) => {
  if (user) {
    currentUser = user;
    loginOverlay.style.display = "none";
    userProfileContainer.style.display = "flex";
    if(user.photoURL) {
      userAvatar.src = user.photoURL;
    } else {
      userAvatar.src = "https://ui-avatars.com/api/?name=" + (user.displayName || "User") + "&background=6C63FF&color=fff";
    }
    userAvatar.title = "Logged in as " + (user.email || user.displayName || "User");
    startApp();
  } else {
    currentUser = null;
    loginOverlay.style.display = "flex";
    userProfileContainer.style.display = "none";
    if(unsubscribeSnapshot) unsubscribeSnapshot();
  }
});

function getAnsweredQuestions() {
  if (!currentUser) return [];
  const answered = localStorage.getItem("secretqa_answered_" + currentUser.uid);
  return answered ? JSON.parse(answered) : [];
}
function markAsAnswered(qId) {
  if (!currentUser) return;
  const answered = getAnsweredQuestions();
  if(!answered.includes(qId)) answered.push(qId);
  localStorage.setItem("secretqa_answered_" + currentUser.uid, JSON.stringify(answered));
}

// ============================================================
//  TAB SWITCHING LOGIC
// ============================================================
document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
    
    btn.classList.add("active");
    const tabId = btn.getAttribute("data-tab");
    document.getElementById(tabId).classList.add("active");
  });
});

// ============================================================
//  SUBMIT QUESTION
// ============================================================
const askForm = document.getElementById("ask-form");
const statusMsg = document.getElementById("ask-status");

askForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  
  const input = document.getElementById("question-input");
  const text = input.value.trim();
  if(!text) return;
  
  const submitBtn = askForm.querySelector("button");
  
  input.value = "";
  
  try {
    submitBtn.disabled = true;
    
    await addDoc(collection(db, "questions"), {
      text,
      createdAt: serverTimestamp(),
      answers: [],
      authorId: currentUser.uid // Track who asked it via Google Auth UID
    });
    
    statusMsg.textContent = "Delivered";
    statusMsg.className = "status-msg status-success";
    statusMsg.style.fontSize = "0.75rem";
    statusMsg.style.marginTop = "0.2rem";
    setTimeout(() => { statusMsg.textContent = ""; }, 3000);
  } catch (err) {
    statusMsg.textContent = "Not Delivered";
    statusMsg.className = "status-msg status-error";
    statusMsg.style.fontSize = "0.75rem";
    statusMsg.style.marginTop = "0.2rem";
    console.error(err);
  } finally {
    submitBtn.disabled = false;
  }
});

// ============================================================
//  FETCH QUESTIONS & ANSWERS IN REAL-TIME
// ============================================================
const inboxList = document.getElementById("inbox-list");
const inboxView = document.getElementById("inbox-view");
const replyView = document.getElementById("reply-view");
const replyHistory = document.getElementById("reply-history");
const replyForm = document.getElementById("reply-form");
const backToInboxBtn = document.getElementById("back-to-inbox");
const askHistory = document.getElementById("ask-history");

let currentReplyId = null;

backToInboxBtn.addEventListener("click", () => {
  replyView.style.display = "none";
  inboxView.style.display = "flex";
  currentReplyId = null;
});

function startApp() {
  if (unsubscribeSnapshot) unsubscribeSnapshot();
  
  const qQuery = query(collection(db, "questions"), orderBy("createdAt", "desc"));

  unsubscribeSnapshot = onSnapshot(qQuery, (snapshot) => {
    if (!inboxList) return;
    inboxList.innerHTML = ""; // Clear inbox
    
    // Reset Ask Tab History
    askHistory.innerHTML = `
      <div class="chat-timestamp">Today</div>
      <div class="chat-info text-muted">This is a secure connection. Ask anything.</div>
    `;
    
    const answered = getAnsweredQuestions();
    let myQuestionsHtml = [];
    let inboxCount = 0;
    
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      const id = docSnap.id;
      const date = data.createdAt ? data.createdAt.toDate().toLocaleString() : "Just now";
      const escapedText = data.text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
      
      // --- Populate Ask Tab (Only My Questions based on Google UID) ---
      if (data.authorId === currentUser.uid) {
        let askTabAnswersHtml = "";
        if(data.answers && data.answers.length > 0) {
          data.answers.forEach(ans => {
             const escapedAns = ans.replace(/</g, "&lt;").replace(/>/g, "&gt;");
             askTabAnswersHtml += `<div class="chat-bubble-received"><p>${escapedAns}</p></div>`;
          });
        }
        myQuestionsHtml.push(`
          <div style="display:flex; flex-direction:column; gap:0.5rem;">
            <div class="chat-bubble-sent">
              <p class="q-text">${escapedText}</p>
              <span class="q-date">${date}</span>
            </div>
            ${askTabAnswersHtml}
          </div>
        `);
      } 
      // --- Populate Answer Tab Inbox (Other people's unanswered questions) ---
      else if (!answered.includes(id)) {
        inboxCount++;
        const div = document.createElement("div");
        div.className = "inbox-item";
        div.innerHTML = `
          <div class="inbox-text">${escapedText}</div>
          <div class="inbox-meta">Asked ${date}</div>
        `;
        div.addEventListener("click", () => {
          // Open reply view
          currentReplyId = id;
          inboxView.style.display = "none";
          replyView.style.display = "flex";
          
          let answerTabAnswersHtml = "";
          if(data.answers && data.answers.length > 0) {
            answerTabAnswersHtml = `<div class="answers-section">`;
            data.answers.forEach(ans => {
              const escapedAns = ans.replace(/</g, "&lt;").replace(/>/g, "&gt;");
              answerTabAnswersHtml += `<div class="chat-bubble-sent"><p>${escapedAns}</p></div>`;
            });
            answerTabAnswersHtml += `</div>`;
          }
          
          replyHistory.innerHTML = `
            <div class="chat-bubble-received">
              <p class="q-text">${escapedText}</p>
              <span class="q-date">${date}</span>
            </div>
            ${answerTabAnswersHtml}
          `;
          replyHistory.scrollTop = replyHistory.scrollHeight;
        });
        inboxList.appendChild(div);
        
        // Update currently open reply if new data comes in
        if (currentReplyId === id) {
          let answerTabAnswersHtml = "";
          if(data.answers && data.answers.length > 0) {
            answerTabAnswersHtml = `<div class="answers-section">`;
            data.answers.forEach(ans => {
              const escapedAns = ans.replace(/</g, "&lt;").replace(/>/g, "&gt;");
              answerTabAnswersHtml += `<div class="chat-bubble-sent"><p>${escapedAns}</p></div>`;
            });
            answerTabAnswersHtml += `</div>`;
          }
          replyHistory.innerHTML = `
            <div class="chat-bubble-received">
              <p class="q-text">${escapedText}</p>
              <span class="q-date">${date}</span>
            </div>
            ${answerTabAnswersHtml}
          `;
        }
      }
    });
    
    if (inboxCount === 0) {
      inboxList.innerHTML = `<p class="text-muted" style="text-align:center; padding: 2rem 0;">No new questions to answer right now.</p>`;
    }
    
    // Render My Questions chronologically (oldest at top, newest at bottom)
    if (myQuestionsHtml.length > 0) {
      myQuestionsHtml.reverse().forEach(html => {
        askHistory.insertAdjacentHTML("beforeend", html);
      });
      // Auto scroll to bottom
      askHistory.scrollTop = askHistory.scrollHeight;
    }
  }, (error) => {
    console.error("Error fetching questions:", error);
    if (inboxList) inboxList.innerHTML = `<p class="status-error" style="text-align:center;">Failed to load questions. Check database rules.</p>`;
  });
}

// Handle reply form submit
if (replyForm) {
  replyForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if(!currentReplyId) return;
    const input = document.getElementById("reply-input");
    const answer = input.value.trim();
    if(!answer) return;
    
    const btn = replyForm.querySelector("button");
    
    try {
      btn.disabled = true;
      const qRef = doc(db, "questions", currentReplyId);
      await updateDoc(qRef, {
        answers: arrayUnion(answer)
      });
      
      // Mark as answered and go back to inbox
      markAsAnswered(currentReplyId);
      input.value = "";
      
      replyView.style.display = "none";
      inboxView.style.display = "flex";
      currentReplyId = null;
      
    } catch (err) {
      console.error("Error submitting answer:", err);
      alert("Failed to submit answer. Your database rules might be restricting this.");
    } finally {
      btn.disabled = false;
    }
  });
}
