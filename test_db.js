import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBHzYDQZImBT4mOyFYMs55icfhoLH3V2AQ",
  authDomain: "your-talking-stage-bored-me.firebaseapp.com",
  projectId: "your-talking-stage-bored-me",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function test() {
  const querySnapshot = await getDocs(collection(db, "questions"));
  console.log("Total questions:", querySnapshot.size);
  querySnapshot.forEach((doc) => {
    console.log(doc.id, " => ", doc.data());
  });
}
test().catch(console.error);
