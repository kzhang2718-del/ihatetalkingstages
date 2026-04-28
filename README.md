# Firebase boilerplate — yourtalkingstageboresme

A ready-to-deploy Firebase Hosting boilerplate with Firestore wired in.

## 📁 File Structure

```
yourtalkingstageboresme/
├── index.html       ← Page structure
├── style.css        ← Full dark-theme design system
├── app.js           ← Firebase logic (Firestore stats, animations)
├── firebase.json    ← Hosting config
└── .firebaserc      ← Project alias (auto-generated after firebase init)
```

---

## 🚀 Deploy Steps

### 1. Install Firebase CLI (one-time)
```bash
npm install -g firebase-tools
```

### 2. Login
```bash
firebase login
```

### 3. Link to your Firebase project
```bash
firebase use --add
# then select your project and give it an alias like "default"
```

### 4. Add YOUR config to app.js
Go to:  
**Firebase Console → Project Settings → Your apps → Web app → SDK setup**  
Copy the `firebaseConfig` object and paste it into `app.js`.

### 5. Deploy 🎉
```bash
firebase deploy
```

Your site will be live at `https://YOUR_PROJECT_ID.web.app`

---

## 🔧 Firestore Setup (for the live stats card)

In Firebase Console:
1. **Build → Firestore Database → Create database** (start in test mode for development)
2. The `meta/stats` document is created automatically on first page load.
3. Switch to production rules when you go live:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /meta/stats {
      allow read: if true;
      allow write: if false; // use Cloud Functions or Admin SDK to write
    }
  }
}
```

---

## ✏️ Customising

| What to change | Where |
|---|---|
| Site name / copy | `index.html` |
| Colors & fonts | `style.css` `:root` block |
| Firebase project | `app.js` `firebaseConfig` |
| Nav links | `index.html` `.nav-links` |
| CTA actions | `app.js` bottom section |
