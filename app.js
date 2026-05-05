// ============================================================
//  FIREBASE CONFIG
// ============================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp, doc, updateDoc, arrayUnion, getDoc, deleteDoc, setDoc }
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
function getSeenAnswerCount(qId) {
  if (!currentUser) return 0;
  return parseInt(localStorage.getItem("secretqa_seen_" + currentUser.uid + "_" + qId) || "0");
}
function setSeenAnswerCount(qId, count) {
  if (!currentUser) return;
  localStorage.setItem("secretqa_seen_" + currentUser.uid + "_" + qId, count.toString());
}

// ============================================================
// RANDOM PROMPT LOGIC
const prompts = [
  "Ask for advice on a confusing text...",
  "Ask for advice on your talking stage...",
  "Ask for advice on your Hinge profile...",
  "Ask for advice on first date ideas...",
  "Ask for advice on how to break the ice...",
  "Ask for advice on a dry talking stage...",
  "Ask for advice on if they're ghosting...",
  "Ask for advice on your date outfit...",
  "Ask for advice on making the first move...",
  "Ask for advice on relationship red flags..."
];
const qInput = document.getElementById("question-input");
if (qInput) qInput.placeholder = prompts[Math.floor(Math.random() * prompts.length)];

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
//  USER REPUTATION & RATING LOGIC
// ============================================================
let userRatingsMap = {}; // Global map of UID -> { avg, count }

window.rateAnswer = async (qId, ansIndex, rating) => {
  if (!currentUser) return;
  try {
    const qRef = doc(db, "questions", qId);
    const snapshot = await getDoc(qRef);
    if (!snapshot.exists()) return;
    
    const data = snapshot.data();
    const answers = [...data.answers];
    const targetAns = answers[ansIndex];
    
    // Track if this is a NEW rating or an UPDATE to an old one
    const oldRating = (typeof targetAns === 'object' ? targetAns.rating : 0) || 0;
    const responderId = typeof targetAns === 'object' ? targetAns.responderId : null;

    if (typeof answers[ansIndex] === 'string') {
      answers[ansIndex] = { text: answers[ansIndex], rating: rating };
    } else {
      answers[ansIndex].rating = rating;
    }
    
    await updateDoc(qRef, { answers: answers });

    // UPDATE GLOBAL USER RATING
    if (responderId) {
      const userRef = doc(db, "users", responderId);
      const userSnap = await getDoc(userRef);
      
      let totalStars = rating;
      let totalRatings = 1;

      if (userSnap.exists()) {
        const userData = userSnap.data();
        // If updating an old rating, subtract the old one first
        totalStars = (userData.totalStars || 0) - oldRating + rating;
        totalRatings = (userData.totalRatings || 0) + (oldRating === 0 ? 1 : 0);
      }
      
      await setDoc(userRef, {
        totalStars: totalStars,
        totalRatings: totalRatings,
        averageRating: totalStars / totalRatings
      }, { merge: true });
    }
  } catch (err) {
    console.error("Error rating answer:", err);
  }
};

window.deleteQuestion = async (qId) => {
  if (!currentUser) return;
  if (!confirm("Are you sure you want to delete this question? This cannot be undone.")) return;
  
  try {
    const qRef = doc(db, "questions", qId);
    await deleteDoc(qRef);
    if (currentConversationId === qId) {
      document.getElementById("back-to-outbox").click();
    }
  } catch (err) {
    console.error("Error deleting question:", err);
    alert("Failed to delete question.");
  }
};

function getStarsHtml(rating, qId, ansIndex, isInteractive = false) {
  let stars = `<div class="star-rating ${isInteractive ? 'interactive' : ''}">`;
  for (let i = 1; i <= 5; i++) {
    const activeClass = i <= rating ? 'active' : '';
    const onclick = isInteractive ? `onclick="rateAnswer('${qId}', ${ansIndex}, ${i})"` : '';
    stars += `
      <span class="star ${activeClass}" ${onclick}>
        <svg width="20" height="20" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2l2.8 7.2L22 10.4l-5.6 4.8 1.6 7.8-6-4-6 4 1.6-7.8L2 10.4l7.2-1.2L12 2z"/>
        </svg>
      </span>`;
  }
  stars += `</div>`;
  return stars;
}

function getUserBadgeHtml(uid) {
  const data = userRatingsMap[uid];
  if (!data || data.totalRatings === 0) return '';
  const avg = data.averageRating.toFixed(1);
  return `
    <span class="user-badge" title="Responder Reputation">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align: middle;">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
        <circle cx="12" cy="7" r="4"></circle>
      </svg>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="#ffeb3b" stroke="#1a120b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align: middle; margin-right: 1px;">
        <path d="M12 2l2.8 7.2L22 10.4l-5.6 4.8 1.6 7.8-6-4-6 4 1.6-7.8L2 10.4l7.2-1.2L12 2z"/>
      </svg>
      <span>${avg}</span>
    </span>`;
}

