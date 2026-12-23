import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import LegalPage from './components/LegalPage';
import './style.css';

const path = window.location.pathname.replace(/\/$/, '') || '/';
const page = path === '/terms' ? 'terms' : path === '/changelog' ? 'changelog' : null;
if (page) document.title = `${page === 'terms' ? 'Terms of Service' : 'Changelog'} | SimpleChat Lite`;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{page ? <LegalPage page={page} /> : <App />}</React.StrictMode>,
);
