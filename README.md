# Sensor Dashboard (GitHub Pages)

Live, responsive dashboard for 4 DS18B20 temperature sensors with:
- **Average temperature gauge** with needle
- **Per‑sensor live values** + progress bars
- **History line chart (Chart.js)**
- **Fault & jump log** (from Firebase Realtime Database)

> Built for **GitHub Pages**: just push and it’s live.

## 📦 Project structure
```
.
├── index.html        # Entry point (must be named 'index.html' for Pages)
├── style.css         # UI styles (mobile-first, dark theme)
├── script.js         # Firebase + Chart.js logic
├── thermometer.png   # Favicon (you can replace with your own)
├── 404.html          # Friendly not-found page
└── .nojekyll         # Disable Jekyll so all files are served as-is
```

## 🚀 Deploy (GitHub Pages)
1. Create a **public** repository.
2. Upload these files to the root of the repo.
3. Repo **Settings → Pages → Deploy from a branch**
   - Branch: `main`
   - Folder: `/ (root)`
4. Save. Your site will be live at `https://<username>.github.io/<repo>/`.

## 🔧 Firebase setup
This project reads from **Firebase Realtime Database**. Update the config in `script.js` if you use a different project:
```js
const firebaseConfig = {
  apiKey: "...",
  authDomain: "...",
  databaseURL: "...",
  projectId: "...",
  storageBucket: "...",
  messagingSenderId: "...",
  appId: "..."
};
```
> Client-side keys are visible by design. Restrict your database rules appropriately.

## 🧪 Local test (optional)
- VS Code **Live Server** or
- Python: `python -m http.server 8000` → open `http://localhost:8000`

## 📝 Notes
- Ensure your database contains the `sensors` path with fields: `sensor1..sensor4`, `average`, `timestamp`, `fault_sensors[]`, `jump_alerts[]`.
- The gauge range is **10–40°C**; tweak in `script.js` (`minTemp`, `maxTemp`) if needed.
- Mobile-first UI; scales up to desktop.
