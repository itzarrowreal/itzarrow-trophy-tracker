
const pages = [...document.querySelectorAll('.page')];

function showPage(name) {
  pages.forEach(p =>
    p.classList.toggle('active', p.id === `page-${name}`)
  );

  document.querySelectorAll('[data-page]').forEach(b =>
    b.classList.toggle('selected', b.dataset.page === name)
  );

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-page]');
  if (button && document.getElementById('page-' + button.dataset.page)) {
    showPage(button.dataset.page);
  }
});

const STORAGE_KEY = 'itht-games';

function getGames() {
  const games = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  if (!Array.isArray(games)) throw new Error('Stored games have an unexpected format.');
  return games.map((g, i) => ({
    ...g,
    id: g.id || `game-legacy-${i}`,
    trophies: Array.isArray(g.trophies) ? g.trophies : []
  }));
}

function saveGames(games) {
  // Never silently replace unreadable existing storage.
  getGames();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(games));
  window.dispatchEvent(new Event('itht-games-saved'));
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

const tiers = ['platinum', 'gold', 'silver', 'bronze'];

const tierIcons = {platinum: '✥', gold: '🥇', silver: '🥈', bronze: '🥉'};
const cap = tier => tier[0].toUpperCase() + tier.slice(1);
const number = value => Math.max(0, Math.floor(Number(value) || 0));
const sum = obj => tiers.reduce((total,tier) => total + number(obj[tier]),0);
const validDate = value => value && Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0;
const dateLabel = value => validDate(value) ? new Date(value).toLocaleDateString('en-IE') : '—';
const safeImage = value => {
  try {
    const url = new URL(value);
    return ['https:','http:'].includes(url.protocol) ? escapeHtml(url.href) : '';
  } catch { return ''; }
};

function namedCounts(game, earnedOnly = false) {
  const counts = Object.fromEntries(tiers.map(tier => [tier, 0]));
  for (const trophy of game.trophies) {
    if (tiers.includes(trophy.tier) && (!earnedOnly || trophy.earned)) counts[trophy.tier]++;
  }
  return counts;
}

function rememberManualProgress(game) {
  if (game.trophies.length || game.manualSummary || !tiers.some(tier => number(game[tier]) || number(game['total'+cap(tier)]))) return;
  game.manualSummary = {
    earned: Object.fromEntries(tiers.map(tier => [tier, number(game[tier])])),
    total: Object.fromEntries(tiers.map(tier => [tier, number(game['total' + cap(tier)])])),
    reconciled: false
  };
}

function getCounts(game) {
  if (!game.trophies.length && !game.manualSummary && !game.checklistTracking) {
    return Object.fromEntries(tiers.map(tier => [tier, number(game[tier])]));
  }
  const counts = namedCounts(game, true);
  if (game.manualSummary && !game.manualSummary.reconciled) {
    const imported = game.trophies.some(t => t.source === 'psray');
    const available = namedCounts(game);
    for (const tier of tiers) {
      const manual = number(game.manualSummary.earned?.[tier]);
      counts[tier] = Math.max(counts[tier], imported ? Math.min(manual, available[tier]) : manual);
    }
  }
  return counts;
}

function getTotals(game) {
  const counts = getCounts(game);
  const named = namedCounts(game);
  const imported = game.trophies.some(t => t.source === 'psray');
  return Object.fromEntries(tiers.map(tier => {
    const manual = !game.trophies.length && !game.manualSummary && !game.checklistTracking
      ? number(game['total' + cap(tier)])
      : (!imported && !game.manualSummary?.reconciled ? number(game.manualSummary?.total?.[tier]) : 0);
    return [tier, Math.max(named[tier], counts[tier], manual)];
  }));
}

function calculateProgress(game) {
  const total = sum(getTotals(game));
  return total ? Math.min(100, Math.round(sum(getCounts(game)) / total * 100)) : 0;
}

function syncCounts(game) {
  game.checklistTracking = true;
  const counts = getCounts(game);
  const totals = getTotals(game);
  for (const tier of tiers) {
    game[tier] = counts[tier];
    game['total' + cap(tier)] = totals[tier];
  }
}