// ============================================================
//  FETCH DATA IN REAL-TIME
// ============================================================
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

const showInboxBtn = document.getElementById("show-inbox");
const showHistoryBtn = document.getElementById("show-history");
const answeredHistoryView = document.getElementById("answered-history-view");
const answeredHistoryList = document.getElementById("answered-history-list");
const answerSubNav = document.getElementById("answer-sub-nav");

let currentReplyId = null;
let currentConversationId = null;

backToInboxBtn.addEventListener("click", () => {
  replyView.style.display = "none";
  inboxView.style.display = "flex";
  answerSubNav.style.display = "flex"; // Restore sub-nav
  currentReplyId = null;
});

backToOutboxBtn.addEventListener("click", () => {
  askConversationView.style.display = "none";
  outboxView.style.display = "flex";
  currentConversationId = null;
});

// Toggle between Inbox and History in the Answer tab
showInboxBtn.addEventListener("click", () => {
  showInboxBtn.classList.add("active");
  showHistoryBtn.classList.remove("active");
  inboxView.style.display = "flex";
  answeredHistoryView.style.display = "none";
  replyView.style.display = "none";
});

showHistoryBtn.addEventListener("click", () => {
  showHistoryBtn.classList.add("active");
  showInboxBtn.classList.remove("active");
  answeredHistoryView.style.display = "flex";
  inboxView.style.display = "none";
  replyView.style.display = "none";
});

let unsubscribeUsers = null;

