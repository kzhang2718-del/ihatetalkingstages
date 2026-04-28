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
//  RATING LOGIC
// ============================================================
window.rateAnswer = async (qId, ansIndex, rating) => {
  if (!currentUser) return;
  try {
    const qRef = doc(db, "questions", qId);
    // To update an array element, we need to fetch the whole array, modify it, and write it back
    // (Firebase doesn't have a 'update array at index' operator)
    const snapshot = await getDoc(qRef);
    if (!snapshot.exists()) return;
    
    const data = snapshot.data();
    const answers = [...data.answers];
    
    if (typeof answers[ansIndex] === 'string') {
      // Migrate old string format to object if needed
      answers[ansIndex] = { text: answers[ansIndex], rating: rating };
    } else {
      answers[ansIndex].rating = rating;
    }
    
    await updateDoc(qRef, { answers: answers });
  } catch (err) {
    console.error("Error rating answer:", err);
  }
};

function getStarsHtml(rating, qId, ansIndex, isInteractive = false) {
  let stars = `<div class="star-rating ${isInteractive ? 'interactive' : ''}">`;
  for (let i = 1; i <= 5; i++) {
    const activeClass = i <= rating ? 'active' : '';
    const onclick = isInteractive ? `onclick="rateAnswer('${qId}', ${ansIndex}, ${i})"` : '';
    stars += `
      <span class="star ${activeClass}" ${onclick}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>
      </span>`;
  }
  stars += `</div>`;
  return stars;
}

// ============================================================
//  FETCH QUESTIONS & ANSWERS IN REAL-TIME
// ============================================================
import { getDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const inboxList = document.getElementById("inbox-list");
const inboxView = document.getElementById("inbox-view");
const replyView = document.getElementById("reply-view");
const replyHistory = document.getElementById("reply-history");
const replyForm = document.getElementById("reply-form");
const backToInboxBtn = document.getElementById("back-to-inbox");

const outboxList = document.getElementById("outbox-list");
const outboxView = document.getElementById("outbox-view");
const askConversationView = document.getElementById("ask-conversation-view");
const askConversationHistory = document.getElementById("ask-conversation-history");
const backToOutboxBtn = document.getElementById("back-to-outbox");

let currentReplyId = null;
let currentConversationId = null;

backToInboxBtn.addEventListener("click", () => {
  replyView.style.display = "none";
  inboxView.style.display = "flex";
  currentReplyId = null;
});

backToOutboxBtn.addEventListener("click", () => {
  askConversationView.style.display = "none";
  outboxView.style.display = "flex";
  currentConversationId = null;
});

function startApp() {
  if (unsubscribeSnapshot) unsubscribeSnapshot();
  
  const qQuery = query(collection(db, "questions"), orderBy("createdAt", "desc"));

  unsubscribeSnapshot = onSnapshot(qQuery, (snapshot) => {
    if (!inboxList || !outboxList) return;
    
    inboxList.innerHTML = "";
    outboxList.innerHTML = "";
    
    const answered = getAnsweredQuestions();
    let myQuestionsCount = 0;
    let inboxCount = 0;
    
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      const id = docSnap.id;
      const date = data.createdAt ? data.createdAt.toDate().toLocaleString() : "Just now";
      const escapedText = data.text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
      
      // --- Populate Ask Tab Outbox (My Questions) ---
      if (data.authorId === currentUser.uid) {
        myQuestionsCount++;
        const div = document.createElement("div");
        div.className = "inbox-item";
        div.innerHTML = `
          <div class="inbox-text">${escapedText}</div>
          <div class="inbox-meta">Asked ${date} • ${data.answers ? data.answers.length : 0} answers</div>
        `;
        
        const openConversation = () => {
          currentConversationId = id;
          outboxView.style.display = "none";
          askConversationView.style.display = "flex";
          
          let askTabAnswersHtml = "";
          if(data.answers && data.answers.length > 0) {
            data.answers.forEach((ans, index) => {
               const ansText = typeof ans === 'object' ? ans.text : ans;
               const ansRating = typeof ans === 'object' ? (ans.rating || 0) : 0;
               const escapedAns = ansText.replace(/</g, "&lt;").replace(/>/g, "&gt;");
               
               askTabAnswersHtml += `
                <div class="chat-bubble-received">
                  <p>${escapedAns}</p>
                  ${getStarsHtml(ansRating, id, index, true)}
                </div>`;
            });
          }
          
          askConversationHistory.innerHTML = `
            <div class="chat-bubble-sent">
              <p class="q-text">${escapedText}</p>
              <span class="q-date">${date}</span>
            </div>
            ${askTabAnswersHtml}
          `;
          askConversationHistory.scrollTop = askConversationHistory.scrollHeight;
        };

        div.addEventListener("click", openConversation);
        outboxList.appendChild(div);

        if (currentConversationId === id) {
          openConversation();
        }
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
        
        const openReply = () => {
          currentReplyId = id;
          inboxView.style.display = "none";
          replyView.style.display = "flex";
          
          let answerTabAnswersHtml = "";
          if(data.answers && data.answers.length > 0) {
            answerTabAnswersHtml = `<div class="answers-section">`;
            data.answers.forEach((ans) => {
              const ansText = typeof ans === 'object' ? ans.text : ans;
              const ansRating = typeof ans === 'object' ? (ans.rating || 0) : 0;
              const escapedAns = ansText.replace(/</g, "&lt;").replace(/>/g, "&gt;");
              
              answerTabAnswersHtml += `
                <div class="chat-bubble-sent">
                  <p>${escapedAns}</p>
                  ${ansRating > 0 ? getStarsHtml(ansRating, id, 0, false) : ''}
                </div>`;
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
        };

        div.addEventListener("click", openReply);
        inboxList.appendChild(div);
        
        if (currentReplyId === id) {
          openReply();
        }
      }
    });
    
    if (inboxCount === 0) {
      inboxList.innerHTML = `<p class="text-muted" style="text-align:center; padding: 2rem 0;">No new questions to answer right now.</p>`;
    }
    if (myQuestionsCount === 0) {
      outboxList.innerHTML = `<p class="text-muted" style="text-align:center; padding: 2rem 0;">You haven't asked any questions yet.</p>`;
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
        answers: arrayUnion({
          text: answer,
          rating: 0,
          timestamp: Date.now()
        })
      });
      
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