function trophyRows(trophies, showStatus = false) {
  return trophies.map(t => `
    <div class="trophy-row">
      <div class="trophy-art ${escapeHtml(t.tier)}">${safeImage(t.icon) ? `<img src="${safeImage(t.icon)}" alt="" loading="lazy">` : tierIcons[t.tier] || '🏆'}</div>
      <div class="trophy-desc">
        <strong>${escapeHtml(t.name)}</strong>
        <small>${escapeHtml(t.gameName)} · ${escapeHtml(t.platform)}</small>
        ${t.description ? `<small>${escapeHtml(t.description)}</small>` : ''}
        <em>${escapeHtml(cap(t.tier))}</em>
      </div>
      ${showStatus
        ? `<span class="trophy-status ${t.earned ? 'is-earned' : 'is-locked'}">${t.earned ? '✓ Earned' : 'Not earned'}${t.earned && validDate(t.earnedAt) ? `<small>${dateLabel(t.earnedAt)}</small>` : ''}</span>`
        : `<time>${dateLabel(t.earnedAt)}</time>`}
    </div>`).join('');
}

function earnedTrophies(games) {
  return games.flatMap(game => game.trophies
    .filter(t => t.earned && tiers.includes(t.tier))
    .map(t => ({...t, gameName: game.name, platform: game.platform})))
    .sort((a,b) => validDate(b.earnedAt) - validDate(a.earnedAt));
}

function aggregate(games) {
  const counts = Object.fromEntries(tiers.map(tier => [tier, 0]));
  let total = 0, completed = 0;
  games.forEach(game => {
    const c = getCounts(game), n = sum(getTotals(game));
    for (const tier of tiers) counts[tier] += c[tier];
    total += n;
    if (n && sum(c) >= n) completed++;
  });
  const earned = sum(counts);
  return {counts, total, earned, completed, progress: total ? Math.round(earned / total * 100) : 0};
}

let libraryFilter = 'all';
function renderDashboard(games) {
  const card = document.querySelector('#page-Home .game-card');
  if (!card) return;
  const game = [...games].sort((a,b) => validDate(b.updatedAt) - validDate(a.updatedAt))[0];
  const earned = earnedTrophies(games);
  const overall = aggregate(games);
  const recent = document.getElementById('recentTrophies');
  const collection = document.querySelector('.collection-body');
  if (game) {
    const counts = getCounts(game), progress = calculateProgress(game);
    const last = earnedTrophies([game]).find(t => validDate(t.earnedAt));
    card.innerHTML = `
      <div class="game-top">
        <div class="game-art">${safeImage(game.artwork) ? `<img src="${safeImage(game.artwork)}" alt="" loading="lazy">` : '🎮'}</div>
        <div class="game-info"><h2>${escapeHtml(game.name)}</h2><span class="platform">🎮 ${escapeHtml(game.platform)}</span></div>
        <div class="progress-ring" style="--progress:${progress}"><span>${progress}%<small>Progress</small></span></div>
      </div>
      <div class="trophy-counts">${tiers.map(tier => `<div><b class="${tier}">${tierIcons[tier]}</b><strong>${counts[tier]}</strong><small>${cap(tier)}</small></div>`).join('')}</div>
      <div class="game-meta"><div>🏆 <strong>${sum(counts)}/${sum(getTotals(game))}</strong><small>Trophies earned</small></div><div>▦ <strong>${dateLabel(last?.earnedAt)}</strong><small>Last recorded trophy</small></div></div>
      <button class="add-button dashboard-action" data-page="Games">View games →</button>`;
  } else {
    card.innerHTML = '<div class="empty-state"><span>🎮</span><h2>No games added yet</h2><p>Add a game to begin your trophy journey.</p><button class="add-button" data-page="Games">Open Games</button></div>';
  }
  if (recent) recent.innerHTML = earned.length ? trophyRows(earned.slice(0,5)) : '<p class="empty-copy">Earned trophies will appear here. No sample data.</p>';
  if (collection) {
    const share = overall.earned ? Math.round(overall.counts.platinum / overall.earned * 1000) / 10 : 0;
    collection.innerHTML = `<div class="mini-cup">🏆</div><div class="platinum-total"><strong>${overall.counts.platinum}</strong><small>Platinums</small></div><div class="collection-divider"></div><div class="mini-ring" style="--progress:${share}"><strong>${share}%</strong></div><div class="total-trophies">of ${overall.earned}<br>Trophies earned</div>`;
  }
}

// Keep each game's compact trophy section independently collapsible.
const collapsedLibraryGames = new Set();

