/* Loaded in the head so Pages mode applies before anything is drawn (no flash of the menu). */
document.documentElement.className = 'paged';
window.addEventListener('load', function () {
	/* If the page script never ran, fall back to an ordinary scrolling page */
	if (!window.einkReady) { document.documentElement.className = ''; }
});
