(() => {
  const host = document.getElementById('cv-view');
  let active;
  async function showCV() {
    const ko = location.hash === '#ko';
    const lang = ko ? 'Kor' : 'Eng';
    const title = ko ? '국문 이력서' : 'English CV';
    choices.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    active?.observer?.disconnect();
    active?.stop?.();
    active?.task?.destroy().catch(() => {});
    const state = active = {};
    host.lang = ko ? 'ko' : 'en';
    host.textContent = ko ? '불러오는 중…' : 'Loading…';
    const bytes = () => Uint8Array.from(atob(pdfData[lang]), c => c.charCodeAt(0));
    function fallback(error) {
      if (active !== state || state.failed) return;
      state.failed = true;
      state.observer?.disconnect();
      state.stop?.();
      console.warn(error);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([bytes()], {type:'application/pdf'}));
      link.textContent = title + ' (PDF)';
      host.replaceChildren(link);
    }
    try {
      const pdf = await import('./pdfjs/pdf.min.mjs');
      if (active !== state) return;
      pdf.GlobalWorkerOptions.workerSrc = './pdfjs/pdf.worker.min.mjs';
      state.task = pdf.getDocument({data:bytes(), isEvalSupported:false});
      const doc = await state.task.promise;
      if (active !== state) return;
      host.replaceChildren();
      const visible = new Set();
      const busy = new Set();
      let timer;
      function pixels(canvas) {
        const width = canvas.getBoundingClientRect().width - 2;
        const ratio = (window.devicePixelRatio || 1) * (window.visualViewport?.scale || 1);
        const physical = Math.round(width * ratio);
        return Math.min(3000,physical * (physical <= 1450 ? 2 : 1));
      }
      async function draw(canvas) {
        if (busy.has(canvas) || active !== state || state.failed) return;
        busy.add(canvas);
        try {
          while (visible.has(canvas) && active === state && !state.failed) {
            const width = pixels(canvas);
            if (!width || width === Number(canvas.dataset.rendered)) break;
            const page = await doc.getPage(Number(canvas.dataset.page));
            const viewport = page.getViewport({scale:width / page.getViewport({scale:1}).width});
            const buffer = document.createElement('canvas');
            buffer.width = width;
            buffer.height = Math.round(viewport.height);
            await page.render({canvasContext:buffer.getContext('2d',{alpha:false}),viewport}).promise;
            if (active !== state || state.failed) return;
            canvas.width = width;
            canvas.height = buffer.height;
            canvas.getContext('2d',{alpha:false}).drawImage(buffer,0,0);
            buffer.width = 0;
            canvas.dataset.rendered = width;
            if (!canvas.dataset.labeled) {
              const content = await page.getTextContent();
              canvas.setAttribute('aria-label',canvas.getAttribute('aria-label')+' '+content.items.map(i=>i.str).join(' '));
              canvas.dataset.labeled = '1';
            }
            page.cleanup();
          }
        } finally {busy.delete(canvas);}
      }
      function resize() {
        clearTimeout(timer);
        timer = setTimeout(()=>visible.forEach(c=>draw(c).catch(fallback)),180);
      }
      window.addEventListener('resize',resize);
      window.visualViewport?.addEventListener('resize',resize);
      state.stop = () => {
        clearTimeout(timer);
        visible.clear();
        window.removeEventListener('resize',resize);
        window.visualViewport?.removeEventListener('resize',resize);
      };
      state.observer = new IntersectionObserver(entries => {
        for (const {target,isIntersecting} of entries) {
          if (isIntersecting) {
            visible.add(target);
            draw(target).catch(fallback);
          } else {
            visible.delete(target);
            if (!busy.has(target) && target.dataset.rendered) {
              target.width = 1;
              target.height = 1;
              target.style.aspectRatio = '210 / 297';
              delete target.dataset.rendered;
            }
          }
        }
      }, {rootMargin:'650px'});
      for (let i=1;i<=doc.numPages;i++) {
        const canvas = document.createElement('canvas');
        canvas.dataset.page = i;
        canvas.setAttribute('role','img');
        canvas.setAttribute('aria-label',title+' '+i+' / '+doc.numPages);
        host.append(canvas);
        state.observer.observe(canvas);
      }
    } catch(e) { fallback(e); }
  }
  choices.forEach(b=>b.onclick=()=>{location.hash=b.dataset.lang==='Kor'?'ko':'en'});
  window.addEventListener('hashchange',showCV);
  showCV();
})();