// A failed third-party image should leave a tier icon, not a broken image.
document.addEventListener('error', event => {
  if (event.target.matches?.('.library-trophy-row .trophy-art img')) event.target.hidden = true;
}, true);

function libraryTrophyRows(trophies) {
  return trophies.map(t => `
    <div class="library-trophy-row">
      <div class="trophy-art ${escapeHtml(t.tier)}"><span aria-hidden="true">${tierIcons[t.tier] || '🏆'}</span>${safeImage(t.icon) ? `<img src="${safeImage(t.icon)}" alt="" loading="lazy">` : ''}</div>
      <div class="library-trophy-copy">
        <strong>${escapeHtml(t.name)}</strong>
        ${t.description ? `<small class="library-trophy-detail">${escapeHtml(t.description)}</small>` : ''}
        <div class="library-trophy-meta">
          <span class="tier-tag ${escapeHtml(t.tier)}">${escapeHtml(cap(t.tier))}</span>
          <span class="trophy-status ${t.earned ? 'is-earned' : 'is-locked'}">${t.earned ? '✓ Earned' : '○ Not earned'}</span>
          ${t.earned && validDate(t.earnedAt) ? `<time class="library-trophy-date">${dateLabel(t.earnedAt)}</time>` : ''}
        </div>
      </div>
    </div>`).join('');
}

