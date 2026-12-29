import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
import { registerWorker } from './utils/push';
import { watchActivity } from './utils/appUpdate';

// До запуску програми: стежимо, чи щось зберігається або заповнюється (для оновлення у фоні)
watchActivity();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Сервіс-воркер — лише для пуш-сповіщень (нічого не кешує, src/utils/push.js)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { registerWorker(); });
}

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
