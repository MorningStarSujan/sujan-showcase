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
      ${x.image ? `<img class="cert-img" src="${fileUrl(x.image, true)}" alt="" loading="lazy" decoding="async" width="480" height="320">` : ''}
      <h3>${esc(x.title)}</h3>
      <p class="badge">${esc([x.issuer, x.date].filter(Boolean).join(' · '))}</p>
      ${x.url ? `<a class="btn btn-sm" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer" data-track="click" data-k="cert:${esc(x.id)}">${esc(t('view_cert'))}</a>` : ''}
    </article>`).join('');
  reveal(sec);
}