function renderTrophyLibrary(games) {
  const container = document.getElementById('trophyLibrary');
  if (!container) return;
  const groups = games.map((game, index) => {
    const trophies = game.trophies.filter(t => tiers.includes(t.tier));
    const filtered = libraryFilter === 'all' ? trophies : trophies.filter(t => t.tier === libraryFilter);
    return {game, index, trophies, filtered};
  }).filter(group => libraryFilter === 'all' || group.filtered.length);
  container.innerHTML = groups.length ? groups.map(({game,index,trophies,filtered}) => {
    const earned = trophies.filter(t => t.earned).length;
    const percent = trophies.length ? Math.round(100 * earned / trophies.length) : 0;
    const collapsed = libraryFilter === 'all' && collapsedLibraryGames.has(game.id) && trophies.length > 0;
    return `
    <section class="library-group panel">
      <div class="library-group-header">
        <div>
          <h2>${escapeHtml(game.name)}</h2>
          <p><span class="library-platform">${escapeHtml(game.platform)}</span><span>${earned}/${trophies.length} earned</span><strong>${percent}%</strong></p>
        </div>
        <button type="button" class="add-button" data-library-game="${index}">${trophies.length ? 'Manage' : 'Add trophies'}</button>
      </div>
      <div class="library-progress" role="progressbar" aria-label="Named trophy progress" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><div style="width:${percent}%"></div></div>
      ${filtered.length ? `
        <button class="library-collapse" type="button" data-library-collapse="${index}" aria-expanded="${!collapsed}" aria-controls="library-list-${index}"><span>${libraryFilter === 'all' ? 'Trophies' : cap(libraryFilter) + ' trophies'} <small>${filtered.length}</small></span><span aria-hidden="true">${collapsed ? '⌄' : '⌃'}</span></button>
        <div id="library-list-${index}" ${collapsed ? 'hidden' : ''}>${libraryTrophyRows(filtered)}</div>` : `
        <p class="empty-copy">No individual trophies added yet. Add them manually or import the PS4/PS5 trophy list.</p>
        ${['PS4','PS5'].includes(game.platform) ? `<button type="button" class="add-button library-import" data-library-import="${index}">⬇ Import Trophy List</button>` : ''}
      `}
    </section>`;
  }).join('') : libraryFilter === 'all'
      ? '<div class="panel empty-state"><span>🏆</span><h2>No games in your Library yet</h2><p>Add a game to start your trophy collection.</p><button class="add-button" data-page="Games">Open Games</button></div>'
      : '<div class="panel empty-state"><span>🏆</span><h2>No matching trophies yet</h2><p>Select All to see your games and trophy lists.</p></div>';
  document.querySelectorAll('#page-Library [data-tier]').forEach(button => {
    const selected = button.dataset.tier === libraryFilter;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}

function renderStats(games) {
  const a = aggregate(games);
  const values = {platinums: a.counts.platinum, trophies: a.earned, completed: a.completed, progress: a.progress + '%'};
  Object.entries(values).forEach(([key,value]) => {
    const el = document.getElementById('stat-' + key);
    if (el) el.textContent = value;
  });
  const stats = document.getElementById('statsBreakdown');
  if (stats) stats.innerHTML = `<h2>Trophy breakdown</h2><div class="trophy-counts">${tiers.map(tier => `<div><b class="${tier}">${tierIcons[tier]}</b><strong>${a.counts[tier]}</strong><small>${cap(tier)}</small></div>`).join('')}</div><p>${games.length} games · ${a.earned} of ${a.total} trophies earned</p>`;
}

function renderAll() {
  try {
    const games = getGames();
    renderGames(games);
    renderDashboard(games);
    renderTrophyLibrary(games);
    renderStats(games);
  } catch (error) {
    console.error(error);
    const warning = document.getElementById('storageWarning');
    if (warning) warning.hidden = false;
  }
}

function renderGames(games) {
  const list = document.getElementById('gameList');

  if (!list) return;

  const empty = document.getElementById('gamesEmpty');
  if (empty) empty.hidden = games.length > 0;

  if (!games.length) {
    list.innerHTML = '';
    return;
  }
  list.innerHTML = games.map((game, index) => {
    const progress = calculateProgress(game);

    return `
      <article class="panel library-game">

        <div class="library-game-top">

          <div class="library-cover">
            ${safeImage(game.artwork)
              ? `<img src="${safeImage(game.artwork)}" alt="">`
              : '🎮'}
          </div>

          <div class="library-game-info">
            <strong>${escapeHtml(game.name)}</strong>
            <small>${escapeHtml(game.platform)}</small>
            <span>${progress}% Complete</span>
          </div>

          <button class="game-menu" data-edit="${index}">✎</button>

        </div>

        <div class="game-progress">
          <div style="width:${progress}%"></div>
        </div>

        <div class="library-trophies">
          <span>✥ ${getCounts(game).platinum}</span>
          <span>🥇 ${getCounts(game).gold}</span>
          <span>🥈 ${getCounts(game).silver}</span>
          <span>🥉 ${getCounts(game).bronze}</span>
        </div>

        <button class="add-button" data-open-game="${index}">
          View Trophies (${game.trophies.length})
        </button>

        <button class="delete-game" data-delete="${index}">
          Remove game
        </button>

      </article>
    `;
  }).join('');
}

function closeModal() {
  document.querySelectorAll('.game-modal').forEach(m => m.remove());
  window.dispatchEvent(new Event('itht-sync-view-ready'));
}

function createModal(content) {
  closeModal();

  const modal = document.createElement('div');

  modal.className = 'game-modal';

  modal.style.cssText = `
    position:fixed;
    inset:0;
    z-index:9999;
    background:rgba(0,0,0,.85);
    display:flex;
    align-items:center;
    justify-content:center;
    padding:15px;
    overflow-y:auto;
  `;

  modal.innerHTML = content;

  document.body.appendChild(modal);
  modal.setAttribute('role','dialog');
  modal.setAttribute('aria-modal','true');

  modal.addEventListener('click', event => {
    if (event.target === modal) closeModal();
  });

  modal.querySelector('.close-form')?.addEventListener(
    'click',
    closeModal
  );

  return modal;
}

// ========================================
// TROPHY IMPORTER - PS5 / PS4
// ========================================

async function openTrophyImporter(gameIndex) {

  const initialGame = getGames()[gameIndex];
  if (!initialGame) return;
  const modal = createModal(`
    <div class="game-form panel"
      style="width:100%;max-width:500px;max-height:90vh;overflow-y:auto;padding:20px">

      <div class="section-heading">
        <h2>Import Trophy List</h2>
        <button type="button" class="close-form">✕</button>
      </div>

      <label>Game Name</label>
      <input id="psraySearch" placeholder="Search for a game" value="${escapeHtml(initialGame.name)}">

      <label>Platform</label>
      <select id="psrayPlatform">
        <option value="PS5">PlayStation 5</option>
        <option value="PS4">PlayStation 4</option>
      </select>

      <button class="add-button" id="psraySearchButton" type="button">
        Search Games
      </button>

      <div id="psrayResults"></div>
      <p id="psrayStatus"></p>

    </div>
  `);

  modal.querySelector('#psrayPlatform').value = initialGame.platform === 'PS4' ? 'PS4' : 'PS5';
  let searching = false, importing = false;
  const search = async () => {
    if (searching || importing) return;

    const query = modal.querySelector('#psraySearch').value.trim();
    const platform = modal.querySelector('#psrayPlatform').value;
    const results = modal.querySelector('#psrayResults');
    const status = modal.querySelector('#psrayStatus');

    if (!query) {
      status.textContent = 'Enter a game name first.';
      return;
    }

    searching = true;
    modal.querySelector('#psraySearchButton').disabled = true;
    status.textContent = 'Searching...';
    results.innerHTML = '';

    try {

      const params = new URLSearchParams({
        q: query,
        'platform[]': platform,
        per_page: '20',
        lang: 'en'
      });

      const response = await fetch(
        `https://api.psray.net/trophies?${params}`
      );

      if (!response.ok) throw new Error('Search failed');

      const json = await response.json();
      const games = json.data || [];

      if (!games.length) {
        status.textContent = 'No matching games found.';
        return;
      }

      status.textContent = 'Select the correct game:';

      results.innerHTML = games.map(game => `
        <button type="button"
          class="add-button"
          data-psray-id="${escapeHtml(game.id)}"
          style="width:100%;margin:8px 0;text-align:left">

          ${escapeHtml(game.localized_name || game.name)}
          (${escapeHtml((game.platform || []).join(', '))})

        </button>
      `).join('');

    } catch (error) {
      status.textContent = 'Could not connect. Please try again.';
    } finally {
      searching = false;
      modal.querySelector('#psraySearchButton').disabled = false;
    }
  };

  modal.querySelector('#psraySearchButton').onclick = search;

  modal.querySelector('#psraySearch').onkeydown = event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      search();
    }
  };

  modal.querySelector('#psrayResults').onclick = async event => {

    const button = event.target.closest('[data-psray-id]');

    if (!button || importing || searching) return;
    importing = true;
    modal.querySelectorAll('button:not(.close-form)').forEach(b => b.disabled = true);

    const id = button.dataset.psrayId;
    const status = modal.querySelector('#psrayStatus');

    status.textContent = 'Importing trophies...';

    try {

      const response = await fetch(
        `https://api.psray.net/trophies/${encodeURIComponent(id)}?lang=en`
      );

      if (!response.ok) throw new Error('Import failed');

      const json = await response.json();
      const groups = json.data?.groups || [];

      const games = getGames();
      const targetIndex = games.findIndex(g => g.id === initialGame.id);
      const game = games[targetIndex];

      if (!game || !modal.isConnected) return;

      const imported = groups.flatMap(group =>
        (group.trophies || []).map(trophy => ({
          id: `psray-${group.id}-${trophy.id}`,
          importId: `${group.id}-${trophy.id}`,
          name: trophy.localized_name || trophy.name,
          description: trophy.localized_detail || trophy.detail || '',
          tier: String(trophy.type || '').toLowerCase(),
          earned: false,
          source: 'psray',
          group: group.localized_name || group.name,
          icon: trophy.icon_url || ''
        }))
      ).filter(t => tiers.includes(t.tier));

      if (!imported.length) {
        throw new Error('No trophies found');
      }

      if (game.psraySetId && String(game.psraySetId) !== String(id)) {
        throw new Error('This game already uses another trophy set. Add a separate game for a different platform or edition.');
      }
      rememberManualProgress(game);
      const existing = new Set(game.trophies.map(t => t.importId).filter(Boolean));
      if (!game.psraySetId && existing.size && !imported.some(t => existing.has(t.importId))) {
        throw new Error('This trophy set does not match your existing imported trophies. Choose the original edition or add a new game.');
      }

      const newTrophies = imported.filter(t => {
        if (existing.has(t.importId)) return false;
        existing.add(t.importId);
        return true;
      });

      game.trophies.push(...newTrophies);
      game.psraySetId = String(id);
      game.updatedAt = new Date().toISOString();

      syncCounts(game);
      saveGames(games);

      closeModal();
      openTrophyList(targetIndex);
      renderAll();

    } catch (error) {
      status.textContent = error.message || 'Import failed. Try again.';
    } finally {
      importing = false;
      modal.querySelectorAll('button').forEach(b => b.disabled = false);
    }
  };
}

