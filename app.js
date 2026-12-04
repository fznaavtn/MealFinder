// 1. APPLICATION STATE — single source of truth
const state = { items: [], favorites: [], loading: false, error: null, storageError: null };
const STORAGE_KEY = 'mealfinder_favorites_v1';
const API_URL = 'https://www.themealdb.com/api/json/v1/1/search.php?s=';

// 2. DOM REFERENCES
const searchInput = document.querySelector('#search-input');
const searchForm = document.querySelector('#search-form');
const searchBtn = document.querySelector('#search-btn');
const resetBtn = document.querySelector('#reset-btn');
const statusMsg = document.querySelector('#status-msg');
const resultsGrid = document.querySelector('#results-grid');
const resultsCount = document.querySelector('#results-count');
const favsList = document.querySelector('#favs-list');
const favCounter = document.querySelector('#fav-counter');
const recipeDialog = document.querySelector('#recipe-dialog');
const recipeDetails = document.querySelector('#recipe-details');

// Escape external data before inserting it into HTML templates.
function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}
function imageURL(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? escapeHTML(url.href) : '';
  } catch { return ''; }
}

// 3. RENDER FUNCTION (Milestone 2)
function recipeCard(meal, favorite = false) {
  const saved = state.favorites.some(item => item.idMeal === meal.idMeal);
  const id = escapeHTML(meal.idMeal);
  return `
    <article class="item-card">
      <img src="${imageURL(meal.strMealThumb)}" alt="${escapeHTML(meal.strMeal)}" loading="lazy">
      <div class="card-body">
        <h3>${escapeHTML(meal.strMeal)}</h3>
        <p class="meta">${escapeHTML(meal.strCategory || 'Recipe')} · ${escapeHTML(meal.strArea || 'International')}</p>
        <div class="actions">
          <button class="btn-secondary btn-view" data-id="${id}">View recipe</button>
          ${favorite ? `<button class="btn-remove" data-id="${id}">Remove</button>` :
            `<button class="btn-save" data-id="${id}" ${saved ? 'disabled' : ''}>${saved ? 'Saved ✓' : '♡ Save'}</button>`}
        </div>
      </div>
    </article>`;
}
function render() {
  statusMsg.textContent = [state.loading ? 'Loading recipes from TheMealDB…' : state.error, state.storageError].filter(Boolean).join(' ');
  statusMsg.classList.toggle('error', Boolean(state.error || state.storageError));
  searchBtn.disabled = state.loading;
  resetBtn.disabled = state.loading;
  resultsGrid.setAttribute('aria-busy', String(state.loading));
  resultsCount.textContent = `${state.items.length} recipes`;
  favCounter.textContent = `${state.favorites.length} saved`;
  resultsGrid.innerHTML = state.items.length ? state.items.map(meal => recipeCard(meal)).join('') :
    `<div class="empty-state">${state.loading ? 'Finding delicious recipes…' : state.error ? 'Unable to load recipes. Please try again.' : 'No recipes found. Try another meal name.'}</div>`;
  favsList.innerHTML = state.favorites.length ? state.favorites.map(meal => recipeCard(meal, true)).join('') :
    '<div class="empty-state">Your cookbook is empty. Save a recipe to get started!</div>';
}

// 4. FETCH DATA FROM REST API (Milestone 1)
async function fetchItems(filterText = '') {
  if (state.loading) return;
  state.loading = true;
  state.error = null;
  state.items = [];
  render();
  try {
    const response = await fetch(API_URL + encodeURIComponent(filterText));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    state.items = Array.isArray(data.meals) ? data.meals : [];
  } catch (err) {
    state.error = `Could not fetch recipes (${err.message}). Check your connection and try again.`;
  } finally {
    state.loading = false;
    render();
  }
}

// 5. LOCALSTORAGE PERSISTENCE (Milestone 4)
function saveFavorites() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.favorites));
    state.storageError = null;
  } catch (err) {
    state.storageError = 'Favorites could not be saved to browser storage.';
  }
}
function loadFavorites() {
  try {
    const rawData = localStorage.getItem(STORAGE_KEY);
    const saved = rawData ? JSON.parse(rawData) : [];
    if (!Array.isArray(saved)) throw new Error('Invalid saved data');
    state.favorites = saved.filter((meal, index, list) => meal && typeof meal.idMeal === 'string' && typeof meal.strMeal === 'string' && list.findIndex(item => item?.idMeal === meal.idMeal) === index);
  } catch (err) {
    state.favorites = [];
    state.storageError = 'Previously saved favorites could not be restored.';
  }
}

// 6. ACTION HANDLERS (Milestone 3)
function addFavorite(id) {
  const meal = state.items.find(item => item.idMeal === id);
  if (meal && !state.favorites.some(item => item.idMeal === id)) {
    state.favorites.push(meal);
    saveFavorites();
    render();
  }
}
function removeFavorite(id) {
  state.favorites = state.favorites.filter(item => item.idMeal !== id);
  saveFavorites();
  render();
}
function viewRecipe(id) {
  const meal = [...state.items, ...state.favorites].find(item => item.idMeal === id);
  if (!meal) return;
  const ingredients = [];
  for (let i = 1; i <= 20; i++) {
    const ingredient = meal[`strIngredient${i}`]?.trim();
    const measure = meal[`strMeasure${i}`]?.trim() || '';
    if (ingredient) ingredients.push(`<li>${escapeHTML(measure)} ${escapeHTML(ingredient)}</li>`);
  }
  recipeDetails.innerHTML = `<img class="detail-image" src="${imageURL(meal.strMealThumb)}" alt="${escapeHTML(meal.strMeal)}">
    <h2 id="recipe-title">${escapeHTML(meal.strMeal)}</h2>
    <p class="meta">${escapeHTML(meal.strCategory)} · ${escapeHTML(meal.strArea)}</p>
    <h3>Ingredients</h3><ul>${ingredients.join('') || '<li>Not provided</li>'}</ul>
    <h3>Cooking instructions</h3><p class="instructions">${escapeHTML(meal.strInstructions || 'Instructions unavailable.')}</p>`;
  recipeDialog.showModal();
}

// 7. EVENT LISTENERS & EVENT DELEGATION
searchForm.addEventListener('submit', event => {
  event.preventDefault();
  fetchItems(searchInput.value.trim());
});
resetBtn.addEventListener('click', () => {
  searchInput.value = '';
  fetchItems('');
});
resultsGrid.addEventListener('click', event => {
  const button = event.target.closest('button[data-id]');
  if (!button) return;
  if (button.classList.contains('btn-save')) addFavorite(button.dataset.id);
  if (button.classList.contains('btn-view')) viewRecipe(button.dataset.id);
});
favsList.addEventListener('click', event => {
  const button = event.target.closest('button[data-id]');
  if (!button) return;
  if (button.classList.contains('btn-remove')) removeFavorite(button.dataset.id);
  if (button.classList.contains('btn-view')) viewRecipe(button.dataset.id);
});

// 8. INITIAL STARTUP
loadFavorites();
render();
fetchItems();
