// Default legal text. It describes what this site really does; the owner can replace any of it in the admin panel.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function defaults(owner, email) {
  const who = owner || 'the site owner';
  const contact = email ? `You can contact ${who} at ${email}.` : `You can contact ${who} using the contact options on this site.`;
  return {
    privacy: `# Privacy Policy

This policy explains what information this portfolio website handles. ${contact}

## What we collect
**Contact form.** If you send a message, we store your name, email address and message so the site owner can read and reply to it. A country (from your connection) is stored with it to help filter spam.

**Analytics (only if you accept).** With your consent we count visits and clicks: the page, your country, region and city (derived from your connection), your device type, and which projects or links you open. We do not store your IP address. Unique visitors are counted with a daily one-way hash that cannot be turned back into an IP address.

**Precise location (optional, off by default).** Only if you switch it on in Cookie settings and allow it in your browser, the site receives your coordinates rounded to about 1 km. You can turn it off at any time.

## How it is used
To reply to messages, keep the site secure, and understand which content is useful. We do not sell personal data or use it for advertising.

## Who processes data for us
Hosting (Vercel), the database (Upstash) and, when enabled, email delivery (Gmail or Resend). Your browser does not contact any advertising or font servers from this site.

## How long we keep it
Messages stay until the owner deletes them. Visit statistics are kept for up to 13 months in aggregate form; the list of recent visits holds the latest 200 entries.

## Your rights
Depending on where you live (for example under the GDPR or India's DPDP Act) you may ask to access, correct or delete your data, or withdraw consent. Withdraw analytics or location consent any time in Cookie settings (footer). ${contact}

*This is a general template and not legal advice. The site owner should review it for their situation.*`,

    terms: `# Terms and Conditions

By using this website you agree to these terms. ${contact}

## Content
The projects, text and images on this site belong to ${who} or are used with permission. You may view and share links to the site, but may not copy or republish its content without permission.

## Projects and links
Links to projects and third-party sites are provided for convenience. ${who} is not responsible for the content or availability of those sites.

## Messages
Do not send unlawful, abusive or misleading content through the contact form. Messages may be deleted without reply.

## No warranty
The site is provided as is, without warranties of any kind. We may change or remove content at any time.

## Liability
To the extent permitted by law, ${who} is not liable for any loss arising from the use of this site.

*This is a general template and not legal advice.*`,

    cookies: `# Cookie Policy

This site uses very little browser storage. It sets no advertising or cross-site tracking cookies. ${contact}

## Always on (strictly necessary)
- **Consent choice** – remembers what you picked in the cookie banner.
- **Offline copy** – a saved copy of the site so it loads fast and works offline.

## Preferences (saved when you change them)
- **Theme and language** – remembers light/dark mode and your language.

## Analytics (only if you accept)
- Anonymous visit and click counts, and an optional rounded location. Nothing is stored in your browser for this; it is sent to our own server.

## Managing your choice
Open **Cookie settings** in the footer at any time to change or withdraw consent. You can also clear this site's data in your browser settings.

*This is a general template and not legal advice.*`,
  };
}

// Small, safe Markdown: headings, bold, italics, lists, paragraphs. Everything is escaped first.
function render(md) {
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
  const out = []; let list = false;
  const close = () => { if (list) { out.push('</ul>'); list = false; } };
  for (const raw of String(md).split('\n')) {
    const line = raw.trim();
    if (!line) { close(); continue; }
    let m;
    if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) { close(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); }
    else if ((m = /^[-*]\s+(.*)$/.exec(line))) { if (!list) { out.push('<ul>'); list = true; } out.push(`<li>${inline(m[1])}</li>`); }
    else { close(); out.push(`<p>${inline(line)}</p>`); }
  }
  close();
  return out.join('\n');
}

const TITLES = { privacy: 'Privacy Policy', terms: 'Terms and Conditions', cookies: 'Cookie Policy' };
module.exports = { defaults, render, TITLES, esc };