// ========================================
// ADD / EDIT GAME
// ========================================

function openGameForm(index = null) {

  const games = getGames();

  const game = index === null ? {
    name: '',
    platform: 'PS5',
    artwork: '',
    platinum: 0,
    gold: 0,
    silver: 0,
    bronze: 0,
    totalPlatinum: 1,
    totalGold: 10,
    totalSilver: 20,
    totalBronze: 30,
    trophies: []
  } : games[index];

  if (!game) return;

  const modal = createModal(`
    <form class="game-form panel"
      style="width:100%;max-width:500px;max-height:90vh;overflow-y:auto;padding:20px">

      <div class="section-heading">
        <h2>${index === null ? 'Add New Game' : 'Edit Game'}</h2>
        <button type="button" class="close-form">✕</button>
      </div>

      <label>Game Name</label>

      <input name="name" required maxlength="80"
        placeholder="Enter game title"
        value="${escapeHtml(game.name)}">

      <label>Platform</label>

      <select name="platform">
        ${['PS5','PS4','PC','Xbox','Other'].map(p =>
          `<option ${game.platform === p ? 'selected' : ''}>${p}</option>`
        ).join('')}
      </select>

      <label>Game Cover Image URL (optional)</label>

      <input name="artwork" type="url"
        placeholder="Paste artwork image URL"
        value="${escapeHtml(game.artwork || '')}">

      <h3>Trophy Progress</h3>
      ${game.trophies.length ? '<p class="empty-copy">Counts update from the trophy checklist. Edit trophies in View Trophies.</p>' : ''}

      <div class="trophy-form-grid">

        ${tiers.map(type => {

          const capital = type[0].toUpperCase() + type.slice(1);

          return `
            <div>
              <label>${capital} earned</label>
              <input type="number" name="${type}" min="0" ${game.trophies.length ? 'disabled' : ''}
                value="${Number(game[type] || 0)}">
            </div>

            <div>
              <label>${capital} total</label>
              <input type="number" name="total${capital}" min="0" ${game.trophies.length ? 'disabled' : ''}
                value="${Number(game['total' + capital] || 0)}">
            </div>
          `;

        }).join('')}

      </div>

      <button type="submit" class="add-button save-game">
        Save Game
      </button>

    </form>
  `);

  modal.querySelector('form').onsubmit = event => {

    event.preventDefault();

    const data = new FormData(event.target);

    const updated = {
      ...game,
      id: game.id || `game-${Date.now()}`,
      name: data.get('name').trim(),
      platform: data.get('platform'),
      artwork: data.get('artwork').trim(),
      trophies: game.trophies || [],
      updatedAt: new Date().toISOString()
    };

    if (!updated.name) return;

    if (!updated.trophies.length) {
      delete updated.manualSummary;
      delete updated.checklistTracking;
      delete updated.psraySetId;

      tiers.forEach(type => {

        const capital = type[0].toUpperCase() + type.slice(1);

        updated[type] = number(data.get(type));
        updated['total' + capital] = Math.max(updated[type], number(data.get('total' + capital)));

      });

    } else {
      syncCounts(updated);
    }

    if (index === null) {
      games.push(updated);
    } else {
      games[index] = updated;
    }

    saveGames(games);
    closeModal();
    renderAll();
  };
}