function startApp() {
  if (unsubscribeSnapshot) unsubscribeSnapshot();
  if (unsubscribeUsers) unsubscribeUsers();
  
  // Real-time listener for user reputations
  unsubscribeUsers = onSnapshot(collection(db, "users"), (snapshot) => {
    snapshot.forEach(docSnap => {
      userRatingsMap[docSnap.id] = docSnap.data();
    });
  });
  
  const qQuery = query(collection(db, "questions"), orderBy("createdAt", "desc"));

  unsubscribeSnapshot = onSnapshot(qQuery, (snapshot) => {
    if (!inboxList || !outboxList || !answeredHistoryList) return;
    
    inboxList.innerHTML = "";
    outboxList.innerHTML = "";
    answeredHistoryList.innerHTML = "";
    
    const answered = getAnsweredQuestions();
    let myQuestionsCount = 0;
    let inboxCount = 0;
    let historyCount = 0;
    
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
        const answerCount = data.answers ? data.answers.length : 0;
        const seenCount = getSeenAnswerCount(id);
        const newAnswers = answerCount - seenCount;
        const badgeHtml = newAnswers > 0 ? `<div class="answer-badge">${newAnswers}</div>` : "";

        div.innerHTML = `
          ${badgeHtml}
          <div style="flex: 1;">
            <div class="inbox-text">${escapedText}</div>
          </div>
          <button class="btn-icon delete-icon" onclick="event.stopPropagation(); deleteQuestion('${id}')" title="Delete Question">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
          </button>
        `;
        
        const openConversation = () => {
          currentConversationId = id;
          setSeenAnswerCount(id, answerCount); // Mark all as seen
          // Instantly remove the badge from the UI
          const badge = div.querySelector('.answer-badge');
          if (badge) badge.remove();
          
          outboxView.style.display = "none";
          askConversationView.style.display = "flex";
          
          let askTabAnswersHtml = "";
          if(data.answers && data.answers.length > 0) {
            data.answers.forEach((ans, index) => {
               const ansText = typeof ans === 'object' ? ans.text : ans;
               const ansRating = typeof ans === 'object' ? (ans.rating || 0) : 0;
               const respId = typeof ans === 'object' ? ans.responderId : null;
               const escapedAns = ansText.replace(/</g, "&lt;").replace(/>/g, "&gt;");
               
               askTabAnswersHtml += `
                <div class="chat-bubble-received">
                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; width: 100%;">
                    <p style="margin:0;">${escapedAns}</p>
                    ${getUserBadgeHtml(respId)}
                  </div>
                  ${getStarsHtml(ansRating, id, index, true)}
                </div>`;
            });
          }
          
          askConversationHistory.innerHTML = `
            <div class="chat-bubble-sent">
              <p class="q-text">${escapedText}</p>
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
      // --- Populate Answer Tab Inbox vs History ---
      else {
        // If we have answered this question, put it in history
        if (answered.includes(id)) {
          historyCount++;
          
          // Find MY specific answer in the list to show the rating
          let myAnswerRating = 0;
          if (data.answers) {
            const myAns = data.answers.find(a => a.responderId === currentUser.uid);
            if (myAns) myAnswerRating = myAns.rating || 0;
          }

          const div = document.createElement("div");
          div.className = "inbox-item";
          div.innerHTML = `
            <div class="inbox-text">${escapedText}</div>
            <div class="inbox-meta">
               Answered • ${myAnswerRating > 0 ? 'Rated ' + myAnswerRating + ' stars' : 'No rating yet'}
               ${myAnswerRating > 0 ? getStarsHtml(myAnswerRating, id, 0, false) : ''}
            </div>
          `;
          
          const openHistoryReply = () => {
            currentReplyId = id;
            inboxView.style.display = "none";
            answeredHistoryView.style.display = "none";
            answerSubNav.style.display = "none"; // Hide sub-nav
            replyView.style.display = "flex";
            
            // Hide reply form for history items
            document.getElementById("reply-form").style.display = "none";
            
            let answerTabAnswersHtml = "";
            if(data.answers && data.answers.length > 0) {
              answerTabAnswersHtml = `<div class="answers-section">`;
              data.answers.forEach((ans) => {
                const ansText = typeof ans === 'object' ? ans.text : ans;
                const ansRating = typeof ans === 'object' ? (ans.rating || 0) : 0;
                const respId = typeof ans === 'object' ? ans.responderId : null;
                const escapedAns = ansText.replace(/</g, "&lt;").replace(/>/g, "&gt;");
                
                answerTabAnswersHtml += `
                  <div class="chat-bubble-sent">
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; width: 100%;">
                      <p style="margin:0;">${escapedAns}</p>
                      ${getUserBadgeHtml(respId)}
                    </div>
                    ${ansRating > 0 ? getStarsHtml(ansRating, id, 0, false) : ''}
                  </div>`;
              });
              answerTabAnswersHtml += `</div>`;
            }
            
            replyHistory.innerHTML = `
              <div class="chat-bubble-received">
                <p class="q-text">${escapedText}</p>
              </div>
              ${answerTabAnswersHtml}
              <div class="chat-info">You've already answered this question.</div>
            `;
            replyHistory.scrollTop = replyHistory.scrollHeight;
          };

          div.addEventListener("click", openHistoryReply);
          answeredHistoryList.appendChild(div);
        } 
        // If it's unanswered and NOT mine, put it in inbox
        else {
          inboxCount++;
          const div = document.createElement("div");
          div.className = "inbox-item";
          div.innerHTML = `
            <div class="inbox-text">${escapedText}</div>
          `;
          
          const openReply = () => {
            currentReplyId = id;
            inboxView.style.display = "none";
            answeredHistoryView.style.display = "none";
            answerSubNav.style.display = "none"; // Hide sub-nav
            replyView.style.display = "flex";
            
            // Ensure reply form is visible for new replies
            document.getElementById("reply-form").style.display = "flex";
            
            let answerTabAnswersHtml = "";
            if(data.answers && data.answers.length > 0) {
              answerTabAnswersHtml = `<div class="answers-section">`;
              data.answers.forEach((ans) => {
                const ansText = typeof ans === 'object' ? ans.text : ans;
                const ansRating = typeof ans === 'object' ? (ans.rating || 0) : 0;
                const respId = typeof ans === 'object' ? ans.responderId : null;
                const escapedAns = ansText.replace(/</g, "&lt;").replace(/>/g, "&gt;");
                
                answerTabAnswersHtml += `
                  <div class="chat-bubble-sent">
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; width: 100%;">
                      <p style="margin:0;">${escapedAns}</p>
                      ${getUserBadgeHtml(respId)}
                    </div>
                    ${ansRating > 0 ? getStarsHtml(ansRating, id, 0, false) : ''}
                  </div>`;
              });
              answerTabAnswersHtml += `</div>`;
            }
            
            replyHistory.innerHTML = `
              <div class="chat-bubble-received">
                <p class="q-text">${escapedText}</p>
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
      }
    });
    
    if (inboxCount === 0) {
      inboxList.innerHTML = `<p class="text-muted" style="text-align:center; padding: 2rem 0;">No new questions to answer right now.</p>`;
    }
    if (myQuestionsCount === 0) {
      outboxList.innerHTML = `<p class="text-muted" style="text-align:center; padding: 2rem 0;">You haven't asked any questions yet.</p>`;
    }
    if (historyCount === 0) {
      answeredHistoryList.innerHTML = `<p class="text-muted" style="text-align:center; padding: 2rem 0;">You haven't answered any questions yet.</p>`;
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
          responderId: currentUser.uid, // Track that WE answered it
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
