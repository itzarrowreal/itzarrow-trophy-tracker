const pages=[...document.querySelectorAll('.page')];
function showPage(name){pages.forEach(p=>p.classList.toggle('active',p.id===`page-${name}`));document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('selected',b.dataset.page===name));window.scrollTo({top:0,behavior:'smooth'});}
document.querySelectorAll('[data-page]').forEach(el=>el.addEventListener('click',()=>showPage(el.dataset.page)));
const add=document.getElementById('addGame');
add.addEventListener('click',()=>{const name=prompt('Enter the game name:');if(!name?.trim())return;const platform=prompt('Platform (PS5, PS4, PC, Xbox):','PS5')||'PS5';const games=JSON.parse(localStorage.getItem('itht-games')||'[]');games.push({name:name.trim(),platform});localStorage.setItem('itht-games',JSON.stringify(games));renderGames();});
function renderGames(){const list=document.getElementById('gameList');const games=JSON.parse(localStorage.getItem('itht-games')||'[]');list.innerHTML=games.map(g=>`<article class="panel setting-row"><div><strong>${escapeHtml(g.name)}</strong><small>${escapeHtml(g.platform)} · Newly added</small></div><span>0%</span></article>`).join('');}
function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
renderGames();
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./service-worker.js').catch(()=>{}));
