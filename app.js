const pages = [...document.querySelectorAll('.page')];

function showPage(name) {
  pages.forEach(p => p.classList.toggle('active', p.id === `page-${name}`));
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
    '&': '&amp;', '<': '&lt;', '>': '&gt;',
    '"': '&quot;', "'": '&#39;'
  }[c]));
}

function calculateProgress(game) {
  const earned = Number(game.platinum || 0) +
    Number(game.gold || 0) +
    Number(game.silver || 0) +
    Number(game.bronze || 0);

  const total = Number(game.totalPlatinum || 0) +
    Number(game.totalGold || 0) +
    Number(game.totalSilver || 0) +
    Number(game.totalBronze || 0);

  return total ? Math.min(100, Math.round(earned / total * 100)) : 0;
}

function renderGames() {
  const list = document.getElementById('gameList');
  if (!list) return;

  const games = getGames();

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
            ${game.artwork
              ? `<img src="${escapeHtml(game.artwork)}" alt="">`
              : '🎮'}
          </div>
          <div class="library-game-info">
            <strong>${escapeHtml(game.name)}</strong>
            <small>${escapeHtml(game.platform)}</small>
            <span>${progress}% Complete</span>
          </div>
          <button class="game-menu" data-edit="${index}"
            aria-label="Edit game">✎</button>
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

        <button class="delete-game" data-delete="${index}">
          Remove game
        </button>
      </article>
    `;
  }).join('');
}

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
    totalBronze: 30
  } : games[index];

  const modal = document.createElement('div');
  modal.className = 'game-modal';

  modal.innerHTML = `
    <form class="game-form panel">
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
        ${['platinum','gold','silver','bronze'].map(type => `
          <div>
            <label>${type[0].toUpperCase() + type.slice(1)} earned</label>
            <input type="number" name="${type}" min="0"
              value="${Number(game[type] || 0)}">
          </div>
          <div>
            <label>${type[0].toUpperCase() + type.slice(1)} total</label>
            <input type="number" name="total${type[0].toUpperCase() + type.slice(1)}"
              min="0" value="${Number(game['total' + type[0].toUpperCase() + type.slice(1)] || 0)}">
          </div>
        `).join('')}
      </div>

      <button type="submit" class="add-button save-game">
        Save Game
      </button>
    </form>
  `;

  document.body.appendChild(modal);

  modal.querySelector('.close-form').onclick = () => modal.remove();

  modal.addEventListener('click', event => {
    if (event.target === modal) modal.remove();
  });

  modal.querySelector('form').onsubmit = event => {
    event.preventDefault();

    const data = new FormData(event.target);
    const updated = {
      name: data.get('name').trim(),
      platform: data.get('platform'),
      artwork: data.get('artwork').trim(),
      platinum: Number(data.get('platinum')),
      gold: Number(data.get('gold')),
      silver: Number(data.get('silver')),
      bronze: Number(data.get('bronze')),
      totalPlatinum: Number(data.get('totalPlatinum')),
      totalGold: Number(data.get('totalGold')),
      totalSilver: Number(data.get('totalSilver')),
      totalBronze: Number(data.get('totalBronze'))
    };

    if (!updated.name) return;

    if (index === null) {
      games.push(updated);
    } else {
      games[index] = updated;
    }

    saveGames(games);
    renderGames();
    modal.remove();
  };
}

document.getElementById('addGame')?.addEventListener('click', () =>
  openGameForm()
);

document.getElementById('gameList')?.addEventListener('click', event => {
  const edit = event.target.closest('[data-edit]');
  const remove = event.target.closest('[data-delete]');

  if (edit) openGameForm(Number(edit.dataset.edit));

  if (remove) {
    if (!confirm('Remove this game from your library?')) return;

    const games = getGames();
    games.splice(Number(remove.dataset.delete), 1);
    saveGames(games);
    renderGames();
  }
});

renderGames();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
