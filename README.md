<div align="center">
  <img src="icons/icon128.png" alt="StudyFocus Logo" width="128" height="128">
  <h1>StudyFocus: Distraction-Free Environment</h1>
  <p><strong>A sleek, lightweight Chrome Extension designed to block distractions, build focus, and analyze daily study habits.</strong></p>
  
  [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
  [![Platform](https://img.shields.io/badge/Platform-Chrome_Extension-green.svg)]()
  [![Tech Stack](https://img.shields.io/badge/Tech_Stack-Vanilla_JS_|_CSS3-yellow.svg)]()
</div>

<br>

## 🚀 Overview

StudyFocus is a privacy-first, minimalist productivity extension. Built with performance in mind, it strips away feature bloat (no unnecessary gamification or heavy frameworks) to provide a streamlined, immediate environment for deep work. 

With a purely vanilla tech stack and a stunning, handcrafted **glassmorphism UI**, this extension operates seamlessly in the background without draining system resources.

## ✨ Core Features

- **⏱️ Precision Study Timer**: A robust stopwatch built on top of Chrome's Service Worker API (`chrome.alarms` & `chrome.storage`) ensuring accurate state persistence even if the browser goes idle or loses focus.
- **🚫 Dynamic Website Blocker**: Enforces a strict Focus Mode by intercepting web navigation to a customizable blacklist of domains (Reddit, Twitter, TikTok, etc.) and redirecting to a minimalist accountability page.
- **📊 Daily Habit Analytics**: Automatically logs study durations, resetting gracefully at local midnight, and visualizes daily goal completion without the need for external database tracking or user authentication. 
- **🎨 Premium UX/UI**: Fully responsive flex/grid layouts built with modular vanilla CSS, utilizing dynamic SVGs, smooth micro-animations, and a soothing dark-mode default palette.

## 🛠️ Architecture & Technologies

StudyFocus is purposely designed using native Web APIs to demonstrate advanced DOM manipulation, asynchronous state management, and optimized background processing.

* **Frontend**: HTML5, Vanilla JavaScript (ES6+), CSS3 (Variables, Keyframes, Backdrop-filters).
* **Backend**: Chrome Extension Manifest V3.
* **Storage**: `chrome.storage.local` for blazing-fast, strictly local persistence. No data ever leaves the user's local machine.
* **Service Workers**: Utilizes sophisticated message-passing protocols between isolated extension environments (Background Worker ↔ Popup ↔ Blocked Pages).

## 📥 Installation (Developer Mode)

1. Clone this repository to your local machine:
   ```bash
   git clone https://github.com/prakash-nitc/Study_Focus.git
   ```
2. Open Google Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** in the top right corner.
4. Click **Load unpacked** and select the cloned `Study_Focus` directory.
5. Pin the extension to your toolbar and start focusing!

## 🧪 Technical Highlights for Recruiters
- **Clean Code Principles**: Modular JS codebases avoiding monolithic god-objects. Separation of concerns between UI thread blocking and background state tracking.
- **Memory Optimization**: Avoided framework overhead and minimized continuous interval polling inside the service worker by leveraging efficient message-passing logic that wakes upon explicit UI request.
- **Edge-Case Resilience**: Robustly handles corner cases like midnight date-pivoting while a timer is active, preventing orphaned background states and inaccurate streak logs.

<br>

---
<div align="center">
  <i>Developed by <b>Prakash</b> • Student @ NITC</i>
</div>