// ========================================
// VIEW TROPHY LIST
// ========================================

function openTrophyList(index) {

  const games = getGames();
  const game = games[index];

  if (!game) return;

  const progress = calculateProgress(game);
  const manual = game.manualSummary && !game.manualSummary.reconciled && sum(game.manualSummary.earned) > 0;

  const trophyRows = game.trophies.length

    ? game.trophies.map((t, trophyIndex) => `

      <div class="panel" style="padding:12px;margin:10px 0">

        <div style="display:flex;align-items:center;gap:10px">

          <div style="font-size:25px">
            ${t.tier === 'platinum' ? '✥' :
              t.tier === 'gold' ? '🥇' :
              t.tier === 'silver' ? '🥈' : '🥉'}
          </div>

          <div style="flex:1;min-width:0">

            <strong>${escapeHtml(t.name)}</strong>

            <div>
              <small>${escapeHtml(String(t.tier || '').toUpperCase())}</small>
            </div>

            <small>${escapeHtml(t.description || '')}</small>

          </div>

          <button type="button" data-toggle="${trophyIndex}" aria-pressed="${Boolean(t.earned)}" aria-label="${t.earned ? 'Mark unearned' : 'Mark earned'}: ${escapeHtml(t.name)}">
            ${t.earned ? '✓' : '○'}
          </button>

          <button type="button" data-remove-trophy="${trophyIndex}" aria-label="Remove ${escapeHtml(t.name)}">
            ✕
          </button>

        </div>

      </div>

    `).join('')

    : '<p>No trophies added yet. Add your first trophy below.</p>';

  const modal = createModal(`

    <div class="panel"
      style="width:100%;max-width:550px;max-height:90vh;overflow-y:auto;padding:20px">

      <div class="section-heading">

        <div>
          <h2>${escapeHtml(game.name)}</h2>
          <small>${escapeHtml(game.platform)}</small>
        </div>

        <button type="button" class="close-form">✕</button>

      </div>

      <h3>Trophy Progress</h3>

      <h2 data-checklist-progress>${progress}% Complete</h2>

      <div class="game-progress">
        <div data-checklist-progress-bar style="width:${progress}%"></div>
      </div>

      <div class="library-trophies">
        <span data-checklist-count="platinum">✥ ${getCounts(game).platinum}</span>
        <span data-checklist-count="gold">🥇 ${getCounts(game).gold}</span>
        <span data-checklist-count="silver">🥈 ${getCounts(game).silver}</span>
        <span data-checklist-count="bronze">🥉 ${getCounts(game).bronze}</span>
      </div>

      ${manual ? `<div class="manual-note"><p>Earlier manual totals are preserved: ${tiers.map(t => cap(t) + ' ' + number(game.manualSummary.earned[t])).join(' · ')}. These are a minimum until you mark the matching individual trophies. They are not added twice. Manual counts greater than the imported tier total remain recorded here but are not included in progress.</p><button class="add-button" type="button" id="reconcileManual">Use checklist counts only</button></div>` : ''}
      <h3>Your Trophy List</h3>

      <div>${trophyRows}</div>

      <button class="add-button" type="button" id="newTrophy">
        + Add Trophy
      </button>

    </div>

  `);

  // Mark trophy as earned / unearned

  modal.querySelectorAll('[data-toggle]').forEach(button => {

    button.onclick = () => {

      const trophy = game.trophies[Number(button.dataset.toggle)];

      trophy.earned = !trophy.earned;
      if (trophy.earned) trophy.earnedAt = new Date().toISOString();
      else delete trophy.earnedAt;
      game.updatedAt = new Date().toISOString();

      syncCounts(game);
      saveGames(games);

      // Update the existing control and summary in place. Reopening the
      // modal would reset its scrollTop and lose the user's place on iOS.
      button.textContent = trophy.earned ? '✓' : '○';
      button.setAttribute('aria-pressed', String(trophy.earned));
      button.setAttribute('aria-label', (trophy.earned ? 'Mark unearned: ' : 'Mark earned: ') + trophy.name);
      const updatedProgress = calculateProgress(game);
      modal.querySelector('[data-checklist-progress]').textContent = updatedProgress + '% Complete';
      modal.querySelector('[data-checklist-progress-bar]').style.width = updatedProgress + '%';
      const counts = getCounts(game);
      for (const tier of tiers) {
        modal.querySelector(`[data-checklist-count="${tier}"]`).textContent = tierIcons[tier] + ' ' + counts[tier];
      }
      renderAll();
    };

  });

  // Remove trophy

  modal.querySelectorAll('[data-remove-trophy]').forEach(button => {

    button.onclick = () => {

      if (!confirm('Remove this trophy?')) return;

      game.trophies.splice(Number(button.dataset.removeTrophy), 1);
      game.updatedAt = new Date().toISOString();
      game.checklistTracking = true;

      syncCounts(game);
      saveGames(games);

      openTrophyList(index);
      renderAll();
    };

  });

  modal.querySelector('#reconcileManual')?.addEventListener('click', () => {
    if (!confirm('Use only the individually marked trophies for progress? Your old manual totals will be kept as a reference in the saved game.')) return;
    game.manualSummary.reconciled = true;
    syncCounts(game);
    saveGames(games);
    openTrophyList(index);
    renderAll();
  });

  // Add trophy button

  modal.querySelector('#newTrophy').onclick = () => {
    openTrophyForm(index);
  };

  // Import trophy list button

  const importButton = document.createElement('button');

  importButton.type = 'button';
  importButton.className = 'add-button';
  importButton.textContent = '⬇ Import Trophy List';

  importButton.onclick = () => {
    openTrophyImporter(index);
  };

  modal.querySelector('#newTrophy').after(importButton);
}

