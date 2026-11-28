const toggle = document.querySelector('.menu-toggle');
const mobileNav = document.querySelector('.mobile-nav');

function setMenu(open) {
  if (!toggle || !mobileNav) return;
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  mobileNav.dataset.open = String(open);
}

if (toggle && mobileNav) {
  toggle.addEventListener('click', () => {
    setMenu(toggle.getAttribute('aria-expanded') !== 'true');
  });

  mobileNav.addEventListener('click', (event) => {
    if (event.target.closest('a')) setMenu(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setMenu(false);
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('.site-header')) setMenu(false);
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 720) setMenu(false);
  });
}

document.querySelectorAll('[data-current-year]').forEach((element) => {
  element.textContent = String(new Date().getFullYear());
});

const challengeRoot = document.querySelector('[data-daily-challenge]');

if (challengeRoot) {
  const TARGET = 500;
  const STORAGE_KEY = 'ck16.dailyChallenge.v1';
  const form = challengeRoot.querySelector('[data-challenge-form]');
  const input = challengeRoot.querySelector('[data-challenge-input]');
  const error = challengeRoot.querySelector('[data-challenge-error]');
  const list = challengeRoot.querySelector('[data-challenge-list]');
  const targetEl = challengeRoot.querySelector('[data-challenge-target]');
  const completedEl = challengeRoot.querySelector('[data-challenge-completed]');
  const remainingEl = challengeRoot.querySelector('[data-challenge-remaining]');
  const percentEl = challengeRoot.querySelector('[data-challenge-percent]');
  const countEl = challengeRoot.querySelector('[data-challenge-set-count]');
  const statusEl = challengeRoot.querySelector('[data-challenge-status]');
  const progress = challengeRoot.querySelector('[data-challenge-progress]');
  const fill = challengeRoot.querySelector('[data-challenge-fill]');
  const summary = challengeRoot.querySelector('.challenge-panel--summary');
  const resetButton = challengeRoot.querySelector('[data-challenge-reset]');
  let confirmingReset = false;
  let resetTimer = null;

  function makeId() {
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function loadSets() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      const source = Array.isArray(parsed)
        ? parsed
        : parsed && Array.isArray(parsed.sets) ? parsed.sets : [];
      return source
        .filter((item) => item && Number.isInteger(item.reps) && item.reps > 0)
        .map((item) => ({
          id: typeof item.id === 'string' && item.id ? item.id : makeId(),
          reps: item.reps
        }));
    } catch {
      return [];
    }
  }

  function saveSets() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ sets }));
    } catch {
      error.textContent = 'Progress cannot be saved in this browser session.';
    }
  }

  function setError(message) {
    error.textContent = message;
  }

  function clearResetPrompt() {
    confirmingReset = false;
    if (resetTimer !== null) window.clearTimeout(resetTimer);
    resetTimer = null;
    resetButton.textContent = 'Reset Workout';
    resetButton.removeAttribute('aria-label');
  }

  function totalReps() {
    return sets.reduce((total, set) => total + set.reps, 0);
  }

  function renderSummary() {
    const total = totalReps();
    const remaining = TARGET - total;
    const extra = total - TARGET;
    const percent = Math.round((total / TARGET) * 100);
    const complete = total >= TARGET;

    targetEl.textContent = String(TARGET);
    completedEl.textContent = String(total);
    remainingEl.textContent = String(remaining);
    percentEl.textContent = `${percent}%`;
    countEl.textContent = `${sets.length} set${sets.length === 1 ? '' : 's'} completed`;
    fill.style.width = `${Math.min(percent, 100)}%`;
    progress.setAttribute('aria-valuenow', String(Math.min(total, TARGET)));
    progress.setAttribute('aria-valuetext', `${total} of ${TARGET} repetitions`);
    challengeRoot.classList.toggle('is-complete', complete);
    summary.classList.toggle('is-complete', complete);
    fill.classList.toggle('is-complete', complete);

    if (extra >= 0) {
      statusEl.textContent = extra > 0
        ? `Workout complete — ${extra} repetitions over the ${TARGET} target.`
        : `Workout complete — ${TARGET} repetitions reached.`;
    } else if (total > 0) {
      statusEl.textContent = `${remaining} repetitions to go. One set at a time.`;
    } else {
      statusEl.textContent = 'No sets logged yet. Add a set to begin.';
    }
  }

  function renderSets() {
    list.replaceChildren();

    if (sets.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'challenge-empty';
      empty.dataset.challengeEmpty = '';
      empty.textContent = 'No sets yet. Add the first set when you are ready.';
      list.appendChild(empty);
      return;
    }

    sets.forEach((set, index) => {
      const item = document.createElement('li');
      item.className = 'challenge-set';

      const label = document.createElement('span');
      label.className = 'challenge-set-label mono';
      label.textContent = `Set ${index + 1}`;

      const setInput = document.createElement('input');
      setInput.className = 'challenge-set-input';
      setInput.type = 'number';
      setInput.min = '1';
      setInput.step = '1';
      setInput.inputMode = 'numeric';
      setInput.value = String(set.reps);
      setInput.setAttribute('aria-label', `Repetitions for set ${index + 1}`);
      setInput.addEventListener('input', () => {
        const next = Number(setInput.value);
        if (setInput.value === '' || !Number.isInteger(next) || next < 1) return;
        set.reps = next;
        saveSets();
        renderSummary();
        clearResetPrompt();
        setError('');
      });
      setInput.addEventListener('blur', () => {
        const next = Number(setInput.value);
        if (setInput.value === '' || !Number.isInteger(next) || next < 1) {
          setInput.value = String(set.reps);
        }
      });

      const remove = document.createElement('button');
      remove.className = 'challenge-remove';
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Remove set ${index + 1}`);
      remove.addEventListener('click', () => {
        sets = sets.filter((entry) => entry.id !== set.id);
        saveSets();
        clearResetPrompt();
        render();
        setError('Set removed.');
      });

      item.append(label, setInput, remove);
      list.appendChild(item);
    });
  }

  function render() {
    renderSummary();
    renderSets();
  }

  let sets = loadSets();

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const reps = Number(input.value);

    if (input.value === '' || !Number.isInteger(reps) || reps < 1) {
      setError('Enter a positive whole number of repetitions.');
      input.focus();
      input.select();
      return;
    }

    sets.push({ id: makeId(), reps });
    input.value = '';
    saveSets();
    clearResetPrompt();
    render();
    setError('');
    input.focus();
  });

  resetButton.addEventListener('click', () => {
    if (!confirmingReset) {
      confirmingReset = true;
      resetButton.textContent = 'Confirm Reset';
      resetButton.setAttribute('aria-label', 'Confirm reset of current workout');
      setError('Click Confirm Reset again to clear this workout.');
      resetTimer = window.setTimeout(clearResetPrompt, 5000);
      return;
    }

    sets = [];
    clearResetPrompt();
    saveSets();
    render();
    setError('Workout reset.');
  });

  render();
}

const archiveRoot = document.querySelector('[data-archive-list]');

if (archiveRoot) {
  const entries = Array.isArray(window.THOUGHT_ARCHIVE_ENTRIES) ? window.THOUGHT_ARCHIVE_ENTRIES : [];
  const searchInput = document.querySelector('[data-archive-search]');
  const nav = document.querySelector('[data-archive-nav]');
  const filterButtons = nav ? Array.from(nav.querySelectorAll('[data-filter]')) : [];
  const clearButton = document.querySelector('[data-archive-clear]');
  const status = document.querySelector('[data-archive-status]');
  const count = document.querySelector('[data-archive-count]');
  const visibleCount = document.querySelector('[data-archive-visible-count]');
  const randomButton = document.querySelector('[data-archive-random]');
  const empty = document.querySelector('[data-archive-empty]');
  const feature = document.querySelector('[data-archive-feature]');
  const featureKicker = document.querySelector('[data-feature-kicker]');
  const featureText = document.querySelector('[data-feature-text]');
  const featureAttribution = document.querySelector('[data-feature-attribution]');
  const featureCategory = document.querySelector('[data-feature-category]');

  const state = { query: '', category: 'all', featuredId: null };

  function normalize(value) {
    return String(value || '').toLowerCase().trim();
  }

  function matches(entry) {
    const q = normalize(state.query);
    const categoryMatch = state.category === 'all' || entry.category === state.category;
    if (!categoryMatch) return false;
    if (!q) return true;
    const haystack = [
      entry.text,
      entry.attribution,
      entry.category,
      ...(Array.isArray(entry.tags) ? entry.tags : [])
    ].join(' ').toLowerCase();
    return haystack.includes(q);
  }

  function filteredEntries() {
    return entries.filter(matches);
  }

  function setFeatured(entry, kicker) {
    if (!entry || !feature) return;
    state.featuredId = entry.id;
    featureKicker.textContent = kicker;
    featureText.textContent = entry.text;
    featureAttribution.textContent = entry.attribution ? `Attribution: ${entry.attribution}` : 'Attribution: Unknown';
    featureCategory.textContent = `Category: ${entry.category}`;
    feature.hidden = false;
  }

  function pickRandom() {
    const pool = filteredEntries().length ? filteredEntries() : entries;
    if (!pool.length) return;
    let candidates = pool.filter((entry) => entry.id !== state.featuredId);
    if (!candidates.length) candidates = pool;
    const entry = candidates[Math.floor(Math.random() * candidates.length)];
    setFeatured(entry, 'Random thought');
    feature.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  }

  function renderList() {
    const items = filteredEntries();
    archiveRoot.replaceChildren();
    count.textContent = String(entries.length);
    visibleCount.textContent = items.length === entries.length ? '' : `Showing ${items.length}`;

    const active = state.category !== 'all' || normalize(state.query);
    clearButton.hidden = !active;
    if (!active) {
      status.textContent = 'Showing all thoughts.';
    } else {
      const parts = [];
      if (state.category !== 'all') parts.push(state.category);
      if (normalize(state.query)) parts.push(`search: "${state.query.trim()}"`);
      status.textContent = `Showing ${items.length} of ${entries.length} thoughts for ${parts.join(' / ')}.`;
    }

    empty.hidden = items.length !== 0;
    if (!items.length) return;

    items.forEach((entry) => {
      const article = document.createElement('article');
      article.className = 'archive-entry';
      article.id = `entry-${entry.id}`;

      const meta = document.createElement('div');
      meta.className = 'archive-entry-meta';

      const id = document.createElement('span');
      id.className = 'mono';
      id.textContent = entry.id.toUpperCase();

      const cat = document.createElement('span');
      cat.className = 'mono archive-entry-category';
      cat.textContent = entry.category;

      meta.append(id, cat);

      const quote = document.createElement('blockquote');
      quote.className = 'archive-entry-text';
      quote.textContent = entry.text;

      const footer = document.createElement('div');
      footer.className = 'archive-entry-footer';

      const attr = document.createElement('p');
      attr.className = 'archive-entry-attribution';
      attr.textContent = entry.attribution ? `— ${entry.attribution}` : '— Unknown';

      footer.appendChild(attr);

      if (Array.isArray(entry.tags) && entry.tags.length) {
        const tags = document.createElement('ul');
        tags.className = 'archive-tags';
        entry.tags.forEach((tag) => {
          const li = document.createElement('li');
          li.textContent = tag;
          tags.appendChild(li);
        });
        footer.appendChild(tags);
      }

      if (entry.dateAdded) {
        const date = document.createElement('p');
        date.className = 'archive-entry-date mono';
        date.textContent = `Added: ${entry.dateAdded}`;
        footer.appendChild(date);
      }

      article.append(meta, quote, footer);
      archiveRoot.appendChild(article);
    });
  }

  function syncFilters() {
    filterButtons.forEach((button) => {
      const active = button.dataset.filter === state.category;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  filterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      state.category = button.dataset.filter || 'all';
      syncFilters();
      renderList();
    });
  });

  searchInput.addEventListener('input', () => {
    state.query = searchInput.value;
    renderList();
  });

  clearButton.addEventListener('click', () => {
    state.query = '';
    state.category = 'all';
    searchInput.value = '';
    syncFilters();
    renderList();
    searchInput.focus();
  });

  randomButton.addEventListener('click', pickRandom);

  const defaultFeatured = entries.find((entry) => entry.featured) || entries[0];
  setFeatured(defaultFeatured, 'Featured thought');
  syncFilters();
  renderList();
}
