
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

document.querySelectorAll('[data-page]').forEach(el =>
  el.addEventListener('click', () => showPage(el.dataset.page))
);

const STORAGE_KEY = 'itht-games';

function getGames() {
  try {
    const games = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');

    return games.map((g, i) => ({
      ...g,
      id: g.id || `game-${i}-${Date.now()}`,
      trophies: Array.isArray(g.trophies) ? g.trophies : []
    }));
  } catch {
    return [];
  }
}

function saveGames(games) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(games));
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

function getCounts(game) {
  const counts = {
    platinum: 0,
    gold: 0,
    silver: 0,
    bronze: 0
  };

  game.trophies.forEach(t => {
    if (t.earned && counts[t.tier] !== undefined) {
      counts[t.tier]++;
    }
  });

  return counts;
}

function calculateProgress(game) {
  if (game.trophies.length) {
    const earned = game.trophies.filter(t => t.earned).length;
    return Math.round(earned / game.trophies.length * 100);
  }

  const earned =
    Number(game.platinum || 0) +
    Number(game.gold || 0) +
    Number(game.silver || 0) +
    Number(game.bronze || 0);

  const total =
    Number(game.totalPlatinum || 0) +
    Number(game.totalGold || 0) +
    Number(game.totalSilver || 0) +
    Number(game.totalBronze || 0);

  return total
    ? Math.min(100, Math.round(earned / total * 100))
    : 0;
}

function syncCounts(game) {
  const counts = getCounts(game);

  tiers.forEach(tier => {
    game[tier] = counts[tier];

    game['total' + tier[0].toUpperCase() + tier.slice(1)] =
      game.trophies.filter(t => t.tier === tier).length;
  });
}

