(() => {
  const viewSelector = '[data-reader-view][id]';
  const stageSelector = '[data-reader-stage][id]';

  function start() {
    const course = document.querySelector('[data-course-reader]');
    const overview = course?.querySelector(`${viewSelector}[data-reader-default]`);
    if (!overview) return;

    const views = [...course.querySelectorAll(viewSelector)];
    const stages = [...course.querySelectorAll(stageSelector)];
    const outline = course.querySelector('details[data-reader-outline]');
    const outlineLinks = [...(outline?.querySelectorAll('a[href^="#"]:not([data-workshop-outline-resume])') ?? [])];
    const firstLevel = outline?.querySelector('details[data-reader-level]');
    const wide = window.matchMedia('(min-width: 64rem)');
    let activeView;
    let currentLink;
    let pendingClick;

    if (outline) outline.open = wide.matches;
    if (firstLevel) firstLevel.open = true;

    function fragmentId(hash) {
      const id = hash.slice(1).split(':~:', 1)[0];
      try {
        return decodeURIComponent(id);
      } catch {
        return id;
      }
    }

    function route(id) {
      if (!id) return {view: overview};
      const target = document.getElementById(id);
      const current = activeView || overview;
      if (!target || !course.contains(target)) return {view: current};
      if (outline?.contains(target)) return {view: current, target, showOutline: true};

      const view = target.closest(viewSelector);
      if (view) return {view, target};

      const stage = target.closest(stageSelector);
      const firstLesson = stage?.querySelector(`${viewSelector}[data-reader-kind="lesson"]`);
      return firstLesson
        ? {view: firstLesson, target: target === stage ? firstLesson : target}
        : {view: current};
    }

    function selectView(view) {
      if (activeView === view) return;
      activeView = view;
      for (const stage of stages) stage.hidden = !stage.contains(view);
      for (const panel of views) panel.hidden = panel !== view && !panel.contains(view);
      course.dataset.readerActive = view.dataset.readerKind || 'resource';
    }

    function selectOutline(view, target) {
      const activity = target?.closest('.work-session[id]');
      const nextLink = outlineLinks.find(link => fragmentId(link.hash) === (activity?.id || view.id));
      if (currentLink === nextLink) return;
      currentLink?.removeAttribute('aria-current');
      currentLink = nextLink;
      if (currentLink) {
        currentLink.setAttribute('aria-current', 'location');
        const level = currentLink.closest('details[data-reader-level]');
        if (level) level.open = true;
      }
    }

    function expandTarget(target) {
      // Fragments can point into an exercise or other normally collapsed details.
      for (let details = target.closest('details'); details && course.contains(details); details = details.parentElement?.closest('details')) {
        details.open = true;
      }
    }

    function focusTarget(target) {
      const checkbox = target.matches('[data-workshop-step]') && target.querySelector('[data-workshop-toggle]:enabled');
      if (checkbox) {
        checkbox.focus({preventScroll: true});
        return;
      }
      if (!target.matches('a[href], button, input, select, textarea, summary, [tabindex]')) {
        target.setAttribute('tabindex', '-1');
      }
      target.focus({preventScroll: true});
    }

    function present(id, link) {
      const {view, target, showOutline} = route(id);
      const losingFocus = activeView && activeView !== view && activeView.contains(document.activeElement);
      if (!showOutline && (target || view !== activeView)) selectOutline(view, target);
      selectView(view);
      if (target) expandTarget(target);
      if (!showOutline && link && !wide.matches && outline?.contains(link)) outline.open = false;

      if (!target && !losingFocus) return;
      const heading = view.querySelector('[data-reader-heading]') || view.querySelector('h2, h3, h4') || view;
      const destination = showOutline && target === outline
        ? outline.querySelector(':scope > summary') || target
        : !target || target === view ? heading : target;
      window.requestAnimationFrame(() => {
        if (fragmentId(window.location.hash) !== id || view !== activeView) return;
        if (target) target.scrollIntoView({block: 'start', behavior: 'instant'});
        if (link || losingFocus) focusTarget(destination);
      });
    }

    function sync() {
      const id = fragmentId(window.location.hash);
      const click = pendingClick;
      pendingClick = undefined;
      present(id, click?.id === id && !click.event.defaultPrevented ? click.link : undefined);
    }

    course.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const link = event.target.closest?.('a[href^="#"]');
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
      const id = fragmentId(link.hash);
      if (!route(id).target) return;

      // Keep native navigation and history. Repeated links to the current hash do not emit hashchange.
      const click = {id, link, event};
      pendingClick = click;
      window.requestAnimationFrame(() => {
        if (pendingClick !== click) return;
        pendingClick = undefined;
        if (!event.defaultPrevented && fragmentId(window.location.hash) === id) present(id, link);
      });
    });
    window.addEventListener('hashchange', sync);
    window.addEventListener('pageshow', event => {
      if (event.persisted) sync();
    });
    sync();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else start();
})();