// ========================================
// ADD INDIVIDUAL TROPHY
// ========================================

function openTrophyForm(gameIndex) {

  const modal = createModal(`

    <form class="game-form panel"
      style="width:100%;max-width:450px;padding:20px">

      <div class="section-heading">

        <h2>Add Trophy</h2>

        <button type="button" class="close-form">✕</button>

      </div>

      <label>Trophy Name</label>

      <input name="name" required maxlength="100"
        placeholder="Enter trophy name">

      <label>Description</label>

      <textarea name="description" rows="3"
        placeholder="Enter trophy description"></textarea>

      <label>Trophy Tier</label>

      <select name="tier">
        <option value="platinum">Platinum</option>
        <option value="gold">Gold</option>
        <option value="silver">Silver</option>
        <option value="bronze" selected>Bronze</option>
      </select>

      <label style="display:flex;align-items:center;gap:10px;margin:15px 0">

        <input type="checkbox" name="earned">

        Already earned

      </label>

      <button type="submit" class="add-button">
        Save Trophy
      </button>

    </form>

  `);

  modal.querySelector('form').onsubmit = event => {

    event.preventDefault();

    const games = getGames();
    const game = games[gameIndex];

    if (!game) return;

    const data = new FormData(event.target);

    if (!data.get('name').trim()) return;
    rememberManualProgress(game);
    game.updatedAt = new Date().toISOString();
    game.trophies.push({

      id: `trophy-${Date.now()}`,

      name: data.get('name').trim(),

      description: data.get('description').trim(),

      tier: data.get('tier'),

      earned: data.has('earned'),
      earnedAt: data.has('earned') ? new Date().toISOString() : undefined

    });

    syncCounts(game);
    saveGames(games);

    openTrophyList(gameIndex);
    renderAll();
  };
}

