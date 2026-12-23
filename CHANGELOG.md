# Release history

# Changelog

Product updates and changes to SimpleChat Lite.

## Initial release

**v1.0.0** SimpleChat Lite

December 23, 2026

- Added username and password registration and sign-in, with normalized usernames and editable account profile details.
- Added password hashing with PBKDF2-SHA256, per-user random salts, and a server-side pepper.
- Added hashed session tokens in Cloudflare D1 and HttpOnly, SameSite=Lax session cookies with a seven-day lifetime.
- Added authenticated direct messages and named group conversations, with membership-checked message access.
- Added message sending and conversation updates in the browser, with mobile-friendly navigation and conversation search.
- Added Cloudflare Worker API routes and D1 storage for users, sessions, conversations, membership, and messages.
- Added Home, Changelog, and Terms documentation.
