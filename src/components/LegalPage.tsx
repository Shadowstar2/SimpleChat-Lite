import { ArrowLeft } from 'lucide-react';
import Brand from './Brand';

type Page = 'terms' | 'changelog';

export default function LegalPage({ page }: { page: Page }) {
  const terms = page === 'terms';
  return (
    <main className="legal-page">
      <nav className="legal-topnav" aria-label="Main navigation">
        <a className="legal-brand" href="/" aria-label="SimpleChat Lite home">
          <Brand className="legal-brand-logo" />
          <span>SimpleChat <small>lite</small></span>
        </a>
        <div className="legal-toplinks">
          <a className={terms ? 'active' : ''} href="/terms">Terms</a>
          <a className={!terms ? 'active' : ''} href="/changelog">Changelog</a>
        </div>
      </nav>
      <article className="legal-card">
        <a className="legal-back" href="/" aria-label="Back to SimpleChat Lite">
          <ArrowLeft size={16} /> Back to SimpleChat Lite
        </a>
        <header className="legal-header">
          <span className="legal-kicker">SimpleChat Lite</span>
          <h1>{terms ? 'Terms of Service' : 'Changelog'}</h1>
          <p>{terms ? 'Effective Date: December 23, 2026' : 'Product updates and changes to SimpleChat Lite.'}</p>
        </header>

        {terms ? (
          <div className="legal-content">
            <p>Welcome to SimpleChat Lite, a browser-based messaging service provided by the SimpleChat contributors (“we,” “us,” or “our”). By accessing or using SimpleChat Lite (the “Service”), you agree to these Terms. If you do not agree, do not use the Service.</p>
            <h2>1. What SimpleChat Lite does</h2>
            <p>The Service lets people create accounts, start direct conversations, create group conversations, and send and view messages. It is provided for general communication and collaboration. The Service is not an emergency communication channel, and messages may be delayed, unavailable, or lost.</p>
            <h2>2. Accounts and security</h2>
            <p>You are responsible for keeping your sign-in details private and for activity performed through your account. Provide accurate information and tell us promptly if you believe your account has been used without permission. We may restrict or end access when needed to protect users, the Service, or its infrastructure.</p>
            <p>Passwords are processed by the Service to authenticate accounts. The application uses PBKDF2 with SHA-256, per-user random salts, and a server-side pepper for password hashing. Sessions use browser cookies and expire after seven days. These measures do not guarantee that the Service or your account cannot be compromised. Use a unique password and do not send information that requires end-to-end confidentiality.</p>
            <h2>3. Messages and privacy</h2>
            <p>Messages, account details, and conversation membership are stored by the Service in its Cloudflare D1 database so that the features can work across sessions. Message access is restricted by conversation membership in the application. Messages are not end-to-end encrypted: the Service and its infrastructure process message contents, and this project does not promise that messages are private from its operators or infrastructure providers.</p>
            <p>Hosting, database, and network providers may process information needed to operate and protect the Service, including account and message data, IP addresses, request times, and diagnostic information. Your browser, device, extensions, or network may also affect privacy. Do not submit sensitive, confidential, or regulated information unless you have independently determined that the Service is suitable for it.</p>
            <p>The Service currently has no self-service account or message deletion feature. Leaving a group removes your membership; it does not provide a general deletion mechanism for messages or other stored data. Data may remain in the database and provider systems. Do not use the Service if these retention limits do not meet your needs.</p>
            <h2>4. Acceptable use</h2>
            <p>Use the Service responsibly and in compliance with applicable law. Do not use it to threaten or harass others, distribute unlawful content, commit fraud, steal credentials, spread malware, access accounts or data without authorization, violate another person’s rights, or disrupt or abuse the Service or its hosting infrastructure. Do not impersonate another person or misuse other users’ account information.</p>
            <h2>5. Ownership and license</h2>
            <p>SimpleChat Lite source code is made available under the MIT License included with the project. Nothing in these Terms removes rights granted by that license. You retain rights you may have in content you submit, and you grant us the limited permission needed to host, store, transmit, and display that content to operate the Service. Third-party names and materials remain the property of their respective owners.</p>
            <h2>6. Availability and changes</h2>
            <p>We may modify, suspend, or discontinue the Service at any time. We do not guarantee uninterrupted availability, compatibility, correctness, message delivery, or preservation of data. You are responsible for keeping copies of anything you need.</p>
            <h2>7. Disclaimer and limitation of liability</h2>
            <p className="legal-uppercase">THE SERVICE IS PROVIDED “AS IS” AND “AS AVAILABLE,” WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, ACCURACY, AVAILABILITY, AND NON-INFRINGEMENT. TO THE MAXIMUM EXTENT PERMITTED BY LAW, THE SIMPLECHAT CONTRIBUTORS WILL NOT BE LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR FOR LOSS OF DATA, PROFITS, MESSAGES, OR SECURITY ARISING FROM OR RELATED TO YOUR USE OF THE SERVICE.</p>
            <h2>8. Your responsibility</h2>
            <p>You are responsible for your use of the Service and for ensuring that it is appropriate for your needs. To the extent permitted by law, you agree to be responsible for claims arising from your unlawful use of the Service or violation of these Terms.</p>
            <h2>9. Governing law</h2>
            <p>These Terms are governed by the laws of the Commonwealth of Massachusetts, United States, without regard to conflict-of-law rules.</p>
            <h2>10. Updates</h2>
            <p>We may update these Terms by posting a revised version here with a new effective date. Continued use of the Service after an update means you accept the updated Terms.</p>
          </div>
        ) : (
          <div className="legal-content">
            <h2>Initial release</h2>
            <div className="release-meta"><strong>v1.0.0</strong><span>SimpleChat Lite</span><time dateTime="2026-12-23">December 23, 2026</time></div>
            <ul>
              <li>Added username and password registration and sign-in, with normalized usernames and editable account profile details.</li>
              <li>Added password hashing with PBKDF2-SHA256, per-user random salts, and a server-side pepper.</li>
              <li>Added hashed session tokens in Cloudflare D1 and HttpOnly, SameSite=Lax session cookies with a seven-day lifetime.</li>
              <li>Added authenticated direct messages and named group conversations, with membership-checked message access.</li>
              <li>Added message sending and conversation updates in the browser, with mobile-friendly navigation and conversation search.</li>
              <li>Added Cloudflare Worker API routes and D1 storage for users, sessions, conversations, membership, and messages.</li>
              <li>Added Home, Changelog, and Terms pages.</li>
            </ul>
          </div>
        )}
        <footer className="legal-footer"><a href="/terms">Terms</a><a href="/changelog">Changelog</a><a href="https://opensource.org/license/mit/">MIT License</a></footer>
      </article>
    </main>
  );
}
