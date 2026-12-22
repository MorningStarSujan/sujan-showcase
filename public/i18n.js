// Interface translations (English, Hindi, Telugu). Content written in the admin panel is shown as written.
(() => {
  const D = {
    en: {
      send_code: 'Send verification code',
      verify: 'Verify',
      code_label: 'Verification code',
      code_sent: 'Code sent. Check your Gmail inbox (and Spam).',
      verified: 'Gmail verified. You can send your message.',
      verify_first: 'Verify your Gmail address to send a message.',
      gmail_only: 'Please enter a Gmail address.',
      view_pdf: 'View PDF',
      open_tab: 'Open in new tab',
      close: 'Close',
      projects_region: 'Project list',
      loading: 'Loading…', projects_title: 'Things I’ve built and shipped.', projects_sub: 'Websites, apps and games. Open any project to try it live.',
      search: 'Search projects', all: 'All', Website: 'Website', App: 'App', Game: 'Game', Other: 'Other', tags: 'Technologies',
      open_project: 'Open project', details: 'View details', featured: 'Featured',
      no_projects: 'No projects yet', check_back: 'Check back soon.', no_match: 'No matches', try_other: 'Try a different search or filter.',
      form_title: 'Send me a message', name: 'Name', email: 'Email', message: 'Message', send: 'Send message', sending: 'Sending…',
      sent: 'Thank you! Your message has been sent.', send_error: 'Could not send your message. Please try again.',
      copy_email: 'Copy email', copied: 'Copied!',
      testimonials: 'Testimonials', certificates: 'Certificates', view_cert: 'View certificate', resume: 'Download résumé',
      rights: 'All rights reserved.', privacy: 'Privacy Policy', terms: 'Terms and Conditions', cookie_policy: 'Cookie Policy', cookie_settings: 'Cookie settings',
      banner_title: 'Your privacy', banner_text: 'This site uses a little browser storage to work properly. With your permission it also counts anonymous visits to improve the content.',
      accept_all: 'Accept all', reject: 'Necessary only', customize: 'Customize', save_choices: 'Save choices',
      cat_necessary: 'Necessary', cat_necessary_d: 'Needed for the site to work. Always on.',
      cat_prefs: 'Preferences', cat_prefs_d: 'Remembers your theme and language.',
      cat_analytics: 'Analytics', cat_analytics_d: 'Anonymous counts of visits and clicks (country, device). Your IP address is not stored.',
      cat_location: 'Precise location (optional)', cat_location_d: 'Your browser will ask for permission. Location is shared rounded to about 1 km.',
      loc_denied: 'Location permission was not granted.', dnt: 'Your browser asks not to be tracked, so analytics stay off.',
      theme_to_light: 'Switch to light mode', theme_to_dark: 'Switch to dark mode', language: 'Language', menu: 'Menu',
      offline: 'You are offline. Showing saved content.', back: '← All projects', visit: 'Open project', home: 'Home',
      skip: 'Skip to projects',
      not_found_title: 'Page not found', not_found_text: 'The page you are looking for does not exist or has moved.', go_home: 'Back to home',
    },
    hi: {
      send_code: 'सत्यापन कोड भेजें',
      verify: 'सत्यापित करें',
      code_label: 'सत्यापन कोड',
      code_sent: 'कोड भेज दिया गया। अपना Gmail (और Spam) देखें।',
      verified: 'Gmail सत्यापित हो गया। अब आप संदेश भेज सकते हैं।',
      verify_first: 'संदेश भेजने के लिए अपना Gmail पता सत्यापित करें।',
      gmail_only: 'कृपया Gmail पता दर्ज करें।',
      view_pdf: 'PDF देखें',
      open_tab: 'नए टैब में खोलें',
      close: 'बंद करें',
      projects_region: 'प्रोजेक्ट सूची',
      loading: 'लोड हो रहा है…', projects_title: 'जो मैंने बनाया और लॉन्च किया।', projects_sub: 'वेबसाइट, ऐप और गेम। किसी भी प्रोजेक्ट को लाइव आज़माने के लिए खोलें।',
      search: 'प्रोजेक्ट खोजें', all: 'सभी', Website: 'वेबसाइट', App: 'ऐप', Game: 'गेम', Other: 'अन्य', tags: 'तकनीकें',
      open_project: 'प्रोजेक्ट खोलें', details: 'विवरण देखें', featured: 'विशेष',
      no_projects: 'अभी कोई प्रोजेक्ट नहीं', check_back: 'जल्द ही फिर देखें।', no_match: 'कोई परिणाम नहीं', try_other: 'कोई दूसरा खोज शब्द या फ़िल्टर आज़माएं।',
      form_title: 'मुझे संदेश भेजें', name: 'नाम', email: 'ईमेल', message: 'संदेश', send: 'संदेश भेजें', sending: 'भेज रहे हैं…',
      sent: 'धन्यवाद! आपका संदेश भेज दिया गया है।', send_error: 'संदेश नहीं भेजा जा सका। कृपया फिर कोशिश करें।',
      copy_email: 'ईमेल कॉपी करें', copied: 'कॉपी हो गया!',
      testimonials: 'प्रशंसापत्र', certificates: 'प्रमाणपत्र', view_cert: 'प्रमाणपत्र देखें', resume: 'रिज़्यूमे डाउनलोड करें',
      rights: 'सर्वाधिकार सुरक्षित।', privacy: 'गोपनीयता नीति', terms: 'नियम और शर्तें', cookie_policy: 'कुकी नीति', cookie_settings: 'कुकी सेटिंग्स',
      banner_title: 'आपकी गोपनीयता', banner_text: 'यह साइट ठीक से चलने के लिए थोड़ा ब्राउज़र स्टोरेज इस्तेमाल करती है। आपकी अनुमति से यह सामग्री बेहतर बनाने के लिए गुमनाम विज़िट भी गिनती है।',
      accept_all: 'सभी स्वीकारें', reject: 'केवल ज़रूरी', customize: 'अनुकूलित करें', save_choices: 'चुनाव सहेजें',
      cat_necessary: 'ज़रूरी', cat_necessary_d: 'साइट चलाने के लिए आवश्यक। हमेशा चालू।',
      cat_prefs: 'प्राथमिकताएँ', cat_prefs_d: 'आपकी थीम और भाषा याद रखता है।',
      cat_analytics: 'विश्लेषण', cat_analytics_d: 'विज़िट और क्लिक की गुमनाम गिनती (देश, डिवाइस)। आपका IP पता सहेजा नहीं जाता।',
      cat_location: 'सटीक स्थान (वैकल्पिक)', cat_location_d: 'आपका ब्राउज़र अनुमति माँगेगा। स्थान लगभग 1 किमी तक गोल करके साझा होता है।',
      loc_denied: 'स्थान की अनुमति नहीं मिली।', dnt: 'आपका ब्राउज़र ट्रैक न किए जाने का अनुरोध करता है, इसलिए विश्लेषण बंद है।',
      theme_to_light: 'लाइट मोड में जाएँ', theme_to_dark: 'डार्क मोड में जाएँ', language: 'भाषा', menu: 'मेनू',
      offline: 'आप ऑफ़लाइन हैं। सहेजी गई सामग्री दिखाई जा रही है।', back: '← सभी प्रोजेक्ट', visit: 'प्रोजेक्ट खोलें', home: 'होम',
      skip: 'प्रोजेक्ट पर जाएँ',
      not_found_title: 'पेज नहीं मिला', not_found_text: 'आप जो पेज खोज रहे हैं वह मौजूद नहीं है या हटा दिया गया है।', go_home: 'होम पर वापस जाएँ',
    },
    te: {
      send_code: 'ధృవీకరణ కోడ్ పంపండి',
      verify: 'ధృవీకరించండి',
      code_label: 'ధృవీకరణ కోడ్',
      code_sent: 'కోడ్ పంపబడింది. మీ Gmail (Spam కూడా) చూడండి.',
      verified: 'Gmail ధృవీకరించబడింది. ఇప్పుడు సందేశం పంపవచ్చు.',
      verify_first: 'సందేశం పంపడానికి మీ Gmail చిరునామాను ధృవీకరించండి.',
      gmail_only: 'దయచేసి Gmail చిరునామా నమోదు చేయండి.',
      view_pdf: 'PDF చూడండి',
      open_tab: 'కొత్త ట్యాబ్‌లో తెరవండి',
      close: 'మూసివేయండి',
      projects_region: 'ప్రాజెక్టుల జాబితా',
      loading: 'లోడ్ అవుతోంది…', projects_title: 'నేను నిర్మించి విడుదల చేసినవి.', projects_sub: 'వెబ్‌సైట్లు, యాప్‌లు మరియు గేమ్‌లు. ఏ ప్రాజెక్ట్‌నైనా లైవ్‌లో ప్రయత్నించడానికి తెరవండి.',
      search: 'ప్రాజెక్ట్‌లను వెతకండి', all: 'అన్నీ', Website: 'వెబ్‌సైట్', App: 'యాప్', Game: 'గేమ్', Other: 'ఇతరాలు', tags: 'సాంకేతికతలు',
      open_project: 'ప్రాజెక్ట్ తెరవండి', details: 'వివరాలు చూడండి', featured: 'ప్రత్యేకం',
      no_projects: 'ఇంకా ప్రాజెక్ట్‌లు లేవు', check_back: 'త్వరలో మళ్లీ చూడండి.', no_match: 'సరిపోలేవి లేవు', try_other: 'వేరే శోధన లేదా ఫిల్టర్ ప్రయత్నించండి.',
      form_title: 'నాకు సందేశం పంపండి', name: 'పేరు', email: 'ఈమెయిల్', message: 'సందేశం', send: 'సందేశం పంపండి', sending: 'పంపుతోంది…',
      sent: 'ధన్యవాదాలు! మీ సందేశం పంపబడింది.', send_error: 'సందేశం పంపలేకపోయాం. దయచేసి మళ్లీ ప్రయత్నించండి.',
      copy_email: 'ఈమెయిల్ కాపీ చేయండి', copied: 'కాపీ అయింది!',
      testimonials: 'అభిప్రాయాలు', certificates: 'సర్టిఫికెట్లు', view_cert: 'సర్టిఫికెట్ చూడండి', resume: 'రెజ్యూమె డౌన్‌లోడ్ చేయండి',
      rights: 'అన్ని హక్కులూ రిజర్వ్ చేయబడ్డాయి.', privacy: 'గోప్యతా విధానం', terms: 'నిబంధనలు మరియు షరతులు', cookie_policy: 'కుకీ విధానం', cookie_settings: 'కుకీ సెట్టింగ్‌లు',
      banner_title: 'మీ గోప్యత', banner_text: 'ఈ సైట్ సరిగ్గా పనిచేయడానికి కొద్దిగా బ్రౌజర్ స్టోరేజ్ ఉపయోగిస్తుంది. మీ అనుమతితో కంటెంట్‌ను మెరుగుపరచడానికి అనామక సందర్శనలను కూడా లెక్కిస్తుంది.',
      accept_all: 'అన్నింటినీ అంగీకరించండి', reject: 'అవసరమైనవి మాత్రమే', customize: 'అనుకూలీకరించండి', save_choices: 'ఎంపికలు సేవ్ చేయండి',
      cat_necessary: 'అవసరమైనవి', cat_necessary_d: 'సైట్ పనిచేయడానికి అవసరం. ఎప్పుడూ ఆన్‌లో ఉంటుంది.',
      cat_prefs: 'ప్రాధాన్యతలు', cat_prefs_d: 'మీ థీమ్ మరియు భాషను గుర్తుంచుకుంటుంది.',
      cat_analytics: 'విశ్లేషణ', cat_analytics_d: 'సందర్శనలు మరియు క్లిక్‌ల అనామక లెక్క (దేశం, పరికరం). మీ IP చిరునామా నిల్వ చేయబడదు.',
      cat_location: 'ఖచ్చితమైన స్థానం (ఐచ్ఛికం)', cat_location_d: 'మీ బ్రౌజర్ అనుమతి అడుగుతుంది. స్థానం సుమారు 1 కి.మీ. వరకు రౌండ్ చేసి పంచుకోబడుతుంది.',
      loc_denied: 'స్థాన అనుమతి లభించలేదు.', dnt: 'మీ బ్రౌజర్ ట్రాక్ చేయవద్దని కోరుతోంది, కాబట్టి విశ్లేషణ ఆఫ్‌లో ఉంది.',
      theme_to_light: 'లైట్ మోడ్‌కు మారండి', theme_to_dark: 'డార్క్ మోడ్‌కు మారండి', language: 'భాష', menu: 'మెనూ',
      offline: 'మీరు ఆఫ్‌లైన్‌లో ఉన్నారు. సేవ్ చేసిన కంటెంట్ చూపిస్తున్నాం.', back: '← అన్ని ప్రాజెక్ట్‌లు', visit: 'ప్రాజెక్ట్ తెరవండి', home: 'హోమ్',
      skip: 'ప్రాజెక్ట్‌లకు వెళ్ళండి',
      not_found_title: 'పేజీ కనుగొనబడలేదు', not_found_text: 'మీరు వెతుకుతున్న పేజీ లేదు లేదా తరలించబడింది.', go_home: 'హోమ్‌కు తిరిగి వెళ్ళండి',
    },
  };
  const NAMES = { en: 'English', hi: 'हिन्दी', te: 'తెలుగు' };
  const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  let enabled = ['en', 'hi', 'te'], fallback = 'en', lang = 'en';

  const pick = () => {
    const saved = read('lang'), nav = (navigator.language || '').slice(0, 2);
    return [saved, nav, fallback].find((l) => l && enabled.includes(l)) || 'en';
  };
  const t = (key) => (D[lang] && D[lang][key]) || D.en[key] || key;

  function apply(root = document) {
    document.documentElement.lang = lang;
    root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  }

  window.i18n = {
    t, names: NAMES, apply,
    get lang() { return lang; },
    get enabled() { return enabled; },
    // Called once the site settings are known.
    configure(languages, def) {
      enabled = (languages || []).filter((l) => D[l]); if (!enabled.length) enabled = ['en'];
      fallback = enabled.includes(def) ? def : enabled[0];
      const next = pick();
      const changed = next !== lang; lang = next; apply();
      if (changed) document.dispatchEvent(new CustomEvent('langchange'));
    },
    set(l) {
      if (!enabled.includes(l)) return;
      lang = l;
      try { localStorage.setItem('lang', l); } catch { /* storage unavailable */ }
      apply(); document.dispatchEvent(new CustomEvent('langchange'));
    },
  };
  lang = pick();
  document.addEventListener('DOMContentLoaded', () => apply());
})();