// ========================================
// ADD GAME BUTTON
// ========================================

window.addEventListener('DOMContentLoaded', () => {
  document.querySelector('#page-Library .filter-tabs')?.addEventListener('click', event => {
    const button = event.target.closest('[data-tier]');
    if (button) { libraryFilter = button.dataset.tier; renderAll(); }
  });
  document.getElementById('trophyLibrary')?.addEventListener('click', event => {
    const manage = event.target.closest('[data-library-game]');
    const importer = event.target.closest('[data-library-import]');
    const collapse = event.target.closest('[data-library-collapse]');
    if (manage) openTrophyList(Number(manage.dataset.libraryGame));
    else if (importer) openTrophyImporter(Number(importer.dataset.libraryImport));
    else if (collapse) {
      const game = getGames()[Number(collapse.dataset.libraryCollapse)];
      const list = document.getElementById(collapse.getAttribute('aria-controls'));
      if (!game || !list) return;
      list.hidden = !list.hidden;
      collapse.setAttribute('aria-expanded', String(!list.hidden));
      collapse.lastElementChild.textContent = list.hidden ? '⌄' : '⌃';
      if (libraryFilter === 'all') {
        if (list.hidden) collapsedLibraryGames.add(game.id);
        else collapsedLibraryGames.delete(game.id);
      }
    }
  });
  const addGameButton = document.getElementById('addGame');

  if (addGameButton) {
    addGameButton.addEventListener('click', () => {
      openGameForm();
    });
  }

  renderAll();
});

// ========================================
// GAME LIBRARY BUTTONS
// ========================================

document.getElementById('gameList')?.addEventListener('click', event => {

  const edit = event.target.closest('[data-edit]');
  const remove = event.target.closest('[data-delete]');
  const open = event.target.closest('[data-open-game]');

  if (edit) {
    openGameForm(Number(edit.dataset.edit));
  }

  if (open) {
    openTrophyList(Number(open.dataset.openGame));
  }

  if (remove) {

    if (!confirm('Remove this game from your library?')) return;

    const games = getGames();

    games.splice(Number(remove.dataset.delete), 1);

    saveGames(games);
    renderAll();
  }

});

// ========================================
// SERVICE WORKER
// ========================================

window.addEventListener('load', () => {

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js', { updateViaCache: 'none' })
      .catch(error => console.log('Service worker error:', error));
  }

});
