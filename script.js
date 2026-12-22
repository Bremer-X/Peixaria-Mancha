/**
 * @file script.js
 * @description Camada principal de interatividade, serviços de conversão (WhatsApp, Google Maps,
 * Analytics GA4/Ads/Meta Pixel), status de funcionamento America/Belem, filtros de cardápio,
 * carrossel de eventos, galeria com Lightbox e Assistente Virtual da Peixaria Mancha.
 */

document.addEventListener("DOMContentLoaded", () => {

  // ==========================================================================
  // 1. SERVIÇO DE ANALYTICS PADRONIZADO (SEM DUPLICIDADE)
  // ==========================================================================
  const lastFiredTimestamps = new Map();
  const DEDUPE_INTERVAL_MS = 1200;

  /**
   * Dispara eventos padronizados:
   * - view_menu
   * - click_whatsapp
   * - click_directions
   * - view_event
   * - click_social
   */
  function trackEvent(eventName, params = {}) {
    const dedupeKey = `${eventName}:${params.cta_location || params.item_name || params.platform || 'default'}`;
    const now = Date.now();
    const lastFired = lastFiredTimestamps.get(dedupeKey) || 0;

    if (now - lastFired < DEDUPE_INTERVAL_MS) return;
    lastFiredTimestamps.set(dedupeKey, now);

    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', eventName, {
          ...params,
          send_to: 'G-7WDDRBG9TC'
        });
      }
      if (typeof window.fbq === 'function') {
        // Nunca contabiliza clique como pedido concluído (Purchase)
        window.fbq('trackCustom', eventName, params);
      }
    } catch (e) {
      // Silencioso caso bloqueador de anúncios esteja ativo
    }
  }

  window.PeixariaAnalytics = { trackEvent };

  // ==========================================================================
  // 2. SERVIÇO CENTRALIZADO DE WHATSAPP
  // ==========================================================================
  const WHATSAPP_NUMBER = '5591989379978';
  const WHATSAPP_MESSAGES = {
    cardapio: 'Olá! Gostaria de conhecer o cardápio.',
    pedido: 'Olá! Gostaria de fazer um pedido.',
    eventos: 'Olá! Gostaria de informações sobre os eventos.',
    reserva: 'Olá! Gostaria de reservar uma mesa para minha família.'
  };

  function buildWhatsAppUrl(contextOrMessage = 'pedido', phone = WHATSAPP_NUMBER) {
    const message = WHATSAPP_MESSAGES[contextOrMessage] || contextOrMessage || WHATSAPP_MESSAGES.pedido;
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  }

  window.PeixariaWhatsApp = { buildWhatsAppUrl, WHATSAPP_MESSAGES };

  // ==========================================================================
  // 3. STATUS DE FUNCIONAMENTO (FUSO AMERICA/BELEM)
  // ==========================================================================
  const operatingHours = {
    0: { open: 11, close: 16, label: 'Domingo' }, // Domingo
    1: { open: 11, close: 16, label: 'Segunda' }, // Segunda-feira
    2: { open: 11, close: 16, label: 'Terça' },   // Terça-feira
    3: { open: 11, close: 16, label: 'Quarta' },  // Quarta-feira
    4: { open: 11, close: 16, label: 'Quinta' },  // Quinta-feira
    5: { open: 11, close: 16, label: 'Sexta' },   // Sexta-feira
    6: { open: 11, close: 16, label: 'Sábado' }   // Sábado
  };

  function getBelemTime() {
    try {
      const now = new Date();
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Belem',
        weekday: 'short',
        hour: 'numeric',
        minute: 'numeric',
        hour12: false
      });
      const parts = formatter.formatToParts(now);
      const weekdayStr = parts.find(p => p.type === 'weekday')?.value || 'Sun';
      const hour = parseInt(parts.find(p => p.type === 'hour')?.value || '0', 10) % 24;
      const minute = parseInt(parts.find(p => p.type === 'minute')?.value || '0', 10);
      const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      return {
        day: dayMap[weekdayStr] ?? now.getDay(),
        hour,
        minute
      };
    } catch {
      const now = new Date();
      return {
        day: now.getDay(),
        hour: now.getHours(),
        minute: now.getMinutes()
      };
    }
  }

  function evaluateOperatingStatus() {
    const { day, hour, minute } = getBelemTime();
    const schedule = operatingHours[day];
    const currentMinutes = hour * 60 + minute;

    if (!schedule) {
      return {
        isOpen: false,
        stateClass: 'fechado',
        headerText: 'Fechado agora • Abre às 11h',
        shortText: 'Fechado agora'
      };
    }

    const openMinutes = schedule.open * 60;
    const closeMinutes = schedule.close * 60;

    if (currentMinutes >= openMinutes && currentMinutes < closeMinutes) {
      return {
        isOpen: true,
        stateClass: 'aberto',
        headerText: 'Aberto agora • Até 16h',
        shortText: 'Aberto agora'
      };
    }

    if (currentMinutes < openMinutes) {
      return {
        isOpen: false,
        stateClass: 'fechado',
        headerText: `Abre às ${schedule.open}h`,
        shortText: `Abre às ${schedule.open}h`
      };
    }

    return {
      isOpen: false,
      stateClass: 'fechado',
      headerText: 'Fechado agora • Abre às 11h',
      shortText: 'Fechado agora'
    };
  }

  function updateOpenStatusUI() {
    const status = evaluateOperatingStatus();
    const badges = document.querySelectorAll('#open-status-badge, .js-status-badge');
    const texts = document.querySelectorAll('#open-status-text, .js-status-text');

    badges.forEach(badge => {
      badge.classList.remove('aberto', 'fechado', 'especial');
      badge.classList.add(status.stateClass);
    });

    texts.forEach(textEl => {
      const useShort = textEl.getAttribute('data-status-format') === 'short';
      textEl.textContent = useShort ? status.shortText : status.headerText;
    });
  }

  updateOpenStatusUI();
  setInterval(updateOpenStatusUI, 60 * 1000);

  // ==========================================================================
  // 4. HEADER STICKY, MENU MOBILE & BARRA INFERIOR FIXA MOBILE
  // ==========================================================================
  const navbar = document.getElementById('navbar');
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  const mobileLinks = document.querySelectorAll('.mobile-link');
  const mobileBottomBar = document.getElementById('mobile-bottom-bar');
  const chatWidget = document.getElementById('ai-chat-widget');
  const lightbox = document.getElementById('lightbox-overlay');

  function syncMobileBottomBarVisibility() {
    if (!mobileBottomBar) return;
    const isMenuOpen = mobileMenu && !mobileMenu.classList.contains('hidden');
    const isChatOpen = chatWidget && !chatWidget.classList.contains('opacity-0');
    const isLightboxOpen = lightbox && lightbox.classList.contains('active');

    if (isMenuOpen || isChatOpen || isLightboxOpen) {
      mobileBottomBar.classList.add('is-hidden');
    } else {
      mobileBottomBar.classList.remove('is-hidden');
    }
  }

  if (navbar) {
    window.addEventListener('scroll', () => {
      navbar.classList.toggle('is-scrolled', window.scrollY > 16);
    }, { passive: true });
  }

  function closeMobileMenu() {
    if (!mobileMenu || !mobileMenuBtn) return;
    mobileMenu.classList.add('hidden');
    mobileMenuBtn.setAttribute('aria-expanded', 'false');
    const iconOpen = mobileMenuBtn.querySelector('.icon-menu-open');
    const iconClose = mobileMenuBtn.querySelector('.icon-menu-close');
    if (iconOpen && iconClose) {
      iconOpen.classList.remove('hidden');
      iconClose.classList.add('hidden');
    }
    syncMobileBottomBarVisibility();
  }

  if (mobileMenuBtn && mobileMenu) {
    mobileMenuBtn.addEventListener('click', () => {
      const willOpen = mobileMenu.classList.contains('hidden');
      mobileMenu.classList.toggle('hidden');
      mobileMenuBtn.setAttribute('aria-expanded', String(willOpen));

      const iconOpen = mobileMenuBtn.querySelector('.icon-menu-open');
      const iconClose = mobileMenuBtn.querySelector('.icon-menu-close');
      if (iconOpen && iconClose) {
        iconOpen.classList.toggle('hidden', willOpen);
        iconClose.classList.toggle('hidden', !willOpen);
      }
      syncMobileBottomBarVisibility();
    });

    mobileLinks.forEach(link => {
      link.addEventListener('click', () => {
        closeMobileMenu();
      });
    });
  }

  // ==========================================================================
  // 5. FILTROS INTERATIVOS DO CARDÁPIO E BUSCA DE PRATOS
  // ==========================================================================
  const menuFilterButtons = document.querySelectorAll('[data-menu-filter]');
  const menuCategoryPanels = document.querySelectorAll('[data-menu-category-panel]');
  const menuSearchInput = document.getElementById('cardapio-search-input');
  const menuEmptyState = document.getElementById('cardapio-empty-state');
  const menuResetBtn = document.getElementById('cardapio-reset-btn');

  let activeMenuCategory = 'todos';
  let currentMenuSearch = '';

  function filterMenuItems() {
    let totalVisibleItems = 0;
    const term = currentMenuSearch.trim().toLowerCase();

    menuCategoryPanels.forEach(panel => {
      const panelCategory = panel.getAttribute('data-menu-category-panel');
      const matchesCategoryTab = activeMenuCategory === 'todos' || activeMenuCategory === panelCategory;

      if (!matchesCategoryTab) {
        panel.classList.add('hidden');
        return;
      }

      const items = panel.querySelectorAll('[data-menu-item]');
      let visibleInPanel = 0;

      items.forEach(item => {
        const searchContent = (item.getAttribute('data-menu-search') || item.textContent || '').toLowerCase();
        const matchesSearch = !term || searchContent.includes(term);
        item.classList.toggle('hidden', !matchesSearch);
        if (matchesSearch) {
          item.classList.remove('menu-item-anim');
          item.style.animationDelay = `${Math.min(visibleInPanel * 25, 180)}ms`;
          void item.offsetWidth;
          item.classList.add('menu-item-anim');
          visibleInPanel++;
          totalVisibleItems++;
        }
      });

      panel.classList.toggle('hidden', visibleInPanel === 0);
    });

    if (menuEmptyState) {
      menuEmptyState.classList.toggle('hidden', totalVisibleItems > 0);
    }
  }

  menuFilterButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const filter = btn.getAttribute('data-menu-filter') || 'todos';
      activeMenuCategory = filter;

      menuFilterButtons.forEach(b => {
        const isActive = b.getAttribute('data-menu-filter') === filter;
        b.classList.toggle('active', isActive);
        b.setAttribute('aria-selected', String(isActive));
      });

      trackEvent('view_menu', { category: filter, cta_location: 'menu_tabs' });
      filterMenuItems();
    });
  });

  if (menuSearchInput) {
    menuSearchInput.addEventListener('input', (e) => {
      currentMenuSearch = e.target.value || '';
      filterMenuItems();
    });
  }

  if (menuResetBtn) {
    menuResetBtn.addEventListener('click', () => {
      activeMenuCategory = 'todos';
      currentMenuSearch = '';
      if (menuSearchInput) menuSearchInput.value = '';
      menuFilterButtons.forEach(b => {
        const isActive = b.getAttribute('data-menu-filter') === 'todos';
        b.classList.toggle('active', isActive);
        b.setAttribute('aria-selected', String(isActive));
      });
      filterMenuItems();
    });
  }

  // ==========================================================================
  // 6. CARROSSEL DE EVENTOS
  // ==========================================================================
  const sliderTrack = document.getElementById('eventos-track');
  const prevBtn = document.getElementById('slider-prev');
  const nextBtn = document.getElementById('slider-next');
  const dotsContainer = document.getElementById('slider-dots');

  if (sliderTrack) {
    const cards = Array.from(sliderTrack.querySelectorAll('.evento-card'));
    let currentIndex = 0;
    let isDragging = false;
    let startX = 0;
    let currentX = 0;

    function getVisibleCount() {
      const w = window.innerWidth;
      if (w >= 1024) return 3;
      if (w >= 768) return 2;
      return 1;
    }

    function getMaxIndex() {
      return Math.max(0, cards.length - getVisibleCount());
    }

    function getCardWidth() {
      if (!cards[0]) return 0;
      const gap = 24;
      return cards[0].offsetWidth + gap;
    }

    function goTo(index, userTriggered = false) {
      const max = getMaxIndex();
      currentIndex = Math.max(0, Math.min(index, max));
      sliderTrack.style.transform = `translateX(-${currentIndex * getCardWidth()}px)`;
      updateDots();
      updateArrows();

      if (userTriggered && cards[currentIndex]) {
        const eventTitle = cards[currentIndex].getAttribute('data-event-title') || `Evento ${currentIndex + 1}`;
        trackEvent('view_event', { item_name: eventTitle, cta_location: 'eventos_slider' });
      }
    }

    function buildDots() {
      if (!dotsContainer) return;
      dotsContainer.innerHTML = '';
      const total = getMaxIndex() + 1;
      for (let i = 0; i < total; i++) {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'slider-dot' + (i === currentIndex ? ' active' : '');
        dot.setAttribute('aria-label', `Visualizar programação ${i + 1}`);
        dot.addEventListener('click', () => goTo(i, true));
        dotsContainer.appendChild(dot);
      }
    }

    function updateDots() {
      if (!dotsContainer) return;
      dotsContainer.querySelectorAll('.slider-dot').forEach((dot, i) => {
        dot.classList.toggle('active', i === currentIndex);
      });
    }

    function updateArrows() {
      if (prevBtn) prevBtn.disabled = currentIndex === 0;
      if (nextBtn) nextBtn.disabled = currentIndex >= getMaxIndex();
    }

    if (prevBtn) prevBtn.addEventListener('click', () => goTo(currentIndex - 1, true));
    if (nextBtn) nextBtn.addEventListener('click', () => goTo(currentIndex + 1, true));

    // Suporte a arraste e toque
    sliderTrack.addEventListener('mousedown', e => {
      isDragging = true;
      startX = e.clientX;
      currentX = e.clientX;
      sliderTrack.classList.add('is-dragging');
    });
    sliderTrack.addEventListener('mousemove', e => {
      if (!isDragging) return;
      currentX = e.clientX;
    });
    sliderTrack.addEventListener('mouseup', () => {
      if (!isDragging) return;
      isDragging = false;
      sliderTrack.classList.remove('is-dragging');
      const diff = startX - currentX;
      if (Math.abs(diff) > 50) {
        diff > 0 ? goTo(currentIndex + 1, true) : goTo(currentIndex - 1, true);
      }
    });
    sliderTrack.addEventListener('mouseleave', () => {
      if (isDragging) {
        isDragging = false;
        sliderTrack.classList.remove('is-dragging');
      }
    });

    sliderTrack.addEventListener('touchstart', e => {
      startX = e.touches[0].clientX;
      currentX = startX;
    }, { passive: true });
    sliderTrack.addEventListener('touchend', e => {
      const diff = startX - e.changedTouches[0].clientX;
      if (Math.abs(diff) > 50) {
        diff > 0 ? goTo(currentIndex + 1, true) : goTo(currentIndex - 1, true);
      }
    });

    window.addEventListener('resize', () => {
      buildDots();
      goTo(currentIndex, false);
    });

    buildDots();
    goTo(0, false);
  }

  // ==========================================================================
  // 7. GALERIA COM FILTRO DE CATEGORIAS E LIGHTBOX ACESSÍVEL
  // ==========================================================================
  const galleryFilterBtns = document.querySelectorAll('[data-gallery-filter]');
  const galleryItems = Array.from(document.querySelectorAll('.galeria-item'));
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCap = document.getElementById('lightbox-caption');
  const lightboxClose = document.getElementById('lightbox-close');
  const lightboxPrev = document.getElementById('lightbox-prev');
  const lightboxNext = document.getElementById('lightbox-next');

  let currentLightboxIndex = 0;

  function getVisibleGalleryItems() {
    return galleryItems.filter(item => !item.classList.contains('hidden'));
  }

  galleryFilterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const filter = btn.getAttribute('data-gallery-filter') || 'todos';
      galleryFilterBtns.forEach(b => {
        const isActive = b.getAttribute('data-gallery-filter') === filter;
        b.classList.toggle('active', isActive);
        b.setAttribute('aria-selected', String(isActive));
      });

      galleryItems.forEach(item => {
        const itemCat = item.getAttribute('data-gallery-category') || 'todos';
        const show = filter === 'todos' || itemCat === filter;
        item.classList.toggle('hidden', !show);
      });
    });
  });

  function openLightboxAtIndex(index) {
    const visibleItems = getVisibleGalleryItems();
    if (!visibleItems.length) return;
    currentLightboxIndex = (index + visibleItems.length) % visibleItems.length;
    const targetItem = visibleItems[currentLightboxIndex];
    const img = targetItem.querySelector('img');
    if (!img) return;

    if (lightboxImg) {
      lightboxImg.src = img.src;
      lightboxImg.alt = img.alt || 'Fotografia Peixaria Mancha';
    }
    if (lightboxCap) {
      lightboxCap.textContent = targetItem.getAttribute('data-caption') || img.alt || '';
    }
    if (lightbox) {
      lightbox.classList.add('active');
      lightbox.setAttribute('aria-hidden', 'false');
    }
    document.body.style.overflow = 'hidden';
    syncMobileBottomBarVisibility();
  }

  function closeLightbox() {
    if (lightbox) {
      lightbox.classList.remove('active');
      lightbox.setAttribute('aria-hidden', 'true');
    }
    document.body.style.overflow = '';
    syncMobileBottomBarVisibility();
  }

  galleryItems.forEach(item => {
    item.addEventListener('click', () => {
      const visibleItems = getVisibleGalleryItems();
      const idx = visibleItems.indexOf(item);
      openLightboxAtIndex(idx >= 0 ? idx : 0);
    });
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const visibleItems = getVisibleGalleryItems();
        const idx = visibleItems.indexOf(item);
        openLightboxAtIndex(idx >= 0 ? idx : 0);
      }
    });
  });

  if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
  if (lightboxPrev) lightboxPrev.addEventListener('click', (e) => { e.stopPropagation(); openLightboxAtIndex(currentLightboxIndex - 1); });
  if (lightboxNext) lightboxNext.addEventListener('click', (e) => { e.stopPropagation(); openLightboxAtIndex(currentLightboxIndex + 1); });

  if (lightbox) {
    lightbox.addEventListener('click', e => {
      if (e.target === lightbox) closeLightbox();
    });
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeLightbox();
      closeMobileMenu();
    } else if (lightbox && lightbox.classList.contains('active')) {
      if (e.key === 'ArrowRight') openLightboxAtIndex(currentLightboxIndex + 1);
      if (e.key === 'ArrowLeft') openLightboxAtIndex(currentLightboxIndex - 1);
    }
  });

  // ==========================================================================
  // 8. DELEGAÇÃO DE EVENTOS DE ANALYTICS (CONVERSÃO PADRONIZADA)
  // ==========================================================================
  document.addEventListener('click', (e) => {
    const linkOrBtn = e.target.closest('a, button');
    if (!linkOrBtn) return;

    const explicitTrack = linkOrBtn.getAttribute('data-track');
    const context = linkOrBtn.getAttribute('data-track-context') || linkOrBtn.textContent.trim().slice(0, 40);
    const href = linkOrBtn.getAttribute('href') || '';

    if (explicitTrack) {
      trackEvent(explicitTrack, { cta_location: context });
      return;
    }

    if (href.includes('wa.me')) {
      trackEvent('click_whatsapp', { cta_location: context });
    } else if (href.includes('maps.app.goo.gl') || href.includes('google.com/maps') || href.includes('waze.com')) {
      trackEvent('click_directions', { cta_location: context });
    } else if (href.includes('instagram.com') || href.includes('facebook.com')) {
      trackEvent('click_social', { platform: href.includes('instagram') ? 'instagram' : 'facebook', cta_location: context });
    } else if (href.includes('cardapio') || href === '#cardapio' || href === '#cardapio-restaurante') {
      trackEvent('view_menu', { cta_location: context });
    } else if (href === '#eventos') {
      trackEvent('view_event', { cta_location: context });
    }
  });

  // ==========================================================================
  // 9. ANIMAÇÕES DE REVELAÇÃO SUAVES E ANO DINÂMICO
  // ==========================================================================
  const observerOptions = { threshold: 0.08, rootMargin: "0px 0px -40px 0px" };
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, observerOptions);

  document.querySelectorAll('.fade-up, .reveal-left, .reveal-right').forEach(el => {
    observer.observe(el);
  });

  // Rastrear visualização das seções de Cardápio e Eventos quando entram na viewport
  const sectionTracker = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        if (entry.target.id === 'cardapio') {
          trackEvent('view_menu', { cta_location: 'scroll_section_cardapio' });
        } else if (entry.target.id === 'eventos') {
          trackEvent('view_event', { cta_location: 'scroll_section_eventos' });
        }
        sectionTracker.unobserve(entry.target);
      }
    });
  }, { threshold: 0.25 });

  const cardapioSection = document.getElementById('cardapio');
  const eventosSection = document.getElementById('eventos');
  if (cardapioSection) sectionTracker.observe(cardapioSection);
  if (eventosSection) sectionTracker.observe(eventosSection);

  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  // ==========================================================================
  // 10. ASSISTENTE VIRTUAL IA (N8N WEBHOOK PRESERVADO)
  // ==========================================================================
  const toggleChatBtn = document.getElementById('toggle-chat-btn');
  const closeChatBtn = document.getElementById('close-chat-btn');
  const chatMessages = document.getElementById('chat-messages');
  const chatInput = document.getElementById('chat-input');
  const sendChatBtn = document.getElementById('send-chat-btn');

  if (toggleChatBtn && chatWidget) {
    let chatHistory = [];
    const chatWebhookUrl = "https://n8n.vps7767.panel.icontainer.cloud/webhook/peixaria-mancha/chat";

    function toggleChat() {
      const isClosed = chatWidget.classList.contains('opacity-0');
      if (isClosed) {
        chatWidget.classList.remove('opacity-0', 'pointer-events-none', 'scale-95', 'translate-y-8');
        chatWidget.classList.add('opacity-100', 'pointer-events-auto', 'scale-100', 'translate-y-0');
        if (chatInput) chatInput.focus();
      } else {
        chatWidget.classList.add('opacity-0', 'pointer-events-none', 'scale-95', 'translate-y-8');
        chatWidget.classList.remove('opacity-100', 'pointer-events-auto', 'scale-100', 'translate-y-0');
      }
      syncMobileBottomBarVisibility();
    }

    toggleChatBtn.addEventListener('click', toggleChat);
    if (closeChatBtn) closeChatBtn.addEventListener('click', toggleChat);

    function sanitizeHTML(str) {
      const temp = document.createElement('div');
      temp.textContent = str;
      return temp.innerHTML;
    }

    function addMessageUI(text, isUser = false) {
      if (!chatMessages) return;
      const wrapper = document.createElement('div');
      wrapper.className = `max-w-[85%] p-3 text-sm leading-relaxed shadow-sm ${
        isUser
          ? 'self-end bg-[#FF5500] text-white rounded-2xl rounded-tr-sm'
          : 'self-start bg-white/10 border border-white/10 text-[#FAFAFC] rounded-2xl rounded-tl-sm backdrop-blur-md'
      }`;
      const formatted = sanitizeHTML(text).replace(/\n/g, '<br>').replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = formatted;
      wrapper.appendChild(tempDiv);
      chatMessages.appendChild(wrapper);
      chatMessages.scrollTop = chatMessages.scrollHeight;
      return wrapper;
    }

    function showLoaderUI() {
      if (!chatMessages) return;
      const wrapper = document.createElement('div');
      wrapper.id = "chat-loader";
      wrapper.className = "self-start max-w-[85%] bg-white/10 border border-white/10 p-3 rounded-2xl rounded-tl-sm backdrop-blur-md shadow-sm";
      wrapper.innerHTML = `<div class="flex gap-1.5 items-center h-4 px-2"><div class="w-1.5 h-1.5 rounded-full bg-white/60 animate-bounce"></div><div class="w-1.5 h-1.5 rounded-full bg-white/60 animate-bounce" style="animation-delay: 0.15s"></div><div class="w-1.5 h-1.5 rounded-full bg-white/60 animate-bounce" style="animation-delay: 0.3s"></div></div>`;
      chatMessages.appendChild(wrapper);
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function hideLoaderUI() {
      const loader = document.getElementById('chat-loader');
      if (loader) loader.remove();
    }

    function sanitizeInput(str) {
      return str.replace(/<[^>]*>/g, '').replace(/[&<>"']/g, function(m) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
      });
    }

    let messageTimestamps = [];
    const MAX_MESSAGES_PER_MINUTE = 10;

    function checkRateLimit() {
      const now = Date.now();
      messageTimestamps = messageTimestamps.filter(t => now - t < 60000);
      if (messageTimestamps.length >= MAX_MESSAGES_PER_MINUTE) return false;
      messageTimestamps.push(now);
      return true;
    }

    async function handleSend() {
      if (!chatInput || !sendChatBtn) return;
      const rawText = chatInput.value.trim();
      if (!rawText) return;

      if (!checkRateLimit()) {
        addMessageUI("Aguarde um momento antes de enviar outra mensagem.", false);
        return;
      }

      const text = sanitizeInput(rawText);
      chatInput.value = '';
      sendChatBtn.disabled = true;
      chatInput.disabled = true;

      addMessageUI(rawText, true);
      showLoaderUI();
      chatHistory.push({ role: "user", content: text });

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 20000);
        const response = await fetch(chatWebhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            history: chatHistory.slice(0, -1),
            userMessage: text
          })
        });
        clearTimeout(timeoutId);
        hideLoaderUI();

        const rawResponse = await response.text();
        let data = {};
        try {
          data = rawResponse ? JSON.parse(rawResponse) : {};
        } catch {
          data = { raw: rawResponse };
        }

        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            throw new Error("A função de chat recusou a requisição (autorização).");
          }
          if (response.status >= 500) {
            throw new Error("A função de chat está indisponível no momento.");
          }
          throw new Error(data.error || "Falha na comunicação com o assistente.");
        }

        const botReply = data.reply || data.message || "";
        if (!botReply) throw new Error("A API respondeu sem texto de resposta.");

        chatHistory.push({ role: "assistant", content: botReply });
        addMessageUI(botReply, false);
      } catch (error) {
        hideLoaderUI();
        if (error && error.name === "AbortError") {
          addMessageUI("A assistente demorou para responder. Tente novamente ou chame no WhatsApp (91) 98937-9978.", false);
        } else {
          addMessageUI("Nossa assistente virtual está indisponível no momento. Fale conosco pelo WhatsApp: (91) 98937-9978.", false);
        }
      } finally {
        sendChatBtn.disabled = false;
        chatInput.disabled = false;
        chatInput.focus();
      }
    }

    if (sendChatBtn) sendChatBtn.addEventListener('click', handleSend);
    if (chatInput) {
      chatInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSend();
      });
    }
  }

  // ==========================================================================
  // 11. INTERAÇÕES 3D (TILT + GLARE) & INDICADOR DESLIZANTE DE ABAS
  // ==========================================================================
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  if (!prefersReducedMotion && hasFinePointer) {
    function bind3DTilt(el, maxTilt = 6, scale = 1.015) {
      if (!el) return;
      el.addEventListener('mousemove', (e) => {
        const rect = el.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        const rotateY = (x - 0.5) * maxTilt * 2;
        const rotateX = (0.5 - y) * maxTilt * 2;

        el.style.transform = `perspective(1200px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale3d(${scale}, ${scale}, ${scale})`;
        el.style.setProperty('--glare-x', `${(x * 100).toFixed(1)}%`);
        el.style.setProperty('--glare-y', `${(y * 100).toFixed(1)}%`);
      });

      el.addEventListener('mouseleave', () => {
        el.style.transform = '';
      });
    }

    bind3DTilt(document.getElementById('hero-3d-card'), 5.5, 1.015);
    document.querySelectorAll('.feature-card, .evento-card-3d').forEach(card => {
      bind3DTilt(card, 3.2, 1.01);
    });
  }

  // Indicador deslizante estilo transitions.dev para abas de categoria
  document.querySelectorAll('.pill-tabs-track').forEach(track => {
    const pills = Array.from(track.querySelectorAll('.category-pill'));
    if (!pills.length) return;

    const indicator = document.createElement('span');
    indicator.className = 'pill-slider-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    track.classList.add('has-indicator');
    track.prepend(indicator);

    function syncIndicator() {
      const activePill = track.querySelector('.category-pill.active') || pills[0];
      if (!activePill) return;
      const trackRect = track.getBoundingClientRect();
      const pillRect = activePill.getBoundingClientRect();
      const offsetLeft = pillRect.left - trackRect.left + track.scrollLeft;

      indicator.style.width = `${pillRect.width}px`;
      indicator.style.height = `${pillRect.height}px`;
      indicator.style.top = `${activePill.offsetTop}px`;
      indicator.style.transform = `translate3d(${offsetLeft}px, 0, 0)`;
    }

    pills.forEach(pill => {
      pill.addEventListener('click', () => requestAnimationFrame(syncIndicator));
    });

    if (menuResetBtn) {
      menuResetBtn.addEventListener('click', () => requestAnimationFrame(syncIndicator));
    }

    window.addEventListener('resize', syncIndicator);
    requestAnimationFrame(syncIndicator);
  });

  // ── Hero Showcase Interativo (Transição Curtain Wipe + Parallax) ───
  const manchaHero  = (document.getElementById('hero') || document.getElementById('mancha-hero'));
  const manchaStage = document.getElementById('mancha-stage');
  const manchaTabs  = document.getElementById('mancha-tabs');
  const manchaUline = document.getElementById('mancha-uline');
  const manchaPrev  = document.getElementById('mancha-prev');
  const manchaNext  = document.getElementById('mancha-next');
  const manchaCta   = document.getElementById('mancha-cta-primary');
  const manchaCtaLb = document.getElementById('mancha-cta-label');

  if (manchaHero && manchaStage && manchaTabs && manchaUline) {
    const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const SLIDES = [
      {
        tab: 'Tambaqui',
        word: 'TAMBAQUI',
        title: 'Tambaqui na Brasa',
        badge: '👑 Especialidade da Casa • Prato Principal',
        price: 'Serve 2 a 4 pessoas',
        desc: 'Assado na brasa no carvão com baião de dois, farofa crocante e vinagrete fresco.',
        img: 'Fotos/tambaqui.jpg',
        imgAlt: 'Tambaqui na Brasa da Peixaria Mancha',
        imgPos: '35% center',
        portrait: false,
        bg: '#E87A3E',
        bgDeep: '#B34317',
        ctaLabel: 'Pedir Tambaqui',
        ctaUrl: 'https://wa.me/5591989379978?text=Ol%C3%A1!%20Gostaria%20de%20consultar%20ou%20pedir%20o%20Tambaqui%20na%20Brasa.',
        pieces: [
          { src: 'Fotos/delivery/Baião.png', alt: 'Baião de dois', x: '17%', y: '34%', w: '126px', r: -8 },
          { src: 'Fotos/delivery/Farofa.png', alt: 'Farofa crocante', x: '82%', y: '32%', w: '116px', r: 10 },
          { src: 'Fotos/delivery/Vinagrete.png', alt: 'Vinagrete fresco', x: '22%', y: '67%', w: '104px', r: -14, mobHide: true },
          { src: 'Fotos/delivery/Baião.png', alt: 'Acompanhamento', x: '89%', y: '66%', w: '150px', r: 12, blur: true, mobHide: true },
          { src: 'Fotos/delivery/Vinagrete.png', alt: 'Vinagrete', x: '6%', y: '78%', w: '165px', r: -10, blur: true, mobHide: true }
        ]
      },
      {
        tab: 'Filhote',
        word: 'FILHOTE',
        title: 'Filé de Filhote Nobre',
        badge: '⭐ O Nobre dos Rios • Prato Principal',
        price: 'A partir de R$ 180 / 2p',
        desc: 'Filés altos e macios sem espinhas, na brasa ou fritos, com baião cremoso, farofa e vinagrete.',
        img: 'Fotos/Feira06.jpeg',
        imgAlt: 'Filé de Filhote fresco na Peixaria Mancha',
        imgPos: 'center 70%',
        portrait: false,
        bg: '#247BA0',
        bgDeep: '#0D4363',
        ctaLabel: 'Pedir Filhote',
        ctaUrl: 'https://wa.me/5591989379978?text=Ol%C3%A1!%20Gostaria%20de%20pedir%20o%20Fil%C3%A9%20de%20Filhote.',
        pieces: [
          { src: 'Fotos/delivery/Arroz.png', alt: 'Arroz soltinho', x: '18%', y: '32%', w: '122px', r: 6 },
          { src: 'Fotos/delivery/Vinagrete.png', alt: 'Vinagrete fresco', x: '82%', y: '34%', w: '118px', r: -12 },
          { src: 'Fotos/delivery/Farofa.png', alt: 'Farofa especial', x: '78%', y: '68%', w: '108px', r: 10, mobHide: true },
          { src: 'Fotos/delivery/Baião.png', alt: 'Baião de dois', x: '7%', y: '72%', w: '160px', r: 8, blur: true, mobHide: true },
          { src: 'Fotos/delivery/Arroz.png', alt: 'Arroz', x: '93%', y: '18%', w: '140px', r: -8, blur: true, mobHide: true }
        ]
      },
      {
        tab: 'Executivo',
        word: 'EXECUTIVO',
        title: 'Prato Executivo + Açaí',
        badge: '🍽️ Segunda a Sexta • Açaí Grátis',
        price: 'Individual Completo',
        desc: 'Peixe frito na hora, arroz soltinho, feijão, farofa e um açaí batido na hora de cortesia.',
        img: 'Fotos/Executivo.jpg',
        imgAlt: 'Prato Executivo completo com Açaí grátis',
        imgPos: 'center 68%',
        portrait: true,
        bg: '#D98A36',
        bgDeep: '#8E4B14',
        ctaLabel: 'Ver Executivos',
        ctaUrl: 'https://wa.me/5591989379978?text=Ol%C3%A1!%20Gostaria%20de%20ver%20as%20op%C3%A7%C3%B5es%20de%20Pratos%20Executivos.',
        pieces: [
          { src: 'Fotos/delivery/Feijão.png', alt: 'Feijão caseiro', x: '19%', y: '35%', w: '118px', r: -10 },
          { src: 'Fotos/delivery/Farofa.png', alt: 'Farofa crocante', x: '81%', y: '33%', w: '122px', r: 10 },
          { src: 'Fotos/delivery/Vinagrete.png', alt: 'Vinagrete', x: '22%', y: '68%', w: '100px', r: 12, mobHide: true },
          { src: 'Fotos/delivery/Feijão.png', alt: 'Feijão', x: '91%', y: '70%', w: '155px', r: -10, blur: true, mobHide: true },
          { src: 'Fotos/delivery/Farofa.png', alt: 'Farofa', x: '6%', y: '22%', w: '140px', r: 8, blur: true, mobHide: true }
        ]
      },
      {
        tab: 'Açaí',
        word: 'AÇAÍ',
        title: 'Jarra de Açaí Raiz',
        badge: '🍇 Bebida & Tradição Paraense',
        price: 'Jarra • Puro • Batido na Hora',
        desc: 'Açaí grosso e puro do Pará servido na jarra com farinha d’água e tapioca — perfeito com seu peixe.',
        img: 'Fotos/jarra_acai_raiz.jpg',
        imgAlt: 'Jarra de açaí raiz paraense com cuia, farinha d’água e farinha de tapioca',
        imgPos: 'center center',
        portrait: true,
        bg: '#743C8A',
        bgDeep: '#3E1A52',
        ctaLabel: 'Pedir Açaí',
        ctaUrl: 'https://wa.me/5591989379978?text=Ol%C3%A1!%20Gostaria%20de%20pedir%20uma%20Jarra%20de%20A%C3%A7a%C3%AD%20Raiz.',
        pieces: [
          { src: 'Fotos/delivery/Farofa.png', alt: 'Farofa paraense', x: '19%', y: '33%', w: '116px', r: -12 },
          { src: 'Fotos/delivery/Baião.png', alt: 'Baião de dois', x: '81%', y: '36%', w: '116px', r: 10 },
          { src: 'Fotos/tambaqui.jpg', alt: 'Tambaqui na brasa', x: '78%', y: '68%', w: '104px', r: -8, mobHide: true },
          { src: 'Fotos/delivery/Farofa.png', alt: 'Farofa', x: '7%', y: '74%', w: '160px', r: 14, blur: true, mobHide: true },
          { src: 'Fotos/delivery/Baião.png', alt: 'Baião', x: '92%', y: '20%', w: '140px', r: -8, blur: true, mobHide: true }
        ]
      },
      {
        tab: 'Bebidas',
        word: 'AMSTEL',
        title: 'Amstel 600ml Trincando',
        badge: '🍺 Bebida Destaque • Puro Malte',
        price: 'Gelada • 600ml',
        desc: 'Cerveja puro malte trincando no gelo para harmonizar com petiscos, dourada e tambaqui na brasa.',
        img: 'Fotos/Amstel.png',
        imgAlt: 'Cerveja Amstel Lager 600ml trincando de gelada',
        imgPos: 'center center',
        portrait: false,
        bg: '#B8363B',
        bgDeep: '#6E181E',
        ctaLabel: 'Reservar Mesa',
        ctaUrl: 'https://wa.me/5591989379978?text=Ol%C3%A1!%20Gostaria%20de%20reservar%20uma%20mesa%20na%20Peixaria%20Mancha.',
        pieces: [
          { src: 'Fotos/Executivo02.jpg', alt: 'Petisco crocante', x: '17%', y: '36%', w: '124px', r: -10 },
          { src: 'Fotos/delivery/Vinagrete.png', alt: 'Vinagrete', x: '82%', y: '32%', w: '112px', r: 12 },
          { src: 'Fotos/delivery/Farofa.png', alt: 'Farofa crocante', x: '22%', y: '68%', w: '104px', r: 8, mobHide: true },
          { src: 'Fotos/Executivo02.jpg', alt: 'Porção', x: '90%', y: '68%', w: '155px', r: -10, blur: true, mobHide: true },
          { src: 'Fotos/tambaqui.jpg', alt: 'Tambaqui', x: '6%', y: '24%', w: '140px', r: 10, blur: true, mobHide: true }
        ]
      }
    ];

    const slideEls = SLIDES.map((d, idx) => {
      const el = document.createElement('article');
      el.className = 'mancha-slide';
      el.style.setProperty('--bg', d.bg);
      el.style.setProperty('--bg-deep', d.bgDeep);
      el.setAttribute('aria-label', d.title);

      const frame = document.createElement('div');
      frame.className = 'mancha-frame';

      const makeLayer = () => {
        const l = document.createElement('div');
        l.className = 'mancha-layer';
        frame.appendChild(l);
        return l;
      };

      const lw = makeLayer();
      const ls = makeLayer();
      const lm = makeLayer();
      const lp = makeLayer();
      const lc = makeLayer();
      const lt = makeLayer();

      const word = document.createElement('div');
      word.className = 'mancha-word';
      word.textContent = d.word;
      lw.appendChild(word);

      const shadow = document.createElement('div');
      shadow.className = 'mancha-shadow';
      ls.appendChild(shadow);

      const wrap = document.createElement('div');
      wrap.className = 'mancha-media-wrap' + (d.portrait ? ' is-portrait' : '');
      wrap.innerHTML =
        `<span class="mancha-media-badge">${d.badge}</span>` +
        `<img src="${d.img}" alt="${d.imgAlt}" style="object-position:${d.imgPos}">` +
        `<span class="mancha-price-pill">${d.price}</span>`;
      lm.appendChild(wrap);

      d.pieces.forEach((p) => {
        const node = document.createElement('div');
        node.className = 'mancha-piece' + (p.blur ? ' is-blur' : '') + (p.mobHide ? ' hide-mobile' : '');
        node.style.setProperty('--px', p.x);
        node.style.setProperty('--py', p.y);
        node.style.setProperty('--pw', p.w);
        const inner = document.createElement('div');
        inner.className = 'mancha-piece-inner';
        inner.style.setProperty('--r0', `${p.r || 0}deg`);
        inner.style.setProperty('--d', `${(3.4 + Math.random() * 1.8).toFixed(2)}s`);
        inner.style.setProperty('--dl', `${(-Math.random() * 3.5).toFixed(2)}s`);
        const img = document.createElement('img');
        img.src = p.src;
        img.alt = p.alt;
        inner.appendChild(img);
        node.appendChild(inner);
        (p.blur ? lc : lp).appendChild(node);
      });

      const copy = document.createElement('div');
      copy.className = 'mancha-copy';
      const headingTag = idx === 0 ? 'h1' : 'h2';
      copy.innerHTML = `<${headingTag}>${d.title}</${headingTag}><p>${d.desc}</p>`;
      lt.appendChild(copy);

      el.appendChild(frame);
      manchaStage.appendChild(el);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = d.tab;
      btn.addEventListener('click', () => {
        userHold();
        goSlide(idx);
      });
      manchaTabs.appendChild(btn);

      return { el, layers: { word: lw, shadow: ls, media: lm, piece: lp, corner: lc, copy: lt } };
    });

    /* Curva de cobertura e parallax inspirada no smoothie-slider.html */
    const IN = { word: 0.40, shadow: 0.30, media: 0.16, piece: 0.55, corner: 0.75, copy: 0.26 };
    const T = [
      [0, 0], [0.031, 0.006], [0.134, 0.012], [0.206, 0.023], [0.278, 0.047],
      [0.34, 0.07], [0.412, 0.105], [0.485, 0.158], [0.546, 0.246], [0.583, 0.55],
      [0.62, 0.825], [0.69, 0.9], [0.79, 0.94], [0.85, 0.956], [0.93, 0.975], [1, 1]
    ];
    const cover = (t) => {
      for (let i = 1; i < T.length; i++) {
        if (t <= T[i][0]) {
          const [a, pa] = T[i - 1], [b, pb] = T[i];
          const k = (t - a) / (b - a);
          const s = k * k * (3 - 2 * k);
          return pa + (pb - pa) * s;
        }
      }
      return 1;
    };
    const eo = (k) => 1 - (1 - k) * (1 - k);
    const DUR = 970, IN_DELAY = 0.5, IN_DUR = 0.42;

    let cur = 0, busy = false, autoTimer = null, holdUntil = 0, inView = true;

    function placeLine(i, anim = true) {
      const btns = manchaTabs.querySelectorAll('button');
      const b = btns[i];
      if (!b) return;
      manchaUline.style.transition = anim && !RM
        ? 'transform .6s cubic-bezier(.65,0,.35,1), width .6s cubic-bezier(.65,0,.35,1)'
        : 'none';
      manchaUline.style.width = `${b.offsetWidth}px`;
      manchaUline.style.transform = `translateX(${b.offsetLeft}px)`;
      btns.forEach((x, k) => x.setAttribute('aria-current', k === i ? 'true' : 'false'));
      if (manchaCta && manchaCtaLb) {
        manchaCta.href = SLIDES[i].ctaUrl;
        manchaCtaLb.textContent = SLIDES[i].ctaLabel;
      }
    }

    function setZ() {
      slideEls.forEach((s, i) => {
        s.el.style.zIndex = i === cur ? 2 : 0;
        s.el.style.visibility = i === cur ? 'visible' : 'hidden';
        s.el.style.clipPath = 'none';
        Object.values(s.layers).forEach((l) => { l.style.transform = ''; });
      });
      manchaHero.style.background = SLIDES[cur].bg;
    }

    function goSlide(n, dir) {
      const target = (n + slideEls.length) % slideEls.length;
      if (busy || target === cur) return;
      if (dir == null) dir = target > cur ? 1 : -1;
      const A = slideEls[cur];
      const B = slideEls[target];
      placeLine(target, true);

      if (RM) {
        cur = target;
        setZ();
        return;
      }

      busy = true;
      B.el.style.visibility = 'visible';
      B.el.style.zIndex = 1;
      A.el.style.zIndex = 2;

      const W = manchaHero.getBoundingClientRect().width || window.innerWidth;
      const t0 = performance.now();

      (function step(now) {
        const t = Math.min(1, (now - t0) / DUR);
        const c = cover(t);
        A.el.style.clipPath = dir > 0 ? `inset(0 ${c * 100}% 0 0)` : `inset(0 0 0 ${c * 100}%)`;
        const drift = -dir * c * 0.14 * W;
        Object.values(A.layers).forEach((l) => {
          l.style.transform = `translate3d(${drift}px,0,0)`;
        });
        const k = eo(Math.max(0, Math.min(1, (t - IN_DELAY) / IN_DUR)));
        for (const key in IN) {
          B.layers[key].style.transform = `translate3d(${dir * (1 - k) * IN[key] * W}px,0,0)`;
        }
        if (t < 1 || k < 1) {
          requestAnimationFrame(step);
        } else {
          cur = target;
          setZ();
          busy = false;
        }
      })(t0);
    }

    function userHold() {
      holdUntil = performance.now() + 8000;
    }

    function startAuto() {
      clearTimeout(autoTimer);
      autoTimer = setTimeout(() => {
        if (!document.hidden && inView && performance.now() > holdUntil) {
          goSlide(cur + 1, 1);
        }
        startAuto();
      }, 4500);
    }

    if (manchaNext) manchaNext.addEventListener('click', () => { userHold(); goSlide(cur + 1, 1); });
    if (manchaPrev) manchaPrev.addEventListener('click', () => { userHold(); goSlide(cur - 1, -1); });

    document.addEventListener('keydown', (e) => {
      if (!inView) return;
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowRight') { userHold(); goSlide(cur + 1, 1); }
      if (e.key === 'ArrowLeft')  { userHold(); goSlide(cur - 1, -1); }
    });

    let sx = null, sy = 0;
    manchaStage.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
    window.addEventListener('pointerup', (e) => {
      if (sx == null) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      sx = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
        userHold();
        goSlide(dx < 0 ? cur + 1 : cur - 1, dx < 0 ? 1 : -1);
      }
    });

    if ('IntersectionObserver' in window) {
      const heroObs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => { inView = entry.isIntersecting; });
      }, { threshold: 0.2 });
      heroObs.observe(manchaHero);
    }

    window.addEventListener('resize', () => placeLine(cur, false));

    setZ();
    placeLine(cur, false);
    if (!RM) startAuto();
  }

});
