// Testimonials and certificates sections.
function renderTestimonials(list, p) {
  const sec = $('#testimonials');
  sec.hidden = !list.length;
  if (!list.length) return;
  $('#testimonialsHeading').textContent = p.testimonialsHeading || t('testimonials');
  $('#testimonialsList').innerHTML = list.map((x) => `
    <figure class="glass quote reveal">
      <blockquote><p>${esc(x.text)}</p></blockquote>
      <figcaption>
        <span class="avatar-sm">${x.image ? `<img src="${fileUrl(x.image, true)}" alt="" loading="lazy" decoding="async" width="44" height="44" data-fb="${esc((x.name[0] || '•').toUpperCase())}">` : esc((x.name[0] || '•').toUpperCase())}</span>
        <span><b>${esc(x.name)}</b>${x.role ? `<small>${esc(x.role)}</small>` : ''}</span>
      </figcaption>
    </figure>`).join('');
  reveal(sec);
}

function renderCertificates(list, p) {
  const sec = $('#certificates');
  sec.hidden = !list.length;
  if (!list.length) return;
  $('#certificatesHeading').textContent = p.certificatesHeading || t('certificates');
  $('#certList').innerHTML = list.map((x) => `
    <article class="glass cert reveal">
      ${x.image ? `<img class="cert-img" src="${fileUrl(x.image, true)}" alt="" loading="lazy" decoding="async" width="480" height="320">` : x.pdf ? '<div class="cert-img cert-doc" aria-hidden="true">PDF</div>' : ''}
      <h3>${esc(x.title)}</h3>
      <p class="badge">${esc([x.issuer, x.date].filter(Boolean).join(' · '))}</p>
      ${x.pdf ? `<a class="btn btn-sm btn-primary cert-pdf" href="${fileUrl(x.pdf)}" target="_blank" rel="noopener" data-title="${esc(x.title)}" data-track="click" data-k="cert:${esc(x.id)}">${esc(t('view_pdf'))}</a>` : ''}
      ${x.url ? `<a class="btn btn-sm" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer" data-track="click" data-k="cert:${esc(x.id)}">${esc(t('view_cert'))}</a>` : ''}
    </article>`).join('');
  reveal(sec);
}

// Show the PDF over the page where the browser can; otherwise the link opens it in the device's PDF viewer.
document.addEventListener('click', (e) => {
  const a = e.target.closest('.cert-pdf');
  if (!a || !navigator.pdfViewerEnabled || window.innerWidth <= 720 || !window.HTMLDialogElement) return;
  e.preventDefault();
  const d = document.createElement('dialog');
  d.className = 'glass pdf-view';
  d.innerHTML = `<div class="pdf-head"><b>${esc(a.dataset.title)}</b><span><a class="btn btn-sm" href="${esc(a.getAttribute('href'))}" target="_blank" rel="noopener">${esc(t('open_tab'))}</a> <button type="button" class="btn btn-sm">${esc(t('close'))}</button></span></div><iframe title="${esc(a.dataset.title)}" src="${esc(a.getAttribute('href'))}"></iframe>`;
  d.querySelector('button').onclick = () => d.close();
  d.addEventListener('close', () => d.remove());
  document.body.appendChild(d); d.showModal();
});