function renderGames() {
  const list = document.getElementById('gameList');

  if (!list) return;

  const games = getGames();

  if (!games.length) {
    list.innerHTML = '';
    return;
  }
// ========================================
// DASHBOARD DISPLAY
// ========================================

function renderDashboard() {
  const games = getGames();
  const home = document.getElementById('page-Home');

  if (!home) return;

  const game = games[0];

  const card = home.querySelector('.game-card');

  if (!card) return;

  if (!game) {
    card.innerHTML = '<h2>No games added yet</h2>';
    return;
  }

  const counts = getCounts(game);
  const progress = calculateProgress(game);

  card.querySelector('.game-info h2').textContent = game.name;
  card.querySelector('.platform').textContent = game.platform;
  card.querySelector('.progress-ring').style.setProperty('--progress', progress);

  card.querySelector('.progress-ring span').innerHTML =
    `${progress}%<small>Progress</small>`;

  const trophyCounts = card.querySelectorAll('.trophy-counts > div');

  tiers.forEach((tier, i) => {
    trophyCounts[i].querySelector('strong').textContent = counts[tier];
  });
}

// ========================================
// TROPHY LIBRARY DISPLAY
// ========================================

function renderTrophyLibrary() {
  const library = document.getElementById('page-Library');

  if (!library) return;

  const trophies = getGames().flatMap(game =>
    game.trophies
      .filter(trophy => trophy.earned)
      .map(trophy => ({
        ...trophy,
        gameName: game.name
      }))
  );

  const placeholder = library.querySelector('.placeholder');

  if (!placeholder) return;

  placeholder.innerHTML = trophies.length
    ? trophies.map(trophy => `
        <div class="trophy-row">
          <div class="trophy-desc">
            <strong>${escapeHtml(trophy.name)}</strong>
            <small>${escapeHtml(trophy.gameName)}</small>
            <em>${escapeHtml(trophy.tier)}</em>
          </div>
        </div>
      `).join('')
    : '<span>🏆</span><h2>Your trophies live here</h2><p>Earned trophies will appear in your collection.</p>';
}
  list.innerHTML = games.map((game, index) => {
    const progress = calculateProgress(game);

    return `
      <article class="panel library-game">

        <div class="library-game-top">

          <div class="library-cover">
            ${game.artwork
              ? `<img src="${escapeHtml(game.artwork)}" alt="">`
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
          <span>✥ ${Number(game.platinum || 0)}</span>
          <span>🥇 ${Number(game.gold || 0)}</span>
          <span>🥈 ${Number(game.silver || 0)}</span>
          <span>🥉 ${Number(game.bronze || 0)}</span>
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

  const modal = createModal(`
    <div class="game-form panel"
      style="width:100%;max-width:500px;max-height:90vh;overflow-y:auto;padding:20px">

      <div class="section-heading">
        <h2>Import Trophy List</h2>
        <button type="button" class="close-form">✕</button>
      </div>

      <label>Game Name</label>
      <input id="psraySearch" placeholder="Search for a game">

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

  const search = async () => {

    const query = modal.querySelector('#psraySearch').value.trim();
    const platform = modal.querySelector('#psrayPlatform').value;
    const results = modal.querySelector('#psrayResults');
    const status = modal.querySelector('#psrayStatus');

    if (!query) {
      status.textContent = 'Enter a game name first.';
      return;
    }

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

    if (!button) return;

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
      const game = games[gameIndex];

      if (!game) throw new Error('Game not found');

      const imported = groups.flatMap(group =>
        (group.trophies || []).map(trophy => ({
          id: `psray-${group.id}-${trophy.id}`,
          importId: `${group.id}-${trophy.id}`,
          name: trophy.localized_name || trophy.name,
          description: trophy.localized_detail || trophy.detail || '',
          tier: String(trophy.type || '').toLowerCase(),
          earned: false,
          source: 'psray',
          group: group.localized_name || group.name
        }))
      );

      if (!imported.length) {
        throw new Error('No trophies found');
      }

      const existing = new Set(
        game.trophies.map(t => t.importId).filter(Boolean)
      );

      const newTrophies = imported.filter(
        t => !existing.has(t.importId)
      );

      game.trophies.push(...newTrophies);

      syncCounts(game);
      saveGames(games);

      closeModal();
      openTrophyList(gameIndex);
      renderGames();

    } catch (error) {
      status.textContent = error.message || 'Import failed. Try again.';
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

      <div class="trophy-form-grid">

        ${tiers.map(type => {

          const capital = type[0].toUpperCase() + type.slice(1);

          return `
            <div>
              <label>${capital} earned</label>
              <input type="number" name="${type}" min="0"
                value="${Number(game[type] || 0)}">
            </div>

            <div>
              <label>${capital} total</label>
              <input type="number" name="total${capital}" min="0"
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
      trophies: game.trophies || []
    };

    if (!updated.name) return;

    if (!updated.trophies.length) {

      tiers.forEach(type => {

        const capital = type[0].toUpperCase() + type.slice(1);

        updated[type] = Number(data.get(type));
        updated['total' + capital] = Number(data.get('total' + capital));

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
    renderGames();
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
              <small>${escapeHtml(t.tier.toUpperCase())}</small>
            </div>

            <small>${escapeHtml(t.description || '')}</small>

          </div>

          <button type="button" data-toggle="${trophyIndex}">
            ${t.earned ? '✓' : '○'}
          </button>

          <button type="button" data-remove-trophy="${trophyIndex}">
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

      <h2>${progress}% Complete</h2>

      <div class="game-progress">
        <div style="width:${progress}%"></div>
      </div>

      <div class="library-trophies">
        <span>✥ ${getCounts(game).platinum}</span>
        <span>🥇 ${getCounts(game).gold}</span>
        <span>🥈 ${getCounts(game).silver}</span>
        <span>🥉 ${getCounts(game).bronze}</span>
      </div>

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

      syncCounts(game);
      saveGames(games);

      openTrophyList(index);
      renderGames();
    };

  });

  // Remove trophy

  modal.querySelectorAll('[data-remove-trophy]').forEach(button => {

    button.onclick = () => {

      if (!confirm('Remove this trophy?')) return;

      game.trophies.splice(Number(button.dataset.removeTrophy), 1);

      syncCounts(game);
      saveGames(games);

      openTrophyList(index);
      renderGames();
    };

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

    game.trophies.push({

      id: `trophy-${Date.now()}`,

      name: data.get('name').trim(),

      description: data.get('description').trim(),

      tier: data.get('tier'),

      earned: data.has('earned')

    });

    syncCounts(game);
    saveGames(games);

    openTrophyList(gameIndex);
    renderGames();
  };
}

// ========================================
// ADD GAME BUTTON
// ========================================

window.addEventListener('DOMContentLoaded', () => {
  const addGameButton = document.getElementById('addGame');

  if (addGameButton) {
    addGameButton.addEventListener('click', () => {
      openGameForm();
    });
  }

    renderGames();
  renderDashboard();
  renderTrophyLibrary();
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
    renderGames();
  }

});

// ========================================
// SERVICE WORKER
// ========================================

window.addEventListener('load', () => {

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js')
      .catch(error => console.log('Service worker error:', error));
  }

});

// ========================================
// INITIAL GAME LIBRARY DISPLAY
// ========================================

renderGames();
